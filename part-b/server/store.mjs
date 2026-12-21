const zones = ['town','gelugor','nibong','bayan'];
const kinds = ['Town hall','Workshop','Site briefing'];
const stages = ['Submitted','Under review','In progress','Resolved'];
const categories = ['Noise','Dust & cleanliness','Road closure','Pedestrian safety','Business access','Other'];
const taskStates = ['To do','In progress','Done'];
const textField = (s, max, min=1) => {
  if (typeof s !== 'string' || s.trim().length < min || s.trim().length > max ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s)) fail(400, 'Check the text length and required fields.');
  return s.trim();
};
function choose(v, list) {
  if (!list.includes(v)) fail(400, 'Choose one of the available options.');
  return v;
}
function numberIn(v, min, max) {
  if (!Number.isInteger(v) || v<min || v>max) fail(400, 'Enter a whole number within the allowed range.');
  return v;
}
function myTime(now) { return new Date(now + 28800000).toISOString().slice(0,16); }
function dateField(value, dayOnly=false) {
  const raw = dayOnly ? value+'T00:00' : value;
  if (typeof raw !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(raw) ||
      !Number.isFinite(Date.parse(raw+'Z')) || new Date(raw+'Z').toISOString().slice(0,16)!==raw) {
    fail(400,'Choose a valid date and time.');
  }
  return value;
}
async function rows(db, sql, ...args) {
  const statement = db.prepare(sql);
  return (await (args.length ? statement.bind(...args) : statement).all()).results;
}
function changed(result, message) {
  if (!result.meta.changes) fail(409, message);
}

// Data is created separately from the schema migration, once per database.
async function seed(db, now) {
  if (await db.prepare("SELECT id FROM installation WHERE id='events-v1'").first()) return;
  const examples = [
    ['bay','Bayan Lepas access forum','Town hall','Community hall, Bayan Lepas','bayan',7,'10:00',60,
      'Meet the liaison team to review overnight lane restrictions. Bring questions about deliveries, bus stops and access to shops.'],
    ['walk','Walkable streets near Komtar','Workshop','Komtar, meeting room 2','town',12,'14:30',32,
      'Mark difficult crossings on a street map and help prioritise temporary pedestrian routes around George Town.'],
    ['site','Inside the Sungai Nibong work zone','Site briefing','Sungai Nibong community centre','nibong',19,'09:00',45,
      'Join an indoor briefing on construction hours, noise and dust. See how the project team records and follows up concerns.'],
    ['gel','Gelugor mobility workshop','Workshop','Gelugor neighbourhood hall','gelugor',26,'11:00',24,
      'Compare wheelchair and walking routes with the committee. Help plan access to schools and nearby businesses.']
  ];
  const queries = examples.map(([id,title,kind,venue,zone,days,time,cap,desc]) =>
    db.prepare("INSERT OR IGNORE INTO events VALUES(?,?,?,?,?,?,?,?,'Open',1,0)")
      .bind(id,title,kind,venue,zone,myTime(now+days*86400000).slice(0,10)+'T'+time,cap,desc));
  queries.push(db.prepare("INSERT OR IGNORE INTO tasks VALUES('arrival','bay','Set up the check-in desk','Front of house',?,'To do')")
    .bind(myTime(now+6*86400000).slice(0,10)));
  queries.push(db.prepare("INSERT OR IGNORE INTO installation VALUES('events-v1')"));
  await db.batch(queries);
}

const eventQuery = `SELECT e.*,
  (SELECT count(*) FROM registrations WHERE event=e.id) AS booked,
  (SELECT count(*) FROM registrations WHERE event=e.id AND attended IS NOT NULL) AS attended,
  (SELECT count(*) FROM tasks WHERE event=e.id) AS taskCount,
  (SELECT count(*) FROM tasks WHERE event=e.id AND status='Done') AS done,
  (SELECT round(avg(rating),1) FROM reviews WHERE event=e.id) AS score
  FROM events e`;
async function listEvents(db, staff) {
  return rows(db,eventQuery+(staff?'':" WHERE state!='Draft'")+' ORDER BY starts');
}
async function dashboard(db, user, local, now) {
  await seed(db,now);
  await seedNotices(db,now);
  const admin = user?.role==='Organizer', reviewer = user?.role==='Reviewer';
  const data = {local, now:myTime(now), events:await listEvents(db,admin)};
  data.notices=await rows(db,'SELECT * FROM notices '+(admin?'':"WHERE state='Published' ")+'ORDER BY updated DESC,id');
  if (!user) {
    data.events = data.events.map(({taskCount,done,attended,score,...event}) => event);
    return data;
  }
  data.user={name:user.name,role:user.role,csrf:user.csrf,since:user.created,code:user.id.slice(-10)};
  const controls=await db.prepare('SELECT verified,recovery IS NOT NULL AS hasCode FROM member_controls WHERE member=?').bind(user.id).first();
  data.user.verified=!!controls?.verified;
  data.user.hasCode=!!controls?.hasCode;
  data.passes=await rows(db,'SELECT pass,event,registered,attended FROM registrations WHERE member=?',user.id);
  data.concerns=await rows(db,'SELECT id,zone,category,description,created FROM concerns '+
    (admin?'':'WHERE member=? ')+'ORDER BY created DESC',...(admin?[]:[user.id]));
  const notes=await rows(db,`SELECT m.concern,m.stage,m.note,m.posted FROM messages m
    JOIN concerns c ON c.id=m.concern `+(admin?'':'WHERE c.member=? ')+'ORDER BY m.id',...(admin?[]:[user.id]));
  for (const c of data.concerns) {
    c.history=notes.filter(n=>n.concern===c.id);
    c.status=c.history.filter(n=>n.stage!==null).at(-1)?.stage??0;
  }
  if (admin) {
    data.tasks=await rows(db,'SELECT * FROM tasks ORDER BY due,id');
    data.members=await rows(db,`SELECT m.id,m.name,m.role,m.joined,coalesce(c.paused,0) AS paused,c.verified
      FROM members m JOIN accounts a ON a.member=m.id LEFT JOIN member_controls c ON c.member=m.id
      WHERE m.id<>? ORDER BY m.joined DESC`,user.id);
    data.audit=await rows(db,`SELECT l.id,m.name,substr(m.id,-10) AS code,l.action,l.subject,l.at
      FROM audit_log l JOIN members m ON m.id=l.actor ORDER BY l.id DESC LIMIT 100`);
    data.roster=await rows(db,`SELECT r.event,m.name,r.registered,r.attended FROM registrations r
      JOIN members m ON m.id=r.member ORDER BY r.registered DESC`);
    data.reviews=await rows(db,'SELECT r.event,m.name,r.rating,r.note,r.updated FROM reviews r JOIN members m ON m.id=r.member ORDER BY updated DESC');
  } else if (reviewer) {
    data.reviews=await rows(db,'SELECT event,rating,note,updated FROM reviews WHERE member=?',user.id);
  } else {
    data.events=data.events.map(({taskCount,done,attended,score,...event})=>event);
  }
  return data;
}
