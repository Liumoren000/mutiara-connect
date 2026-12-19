// Each database gets a stable sample schedule on first use.
const sampleNotices = [
    {id:'N001',type:'Road closure',severity:'High',title:'Overnight lane restriction on Jalan Sultan Azlan Shah',hours:'10:00 PM – 5:00 AM MYT',summary:'One lane is restricted overnight during a sample utility investigation. Allow extra travel time.',details:'The demonstration work area occupies one lane beside the utility survey zone. Site marshals manage traffic while equipment is moved. Normal lane access resumes outside the stated hours.',access:'Nearby shops remain accessible via the signed service road. Keep loading entrances clear.',pedestrian:'Use the temporary marked walkway. Do not enter the fenced investigation area.',diversion:'Follow the locally signed service-road diversion. This prototype does not provide a verified turn-by-turn route.',zone:'bayan'},
    {id:'N002',type:'Construction update',severity:'Moderate',title:'Daytime site preparation near Sungai Nibong',hours:'9:00 AM – 5:00 PM MYT',summary:'Sample site preparation may produce intermittent noise and dust during working hours.',details:'The scenario includes temporary hoarding, material delivery and surface preparation. Dust suppression and regular road cleaning are included in the example mitigation plan.',access:'Residential and commercial entrances remain open. A marshal assists during deliveries.',pedestrian:'Use the marked crossing and temporary protected walkway.',diversion:'No full road closure in this scenario; allow extra time around delivery periods.',zone:'nibong'},
    {id:'N003',type:'Community notice',severity:'Low',title:'Shop access maintained during Komtar survey works',hours:'8:00 AM – 6:00 PM MYT',summary:'Survey teams operate beside the road in this example. Business entrances remain accessible.',details:'Teams measure the roadside corridor in short sections. Temporary signs identify active survey locations. No construction completion date is implied by this sample notice.',access:'Shop entrances and loading access remain available. Follow instructions from site marshals.',pedestrian:'Keep to the designated footpath and avoid survey equipment.',diversion:'No traffic diversion is planned in this demonstration notice.',zone:'town'},
    {id:'N004',type:'Pedestrian access',severity:'Moderate',title:'Temporary protected walkway in Gelugor',hours:'All day',summary:'A sample pedestrian diversion provides a protected route around a fenced survey area.',details:'A temporary walkway is illustrated beside the affected frontage. Keep the walkway free from parked vehicles and construction materials.',access:'Premises remain accessible from the protected walkway.',pedestrian:'Follow the blue pedestrian signs. Ask a site marshal for assistance if a route is obstructed.',diversion:'Pedestrian diversion only. This is not a verified accessible-route assessment.',zone:'gelugor'},
    {id:'N005',type:'Construction update',severity:'Low',title:'Road reinstatement completed in an example work zone',hours:'Completed',summary:'Archived example: a temporary surface has been reinstated and the sample lane restriction removed.',details:'This archived notice demonstrates how completed work can remain available for reference.',access:'All example premises access restored.',pedestrian:'Normal example footpath access restored.',diversion:'None. This sample notice is archived.',zone:'bayan'}
  ];

const noticeTypes=['Road closure','Pedestrian access','Construction update','Community notice'];
const noticeInsert=`INSERT INTO notices
  (zone,type,severity,title,start,end,hours,summary,details,access,pedestrian,diversion,state,updated,id,version)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`;
function noticeFields(n,now) {
  const start=dateField(n.start,true),end=dateField(n.end,true);
  if(start>end)fail(400,'End date must be on or after the start date.');
  return [choose(n.zone,zones),choose(n.type,noticeTypes),choose(n.severity,['Low','Moderate','High']),
    textField(n.title,120,3),start,end,textField(n.hours,80),textField(n.summary,320,5),
    textField(n.details,1600,5),textField(n.access,600,5),textField(n.pedestrian,600,5),
    textField(n.diversion,600,5),choose(n.state,['Draft','Published']),now];
}
async function seedNotices(db,now) {
  if(await db.prepare("SELECT id FROM installation WHERE id='notices-v1'").first())return;
  const day=offset=>myTime(now+offset*86400000).slice(0,10);
  const periods=[[-1,6],[-2,12],[2,8],[0,9],[-8,-4]];
  const inserts=sampleNotices.map((n,i)=>{
    const [start,end]=periods[i];
    const values=noticeFields({...n,start:day(start),end:day(end),state:'Published'},now-i);
    return db.prepare(noticeInsert.replace('INSERT INTO','INSERT OR IGNORE INTO')).bind(...values,n.id);
  });
  inserts.push(db.prepare("INSERT OR IGNORE INTO installation VALUES('notices-v1')"));
  await db.batch(inserts);
}
async function writeNotice(db,user,body,now){
  requireRole(user,'Organizer');
  const fields=noticeFields(body,now);
  if(!body.id){
    const id='N-'+token(8);
    await db.prepare(noticeInsert).bind(...fields,id).run();
    return {id};
  }
  const id=textField(body.id,40);
  const res=await db.prepare(`UPDATE notices SET zone=?,type=?,severity=?,title=?,start=?,end=?,hours=?,
    summary=?,details=?,access=?,pedestrian=?,diversion=?,state=?,updated=?,version=version+1
    WHERE id=? AND version=?`).bind(...fields,id,numberIn(body.version,1,1e9)).run();
  changed(res,'This notice has changed. Reopen the latest version before editing.');
  return {id};
}
