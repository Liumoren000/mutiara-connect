'use strict';
const D=window.MutiaraData;
const $=selector=>document.querySelector(selector);
const main=$('main');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const zoneName=id=>D.zones.find(z=>z.id===id)?.area||'Penang';
const areaChoices=D.zones.map(z=>[z.id,z.area]);
const types=['Town hall','Workshop','Site briefing'];
const format=(raw,withTime=true)=>new Date(typeof raw==='number'?raw:raw+(raw.length===10?'T12:00':'')+':00+08:00')
  .toLocaleString('en-GB',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'short',year:'numeric',
    ...(withTime?{hour:'2-digit',minute:'2-digit'}:{})});
const title=(label,heading,description)=>`<p class="eyebrow">${esc(label)}</p><h1>${esc(heading)}</h1><p class="sub">${esc(description)}</p>`;
const badge=(label,kind='')=>`<span class="badge ${kind}">${esc(label)}</span>`;
const button=(href,label,secondary=false)=>`<a class="button ${secondary?'secondary':''}" href="#${esc(href)}">${esc(label)}</a>`;
const empty=message=>`<div class="card empty">${esc(message)}</div>`;
const chooseOptions=(items,selected)=>items.map(item=>{
  const [value,label]=Array.isArray(item)?item:[item,item];
  return `<option value="${esc(value)}" ${String(value)===String(selected)?'selected':''}>${esc(label)}</option>`;
}).join('');
const selectField=(name,label,items,selected)=>`<label>${esc(label)}<select name="${name}" required>${chooseOptions(items,selected)}</select></label>`;
const input=(name,label,value='',attrs='')=>`<label>${esc(label)}<input required name="${name}" value="${esc(value)}" ${attrs}></label>`;
const longText=(name,label,value='',max=1200,min=5)=>`<label class="full">${esc(label)}<textarea required name="${name}" minlength="${min}" maxlength="${max}">${esc(value)}</textarea></label>`;
const submit=label=>`<div class="full"><p class="form-error" role="alert"></p><button class="primary">${esc(label)}</button></div>`;
const panel=(id,contents,extra='')=>`<form class="card form-grid ${extra}" id="${id}">${contents}</form>`;
const findEvent=id=>state.events.find(e=>e.id===id);
const passFor=id=>state.passes?.find(p=>p.event===id);
const isAdmin=()=>state.user?.role==='Organizer';
const canReport=()=>isAdmin()||state.user?.role==='Reviewer';
let state={}, filter={q:'',kind:'',zone:''}, returnRoute='', sequence=0, sessionTimer;
function toast(message) {
  const box=$('#toast');
  box.textContent=message; box.hidden=false;
  clearTimeout(toast.timeout);
  toast.timeout=setTimeout(()=>box.hidden=true,4800);
}
async function api(path,body) {
  const opts=body?{method:'POST',headers:{'Content-Type':'application/json','X-Mutiara':'portal',
    'X-CSRF-Token':state.user?.csrf||''},body:JSON.stringify(body)}:{};
  const res=await fetch('/api/'+path,opts);
  let data;
  try {data=await res.json();} catch {throw Error('The server is unavailable. Please retry.');}
  if(!res.ok) {
    if(res.status===401 && state.user){state={...state,user:null,passes:[],concerns:[]}; location.hash='login';}
    throw Error(data.error);
  }
  return data;
}
function bindForm(id,handler) {
  const form=$('#'+id);
  form.onsubmit=async ev=>{
    ev.preventDefault();
    const error=form.querySelector('.form-error'), btn=form.querySelector('button.primary');
    if(btn.disabled) return;
    error.textContent=''; btn.disabled=true;
    try {await handler(Object.fromEntries(new FormData(form)),form);}
    catch(err){error.textContent=err.message; error.focus();}
    finally {btn.disabled=false;}
  };
}
async function save(action,body,redirect,message) {
  const result=await api(action,body);
  const target=typeof redirect==='function'?redirect(result):redirect;
  if (!target || location.hash==='#'+target) await route();
  else location.hash=target;
  if(message) toast(typeof message==='function'?message(result):message);
}
function signinLink(target,label='Sign in to register') {
  return button('login/'+target,label);
}
function login() {
  main.innerHTML=title('MEMBER ACCESS','Sign in','Registration, passes and personal feedback are tied to your account.')+
    (state.local?`<div class="card"><h2>Local demonstration profiles</h2><p>These sample identities are available on this computer only.</p><div class="actions">
    ${['Participant','Organizer','Reviewer','Guest'].map(p=>`<button class="primary" data-login="${p}">${p==='Guest'?'Second participant':p}</button>`).join('')}</div></div>`:
    `<div class="card"><h2>Community account</h2><p>Use ChatGPT to verify your identity. New accounts start as participants. The organizer assigns reviewer access.</p>
    <a class="button" target="_top" href="/signin-with-chatgpt?return_to=${encodeURIComponent('/?signed=1#'+returnRoute)}">Sign in with ChatGPT</a></div>`);
  document.querySelectorAll('[data-login]').forEach(b=>b.onclick=()=>save('login',{profile:b.dataset.login},returnRoute||'events','Signed in').catch(e=>toast(e.message)));
}
const dateTile=raw=>`<span class="date-tile"><strong>${Number(raw.slice(8,10))}</strong>${format(raw,false).split(' ')[1]}</span>`;
function availability(e) {
  if(e.state==='Draft') return 'Draft';
  if(e.starts<=state.now || e.state==='Closed') return 'Closed';
  return e.booked>=e.capacity?'Full':(e.capacity-e.booked)+' seats left';
}
function eventCard(e) {
  const pass=passFor(e.id);
  const label=pass?(pass.attended?'Checked in':'Registered'):availability(e);
  return `<a href="#event/${e.id}" class="card event-card">
    ${dateTile(e.starts)}<div><div class="kicker">${esc(e.kind)} <span>·</span> ${zoneName(e.zone)}</div>
    <h2>${esc(e.title)}</h2><p>${e.starts.slice(-5)} MYT &nbsp; · &nbsp; ${esc(e.venue)}</p></div>
    ${badge(label,pass?'reserved':/Closed|Full/.test(label)?'closure':'')}</a>`;
}
function events(zone) {
  if(zone && D.zones.some(z=>z.id===zone)) filter.zone=zone;
  const all=state.events.filter(e=>e.state!=='Draft');
  const upcoming=all.filter(e=>e.starts>state.now && e.state==='Open');
  main.innerHTML=`<section class="event-banner">
    <div><p class="eyebrow">PENANG LRT &nbsp; / &nbsp; MUTIARA LINE</p>
    <h1>Community events</h1><p>Meet the project team, review access plans and help shape the streets around your neighbourhood.</p>
    <div class="banner-links">${button('map','Explore the map',true)}<a href="#home">About the project</a></div></div>
    <div class="rail">${train}</div></section>
    <div class="section-head"><h2>Find a meeting</h2><span class="meta">${upcoming.length} upcoming &nbsp; · &nbsp; All times MYT</span></div>
    <div class="filters finder"><input type="search" id="search" placeholder="Search events or venues" aria-label="Search events" value="${esc(filter.q)}">
    <select aria-label="Neighbourhood" id="area">${chooseOptions([['','All areas'],...areaChoices],filter.zone)}</select>
    <select aria-label="Event type" id="kind">${chooseOptions([['','All formats'],...types],filter.kind)}</select>
    <button id="reset" class="secondary">Reset</button></div>
    <div class="stack" id="matches" aria-live="polite"></div>
    <p class="meta">Community simulation with fictional meetings. For official notices, visit <a class="text-link" href="https://laluanmutiara.mymrt.com.my/lrt-mutiara-line/" rel="noreferrer" target="_blank">MRT Corp</a>.</p>`;
  function draw() {
    const matches=all.filter(e=>(!filter.zone||e.zone===filter.zone)&&(!filter.kind||e.kind===filter.kind)
      && [e.title,e.venue,zoneName(e.zone),e.description].join(' ').toLowerCase().includes(filter.q.toLowerCase().trim()));
    $('#matches').innerHTML=matches.map(eventCard).join('')||empty('No matching meetings. Reset the filters to see every event.');
  }
  $('#search').oninput=e=>{filter.q=e.target.value;draw();};
  $('#area').onchange=e=>{filter.zone=e.target.value;draw();};
  $('#kind').onchange=e=>{filter.kind=e.target.value;draw();};
  $('#reset').onclick=()=>{filter={q:'',zone:'',kind:''};if(zone)location.hash='events';else events();};
  draw();
}
function eventDetails(id) {
  const e=findEvent(id);
  if(!e || e.state==='Draft') return missing();
  const pass=passFor(id), open=e.state==='Open' && e.starts>state.now && e.booked<e.capacity;
  const review=state.reviews?.find(x=>x.event===id);
  main.innerHTML=`<a class="text-link" href="#events">All community events</a>`+
    title(e.kind+' / '+zoneName(e.zone),e.title,format(e.starts)+' MYT')+
    `<div class="two"><section class="card"><h2>What to expect</h2><p class="preserve-lines">${esc(e.description)}</p>
      <h3>Meeting point</h3><p>${esc(e.venue)}</p><a class="text-link" href="#map/${e.zone}">View neighbourhood map</a>
      <h3>Before you travel</h3><a class="text-link" href="#updates/${e.zone}">Check nearby work notices</a></section>
      <section class="callout"><h2>${pass?'Your seat is reserved':availability(e)}</h2>
      <p>${e.booked} of ${e.capacity} seats reserved</p><progress value="${e.booked}" max="${e.capacity}"></progress>
      ${pass?button('passes/'+id,'View e-pass'):open?(state.user?`<form id="register"><p>Reserve one place as ${esc(state.user.name)}. A QR pass will be issued immediately.</p>${submit('Register for this event')}</form>`:signinLink('event/'+id)):'<p>Registration is unavailable for this meeting.</p>'}</section></div>`;
  if($('#register')) bindForm('register',()=>save('register',{event:id},'passes/'+id,'Your QR pass is ready.'));
  if(state.user?.role==='Reviewer') {
    main.insertAdjacentHTML('beforeend',panel('review',`<h2 class="full">Reviewer assessment</h2>`+
      selectField('rating','Readiness score',[[5,'5 · Ready'],[4,'4 · Minor changes'],[3,'3 · Needs work'],[2,'2 · Major gaps'],[1,'1 · Blocked']],review?.rating)+
      longText('note','Recommendation for the committee',review?.note,800)+submit(review?'Update assessment':'Send assessment'),'spaced'));
    bindForm('review',data=>save('review',{...data,rating:+data.rating,event:id},'analytics','Assessment saved.'));
  }
}
