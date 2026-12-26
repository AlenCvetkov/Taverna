import { ask } from '../core/language.js';
import { api } from '../core/api.js';
import { esc,money,toast } from '../core/ui.js';
import { day,input,num,pick,form,hidden,panel,table,post,page,tasks } from './workspace.js';

const unit={ml:'мл',g:'г',pcs:'пар.'};
const tabs=['Залиха','Набавки','Нормативи','Рокови и отпад','Движења'];
const warn=text=>`<strong class="work-warning">${text}</strong>`;
function drawStock(d,tab){
  const stocks=d.stock.map(s=>({id:s.id,name:s.name+' · '+unit[s.unit]}));
  const material=pick('stock','Состојка',stocks);
  const threshold=num('minimum','Минимум',0,0);
  const lots=d.batches.filter(b=>b.remaining);
  const soon=day(new Date(Date.parse(d.today+'T12:00Z')+7*86400000));
  if(tab===0)return panel('Расположлива залиха',table(['Состојка','Достапно','Минимум','Статус'],d.stock.map(s=>[esc(s.name),s.available+' '+unit[s.unit],s.minimum,s.available<=s.minimum?warn('Дополнете'):'Во ред'])))+
    panel('Нова состојка или пакување',form('stock',input('name','Назив')+pick('unit','Единица',Object.entries(unit).map(([id,name])=>({id,name})))+threshold,'Додај'))+
    panel('Промени минимум',form('minimum',material+threshold));
  if(tab===1)return panel('Добавувачи',form('supplier',input('name','Добавувач')+input('contact','Контакт','text','','maxlength="120"'),'Додај')+
    table(['Добавувач','Контакт'],d.suppliers.map(s=>[esc(s.name),esc(s.contact)])))+
    panel('Прием на серија',form('buy',material+pick('supplier','Добавувач',d.suppliers)+num('qty','Количина')+num('cost','Вкупно MKD','',0,100000000,.01)+input('expiry','Рок на траење','date','',`required min="${d.today}"`),'Прими')+
    table(['Серија','Датум','Состојка','Добавувач','Примено','Вредност'],d.batches.map(b=>['#'+b.id,b.created.slice(0,10),esc(b.name),esc(b.supplierName),b.qty+' '+unit[b.unit],money(b.cost)])));
  if(tab===2)return panel('Потрошувачка по еден пијалак','<p>За секоја состојка внеси посебен ред. Повторен внес за истата комбинација ја заменува количината.</p>'+
    form('recipe',pick('product','Пијалак',d.drinks)+material+num('qty','Количина'))+
    table(['Пијалак','Состојка','Количина',''],d.recipes.map(r=>[esc(r.drink),esc(r.name),r.qty+' '+unit[r.unit],form('remove',hidden('product',r.product)+hidden('stock',r.stock),'Отстрани')])));
  if(tab===3)return panel('Рокови по серија',table(['Серија','Состојка','Преостанато','Рок','Статус'],lots.map(b=>['#'+b.id,esc(b.name),b.remaining+' '+unit[b.unit],b.expiry,b.expiry<d.today?warn('Истечен'):b.expiry<=soon?warn('До 7 дена'):'Во ред'])))+
    panel('Отпад и расипани производи',form('waste',pick('batch','Серија',lots.map(b=>({id:b.id,name:'#'+b.id+' · '+b.name+' · '+unit[b.unit]})))+num('qty','Количина')+input('reason','Причина'),'Отпиши'));
  return panel('Последни 150 движења',table(['Време','Серија','Состојка','Промена','Причина','Вработен'],d.history.map(h=>[new Date(h.created+'Z').toLocaleString('mk-MK'),'#'+h.batch,esc(h.name),h.delta+' '+unit[h.unit],esc(h.reason)+(h.bill?' #'+h.bill:''),esc(h.actorName)])));
}

export function stock(tab=0){
  return page('Безалкохолни пијалаци · прво се троши серијата со најблизок важечки рок',()=>api('/api/stock'),
    d=>`<div class="work-tabs">${tabs.map((t,i)=>`<button data-tab="${i}" aria-pressed="${tab===i}">${t}</button>`).join('')}<button data-tab="${tab}">↻ Освежи</button></div>`+drawStock(d,tab),
    host=>{
      host.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>stock(+b.dataset.tab));
      tasks(host,async(action,v)=>{
        if(['waste','remove'].includes(action)&&!ask('Потврди ја промената.'))return;
        await post('/api/stock/'+action,v);
        toast('Зачувано');
        if(host.isConnected)stock(tab);
      });
    });
}
