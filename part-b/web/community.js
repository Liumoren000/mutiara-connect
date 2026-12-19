function home() {
  main.innerHTML=title('PENANG LRT','The Mutiara Line','A community guide to local access, meetings and construction feedback.')+
    `<section class="event-banner"><div><h2>Plan around construction</h2><p>The Mutiara Line connects destinations on Penang Island and the mainland. Join local conversations about construction access and disruption.</p>
    ${button('events','Browse events',true)}</div><div class="rail">${train}</div></section>
    <div class="grid spaced">${[['updates','Residents & commuters','Check lane closures and pedestrian access.'],['map','Local businesses','Find affected neighbourhoods and shop access information.'],['feedback','Community feedback','Report a concern and track the response.']].map(([link,name,desc])=>
    `<a class="card" href="#${link}"><h2>${name}</h2><p>${desc}</p></a>`).join('')}</div>
    <section class="card spaced"><h2>Project information</h2><p>For official information visit <a class="text-link" href="https://laluanmutiara.mymrt.com.my/lrt-mutiara-line/" target="_blank" rel="noreferrer">MRT Corp</a>. This academic simulation uses illustrative works and events. Its accounts and feedback are separate from any public authority.</p>
    <a class="text-link" href="#updates">Explore construction updates</a></section>`;
}
let draft;
function feedback(zone) {
  const data=draft||{};
  main.innerHTML=title('COMMUNITY LIAISON','Submit feedback','Use fictional details. The committee can read this concern and reply in your account.')+
    panel('feedback',selectField('category','Concern',D.categories,data.category)+
    selectField('zone','Neighbourhood',areaChoices,zone||data.zone)+
    longText('description','What happened? Include the road or landmark and time.',data.description,2000,15)+
    `<label class="check full"><input type="checkbox" name="consent" required> I understand this simulation stores feedback on the server and does not notify an authority.</label>`+
    submit('Review feedback'));
  bindForm('feedback',b=>{
    draft={...b,consent:b.consent==='on'};
    main.innerHTML=title('CHECK DETAILS','Review your feedback',zoneName(b.zone)+' · '+b.category)+
      panel('confirm',`<p class="preserve-lines full">${esc(b.description)}</p>`+submit('Submit concern')+
      '<div><button class="secondary" type="button" id="back">Edit details</button></div>');
    $('#back').onclick=()=>feedback();
    bindForm('confirm',()=>save('concern',draft,r=>{draft=null;return 'tracking/'+r.id;},'Concern submitted. Keep your reference.'));
  });
}
function tracking(id) {
  const list=state.concerns;
  const c=list.find(c=>c.id===id);
  main.innerHTML=title('COMMUNITY LIAISON',isAdmin()?'Feedback queue':'My feedback','Follow the response timeline by reference or neighbourhood.');
  if(id&&!c)return missing();
  if(c) {
    main.innerHTML+=`<article class="card"><h2>${c.id}</h2><p>${esc(c.category)} · ${zoneName(c.zone)}</p>
      <p class="preserve-lines">${esc(c.description)}</p><div class="timeline">${c.history.map(m=>`<div class="step done">
      <b>${m.stage===null?'Follow-up':D.stages[m.stage]}</b><p>${esc(m.note)}</p><small>${format(m.posted)} MYT</small></div>`).join('')}</div>
      <div class="actions">${button('tracking','All concerns',true)}<button id="receipt" class="secondary">Download receipt</button></div></article>`;
    $('#receipt').onclick=()=>download(new Blob([[c.id,c.category,zoneName(c.zone),c.description,
      ...c.history.map(m=>format(m.posted)+' MYT · '+(D.stages[m.stage]||'Follow-up')+' · '+m.note)].join('\n')],{type:'text/plain'}),c.id+'.txt');
    if(c.status<3) {
      main.insertAdjacentHTML('beforeend',panel('reply',longText('note',isAdmin()?'Response to resident':'Add a follow-up','',1000)+
        submit(isAdmin()?'Move to '+D.stages[c.status+1]:'Send follow-up'),'spaced'));
      bindForm('reply',b=>save(isAdmin()?'respond':'follow',{id,note:b.note,stage:c.status+1},'','Timeline updated.'));
    }
    return;
  }
  main.innerHTML+=`<div class="filters"><input type="search" aria-label="Search feedback" id="ref" placeholder="Reference, area or concern">
    <select id="status" aria-label="Status">${chooseOptions([['','All statuses'],...D.stages])}</select></div><div class="stack" id="cases"></div>`;
  function draw() {
    const q=$('#ref').value.trim().toLowerCase(),stage=$('#status').value;
    $('#cases').innerHTML=list.filter(c=>(!stage||D.stages[c.status]===stage)&&[c.id,c.description,zoneName(c.zone),c.category].join(' ').toLowerCase().includes(q))
      .map(c=>`<a class="card" href="#tracking/${c.id}">${badge(D.stages[c.status])}<h3>${esc(c.category)} · ${zoneName(c.zone)}</h3>${c.id}</a>`).join('')||empty('No matching feedback.');
  }
  $('.filters').oninput=draw;draw();
}
