import { ask } from '../core/language.js';
import { api } from '../core/api.js';
import { esc,money,toast } from '../core/ui.js';
import { day,local,input,num,pick,form,hidden,panel,table,post,page,tasks } from './workspace.js';

const tabs=['Реони','Попусти','Јадења','Смени','Дневник'];
function section(tab,d,month){
  const people=d.people.map(p=>({...p,name:p.name+' · #'+p.id}));
  const date=day().startsWith(month)?day():month+'-01';
  const calendar=form('month',input('month','Месец','month',month),'Прикажи');
  if(tab===0)return panel('Додели маса или цел реон',
    form('zone',pick('person','Келнер',[...people.filter(p=>p.role==='waiter'),{id:0,name:'Без задолжен келнер'}])+
      pick('room','Просторија',d.rooms)+pick('tableId','Маса',[{id:0,name:'Сите во просторијата'}]),'Примени')+
    table(['Маса','Просторија','Келнер'],d.tables.map(t=>[esc(t.label),esc(t.roomName),esc(t.assigned||'—')])));
  if(tab===1)return panel('Попуст на отворена сметка',
    d.tables.filter(t=>t.billId).map(t=>`<h3>${esc(t.label)} · #${t.billId} · ${money(t.gross)} → ${money(t.totalMinor)}</h3>`+
      form('discount',hidden('bill',t.billId)+hidden('gross',t.gross)+pick('kind','Вид',[{id:'percent',name:'Процент'},{id:'fixed',name:'Денари'}])+
        num('amount','Попуст','',0.01,100000000,0.01)+input('reason','Причина','text','','required maxlength="200"'),'Примени')+
      (t.discountMinor?form('discount',hidden('bill',t.billId)+hidden('gross',t.gross)+hidden('kind','remove'),'Отстрани попуст'):'')).join('')||'<p>Нема отворени сметки.</p>');
  if(tab===2)return panel('Достапност на јадења',table(['Јадење','Статус','Промена'],d.food.map(p=>[esc(p.name),p.blocked?'Недостапно':'Достапно',form('food',hidden('product',p.id)+hidden('blocked',1-p.blocked),p.blocked?'Врати во мени':'Исклучи') ])));
  if(tab===3)return panel('Планирај смена',calendar+form('plan',pick('person','Вработен',people)+input('start','Почеток','datetime-local',date+'T08:00')+input('finish','Крај','datetime-local',date+'T16:00'),'Додај смена'))+
    panel('Календар · '+month,table(['Вработен','Од','До',''],d.plans.map(p=>[esc(p.name),local(p.start),local(p.finish),form('cancel',hidden('id',p.id),'Отстрани')])));
  return panel('Дневни забелешки',calendar+form('note',input('day','Датум','date',date)+input('note','Забелешка','text','','maxlength="800" required'),'Додај')+
    table(['Датум','Менаџер','Забелешка'],d.notes.map(n=>[n.day,esc(n.name),`<span translate="no">${esc(n.note)}</span>`])));
}

export function team(tab=0,month=day().slice(0,7)){
  return page('Маси, мени и организација на смените',async()=>({...await api('/api/team?month='+month),...await api('/api/venue')}),
    d=>`<div class="work-tabs">${tabs.map((t,i)=>`<button data-switch="${i}" aria-pressed="${tab===i}">${t}</button>`).join('')}</div>`+section(tab,d,month),
    (host,d)=>{
      host.querySelectorAll('[data-switch]').forEach(b=>b.onclick=()=>team(+b.dataset.switch,month));
      const room=host.querySelector('[name=room]');
      if(room){
        room.onchange=()=>{host.querySelector('[name=tableId]').parentElement.outerHTML=pick('tableId','Маса',[{id:0,name:'Сите во просторијата'},...d.tables.filter(t=>t.room===+room.value).map(t=>({id:t.id,name:t.label}))]);};
        room.onchange();
      }
      tasks(host,async(action,v)=>{
        if(action==='month')return team(tab,v.month);
        if(action==='cancel'&&!ask('Да се отстрани смената од планот за пресметка на плата?'))return;
        await post('/api/team/'+action,v);
        toast('Зачувано');
        if(host.isConnected)team(tab,(v.start||v.day||month).slice(0,7));
      });
    });
}
