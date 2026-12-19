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
    submit('Save meeting'))+button('committee','Back to meetings',true);
  bindForm('edit',b=>save('event',{...b,capacity:+b.capacity,id,version:e.version},'committee','Meeting saved.'));
}
function team() {
  main.innerHTML=title('ACCESS CONTROL','Member roles','Reviewers can assess meetings and export aggregate data. Changing a role signs the member out.')+
    '<div class="stack">'+(state.members.map((m,i)=>`<article class="card row">
    <div><b>${esc(m.name)}</b><p class="meta">${state.local?'Demo profile':'Member '+esc(m.id.slice(-10))}</p></div>${badge(m.role)}
    ${m.role==='Organizer'?'':`<button class="secondary" data-role="${i}">Make ${m.role==='Reviewer'?'participant':'reviewer'}</button>`}</article>`).join('')||
    empty('Ask a participant to sign in before assigning reviewer access.'))+'</div>';
  document.querySelectorAll('[data-role]').forEach(btn=>btn.onclick=()=>{
    const m=state.members[+btn.dataset.role], role=m.role==='Reviewer'?'Participant':'Reviewer';
    if(confirm('Change '+m.name+' to '+role+'?'))save('role',{id:m.id,role},'team','Role updated.').catch(e=>toast(e.message));
  });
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
    <h2>Read a pass</h2><div class="actions"><button class="secondary" id="camera">Start camera</button></div>
    <video playsinline muted hidden id="video"></video><label>Upload a QR image<input type="file" id="upload" accept="image/png,image/jpeg,image/webp"></label>
    <p id="scan-info" class="meta" role="status">Images are decoded on this device.</p>
    <form id="checkin">${input('pass','Pass code','','maxlength="27" minlength="27" autocomplete="off"') }${submit('Check in')}</form></section>
    <section class="card"><h2>${e.attended} of ${e.booked} checked in</h2>
    <progress value="${e.attended}" max="${e.booked||1}"></progress>
    ${state.roster.filter(r=>r.event===e.id).map(r=>`<div class="roster"><b>${esc(r.name)}</b><p>${r.attended?format(r.attended)+' MYT':'Expected'}</p></div>`).join('')||'<p>No registrations yet.</p>'}</section></div>`);
  setupScanner();
  bindForm('checkin',data=>save('checkin',{...data,event:e.id},'checkin/'+e.id,r=>r.name+' checked in.'));
}
function analytics() {
  const events=state.events.filter(e=>e.state!=='Draft');
  const total=key=>events.reduce((sum,e)=>sum+e[key],0);
  const count=total('booked'),arrived=total('attended');
  main.innerHTML=title('REPORTING','Attendance & readiness','Published meetings, including closed registration. Exports contain aggregate figures only.')+
    `<div class="grid">${[[count,'Registrations'],[arrived,'Checked in'],[rate(arrived,count),'Attendance rate']].map(([n,l])=>
      `<div class="card stat"><div><strong>${n}</strong><small>${l}</small></div></div>`).join('')}</div>
    <div class="actions"><button class="primary" id="csv">Export CSV</button><button class="secondary" id="pdf">Export PDF</button></div>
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
