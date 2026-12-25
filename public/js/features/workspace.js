import { $, esc, heading, skeleton, toast, currentBillId } from '../core/ui.js';
import { api } from '../core/api.js';
import { state } from '../state.js';

export const day = (date = new Date()) => new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Skopje'}).format(date);
export const local = stamp => new Date(stamp).toLocaleString('mk-MK',{timeZone:'Europe/Skopje',dateStyle:'short',timeStyle:'short'});
export const input = (key,label,type='text',value='',attrs='required') =>
  `<label>${label}<input name="${key}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
export const num = (key,label,value='',min=1,max=100000000,step=1) =>
  input(key,label,'number',value,`required min="${min}" max="${max}" step="${step}"`);
export const pick = (key,label,rows,selected) =>
  `<label>${label}<select name="${key}" required>${rows.length?rows.map(r=>`<option value="${esc(r.id)}" ${String(selected)===String(r.id)?'selected':''}>${esc(r.name)}</option>`).join(''):'<option value="">Нема избор</option>'}</select></label>`;
export const form = (action,fields,title='Зачувај') =>
  `<form class="work-form" data-task="${action}">${fields}<button class="primary">${title}</button></form>`;
export const hidden = (key,value) => `<input type="hidden" name="${key}" value="${esc(value)}">`;
export const panel = (title,body) => `<section class="panel work-card"><h2>${title}</h2>${body}</section>`;
export const table = (headers,rows) => rows.length?`<div class="work-scroll"><table class="work-table"><thead><tr>${headers.map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'<p>Нема записи.</p>';
export const post = (path,data) => api(path,{method:'POST',body:JSON.stringify(data)});

let request=0;
export async function page(description,load,draw,bind){
  const host=$('#content'), view=state.view, user=state.user, id=++request;
  const current=()=>id===request && state.user===user && state.view===view && !currentBillId();
  host.innerHTML=heading(view,description)+skeleton('Се вчитува…');
  try{
    const data=await load();
    if(!current())return;
    host.innerHTML=heading(view,description)+`<div class="work-area">${draw(data)}</div>`;
    bind($('.work-area'),data);
  }catch(e){
    if(!current())return;
    host.innerHTML=heading(view)+panel('Грешка',`<p role="alert">${esc(e.message)}</p><button class="secondary" id="retry-work">Обиди се повторно</button>`);
    $('#retry-work').onclick=()=>page(description,load,draw,bind);
  }
}

export function tasks(host,run){
  host.onsubmit=async e=>{
    const f=e.target;
    e.preventDefault();
    const button=f.querySelector('button');
    if(button.disabled)return;
    button.disabled=true;
    try{await run(f.dataset.task,Object.fromEntries(new FormData(f)),f);}
    catch(error){toast(error.message);}
    finally{button.disabled=false;}
  };
}
