// Standalone preview: no credentials, server, real customer records or persistent storage.
import { state } from '../public/js/state.js';
import { seed } from './seed.js';
const { tables, products, rooms } = seed;
const plan = { rooms, version: 1, marks: [] };
const bills = [], voids = [];
const now = () => new Date().toISOString().slice(0,-1);
const sum = rows => rows.reduce((n, i) => n + (i.voided ? 0 : i.totalMinor), 0);
let sequence = 1000;
const next = () => ++sequence;
function update(table, bill) {
  bill.items = bill.orders.flatMap(o => o.items);
  bill.totalMinor = sum(bill.items);
  if (!bill.totalMinor && !bill.paid) bill.cancelled = true;
  const open = !bill.paid && !bill.cancelled;
  Object.assign(table, {billId: open ? bill.id : null, totalMinor: open ? bill.totalMinor : 0,
    status: open ? 'occupied' : 'free', isMine: open && bill.orders.some(o=>o.waiter===state.user.name)});
}
function snapshot(line) {
  const product = products.find(p => p.id === line.productId);
  if (!product?.active) throw Error('Недостапно');
  const addons = (line.addons || []).map(snapshot);
  return {...line, id:next(), name:product.name, code:product.code, unitMinor:product.priceMinor,
    waiter:state.user.name, addons, totalMinor:(product.priceMinor+sum(addons))*line.quantity};
}
function sales(query) {
  const rows = new Map();
  let mainQuantity=0, addonQuantity=0;
  function add(item, bill, factor) {
    const product=products.find(p=>p.id===item.productId);
    const kind=query.get('kind');
    if (kind && kind!=='all' && kind!==product.category) return;
    const text=query.get('q')?.toLowerCase();
    if (text && !(product.code+' '+product.name).toLowerCase().includes(text)) return;
    const row=rows.get(product.id) || {...product,quantity:0,totalMinor:0,bills:new Set()};
    row.bills.add(bill.id);
    row.billCount=row.bills.size;
    row.quantity+=factor*item.quantity;
    row.totalMinor+=factor*item.quantity*item.unitMinor;
    if(product.category==='addon') addonQuantity+=factor*item.quantity;
    else mainQuantity+=factor*item.quantity;
    rows.set(product.id,row);
  }
  for(const bill of bills.filter(b=>b.paid)) for(const item of bill.items.filter(i=>!i.voided)){
    add(item,bill,1);
    for (const extra of item.addons) add(extra,bill,item.quantity);
  }
  return {range:{period:query.get("period")||"today"},products:[...rows.values()],summary:{mainQuantity,addonQuantity,productCount:rows.size,totalMinor:sum([...rows.values()])},incompleteBillCount:0};
}
export async function api(path,opts={}) {
  const {pathname, searchParams:q}=new URL(path,'https://demo.invalid');
  const [, ,route, key, action]=pathname.split('/');
  const data=JSON.parse(opts.body || '{}');
  const table=tables.find(t=>t.id===Number(key || data.tableId));
  const active=bills.find(b=>b.id===table?.billId);
  if(route==='logout') return {};
  if(route==='tables'){
    if(!key) return {tables,plan};
    if(action==='select') return {};
    if(action==='preview') return {preview:{...active,billId:active.id,items:active.items.filter(i=>!i.voided)}};
    if(action==='pay'){
      if(!active || active.id!==data.expectedBillId || data.expectedMinor!==active.totalMinor) throw Error('Refresh the bill.');
      Object.assign(active,{paid:true,paidAt:now(),paymentMethod:data.paymentMethod,receivedBy:state.user.name});
      update(table,active);
      return {paidMinor:active.totalMinor};
    }
    return {table:{...table,orders:active?.orders || []}};
  }
  if(route==='products'){
    if(opts.method){
      if(action==='image') throw Error('Available in the Windows demo');
      if(!key){
        if(products.some(p=>p.code===data.code))throw Error('Code already exists');
        products.push({...data,id:next(),active:true});
      }else Object.assign(products.find(p=>p.id===+key),data);
      return {};
    }
    const kind=q.get('kind');
    return {products:products.filter(p=>(p.active || q.get('includeUnavailable')==='true') && (kind==='all'||(kind==='addon')===(p.category==='addon')))};
  }
  if(route==='orders'){
    const bill=active || {id:next(),tableLabel:table.label,openedAt:now(),orders:[],durationSeconds:0,historyComplete:true};
    const items=data.items.map(snapshot);
    if (!active) bills.unshift(bill);
    bill.orders.push({id:next(),createdAt:now(),waiter:state.user.name,items,totalMinor:sum(items)});
    update(table,bill);
    return {};
  }
  if(route==='order-items'){
    const bill=bills.find(b=>b.items.some(i=>i.id===+key));
    const item=bill.items.find(i=>i.id===+key);
    item.voided=true; item.voidReason=data.reason;
    voids.unshift({...item,at:now(),amountMinor:item.totalMinor,manager:state.user.name,reason:data.reason,tableLabel:bill.tableLabel,billId:bill.id});
    update(tables.find(t=>t.billId===bill.id),bill);
    return {};
  }
  if(route==='voids'){
    const records=voids.filter(v=>[v.name,v.reason,v.waiter].join(' ').toLowerCase().includes((q.get('q')||'').toLowerCase()));
    return {records,totalMinor:records.reduce((n,v)=>n+v.amountMinor,0)};
  }
  if(route==='bills') return key?{bill:bills.find(b=>b.id===+key)}:{bills};
  if(route==='overview'){
    const paid=bills.filter(b=>b.paid),open=bills.filter(b=>!b.paid&&!b.cancelled);
    if(key) return {recent:paid.map(b=>({...b,billId:b.id,name:b.receivedBy,amountMinor:b.totalMinor}))};
    return {salesToday:{total:sum(paid),count:paid.length},open:{total:sum(open),count:open.reduce((n,b)=>n+b.orders.length,0)},totalStaff:3};
  }
  if(route==='reports'&&key==='products') return sales(q);
  if(route==='floor'){
    const ids=new Map();
    const id=n=>{if(n>0)return n;if(!ids.has(n))ids.set(n,next());return ids.get(n)};
    plan.rooms=data.rooms.map(r=>({...r,id:id(r.id)}));
    plan.marks=data.marks.map(m=>({...m,room:id(m.room)}));
    for(const t of data.tables){
      let target=tables.find(e=>e.id===t.id);
      if(!target){target={status:'free',totalMinor:0};tables.push(target)}
      Object.assign(target,t,{id:id(t.id),room:id(t.room),type:t.label[0],number:Number(t.label.slice(1))});
    }
    for(const t of tables)t.roomName=plan.rooms.find(r=>r.id===t.room)?.name;
    plan.version++;
    return {room:id(data.room)};
  }
  throw Error('Available in the Windows demo');
}
export async function loadProducts(kind) {
  state.products=(await api('/api/products?includeUnavailable=true&kind='+(kind||''))).products;
}
