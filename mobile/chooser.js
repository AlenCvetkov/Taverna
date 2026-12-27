export async function authScreen() {
  const auth = $('#auth');
  location.hash = '';
  $('#app').classList.add('hidden');
  auth.classList.remove('hidden');
  auth.innerHTML = `${loginScene()}
    <main class="auth-form-wrap"><div class="auth-card demo-card">
      <small> TAVERNA &nbsp; / &nbsp; DEMO</small>
      <h1 lang="en">Pick a role</h1><h1 lang="mk" translate="no">Избери улога</h1>
      <p lang="en">Try a sample order. Switch roles from the ⋮ menu to see the same tables.</p>
      <p lang="mk" translate="no">Внеси пробна нарачка. Смени улога преку ⋮ за да ги видиш истите маси.</p>
      ${['waiter','manager','director'].map((role,i)=>`<button class="${i?'secondary':'primary'}" data-role="${role}">${roles[role]} <span>→</span></button>`).join('')}
      <p lang="en">Mobile preview · Sample data resets on reload. Use the Windows demo for all features.</p>
      <p lang="mk" translate="no">Мобилен преглед · Пробните податоци се бришат при освежување. Целосната верзија е во Windows демото.</p>
    </div></main>`;
  auth.querySelectorAll('.auth-scene').forEach(bindLoginScene);
  auth.querySelectorAll('[data-role]').forEach((button,i)=>{
    button.onclick=async()=>{
      auth.inert=true;
      const role=button.dataset.role;
      try {
        await enter({id:i+1,role,name:['Alex','Mia','Sam'][i],email:'DEMO'},{animate:true});
      } finally { auth.inert=false; }
    };
  });
}
