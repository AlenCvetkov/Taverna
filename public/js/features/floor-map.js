import { esc } from '../core/ui.js';

export const WIDTH=1060;
export function shapeFor(type){
  return type==='O'?'round':type==='P'?'wide':'square';
}
export const tableHeight=t=>Math.round(t.size*(t.shape==='wide' ? 0.68 : 0.76));
export const tableWidth=t=>Math.round(t.size*(t.shape==='wide' ? 0.96 : 0.76));
export function overlaps(t,o){
  return o.x<t.x+tableWidth(t) && t.x<o.x+tableWidth(o) &&
    o.y<t.y+tableHeight(t) && t.y<o.y+tableHeight(o);
}

export function freeSpot(list,table={size:100,shape:'square'}){
  for(let y=60;y<=4900;y+=120){
    for(let x=60;x<=900;x+=120){
      const candidate={...table,x,y};
      if(!list.some(t=>overlaps(candidate,t)))return {x,y};
    }
  }
  return {x:0,y:0};
}

export function layout(tables){
  // A compact staggered arrangement for the five initial tables.
  if(tables.length===5 && tables.every(t=>t.x==null)){
    const spots=[[170,100],[490,100],[810,100],[330,320],[650,320]];
    return tables.map((t,i)=>({...t,x:spots[i][0],y:spots[i][1],shape:shapeFor(t.type||t.label[0]),size:100,seats:4}));
  }
  const placed=tables.filter(t=>t.x!=null);
  return tables.map(t=>{
    if(t.x!=null)return t;
    const item={...t,shape:shapeFor(t.type||t.label[0]),size:100,seats:4};
    Object.assign(item,freeSpot(placed,item));
    placed.push(item);
    return item;
  });
}

export function height(list,marks){
  return Math.min(5060,Math.max(540,...list.map(t=>t.y+150),...marks.map(m=>Math.max(m.y,m.y2)+40)));
}

export function tableButton(t,selected,money,editing=false){
  const size=tableHeight(t),w=tableWidth(t);
  const attr=editing?'data-desk':'data-table';
  const label=esc(t.label);
  const amount=t.totalMinor?money(t.totalMinor):'';
  const status=t.status==='occupied'?'Зафатена':'Слободна';
  return `<button type="button" class="floor-table ${editing?'preview':t.status} ${t.shape} ${t.id===selected?'chosen':''}"
    ${attr}="${t.id}" style="left:${t.x}px;top:${t.y}px;width:${w}px;height:${size}px"
    title="${label} · ${t.seats} места · ${status} ${amount}">
    <b>${label}</b><span>${editing?t.seats+' места':status}</span>${amount&&!editing?'<small>'+amount+'</small>':''}
  </button>`;
}

export function mark(m,i,selected=false){
  const {kind,x,y,x2,y2}=m;
  const box=kind==='zone';
  const attrs=`data-mark="${i}" class="plan-${kind} ${selected?'focused':''}"`;
  if(kind==='line')return `<div ${attrs} style="left:${x}px;top:${y}px;width:${Math.hypot(x2-x,y2-y)}px;transform:rotate(${Math.atan2(y2-y,x2-x)}rad)"></div>`;
  const area=box?`width:${Math.abs(x2-x)}px;height:${Math.abs(y2-y)}px;`:'';
  return `<div ${attrs} style="left:${Math.min(x,x2)}px;top:${Math.min(y,y2)}px;${area}"><strong>${esc(m.name)}</strong></div>`;
}

export function surface(list,marks,buttons){
  return `<div class="floor-window"><div class="floor-map blueprint" style="height:${height(list,marks)}px">
    ${marks.map((m,i)=>mark(m,i)).join('')}${buttons}</div></div>`;
}

let observer;
export function fit(view){
  observer?.disconnect();
  if(!view||typeof ResizeObserver==='undefined')return;
  const resize=()=>{ view.firstElementChild.style.zoom=Math.min(1,Math.max(.8,view.clientWidth/WIDTH)); };
  observer=new ResizeObserver(resize);
  observer.observe(view);
  resize();
}
