const selectEvent=(id,view,list=state.events)=>{
  const e=list.find(x=>x.id===id)||list[0];
  if(!e){main.innerHTML+=empty('Publish a meeting first.');return;}
  main.insertAdjacentHTML('beforeend',`<label class="event-picker">Meeting<select id="picker">${chooseOptions(list.map(x=>[x.id,x.title]),e.id)}</select></label>`);
  $('#picker').onchange=ev=>location.hash=view+'/'+ev.target.value;
  return e;
};
function committee() {
  main.innerHTML=title('ORGANIZER','Manage events','Publish new meetings and keep the committee informed.')+
    `<div class="actions">${button('edit','Create event')}${button('team','Manage roles',true)}</div>
    <div class="stack spaced">${state.events.map(e=>`<article class="card">
    ${badge(e.state)} <span class="meta">${format(e.starts)} MYT</span><h2>${esc(e.title)}</h2>
    <p>${e.booked} registered &nbsp; · &nbsp; ${e.attended} checked in &nbsp; · &nbsp; ${e.done}/${e.taskCount} tasks complete</p>
    <div class="actions">${button('edit/'+e.id,'Edit',true)}${button('tasks/'+e.id,'Tasks',true)}
    ${e.state==='Draft'?'':button('checkin/'+e.id,'Check-in')}</div></article>`).join('')}</div>`;
}
function edit(id) {
  const e=findEvent(id)||{};
  if(id&&!e.id) return missing();
  main.innerHTML=title('ORGANIZER',id?'Edit meeting':'Create a meeting','Drafts are private. Open registration to publish a meeting.')+
    panel('edit',input('title','Meeting title',e.title,'minlength="3" maxlength="90"')+
    selectField('kind','Format',types,e.kind)+selectField('zone','Neighbourhood',areaChoices,e.zone)+
    input('venue','Venue',e.venue,'maxlength="120"')+input('starts','Starts in Malaysia time',e.starts,'type="datetime-local"')+
    input('capacity','Seats',e.capacity??50,'type="number" min="1" max="5000"')+
    longText('description','Description',e.description,1200,10)+selectField('state','Registration',['Draft','Open','Closed'],e.state)+
    selectField('rehearsal','Check-in window',[['no','30 min before to 2 hours after'],['yes','Rehearsal · any time']],e.rehearsal?'yes':'no')+submit('Save meeting'))+button('committee','Back to meetings',true);
  bindForm('edit',b=>save('event',{...b,rehearsal:b.rehearsal==='yes',capacity:+b.capacity,id,version:e.version},'committee','Meeting saved.'));
}
function tasks(id) {
  main.innerHTML=title('COMMITTEE','Tasks & logistics','Assign owners and check deadlines for the selected meeting.');
  const e=selectEvent(id,'tasks');if(!e)return;
  const list=state.tasks.filter(task=>task.event===e.id),statuses=['To do','In progress','Done'];
  main.insertAdjacentHTML('beforeend',`<div class="board">${statuses.map(status=>{
    const group=list.filter(t=>t.status===status);
    return `<section><h3>${status} (${group.length})</h3>${group.map(t=>`<article class="card">
    <b>${esc(t.title)}</b><p>${esc(t.assignee)}</p><p class="${t.due<state.now.slice(0,10)&&status!=='Done'?'overdue':''}">Due ${format(t.due,false)}</p>
    <label>Move task<select data-task="${t.id}">${chooseOptions(statuses,status)}</select></label></article>`).join('')}</section>`;
  }).join('')}</div>`+panel('task','<h2 class="full">Add a task</h2>'+input('title','Task','','minlength="3" maxlength="120"')+
    input('assignee','Committee member or team','','maxlength="80"')+input('due','Due date',e.starts.slice(0,10),'type="date"')+submit('Add task')));
  bindForm('task',data=>save('task',{...data,event:e.id},'tasks/'+e.id,'Task created.'));
  document.querySelectorAll('[data-task]').forEach(s=>s.onchange=()=>{
    const t=list.find(x=>x.id===s.dataset.task);
    save('task-status',{event:e.id,id:t.id,status:s.value,previous:t.status},'tasks/'+e.id,'Task moved.').catch(err=>{s.value=t.status;toast(err.message);});
  });
}
function checkin(id) {
  main.innerHTML=title('ATTENDANCE','Check in a participant','Scan a QR pass or enter its code. Each pass can be used once for its meeting.');
  const e=selectEvent(id,'checkin',state.events.filter(e=>e.state!=='Draft'));if(!e)return;
  main.insertAdjacentHTML('beforeend',`<div class="two"><section class="card">
    <h2>Read a pass</h2><p>${e.rehearsal?'Rehearsal · check in at any time':'Check in from 30 minutes before to 2 hours after the start'} · ${format(e.starts)} MYT</p><div class="actions"><button class="secondary" id="camera">Start camera</button></div>
    <video playsinline muted hidden id="video"></video><label>Upload a QR image<input type="file" id="upload" accept="image/png,image/jpeg,image/webp"></label>
    <p id="scan-info" class="meta" role="status">Images are decoded on this device.</p>
    <form id="checkin">${input('pass','Pass code','','maxlength="27" minlength="27" autocomplete="off"') }${submit('Verify pass')}</form><div id="confirmation" aria-live="polite"></div></section>
    <section class="card"><h2>${e.attended} of ${e.booked} checked in</h2>
    <progress value="${e.attended}" max="${e.booked||1}"></progress>
    ${state.roster.filter(r=>r.event===e.id).map(r=>`<div class="roster"><b>${esc(r.name)}</b><p>${r.attended?format(r.attended)+' MYT':'Expected'}</p></div>`).join('')||'<p>No registrations yet.</p>'}</section></div>`);
  const card=$('#confirmation'),form=$('#checkin'),picker=$('#picker');
  let revision=0;
  function clear() {revision++;card.replaceChildren();form.querySelector('.form-error').textContent='';}
  setupScanner(clear);
  const change=picker.onchange;
  picker.onchange=ev=>{stopCamera();form.reset();clear();change(ev);};
  bindForm('checkin',async({pass})=>{
    clear();
    const version=revision,gen=scanGeneration;
    const valid=()=>version===revision&&card.isConnected&&picker.value===e.id&&form.elements.pass.value===pass&&gen===scanGeneration;
    let ticket;
    try {ticket=await api('checkin',{pass,event:e.id,preview:true});}
    catch(err){if(valid())throw err;return;}
    if(!valid())return;
    card.innerHTML=`<div class="callout"><h3>${esc(ticket.name)}</h3><p>${esc(ticket.title)}<br>${format(e.starts)} MYT</p>
      <button type="button" class="primary">Confirm check-in</button></div>`;
    card.querySelector('button').onclick=async()=>{
      if(!valid()){clear();return;}
      clear();form.reset();
      try{await save('checkin',{event:e.id,pass,proof:ticket.proof,at:ticket.at},'checkin/'+e.id,r=>r.name+' checked in.');}
      catch(err){toast(err.message);}
    };
  });
}
function analytics() {
  const events=state.events.filter(e=>e.state!=='Draft');
  const total=key=>events.reduce((sum,e)=>sum+e[key],0);
  const count=total('booked'),arrived=total('attended');
  main.innerHTML=title('REPORTING','Attendance & readiness','Published meetings, including closed registration. Exports contain aggregate figures only.')+
    `<div class="grid">${[[count,'Registrations'],[arrived,'Checked in'],[rate(arrived,count),'Attendance rate']].map(([n,l])=>
      `<div class="card stat"><div><strong>${n}</strong><small>${l}</small></div></div>`).join('')}</div>
    ${comparison(events)}<div class="actions"><button class="primary" id="csv">Export CSV</button><button class="secondary" id="pdf">Export PDF</button></div>
    <div class="stack spaced">${events.map(e=>`<article class="card"><h2>${esc(e.title)}</h2>
    <p>${e.attended} checked in from ${e.booked} registrations &nbsp; · &nbsp; ${rate(e.attended,e.booked)}</p>
    <progress value="${e.attended}" max="${e.booked||1}"></progress>
    <p>${e.done}/${e.taskCount} tasks done &nbsp; · &nbsp; ${e.score?e.score+'/5 readiness':'Awaiting assessment'}</p>
    ${isAdmin()?button('tasks/'+e.id,'View tasks',true):button('event/'+e.id,'Review event',true)}
    ${state.reviews.filter(r=>r.event===e.id).map(r=>`<div class="message"><b>${esc(r.name||'Your review')} · ${r.rating}/5</b><p>${esc(r.note)}</p></div>`).join('')}</article>`).join('')}</div>`;
  for(const type of ['csv','pdf']) $('#'+type).onclick=async()=>{
    try {const data=await api('analytics');exportReport(data.events.filter(e=>e.state!=='Draft'),type);}
    catch(err){toast(err.message);}
  };
}

