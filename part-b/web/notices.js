const noticeTypes=['Road closure','Pedestrian access','Construction update','Community notice'];
const impacts=['Low','Moderate','High'];
const todayMY=()=>state.now.slice(0,10);
function noticePhase(n,date=todayMY()) {
  return n.state==='Draft'?'Draft':n.start>date?'Upcoming':n.end<date?'Archived':'Active';
}
function areaNotices(zone) {
  return state.notices.filter(n=>n.zone===zone&&n.state==='Published');
}
function noticeEditor(id) {
  const n=state.notices.find(x=>x.id===id)||{};
  if(id&&!n.id)return missing();
  main.innerHTML=title('ORGANIZER',id?'Edit notice':'Create a notice','Set the dates in Malaysia time. Published notices appear on the public map and in Work notices.')+
    panel('notice',input('title','Notice title',n.title,'minlength="3" maxlength="120"')+
      selectField('zone','Neighbourhood',areaChoices,n.zone)+
      selectField('type','Type',noticeTypes,n.type)+selectField('severity','Impact',impacts,n.severity)+
      input('start','Start date',n.start||todayMY(),'type="date"')+input('end','End date',n.end||todayMY(),'type="date"')+
      input('hours','Hours (MYT)',n.hours||'All day','maxlength="80"')+
      selectField('state','Visibility',['Draft','Published'],n.state)+
      longText('summary','Short summary',n.summary,320)+longText('details','Work details',n.details,1600)+
      longText('diversion','Road diversion',n.diversion,600)+longText('pedestrian','Pedestrian access',n.pedestrian,600)+
      longText('access','Business access',n.access,600)+submit('Save notice'))+
    button('updates','Back to work notices',true);
  bindForm('notice',fields=>save('notice',{...fields,id,version:n.version},r=>'updates/'+r.id,'Notice saved.'));
}
function updates(id) {
  const n=state.notices.find(n=>n.id===id);
  if(n) {
    main.innerHTML=title(n.type,n.title,zoneName(n.zone)+' · '+format(n.start,false)+' – '+format(n.end,false)+' · '+n.hours)+
      `<article class="card">${badge(noticePhase(n))} ${badge(n.severity+' impact',n.severity==='High'?'closure':'')}
      <p class="preserve-lines">${esc(n.details)}</p>${[['Road diversion',n.diversion],['Pedestrian access',n.pedestrian],['Business access',n.access]].map(([h,p])=>`<h3>${h}</h3><p class="preserve-lines">${esc(p)}</p>`).join('')}
      <p class="meta">Updated ${format(n.updated)} MYT · Sample notice</p>
      <div class="actions">${isAdmin()?button('notice/'+n.id,'Edit notice'):''}${button('map/'+n.zone,'View map',true)}${button('feedback/'+n.zone,'Report an issue',true)}${button('updates','All notices',true)}</div></article>`;
    return;
  }
  if(id&&!D.zones.some(z=>z.id===id))return missing();
  const phases=['Upcoming','Active','Archived'];
  if(isAdmin())phases.push('Draft');
  main.innerHTML=title('NEIGHBOURHOODS','Construction updates','Explore sample access arrangements by date. These notices are fictional.')+
    (isAdmin()?'<div class="actions notice-create">'+button('notice','Create notice')+'</div>':'')+
    `<div class="filters finder notice-filters"><input type="search" id="query" placeholder="Search notices" aria-label="Search notices">
    <select id="notice-zone" aria-label="Area">${chooseOptions([['','All areas'],...areaChoices],id)}</select>
    <select id="category" aria-label="Type">${chooseOptions([['','All types'],...noticeTypes])}</select>
    <label>Assess on (MYT)<input type="date" id="date" value="${todayMY()}"></label>
    <select aria-label="Status" id="phase">${chooseOptions([['','All statuses'],...phases])}</select>
    <select aria-label="Sort" id="sort">${chooseOptions(['Newest','Earliest start','Highest impact'])}</select>
    <button class="secondary" id="clear">Reset</button></div>
    <p id="results" class="meta" role="status"></p><div class="stack" id="notices"></div>`;
  function draw() {
    const date=$('#date').value||todayMY(),phase=n=>noticePhase(n,date);
    const list=state.notices.filter(n=>(!$('#notice-zone').value||n.zone===$('#notice-zone').value)
      && (!$('#phase').value||phase(n)===$('#phase').value)&&(!$('#category').value||n.type===$('#category').value)
      && [n.title,zoneName(n.zone),n.summary,n.details].join(' ').toLowerCase().includes($('#query').value.toLowerCase().trim()));
    if($('#sort').value==='Highest impact')list.sort((a,b)=>impacts.indexOf(b.severity)-impacts.indexOf(a.severity));
    if($('#sort').value==='Earliest start')list.sort((a,b)=>a.start.localeCompare(b.start));
    $('#results').textContent=list.length+(list.length===1?' notice':' notices')+' · Status on '+format(date,false);
    $('#notices').innerHTML=list.map(n=>`<a class="card" href="#updates/${n.id}">${badge(n.type)} ${badge(phase(n),phase(n)==='Draft'?'reserved':'')} ${badge(n.severity+' impact',n.severity==='High'?'closure':'')}<h2>${esc(n.title)}</h2><p>${zoneName(n.zone)} · ${format(n.start,false)} – ${format(n.end,false)} · ${esc(n.hours)}</p>${esc(n.summary)}</a>`).join('')||empty('No matching notices. Reset the filters to see all notices.');
  }
  $('.filters').oninput=draw;$('#clear').onclick=()=>{if(id)location.hash='updates';else updates();};draw();
}
