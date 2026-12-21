const links={
  dashboard:['Dashboard',overview,'home'],audit:['Activity log',audit,'track'],recover:['Recover access',recoverAccess,'team'],
  events:['Events',events,'calendar'],event:['Event details',eventDetails,'calendar'],
  passes:['My passes',passes,'pass'],home:['Project overview',home,'home'],
  updates:['Work notices',updates,'notice'],map:['Construction map',map,'map'],
  notice:['Notice editor',noticeEditor,'notice'],feedback:['Submit feedback',feedback,'write'],tracking:['Track feedback',tracking,'track'],
  committee:['Manage events',committee,'calendar'],edit:['Event editor',edit,'write'],
  tasks:['Committee tasks',tasks,'task'],checkin:['QR check-in',checkin,'qr'],
  analytics:['Analytics',analytics,'chart'],team:['Members',team,'team'],login:['Sign in',login,'team'],
  signup:['Create account',signup,'team'],account:['My account',account,'team']
};
const icons={
  calendar:'M3 5h18v16H3zM7 3v4M17 3v4M3 10h18M7 15h3M14 15h3',
  pass:'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM14 7v2M14 12v1M14 16v1',
  home:'M3 11l9-8 9 8M5 10v11h14V10M10 21v-7h4v7',
  notice:'M4 4h16v16H4zM8 9h8M8 13h8M8 17h4',
  map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
  write:'M4 16L17 3l4 4-13 13-5 1zM14 6l4 4',
  track:'M21 12a9 9 0 1 1-9-9M12 8v5l3 2M16 5l2 2 4-4',
  task:'M4 4h16v16H4zM8 12l3 3 6-6',
  qr:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4v4M14 20h2',
  chart:'M3 3v18h18M8 17v-6M13 17V5M18 17v-9',
  team:'M15 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 21a8 7 0 0 1 16 0M18 5q5 4 0 7'
};
function missing() {
  main.innerHTML=empty('This item is unavailable for your account.')+button('events','Browse meetings');
}
function shell(key) {
  const active=({event:'events',notice:'updates',edit:'committee'})[key]||key;
  function group(label,items) {
    return `<p class="nav-label">${label}</p>`+items.map(k=>{
      const [name,,icon]=links[k];
      return `<a href="#${k}" ${k===active?'class="active" aria-current="page"':''}><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[icon]}"/></svg><span>${name}</span></a>`;
    }).join('');
  }
  $('nav').innerHTML=group('MEETINGS',state.user?['events','passes','account']:['events','passes'])+
    (isAdmin()?group('ORGANIZER',['dashboard','committee','checkin','tasks','analytics','team','audit']):canReport()?group('REVIEWER',['analytics']):'')+
    group('COMMUNITY',['home','updates','map','feedback','tracking']);
  $('#place').textContent=links[key]?.[0]||'Page unavailable';
  document.title=$('#place').textContent+' | Mutiara Connect';
  $('#account').innerHTML=state.user?`<span class="account-label">${esc(state.user.name)} · ${state.user.role} · ${esc(state.user.code)}</span>
    <button id="logout" class="secondary">Sign out</button>`:signinLink(['login','signup'].includes(key)?returnRoute:location.hash.slice(1)||'events','Sign in');
  if($('#logout'))$('#logout').onclick=async()=>{
    try{
      await api('logout',{});
      draft=null;main.replaceChildren();
      if(location.hash==='#events')route();else location.hash='events';
    } catch(err){toast(err.message);}
  };
}
async function route() {
  const seq=++sequence;
  stopCamera();activeMap?.destroy();activeMap=null;
  clearTimeout(sessionTimer);
  const parts=(location.hash.slice(1)||'events').split('/');
  let [key,id]=parts;
  try {
    const fresh=await api('state');
    if(seq!==sequence)return;
    if(state.user?.code!==fresh.user?.code)draft=null;
    state=fresh;
    if(state.user) sessionTimer=setTimeout(()=>{draft=null;route();},30*60*1000+1000);
    if(['login','signup'].includes(key)&&state.user){location.hash='events';return;}
    if(['login','signup'].includes(key))returnRoute=parts.slice(1).join('/')||'events';
    if(['account','passes','feedback','tracking','committee','edit','notice','checkin','tasks','analytics','team','dashboard','audit'].includes(key)&&!state.user) {
      returnRoute=parts.join('/');key='login';
    }
    shell(key);
    if(!Object.hasOwn(links,key))missing();
    else if((['committee','edit','notice','tasks','checkin','team','dashboard','audit'].includes(key)&&!isAdmin())||(key==='analytics'&&!canReport())) {
      main.innerHTML=empty('Your role cannot open this page.')+button('events','Browse meetings');
    } else links[key][1](id);
    window.scrollTo(0,0);main.focus({preventScroll:true});
  }catch(err){
    if(seq!==sequence)return;
    main.innerHTML=empty('Unable to load this page. '+err.message)+'<button class="primary" id="retry">Try again</button>';
    $('#retry').onclick=route;
  }
}
$('.skip-link').onclick=ev=>{ev.preventDefault();main.focus();};
window.addEventListener('hashchange',route);
window.addEventListener('pagehide',stopCamera);
window.addEventListener('pageshow',ev=>{if(ev.persisted)route();});
route();
