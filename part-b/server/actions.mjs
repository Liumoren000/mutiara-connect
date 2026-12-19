async function mutate(db, user, action, b, now) {
  requireRole(user);
  if (action === 'concern') {
    const id='MC-'+myTime(now).slice(0,4)+'-'+token(6).toUpperCase();
    if (b.consent!==true) fail(400,'Please acknowledge the storage notice.');
    await db.batch([
      db.prepare('INSERT INTO concerns VALUES(?,?,?,?,?,?)').bind(id,user.id,choose(b.zone,zones),
        choose(b.category,categories),textField(b.description,2000,15),now),
      db.prepare('INSERT INTO messages(concern,author,stage,note,posted) VALUES(?,?,0,?,?)')
        .bind(id,user.id,'Feedback received by the community team.',now)
    ]);
    return {id};
  }
  if (action==='follow' || action==='respond') {
    const id=textField(b.id,30), note=textField(b.note,1000,5);
    const c=await db.prepare(`SELECT c.member,max(m.stage) AS current FROM concerns c
      JOIN messages m ON c.id=m.concern WHERE c.id=? GROUP BY c.id`).bind(id).first();
    if (action==='respond') requireRole(user,'Organizer');
    if (!c || (action==='follow' && user.id!==c.member)) fail(404,'Concern not found.');
    if (c.current>=3) fail(409,'This concern has been resolved.');
    const stage = action==='follow' ? null : numberIn(b.stage,1,3);
    if (stage!==null && stage!==c.current+1) fail(409,'Refresh to see the latest stage.');
    changed(await db.prepare(`INSERT OR IGNORE INTO messages(concern,author,stage,note,posted)
      SELECT ?,?,?,?,? WHERE (SELECT max(stage) FROM messages WHERE concern=?)=?`)
      .bind(id,user.id,stage,note,now,id,c.current).run(),'The case changed. Refresh and try again.');
    return {id};
  }
  if (action==='role') {
    requireRole(user,'Organizer');
    const role=choose(b.role,['Participant','Reviewer']);
    const id=textField(b.id,80);
    const [result]=await db.batch([
      db.prepare("UPDATE members SET role=? WHERE id=? AND role!='Organizer' AND role<>?").bind(role,id,role),
      db.prepare("DELETE FROM sessions WHERE member=? AND EXISTS(SELECT 1 FROM members WHERE id=? AND role=?)").bind(id,id,role)
    ]);
    changed(result,'Choose an eligible member and a different role.');
    return {};
  }
  if (action==='event') {
    requireRole(user,'Organizer');
    const draft = choose(b.state,['Draft','Open','Closed']);
    const cap=numberIn(b.capacity,1,5000);
    const fields=[textField(b.title,90,3),choose(b.kind,kinds),textField(b.venue,120),
      choose(b.zone,zones),dateField(b.starts),cap,textField(b.description,1200,10),draft];
    if (draft==='Open' && b.starts<=myTime(now)) fail(400,'Choose a future start time to open registration.');
    const id=b.id?textField(b.id,40):token(8);
    if (b.id) {
      const result=await db.prepare(`UPDATE events SET title=?,kind=?,venue=?,zone=?,starts=?,capacity=?,
        description=?,state=?,version=version+1 WHERE id=? AND version=?
        AND (SELECT count(*) FROM registrations WHERE event=?)<=?`)
        .bind(...fields,id,numberIn(b.version,1,1e9),id,draft==='Draft'?0:cap).run();
      changed(result,'Refresh the event. Check its capacity and keep events with bookings published.');
    } else {
      await db.prepare('INSERT INTO events VALUES(?,?,?,?,?,?,?,?,?,1)').bind(id,...fields).run();
    }
    return {id};
  }
  const id=textField(b.event,40);
  const event=await db.prepare('SELECT * FROM events WHERE id=?').bind(id).first();
  if (!event || (event.state==='Draft' && user.role!=='Organizer')) fail(404,'Event not found.');
  if (action==='register') {
    // Capacity and uniqueness are checked in the same write, including simultaneous requests.
    const pass='MC-'+token(12).toUpperCase();
    const result=await db.prepare(`INSERT OR IGNORE INTO registrations(pass,event,member,registered)
      SELECT ?,id,?,? FROM events WHERE id=? AND state='Open' AND starts>?
      AND capacity>(SELECT count(*) FROM registrations WHERE event=?)`)
      .bind(pass,user.id,now,id,myTime(now),id).run();
    changed(result,'Registration is closed, the event is full or you already have a pass.');
    return {pass};
  }
  if (action==='cancel') {
    changed(await db.prepare(`DELETE FROM registrations WHERE event=? AND member=? AND attended IS NULL
      AND EXISTS(SELECT 1 FROM events WHERE id=? AND starts>?)`)
      .bind(id,user.id,id,myTime(now)).run(),'The pass cannot be cancelled.');
    return {};
  }
  if (action==='review') {
    requireRole(user,'Reviewer');
    await db.prepare(`INSERT INTO reviews VALUES(?,?,?,?,?) ON CONFLICT(event,member)
      DO UPDATE SET rating=excluded.rating,note=excluded.note,updated=excluded.updated`)
      .bind(id,user.id,numberIn(b.rating,1,5),textField(b.note,800,5),now).run();
    return {};
  }
  requireRole(user,'Organizer');
  if (action==='checkin') {
    const pass=textField(b.pass,27,27).toUpperCase();
    if (!/^MC-[A-F0-9]{24}$/.test(pass)) fail(400,'Use the full QR pass code.');
    const result=await db.prepare(`UPDATE registrations SET attended=?,checked_by=?
      WHERE pass=? AND event=? AND attended IS NULL`).bind(now,user.id,pass,id).run();
    changed(result,'This pass was already used, cancelled or issued for another event.');
    const person=await db.prepare('SELECT name FROM members JOIN registrations ON members.id=registrations.member WHERE pass=?').bind(pass).first();
    return {name:person.name};
  }
  if (action==='task') {
    const task=token(8);
    await db.prepare("INSERT INTO tasks VALUES(?,?,?,?,?,'To do')").bind(task,id,
      textField(b.title,120,3),textField(b.assignee,80),dateField(b.due,true)).run();
    return {id:task};
  }
  if (action==='task-status') {
    changed(await db.prepare('UPDATE tasks SET status=? WHERE id=? AND event=? AND status=?')
      .bind(choose(b.status,taskStates),textField(b.id,32),id,choose(b.previous,taskStates)).run(),
      'This task changed. Refresh your task list.');
    return {};
  }
  fail(404,'Unknown action.');
}