function comparison(events) {
  function chart(title,measure,total) {
    return `<section class="card"><h2>${title}</h2>${events.map(e=>`<div class="bar">
      <div><b>${esc(e.title)}</b><span>${e[measure]} / ${e[total]}</span></div>
      <progress value="${e[measure]}" max="${e[total]||1}" aria-label="${esc(e.title+' '+title)}"></progress></div>`).join('')||'<p>No published meetings.</p>'}</section>`;
  }
  return `<div class="two comparison">${chart('Seats booked','booked','capacity')}${chart('Checked in','attended','booked')}</div>`;
}
const logLabels={login:'Signed in',logout:'Signed out',signup:'Created account',role:'Changed member role',pause:'Paused access',restore:'Restored access',revoke:'Signed out all devices',password:'Changed password',reset:'Reset password','recovery-code':'Issued recovery code','verify-email':'Email verification',register:'Reserved seat',cancel:'Cancelled seat',checkin:'Checked in attendee',review:'Saved assessment',task:'Created task','task-status':'Moved task',concern:'Submitted feedback',respond:'Updated case',follow:'Added follow-up',notice:'Saved work notice',event:'Saved meeting'};
function historyList(items) {
  return items.map(x=>`<article class="roster"><div><b>${esc(logLabels[x.action]||x.action)}</b>
    <p class="meta">${esc(x.name)} · ${esc(x.code)}${x.subject?' · '+esc(findEvent(x.subject)?.title||x.subject):''}</p></div>
    <time class="meta">${format(x.at)} MYT</time></article>`).join('')||'<p>No matching activity.</p>';
}
function audit() {
  main.innerHTML=title('ORGANIZER','Activity log','The latest 100 successful actions. Times are shown in Malaysia time.')+
    `<div class="filters"><input id="logQuery" type="search" aria-label="Search activity" placeholder="Name, member code or reference">
    <select id="logAction" aria-label="Filter by action">${chooseOptions([['','All actions'],...Object.entries(logLabels)])}</select></div>
    <section class="card" aria-live="polite" id="entries"></section>`;
  function draw() {
    const action=$('#logAction').value,q=$('#logQuery').value.trim().toLowerCase();
    $('#entries').innerHTML=historyList(state.audit.filter(x=>(!action||x.action===action)&&
      [x.name,x.code,x.subject,findEvent(x.subject)?.title].join(' ').toLowerCase().includes(q)));
  }
  $('#logAction').onchange=$('#logQuery').oninput=draw;draw();
}
function overview() {
  const events=state.events.filter(e=>e.state!=='Draft');
  const upcoming=events.filter(e=>e.state==='Open'&&e.starts>state.now);
  const due=state.tasks.filter(t=>t.status!=='Done'&&t.due<state.now.slice(0,10));
  const open=state.concerns.filter(c=>c.status<3);
  const counts=[[upcoming.length,'Upcoming meetings','committee'],[open.length,'Open cases','tracking'],[due.length,'Overdue tasks','tasks'+(due.length?'/'+due[0].event:'')]];
  main.innerHTML=title('ORGANIZER','Dashboard','Community meetings and outstanding work as of '+format(state.now)+' MYT.')+
    `<div class="grid">${counts.map(([n,l,h])=>`<a href="#${h}" class="card stat"><div><strong>${n}</strong><small>${l} ↗</small></div></a>`).join('')}</div>
    <div class="actions">${button('edit','Create meeting')}${button('team','Manage members',true)}${button('audit','Activity log',true)}</div>
    <div class="two spaced"><section class="card"><h2>Next meetings</h2>${upcoming.slice(0,4).map(e=>`<p><a class="text-link" href="#checkin/${e.id}">${esc(e.title)}</a><br>${format(e.starts)} MYT · ${e.booked} booked</p>`).join('')||'<p>No upcoming meetings.</p>'}</section>
    <section class="card"><h2>Overdue tasks</h2>${due.slice(0,4).map(t=>`<p><a class="text-link" href="#tasks/${t.event}">${esc(t.title)}</a><br>${esc(t.assignee)} · ${format(t.due,false)}</p>`).join('')||'<p>All deadlines are up to date.</p>'}</section></div>
    ${comparison(events)}<section class="card"><h2>Recent activity</h2>${historyList(state.audit.slice(0,5))}${button('audit','View all activity',true)}</section>`;
}
function team() {
  main.innerHTML=title('ACCESS CONTROL','Manage members','Role changes and pauses sign the member out on all devices. Pausing preserves existing records.')+
    `<div class="filters finder"><input id="memberQuery" type="search" placeholder="Name or member code" aria-label="Find member">
    <select id="roleFilter" aria-label="Role">${chooseOptions([['','All roles'],'Participant','Reviewer','Organizer'])}</select>
    <select id="accessFilter" aria-label="Access">${chooseOptions([['','All accounts'],['0','Active'],['1','Paused']])}</select>
    <button class="secondary" id="reset">Reset</button></div><div class="stack" aria-live="polite" id="members"></div>`;
  const controls=['#memberQuery','#roleFilter','#accessFilter'].map($);
  function draw() {
    const [q,role,access]=controls.map(c=>c.value.trim());
    const members=state.members.filter(m=>(!role||role===m.role)&&(!access||access===String(m.paused))&&(m.name+' '+m.id.slice(-10)).toLowerCase().includes(q.toLowerCase()));
    $('#members').innerHTML=members.map((m,i)=>`<article class="card">
      <div class="row"><b>${esc(m.name)}</b>${badge(m.role)}${badge(m.paused?'Paused':'Active',m.paused?'closure':'reserved')}</div>
      <p class="meta">Member ${esc(m.id.slice(-10))} · Joined ${format(m.joined,false)} · ${m.verified?'Email verified':'Email unverified'}</p>
      ${m.role==='Organizer'?'':`<div class="actions" data-index="${i}">
      <button class="secondary" data-op="role">Make ${m.role==='Reviewer'?'participant':'reviewer'}</button>
      <button class="secondary" data-op="${m.paused?'restore':'pause'}">${m.paused?'Restore':'Pause'} access</button>
      <button class="secondary" data-op="revoke">Sign out all devices</button></div>`}</article>`).join('')||empty('No matching members.');
    document.querySelectorAll('[data-op]').forEach(btn=>btn.onclick=()=>{
      const m=members[+btn.parentElement.dataset.index],op=btn.dataset.op;
      if(!confirm(btn.textContent+' for '+m.name+' ('+m.id.slice(-10)+')?'))return;
      const data=op==='role'?{role:m.role==='Reviewer'?'Participant':'Reviewer'}:{operation:op};
      save('role',{id:m.id,...data},'team','Member access updated.').catch(err=>toast(err.message));
    });
  }
  controls.forEach(c=>c.oninput=draw);$('#reset').onclick=()=>{controls.forEach(c=>c.value='');draw();};draw();
}
