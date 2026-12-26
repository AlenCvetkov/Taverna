import { ask, notifyUser } from '../core/language.js';
import { state } from '../state.js';
import { api } from '../core/api.js';
import { refresh,render } from '../core/navigation.js';
import { esc,toast } from '../core/ui.js';
import { layout,freeSpot,shapeFor,overlaps,tableButton,mark,height,WIDTH } from './floor-map.js';

const modes={pan:'✥ Помести план',move:'↖ Избери',line:'╱ Линија',zone:'▧ Зона',label:'Т Натпис'};
const hint={
  pan:'Повлечи го планот за да видиш друг дел.',
  move:'Повлечи маса или ознака за да ја преместиш.',
  line:'Повлечи од почетната до крајната точка. Shift за права оска.',
  zone:'Повлечи правоаголник, па внеси име за зоната.',
  label:'Кликни на планот, па внеси име.'
};
const clamp=(n,max)=>Math.max(0,Math.min(max,n));
const options=(items,id)=>items.map(r=>`<option value="${r.id}" ${r.id===id?'selected':''}>${esc(r.name)}</option>`).join('');

export async function openFloor(){
  if(state.user?.role!=='director'||document.querySelector('#floor-editor'))return;
  const user=state.user;
  try{await refresh();}catch(e){toast(e.message);return;}
  if(user!==state.user||document.querySelector('#floor-editor'))return;
  if(!state.plan || !Array.isArray(state.plan.rooms) || !Array.isArray(state.plan.marks)){
    notifyUser('Серверот не го испрати распоредот. Рестартирај ја TavernaApplication во IntelliJ, освежи ја страницата и најави се повторно.');
    return;
  }
  const {version,rooms,marks}=state.plan;
  let draft={
    rooms:rooms.map(({id,name})=>({id,name})),
    marks:marks.map(m=>({...m})),
    tables:rooms.flatMap(r=>layout(state.tables.filter(t=>t.room===r.id)).map(
      ({id,label,room,x,y,size,seats,shape})=>({id,label,room,x,y,size,seats,shape}))),
    room:rooms.some(r=>r.id===state.room)?state.room:rooms[0].id
  };
  const unplaced=new Set(state.tables.filter(t=>t.x==null).map(t=>t.id));
  const original=new Map(draft.tables.filter(t=>!unplaced.has(t.id)).map(t=>[t.id,JSON.stringify(t)]));
  const start=JSON.stringify([draft.rooms,draft.tables,draft.marks]);
  const dirty=()=>start!==JSON.stringify([draft.rooms,draft.tables,draft.marks]);
  let active,mode='move',next=-1,drag,busy=false,scale=0,extent=0;
  const back=[],forward=[];
  const dialog=document.createElement('dialog');
  dialog.id='floor-editor';
  dialog.setAttribute('aria-labelledby','floor-title');
  dialog.innerHTML=`<header><div><small>ТАВЕРНА / ПРОСТОР</small><h2 id="floor-title">Уреди распоред</h2></div>
    <button data-action="cancel">Откажи</button><button class="primary" data-action="save">Зачувај</button></header>
    <div class="floor-tools">${Object.entries(modes).map(([id,title])=>`<button data-mode="${id}">${title}</button>`).join('')}
      <button data-action="undo" title="Врати">↶</button><button data-action="redo" title="Повтори">↷</button>
      <button data-action="out" title="Намали">−</button><button data-action="fit">100%</button><button data-action="in" title="Зголеми">+</button>
    </div>
    <div class="floor-body">
      <section class="drawing"><div class="floor-window"><div class="floor-map blueprint"></div></div>
        <footer><span id="plan-hint"></span><button data-action="extend">+ Простор долу</button></footer></section>
      <aside class="inspector"></aside>
    </div><div id="plan-error" role="alert"></div>`;
  document.body.append(dialog);
  dialog.showModal();
  const q=s=>dialog.querySelector(s);
  const view=q('.floor-window'),board=q('.blueprint'),side=q('.inspector');
  const objects=()=>draft.tables.filter(t=>t.room===draft.room);
  const shapes=()=>draft.marks.filter(m=>m.room===draft.room);
  const message=s=>{q('#plan-error').textContent=s;};
  const snapshot=()=>JSON.stringify(draft);
  function checkpoint(before=snapshot()){
    back.push(before);
    if(back.length>60)back.shift();
    forward.length=0;
    message('');
  }
  function zoom(){
    const z=scale||Math.min(1,Math.max(.5,view.clientWidth/WIDTH));
    board.style.zoom=z;
    q('[data-action=fit]').textContent=Math.round(z*100)+'%';
  }
  function paint(){
    board.style.height=Math.max(extent,height(objects(),shapes()))+'px';
    board.dataset.mode=mode;
    board.innerHTML=draft.marks.map((m,i)=>m.room===draft.room?mark(m,i,m===active):'').join('')+
      objects().map(t=>tableButton(t,active?.id,null,true)).join('');
    q('#plan-hint').textContent=hint[mode];
    q('[data-action=undo]').disabled=!back.length;
    q('[data-action=redo]').disabled=!forward.length;
    dialog.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
    zoom();
  }
  function inspect(){
    const room=draft.rooms.find(r=>r.id===draft.room);
    let detail='<p>Избери маса, зона, линија или натпис.</p>';
    if(active?.id){
      const t=active;
      detail=`<h3>Маса ${esc(t.label)}</h3>
        <label>Просторија<select id="move-room">${options(draft.rooms,t.room)}</select></label>
        <label>Големина<input type="range" min="80" max="140" step="1" id="size" value="${t.size}"></label>
        <label>Столчиња<select id="seats">${options(Array.from({length:16},(_,n)=>({id:n+1,name:n+1})),t.seats)}</select></label>`;
    }else if(active){
      detail=active.kind==='line'?'<h3>Линија</h3>':`<label>Име на делот<input id="mark-name" maxlength="40" value="${esc(active.name)}"></label>`;
    }
    if(active&&(active.kind||active.id<0))detail+='<button data-action="remove" class="danger">Отстрани</button>';
    side.innerHTML=`<section><h3>Простории</h3>
      <select aria-label="Просторија" id="plan-room">${options(draft.rooms,draft.room)}</select>
      <label>Име на просторијата<input id="room-name" maxlength="40" value="${esc(room.name)}"></label>
      <button data-action="room">＋ Нова просторија</button>
      <details class="room-delete">
        <summary>Избриши просторија</summary>
        <p>Ќе се отстранат и линиите, зоните и натписите во оваа просторија.</p>
        ${draft.rooms.length===1?`<label>Име на новата просторија
          <input id="replacement-room" maxlength="40" placeholder="На пример, Внатре"></label>
          <p>Ова е последната просторија. Масите ќе останат во новата.</p>`:
          objects().length?`<label>Премести ги масите (${objects().length}) во
          <select id="transfer-room"><option value="">Избери просторија</option>${options(draft.rooms.filter(r=>r.id!==room.id))}</select>
        </label>`:''}
        <button class="danger" data-action="delete-room">Избриши</button>
      </details></section>
      <section><h3>Додај маса</h3><div class="desk-row">
      <select aria-label="Тип" id="desk-type"><option>O</option><option>K</option><option>P</option></select>
      <input aria-label="Број" type="number" id="desk-no" min="1" max="99">
      <button data-action="add">＋ Додај</button></div></section>
      <section>${detail}</section>`;
    q('#desk-type').value=lastType;
    suggest();
  }
  let lastType='O';
  function suggest(){
    const type=q('#desk-type').value;
    lastType=type;
    q('#desk-no').value=Array.from({length:99},(_,i)=>i+1).find(n=>!draft.tables.some(t=>t.label===type+n))||'';
  }
  function draw(){paint();inspect();}
  function changeRoom(id){
    draft.room=id;extent=0;view.scrollTo(0,0);mode='move';active=null;draw();
  }
  function focusName(id){q(id).focus();q(id).select();}
  side.onchange=e=>{
    const {id,value}=e.target;
    if(id==='plan-room')return changeRoom(+value);
    if(id==='desk-type')return suggest();
    if(id==='room-name'||id==='mark-name'){
      const item=id==='room-name'?draft.rooms.find(r=>r.id===draft.room):active;
      const name=value.trim();
      if(!name||(id==='room-name'&&draft.rooms.some(r=>r!==item&&r.name===name))){
        e.target.value=item.name;
        return message('Внеси уникатно име за просторијата или непразен натпис.');
      }
      checkpoint();item.name=name;
      if(id==='room-name')q('#plan-room').innerHTML=options(draft.rooms,draft.room);
      paint();return;
    }
    if(!active?.id||!['size','seats','move-room'].includes(id))return;
    checkpoint();
    if(id==='move-room'){
      const t=active;
      Object.assign(t,freeSpot(draft.tables.filter(d=>d.room===+value),t),{room:+value});
      changeRoom(+value);active=t;draw();reveal();
    }else{active[id]=+value;paint();}
  };
  function reveal(){
    board.querySelector('.chosen')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function leave(e){if(dirty()){e.preventDefault();e.returnValue='';}}
  window.addEventListener('beforeunload',leave);
  const resize=new ResizeObserver(zoom);
  resize.observe(view);
  function close(){
    resize.disconnect();
    window.removeEventListener('beforeunload',leave);
    dialog.close();dialog.remove();
  }
  function cancel(){if(!busy&&(!dirty()||ask('Да се отфрлат незачуваните измени?')))close();}
  dialog.oncancel=e=>{e.preventDefault();cancel();};
  async function save(){
    if(busy)return;
    for(const t of draft.tables){
      const other=draft.tables.find(o=>o!==t&&o.room===t.room&&overlaps(t,o));
      if(other){
        changeRoom(t.room);active=t;draw();reveal();
        return message('Масите '+t.label+' и '+other.label+' се преклопуваат. Раздвои ги пред зачувување.');
      }
    }
    busy=true;dialog.inert=true;
    try{
      const deletedRooms=rooms.filter(r=>!draft.rooms.some(d=>d.id===r.id)).map(r=>r.id);
      const changes=draft.tables.filter(t=>original.get(t.id)!==JSON.stringify(t));
      const data=await api('/api/floor',{method:'POST',body:JSON.stringify({...draft,tables:changes,deletedRooms,version})});
      close();
      state.room=data.room;
      state.selectedId=null;
      try{await refresh();render();toast('Распоредот е зачуван.');}
      catch{toast('Зачувано. Освежи ја страницата за најновиот распоред.');}
    }catch(err){message(err.message);}
    finally{busy=false;dialog.inert=false;}
  }
  dialog.onclick=e=>{
    const b=e.target.closest('button');
    if(!b||busy||drag)return;
    if(b.dataset.mode){mode=b.dataset.mode;active=null;draw();return;}
    const a=b.dataset.action;
    if(!a)return;
    message('');
    if(a==='save')return save();
    if(a==='cancel')return cancel();
    if(['in','out','fit'].includes(a)){
      scale=a==='fit'?0:Math.max(.4,Math.min(1.6,Number(board.style.zoom)+(a==='in' ? .1 : -.1)));
      zoom();return;
    }
    if(a==='extend'){extent=Math.min(5060,board.offsetHeight+300);paint();view.scrollTop=view.scrollHeight;return;}
    if(a==='undo'||a==='redo'){
      const [src,dst]=a==='undo'?[back,forward]:[forward,back];
      if(!src.length)return;
      dst.push(snapshot());draft=JSON.parse(src.pop());active=null;mode='move';draw();return;
    }
    if(a==='delete-room'){
      const source=draft.rooms.find(r=>r.id===draft.room);
      const last=draft.rooms.length===1;
      const name=q('#replacement-room')?.value.trim();
      if(last&&!name)return message('Внеси име за новата просторија.');
      const moving=objects();
      const destination=last?{id:next,name}:moving.length?draft.rooms.find(r=>r.id===Number(q('#transfer-room').value)):
        draft.rooms.find(r=>r!==source);
      if(!destination||destination===source)return message('Избери каде да се преместат масите.');
      const move=moving.length?' Масите ќе се преместат во „'+destination.name+'“.':'';
      if(!ask('Да се избрише „'+source.name+'“ со сите ознаки?'+move+' Промената ќе важи по зачувување.'))return;
      checkpoint();
      if(last){draft.rooms.push(destination);next--;}
      const placed=draft.tables.filter(t=>t.room===destination.id);
      for(const t of moving){
        if(!last)Object.assign(t,freeSpot(placed,t));
        t.room=destination.id;
        placed.push(t);
      }
      draft.marks=draft.marks.filter(m=>m.room!==source.id);
      draft.rooms=draft.rooms.filter(r=>r!==source);
      changeRoom(destination.id);
      return;
    }
    if(a==='room'){
      checkpoint();
      let n=draft.rooms.length+1;
      while(draft.rooms.some(r=>r.name==='Просторија '+n))n++;
      draft.rooms.push({id:next--,name:'Просторија '+n});
      changeRoom(draft.rooms.at(-1).id);focusName('#room-name');return;
    }
    if(a==='add'){
      const type=q('#desk-type').value,number=+q('#desk-no').value,label=type+number;
      if(!Number.isInteger(number)||number<1||number>99||draft.tables.some(t=>t.label===label))return message('Избери слободна ознака од 1 до 99.');
      checkpoint();active={id:next--,type,number,label,room:draft.room,shape:shapeFor(type),seats:4,size:100};
      Object.assign(active,freeSpot(objects(),active));
      draft.tables.push(active);mode='move';draw();reveal();return;
    }
    if(a==='remove'&&(active?.kind||active?.id<0)){
      checkpoint();const list=active.kind?draft.marks:draft.tables;
      list.splice(list.indexOf(active),1);active=null;draw();
    }
  };
  function point(e){
    const r=board.getBoundingClientRect();
    const snap=n=>Math.round(n/10)*10;
    return {x:clamp(snap((e.clientX-r.left)*WIDTH/r.width),WIDTH),
      y:clamp(snap((e.clientY-r.top)*board.offsetHeight/r.height),board.offsetHeight)};
  }
  board.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||busy)return;
    if(mode==='pan'){
      board.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,pan:true,x:e.clientX,y:e.clientY,left:view.scrollLeft,top:view.scrollTop};
      return;
    }
    const start=point(e);
    extent=Math.max(extent,board.offsetHeight);
    const before=snapshot();
    if(mode==='move'){
      const node=e.target.closest('[data-desk],[data-mark]');
      active=node?.dataset.desk?draft.tables.find(t=>t.id===+node.dataset.desk):draft.marks[node?.dataset.mark];
      if(!active){draw();return;}
    }else{
      if(mode==='label'){start.x=Math.min(880,start.x);start.y=Math.min(5000,start.y);}
      active={room:draft.room,kind:mode,...start,x2:start.x,y2:start.y,name:mode==='zone'?'Зона':'Натпис'};
      draft.marks.push(active);
    }
    board.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,start,before,initial:{...active}};
    paint();
  };
  board.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(drag.pan){view.scrollTo(drag.left+drag.x-e.clientX,drag.top+drag.y-e.clientY);return;}
    const p=point(e),a=drag.initial;
    if(mode==='move'){
      const dx=p.x-drag.start.x,dy=p.y-drag.start.y;
      if(a.id){active.x=clamp(a.x+dx,900);active.y=clamp(a.y+dy,4900);}
      else{
        const sx=Math.max(-Math.min(a.x,a.x2),Math.min(dx,WIDTH-Math.max(a.x,a.x2)));
        const sy=Math.max(-Math.min(a.y,a.y2),Math.min(dy,5060-Math.max(a.y,a.y2)));
        Object.assign(active,{x:a.x+sx,y:a.y+sy,x2:a.x2+sx,y2:a.y2+sy});
      }
    }else if(mode!=='label'){
      if(mode==='line'&&e.shiftKey){
        if(Math.abs(p.x-a.x)>Math.abs(p.y-a.y))p.y=a.y;else p.x=a.x;
      }
      active.x2=p.x;active.y2=p.y;
    }
    paint();
  };
  board.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(drag.pan){drag=null;return;}
    const dx=Math.abs(active.x-active.x2),dy=Math.abs(active.y-active.y2);
    if((mode==='line'&&dx+dy<10)||(mode==='zone'&&(dx<60||dy<50))){
      draft=JSON.parse(drag.before);active=null;drag=null;draw();
      return message('Повлечи подолга линија или поголема зона.');
    }
    if(snapshot()!==drag.before)checkpoint(drag.before);
    const name=mode==='zone'||mode==='label';
    mode='move';drag=null;draw();
    if(name)focusName('#mark-name');
  };
  board.onlostpointercapture=()=>{
    if(!drag)return;
    if(drag.pan){drag=null;return;}
    draft=JSON.parse(drag.before);drag=null;active=null;draw();
  };
  draw();
}
