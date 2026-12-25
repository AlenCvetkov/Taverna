import { api } from '../core/api.js';
import { $,esc,toast } from '../core/ui.js';
import { openFloor } from './floor-editor.js';
import { state } from '../state.js';
import { input,form,panel,post,page,tasks } from './workspace.js';

export function brand(info){
  if(!info)return;
  state.brand=info;
  document.title=info.name+' · Угостителски систем';
  document.querySelectorAll('[data-restaurant]').forEach(el=>el.textContent=info.name);
  document.querySelectorAll('[data-logo]').forEach(el=>{
    if(!el.dataset.original)el.dataset.original=el.innerHTML;
    if(info.custom){
      if(!el.querySelector('img')||el.dataset.version!==String(info.version)){
        el.innerHTML=`<img alt="" src="/api/venue/logo?v=${Number(info.version)}">`;
        el.dataset.version=info.version;
      }
    }else el.innerHTML=el.dataset.original;
  });
}

export function fullscreen(){
  const button=$('#fullscreen');
  if(!button||!document.fullscreenEnabled)return;
  button.hidden=false;
  const sync=()=>{button.title=button.ariaLabel=document.fullscreenElement?'Излези од цел екран':'Цел екран';button.textContent=document.fullscreenElement?'⊟':'⛶';};
  sync();
  document.addEventListener('fullscreenchange',sync);
  button.onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
    catch{toast('Прелистувачот не дозволува цел екран.');}
  };
}

export function venue(){
  return page('Поставки на ресторанот',()=>api('/api/venue'),d=>
    panel('Распоред на маси','<button class="primary" id="edit-venue">Уреди распоред</button>')+
    panel('Име и лого',form('image',input('name','Име','text',d.brand.name)+input('image','Лого до 1 MB','file','','accept="image/png,image/jpeg,image/webp,image/gif"')+'<label><input name="reset" type="checkbox"> Врати стандардно лого</label>')),
    host=>{
      host.querySelector('#edit-venue').onclick=openFloor;
    tasks(host,async(action,v)=>{
      if(action==='image'){
        const file=v.image;
        if(file.size>1048576)throw Error('Избери лого до 1 MB.');
        v.image=file.size?await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result);
          reader.onerror=()=>reject(Error('Логото не се чита.'));
          reader.readAsDataURL(file);
        }):'';
      }
      await post('/api/venue/'+action,v);
      toast('Зачувано');
      if(host.isConnected)venue();
    });
  });
}
