import { api } from '../core/api.js';
import { esc,money,toast } from '../core/ui.js';
import { day,input,num,form,hidden,panel,table,post,page,tasks } from './workspace.js';
import { download } from './export.js';

const days=['Пон','Вто','Сре','Чет','Пет','Саб','Нед'];
const tools='<div class="work-tabs"><button id="excel">↓ Excel</button><button id="print-report">Печати / PDF</button></div>';
function exportsFor(host,rows,name){
  host.querySelector('#excel').onclick=()=>download(rows,name);
  host.querySelector('#print-report').onclick=()=>window.print();
}
function dates(month){
  const today=day(),d=new Date(today+'T12:00Z');
  if(!month){
    d.setUTCDate(d.getUTCDate()-1);
    return {from:today,to:today,previous:day(d),until:day(d)};
  }
  const from=today.slice(0,7)+'-01';
  d.setUTCDate(0);
  const until=day(d);
  return {from,to:today,previous:until.slice(0,7)+'-01',until};
}
function summary(d,v){
  const labels=['Показател',v.from+' – '+v.to,v.previous+' – '+v.until,'Разлика'];
  const metrics=[['Наплатени сметки',r=>r.bills],['Промет MKD',r=>r.revenue/100],['Просечна сметка MKD',r=>r.bills?Math.round(r.revenue/r.bills)/100:0],['Отворени сметки во периодот',r=>r.heat.flat().reduce((a,b)=>a+b,0)]];
  return [labels,...metrics.map(([name,calc])=>{
    const a=calc(d.current),b=calc(d.previous);
    return [name,a,b,Math.round((a-b)*100)/100];
  })];
}
const hours=Array.from({length:24},(_,i)=>i);
function heat(data){
  const max=Math.max(1,...data.flat());
  return table(['Ден',...hours],data.map((row,i)=>[days[i],...row.map((n,h)=>`<span class="heat" title="${days[i]} ${h}:00 · ${n}" style="--heat:${n/max}">${n||'·'}</span>`)]));
}
export function insights(v=dates(false)){
  return page('Споредба на периоди · локално време во Скопје',()=>api('/api/insights?'+new URLSearchParams(v)),d=>{
    const [names,...rows]=summary(d,v);
    return `<div class="work-tabs"><button id="daily">Денес / вчера</button><button id="monthly">Од почетокот на месецот / цел претходен месец</button></div>`+
      form('period',input('from','Прв од','date',v.from)+input('to','До','date',v.to)+input('previous','Втор од','date',v.previous)+input('until','До','date',v.until),'Спореди')+
      tools+panel('Споредба',table(names,rows))+
      panel('Посетеност · '+v.from+' – '+v.to,'<p>Отворени сметки по ден и час, без откажаните. Потемна боја значи повеќе сметки.</p><div class="heatmap">'+heat(d.current.heat)+'</div>');
  },(host,d)=>{
    host.querySelector('#daily').onclick=()=>insights(dates(false));
    host.querySelector('#monthly').onclick=()=>insights(dates(true));
    tasks(host,(_,values)=>insights(values));
    exportsFor(host,[...summary(d,v),[],['Ден',...hours],...d.current.heat.map((row,i)=>[days[i],...row])],'Taverna-'+v.from+'-'+v.to);
  });
}

const hoursOf=s=>Math.round(s/36)/100;
const titles=['Вработен','План ч.','Работени ч.','Прекувр. ч.','Основна MKD','Доплата %','Бонус MKD','Пресметка MKD'];
export function payroll(month=day().slice(0,7)){
  return page('Месечна процена од планирани смени и завршени чекирања',()=>api('/api/insights/payroll?month='+month),d=>
    form('month',input('month','Месец','month',month),'Прикажи')+tools+
    panel('Пресметка · '+month,'<p>Саатница = основна плата / планирани часови. Над планот се додава внесениот процент на саатницата. Бонусот се додава еднаш. Износите се процена пред даноци и придонеси.</p>'+
      table(titles,d.people.map(p=>[esc(p.name),hoursOf(p.planned),hoursOf(p.actual),hoursOf(p.extra),p.salary==null?'Нема плата':money(p.salary),p.rate/100,p.bonus/100,p.total==null?'Недостига план или плата':money(p.total)])))+
    panel('Доплати за '+month,d.people.map(p=>form('bonus',hidden('person',p.id)+hidden('month',month)+`<strong>${esc(p.name)}</strong>`+num('rate','Доплата %',p.rate/100,0,1000,.01)+num('bonus','Бонус MKD',p.bonus/100,0,100000000,.01))).join('')),
    (host,d)=>{
      exportsFor(host,[['Месец',month],titles,...d.people.map(p=>[p.name,hoursOf(p.planned),hoursOf(p.actual),hoursOf(p.extra),p.salary==null?'':p.salary/100,p.rate/100,p.bonus/100,p.total==null?'':p.total/100])],'Plati-'+month);
      tasks(host,async(action,v)=>{
        if(action==='bonus'){await post('/api/insights/payroll',v);toast('Зачувано');}
        if(host.isConnected)payroll(v.month);
      });
    });
}
