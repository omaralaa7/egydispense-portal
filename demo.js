/* Browser-only demo of the EGYDISPENSE portal. Same pages and marking as the real one, with invented students.
   Everything the visitor does is kept in their own browser. The real portal marks on the server instead. */
(() => {
'use strict';
const KEY = 'egydispense-portal-demo-11', D = window.DEMO, NOW = () => Date.now();
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = document.getElementById('app'), bar = document.getElementById('bar'), side = document.getElementById('side'), moving = document.getElementById('ticker');
moving.innerHTML = `<b>EGYDISPENSE</b><div><p>${D.facts.map(f => `<span>${f}</span>`).join('')}</p><p aria-hidden="true">${D.facts.map(f => `<span>${f}</span>`).join('')}</p></div>`;

// ---------- state: times in data.js are relative, so the demo always looks like today ----------
let S, flash = '', wrong = false, timer;
function fresh() {
  const t = NOW(), at = v => v === null ? null : t + v;
  return { role: null, exams: D.exams.map(e => ({ ...e, opens: at(e.opens), closes: at(e.closes) })),
    attempts: D.attempts.map(a => ({ ...a, start: at(a.start), deadline: at(a.deadline), end: at(a.end) })),
    logins: Object.fromEntries(D.students.map(s => [s.id, at(s.login)])),
    students: D.students.map((s, i) => ({ ...s, email: `s${i}@example.com` })), staff: [{ id: 1, name: 'Dr. Demo', email: 'demo@example.com', faculty: 'Faculty of Pharmacy' }, { id: 2, name: 'Dr. Heba Samir', email: 'heba@example.com', faculty: 'Faculty of Medicine' }, { id: 3, name: 'Dr. Rania Fouad', email: 'rania@example.com', faculty: 'Faculty of Nursing' }],
    courses: D.courses.map(c => ({ ...c, students: [...c.students], staff: [...c.staff], devices: [...c.devices] })),
    tasks: D.tasks.map(t => ({ ...t })), answers: D.answers.map(x => ({ ...x, at: at(x.at) })) };
}
try { S = JSON.parse(localStorage.getItem(KEY)); } catch { /* private window */ }
if (!S || !S.exams) S = fresh();
const NURSE = window.DEMO_ROLE === 'student' && window.DEMO_COLLEGE === 'Faculty of Nursing'; if (NURSE) D.me = D.nurse;
const NURSING = NURSE || (window.DEMO_ROLE === 'doctor' && window.DEMO_COLLEGE === 'Faculty of Nursing'), DOCTOR = NURSING ? 3 : 1;  // the nursing accounts see nothing of the pharmacy cases
S.role = window.DEMO_ROLE;  // from the account that signed in, never from what was saved
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private window */ } };
const exam = id => S.exams.find(e => e.id === +id), attempt = id => S.attempts.find(a => a.id === +id);
const activities = () => S.exams.filter(e => e.kind !== 'practice');
const student = id => S.students.find(s => s.id === +id), kase = id => D.cases[id];
// The library is loaded one category at a time. `info` is known for every case, `kase` only after `need`.
const CATS = Object.keys(D.tree), info = id => { const x = D.index[id]; return x && { id, title: x[0], cat: x[1], dis: x[2], category: CATS[x[1]], disease: Object.keys(D.tree[CATS[x[1]]])[x[2]], difficulty: x[3], type: x[4], ready: !!x[5] }; };
const getJson = window.openFile;  // gate.js: fetches and decrypts
const need = async ids => { for (const n of new Set(ids.filter(id => D.index[id] && !kase(id)).map(id => D.index[id][1]))) Object.assign(D.cases, await getJson(`cases/${n}.bin`)); };
const missing = ids => ids.some(id => D.index[id] && !kase(id)), offline = () => { flash = 'This did not load. Check your connection and try again.'; wrong = true; draw(); scrollTo(0, 0); };
let MEDS = null;
const go = h => { if (location.hash === h) draw(); else location.hash = h; };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const when = (t, short) => t ? new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', ...(short ? {} : { year: 'numeric' }), hour: '2-digit', minute: '2-digit', hour12: true }).replace(' am', ' AM').replace(' pm', ' PM') : '—';
const clockOf = t => t ? new Date(t).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '—';
const dur = ms => { const s = Math.floor(ms / 1000), p = n => String(n).padStart(2, '0'); return s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s % 3600 / 60))}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`; };
const num = n => String(Math.round(n * 100) / 100);

// ---------- rules (the same as app/exams.py) ----------
const isOpen = e => e.published && e.opens <= NOW() && NOW() < e.closes;
const markOf = a => a.percent * exam(a.exam).marks / 100;
const passed = a => a.percent >= exam(a.exam).pass && !a.crit;
const status = a => !a ? 'Not entered' : !a.end ? 'In the exam' : a.reason === 'timed_out' ? 'Time ran out' : 'Finished';
const stepNow = a => { for (let no = 0; no < a.plan.length; no++) for (const s of a.plan[no].steps) if (!a.answers[no + '|' + s]) return [no, s]; return null; };
const caseScore = (a, no) => a.plan[no].steps.reduce((t, s) => t + (a.answers[no + '|' + s]?.score || 0), 0) / a.plan[no].steps.length;
function finish(a, reason) {
  if (a.end) return;
  a.end = reason === 'timed_out' ? a.deadline : NOW(); a.reason = reason;
  a.percent = Math.round(a.plan.reduce((t, _, no) => t + caseScore(a, no), 0) / a.plan.length * 10) / 10;
  a.crit = Object.values(a.answers).filter(x => x.crit).length; save();
}
const closeLate = () => S.attempts.forEach(a => { if (!a.end && NOW() >= a.deadline) finish(a, 'timed_out'); });
function start(e) {
  let ids = [...e.cases]; if (e.mode === 'random') ids = shuffle(ids).slice(0, e.count);
  const plan = ids.map(id => { const c = kase(id), order = {};
    c.steps.slice(1).forEach(s => { const n = c.options[s].length, all = [...Array(n).keys()];
      order[s] = s === 'redflags' ? all : s === 'medicine' ? [...shuffle(all.slice(0, -1)), n - 1] : shuffle(all); });
    return { case_id: id, steps: c.steps, order, stock: c.stock }; });
  const a = { id: Math.max(0, ...S.attempts.map(x => x.id)) + 1, exam: e.id, student: D.me, n: mineOf(e).length + 1, start: NOW(),
    deadline: Math.min(NOW() + e.minutes * 60000, e.closes), end: null, reason: '', plan, percent: null, crit: 0, asked: {}, answers: {} };
  S.attempts.push(a); save(); return a;
}

// ---------- pages ----------
const course = id => S.courses.find(c => c.id === +id), courseOf = e => course(e.course);
const audience = e => { const c = courseOf(e), g = c.groups.find(x => x.id === e.group); return g ? g.members : c.students; };
const forWhom = e => courseOf(e).groups.find(g => g.id === e.group)?.name || 'Everyone';
// An admin of one college runs its courses and students. Doctors are shared by all colleges. An admin without a college runs everything.
const MINE = window.DEMO_ROLE === 'admin' ? window.DEMO_COLLEGE : '', runs = c => !MINE || c.faculty === MINE, myCourses = () => S.courses.filter(runs);
const myStudent = s => !MINE || s.faculty === MINE || (!s.faculty && !S.courses.some(c => c.students.includes(s.id))) || myCourses().some(c => c.students.includes(s.id));
const settle = c => { for (const i of c.students) { const s = student(i); s.faculty ||= c.faculty; } };
const teaches = c => S.role === 'doctor' && c.staff.includes(DOCTOR);
const seen = e => teaches(courseOf(e)) || (e.published && audience(e).includes(D.me));
const toCourse = e => crumb('#/course/' + e.course, courseOf(e).code);
const KINDS = { training: 'Training', assignment: 'Assignment', exam: 'Practical exam' };
const kind = e => `<span class="pill kind-${e.kind}">${KINDS[e.kind] || 'Practice'}</span>`;
const mineOf = e => S.attempts.filter(a => a.exam === e.id && a.student === D.me);
const best = list => list.filter(a => a.end).sort((x, y) => y.percent - x.percent)[0];
const pill = s => `<span class="pill ${{ Finished: 'ok', 'In the exam': 'live', 'Time ran out': 'warn' }[s] || ''}">${s}</span>`;
const crumb = (h, t) => `<p><a href="${h}">← ${esc(t)}</a></p>`;


const waitingNow = () => activities().filter(e => seen(e) && isOpen(e) && (!mineOf(e).length || mineOf(e).some(a => !a.end))).sort((a, b) => a.closes - b.closes);
const todo = () => { const list = waitingNow(); return `<section class="card" id="waiting"><h2>Set by your doctors</h2><p class="muted">Training, assignments and exams that your doctors published for you. Open one to start it.</p>${list.length ? `<ul class="todo">${list.map(e => `<li>${kind(e)}<div><b>${esc(e.title)}</b><small>${esc(courseOf(e).title)} · closes ${when(e.closes)}</small></div><a class="btn small primary" href="#/exam/${e.id}">${mineOf(e).length ? 'Continue' : 'Open'}</a></li>`).join('')}</ul>` : '<p>Nothing to do right now.</p>'}</section>`; };
function studentHome() {
  return `<section class="card welcome"><div class="hello"><img src="egydispense-logo.webp" alt="" width="64" height="64"><div><small>Egyptian Community Pharmacy Practice Simulator</small><h1>Welcome to <span>EGYDISPENSE</span></h1></div></div>
  <img class="banner" src="home-pharmacy.webp" alt="Pharmacists helping a patient at the counselling counter" width="1200" height="675"><p class="motto"><b>Think Like a Pharmacist.</b><span>Practice with Confidence.</span></p></section>
  <div class="big-tiles"><a class="first" href="#/sim"><i>🩺</i><b>Clinical Simulation</b><span>Start →</span></a><a href="#/study"><i>📖</i><b>Study &amp; Review</b><span>Open →</span></a><a href="#/progress"><i>📈</i><b>My Progress</b><span>View →</span></a><a href="#/about"><i>ℹ️</i><b>About EGYDISPENSE</b><span>Info →</span></a></div>${todo()}`;
}
const photo = src => src ? `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '';
function study(key) {
  const m = key && MEDS.find(x => x.id === key);
  if (m) return `${crumb('#/study', 'Study & Review')}<h1>${esc(m.name)} <bdi class="muted">${esc(m.ar)}</bdi></h1><p class="lead"><b>${esc(m.ingredients.join(' + '))}</b><br><span class="muted">${esc(m.class || m.group)}${m.maker ? ' · ' + esc(m.maker) : ''}</span></p>
  ${m.packs.length ? `<section class="card"><h2>Forms and doses</h2><div class="packs-list">${m.packs.map(p => `<div>${photo(p.photo)}<div><b>${esc(p.strength)}</b> ${esc(p.form)}${p.dose ? `<p dir="auto">${esc(p.dose)}</p>` : ''}</div></div>`).join('')}</div></section>` : ''}
  <section class="card facts-list">${m.sections.map(([t, x]) => `<h3>${esc(t)}</h3><p dir="auto">${esc(x)}</p>`).join('')}</section><p class="muted">For training and learning. It does not replace professional judgement or official prescribing information.</p>`;
  return `<h1>Study &amp; Review</h1><p class="muted">The Egyptian medicine reference: ${MEDS.length} brands. Search by brand, Arabic name or active ingredient.</p><div class="row filters study-search"><input type="search" id="find" placeholder="e.g. Cataflam, كتافلام, diclofenac" aria-label="Search medicines"><select id="group" aria-label="Group"><option value="">All groups</option>${[...new Set(MEDS.map(x => x.group))].sort().map(g => `<option>${esc(g)}</option>`).join('')}</select></div><p class="muted" id="shown" role="status">${MEDS.length} medicines</p>
  <div class="meds">${MEDS.map(x => `<a class="med" href="#/study/${x.id}" data-group="${esc(x.group)}" data-words="${esc([x.name, x.ar, x.also, ...x.ingredients].join(' ').toLowerCase())}">${photo(x.photo) || '<span class="plain">Rx</span>'}<span><b>${esc(x.name)}</b> <bdi>${esc(x.ar)}</bdi><small>${esc(x.ingredients.join(' + '))}</small></span></a>`).join('')}</div>`;
}
function progress() {
  const mine = S.attempts.filter(a => a.student === D.me).sort((a, b) => b.start - a.start), cases = {}, groups = {};
  for (const a of mine.filter(x => x.end)) a.plan.forEach((p, no) => { const x = cases[p.case_id] ||= { best: 0, solved: false }, sc = caseScore(a, no); x.best = Math.max(x.best, sc); x.solved ||= sc >= 70 && !Object.entries(a.answers).some(([k, v]) => k.startsWith(no + '|') && v.crit); });
  for (const [id, x] of Object.entries(cases)) (groups[info(id).category] ||= []).push(x.best);
  const mean = l => Math.round(l.reduce((a, b) => a + b, 0) / l.length), all = Object.values(cases);
  return `<h1>My progress</h1><div class="stats"><div><b>${all.length}</b><span>cases tried, of ${Object.keys(D.index).length.toLocaleString('en')}</span></div><div><b>${all.filter(x => x.solved).length}</b><span>solved (70% or more, no critical error)</span></div><div><b>${all.length ? mean(all.map(x => x.best)) + '%' : '—'}</b><span>average of your best scores</span></div><div><b>${mine.length}</b><span>attempts</span></div></div>
  ${all.length ? `<section class="card"><h2>By category</h2><div class="bars">${Object.entries(groups).sort().map(([g, l]) => `<div class="bar ${mean(l) < 70 ? 'weak' : ''}"><span>${esc(g)} <small class="muted">${l.length} case${l.length === 1 ? '' : 's'}</small></span><div><i style="width:${mean(l)}%"></i></div><b>${mean(l)}%</b></div>`).join('')}</div></section>` : ''}
  <section class="card"><h2>What you did</h2>${mine.length ? `<ul class="todo">${mine.map(a => `<li>${kind(exam(a.exam))}<div><b>${esc(exam(a.exam).title)}</b><small>${when(a.start)}${a.end ? ` · ${num(a.percent)}% · ${passed(a) ? 'Pass' : 'Fail'}` : ''}</small></div><a class="btn small" href="#/${a.end ? 'result' : 'take'}/${a.id}">${a.end ? 'Answers' : 'Continue'}</a></li>`).join('')}</ul>` : '<p>Nothing yet. <a href="#/sim">Start a simulation</a></p>'}</section>`;
}

const COLLEGES = ['Faculty of Pharmacy', 'Faculty of Nursing', 'Faculty of Medicine'], shortCollege = s => s.toLowerCase().trim().replace(/\s+/g, ' ').replace(/^(faculty|college) of /, '');
const collegeName = s => [...S.courses.map(c => c.faculty), ...COLLEGES].find(k => shortCollege(k) === shortCollege(s)) || s.trim();  // "nursing" is Faculty of Nursing
const byCollege = list => Object.entries(list.reduce((all, c) => { (all[c.faculty] ||= []).push(c); return all; }, {})).sort(([a], [b]) => a.localeCompare(b));
const people = (list, who) => new Set(list.flatMap(c => c[who])).size;
function courses() {
  const doc = S.role === 'doctor', mine = S.courses.filter(c => doc ? teaches(c) : c.students.includes(D.me));
  return `<h1>My courses</h1>${doc ? '<p class="lead">Every course you teach, in one place. Open one to publish to its students.</p>' : `${myDevices()}${NURSE ? '' : todo()}${S.courses.filter(member).map(taskList).join('')}`}
  ${byCollege(mine).map(([college, list], i, all) => `${all.length > 1 ? `<h2 class="college">${esc(college)}</h2>` : ''}<div class="tiles">${list.map(c => `<a class="tile" href="#/course/${c.id}"><span class="code">${esc(c.code)}</span><b>${esc(c.title)}</b><small>${esc(c.faculty)}</small><small class="muted">${doc ? `${c.students.length} students · ${c.groups.length ? c.groups.length + ' groups · ' : ''}` : ''}${activities().filter(e => e.course === c.id && seen(e) && isOpen(e)).length} open now</small></a>`).join('')}</div>`).join('')}`;
}

const ROLE = { doctor: 'doctor', student: 'student', admin: 'admin / IT support' };
function admin() {
  const all = myCourses(), pupils = S.students.filter(myStudent), doctors = MINE ? S.staff.filter(d => d.faculty === MINE || all.some(c => c.staff.includes(d.id))) : S.staff;
  return `<h1>${MINE ? 'Admin · ' + esc(MINE) : 'Admin / IT support'}</h1><p class="lead">${MINE ? 'You run the courses and students of your college. Doctors are shared: you can add any doctor of any college to your courses.' : 'You decide who gets in and what they can reach. Doctors see only their own courses, and students only what was published to them.'}</p>
  <div class="stats"><div><b>${all.length}</b><span>courses</span></div><div><b>${doctors.length}</b><span>faculty members</span></div><div><b>${pupils.length.toLocaleString('en')}</b><span>students</span></div></div>
  ${MINE ? '' : `<section class="card" id="colleges"><h2>Colleges</h2><p class="muted">Everyone has one account. A doctor who teaches in two colleges counts once in each of them.</p><div class="scroll-x"><table><tr><th>College</th><th>Courses</th><th>Faculty members</th><th>Students</th></tr>
  ${byCollege(S.courses).map(([college, list]) => `<tr><td><b>${esc(college)}</b></td><td>${list.length}</td><td>${people(list, 'staff')}</td><td>${people(list, 'students').toLocaleString('en')}</td></tr>`).join('')}</table></div></section>`}
  <div class="grid2"><section class="card"><h2>Courses</h2><div class="scroll-x"><table><tr><th>Course</th><th>Faculty members</th><th>Students</th><th></th></tr>
  ${all.map(c => `<tr><td><b>${esc(c.title)}</b><br><small class="muted">${esc(c.code)} · ${esc(c.faculty)}</small></td><td class="count"><b>${c.staff.length}</b><small class="muted">${c.staff.map(i => esc(S.staff.find(d => d.id === i).name)).join(', ')}</small></td><td class="count"><b>${c.students.length.toLocaleString('en')}</b>${c.groups.length ? `<small class="muted">${c.groups.length} group${c.groups.length === 1 ? '' : 's'}</small>` : ''}</td><td><a class="btn small" href="#/assign/${c.id}">Assign people</a></td></tr>`).join('')}</table></div>
  <h3>Open a new course</h3><form id="course-form" class="stack"><label>Title <input name="title" required maxlength="80" placeholder="e.g. Clinical Nursing"></label><div class="pair"><label>Code <input name="code" required maxlength="20" placeholder="e.g. NUR 201"></label><label>College <input name="faculty" ${MINE ? `value="${esc(MINE)}" readonly` : ''} required maxlength="60" placeholder="e.g. Faculty of Nursing" list="college-names"></label><datalist id="college-names">${COLLEGES.map(k => `<option>${k}</option>`).join('')}</datalist></div><button class="btn primary">Open course</button></form></section>
  <section class="card"><h2>Add an account</h2><form id="user-form" class="stack"><label>Name <input name="name" required maxlength="60"></label><label>Role <select name="role"><option value="student">Student</option><option value="doctor">Doctor</option></select></label><button class="btn primary">Create account</button></form>
  <p class="muted">The real portal also asks for an email and password.</p>
  <h3>Doctors of all colleges (${S.staff.length})</h3><ul id="doctors">${S.staff.map(d => `<li>${esc(d.name)} <small class="muted">${esc(d.faculty || '')}</small></li>`).join('')}</ul><h3>Students (${pupils.length.toLocaleString('en')})</h3><p>${pupils.slice(0, 30).map(s => esc(s.name)).join(', ')}${pupils.length > 30 ? ` and ${(pupils.length - 30).toLocaleString('en')} more` : ''}</p></section></div>
  <section class="card" id="upload"><h2>Upload from Excel</h2><p class="muted">For hundreds of people at once. Download the template, fill it, and upload it. If any row is wrong, nothing is saved and you see which rows to fix.</p>
  <div class="grid2">${excelBox('accounts', '1. Create accounts', 'Students and doctors. You can also put them in courses in the same file. In the real portal you then get an Excel file with their passwords.', 'Create the accounts', '1000-students', '1,000 invented students')}
  ${excelBox('assign', '2. Assign to courses', 'People who already have accounts: university number or email, course code, and group. One file can cover many courses.', 'Assign them', '100-to-pharm-401', '100 of those 1,000 students into PHARM 401')}</div></section>`;
}
const excelBox = (kind, title, text, button, sample, what) => `<form class="stack excel" data-kind="${kind}"><h3>${title}</h3><p>${text}</p><a href="files/${kind}-template.xlsx" download>Download the template</a>
  <input type="file" name="file" accept=".xlsx" required aria-label="${title}"><button class="btn primary">${button}</button><p class="ready" ${kind === 'assign' && !myCourses().some(c => c.code === 'PHARM 401') ? 'hidden' : ''}>To try it now: <button type="button" class="link" data-act="sample" data-kind="${kind}" data-file="${sample}">use a ready file</button> with ${what} (<a href="files/${sample}.xlsx" download>see the file</a>).</p></form>`;

// ---------- Excel upload: the same columns and checks as app/people.py ----------
async function readExcel(buffer) {
  const v = new DataView(buffer), bytes = new Uint8Array(buffer), text = new TextDecoder(); let end = buffer.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('This is not an Excel file (.xlsx).');
  const files = {};
  for (let i = 0, p = v.getUint32(end + 16, true); i < v.getUint16(end + 10, true); i++) {
    const n = v.getUint16(p + 28, true); files[text.decode(bytes.subarray(p + 46, p + 46 + n))] = [v.getUint16(p + 10, true), v.getUint32(p + 20, true), v.getUint32(p + 42, true)];
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
  const open = async name => { if (!files[name]) return null; const [packed, size, at] = files[name], from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), part = bytes.slice(from, from + size);
    const xml = packed ? await new Response(new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : text.decode(part); return new DOMParser().parseFromString(xml, 'text/xml'); };
  const all = (el, tag) => [...el.getElementsByTagNameNS('*', tag)], words = el => all(el, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  const book = await open('xl/workbook.xml'), links = await open('xl/_rels/workbook.xml.rels'); if (!book || !links) throw new Error('This is not an Excel file (.xlsx).');
  const id = [...all(book, 'sheet')[0].attributes].find(a => a.localName === 'id' && a.name !== 'id').value, target = all(links, 'Relationship').find(r => r.getAttribute('Id') === id).getAttribute('Target');
  const sheet = await open(target.startsWith('/') ? target.slice(1) : 'xl/' + target), strings = await open('xl/sharedStrings.xml'), shared = strings ? all(strings, 'si').map(words) : [];
  return all(sheet, 'row').map(row => { const cells = []; for (const c of all(row, 'c')) { const kind = c.getAttribute('t'), val = all(c, 'v')[0];
    const col = [...c.getAttribute('r').replace(/\d/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
    cells[col] = (kind === 'inlineStr' ? words(c) : !val ? '' : kind === 's' ? shared[+val.textContent] : val.textContent).trim(); } return [+row.getAttribute('r'), cells]; });
}
async function upload(kind, file) {
  const accounts = kind === 'accounts', KEY1 = 'university number or email', need = accounts ? ['name', 'email'] : [KEY1, 'course code'], code = s => s.replace(/\s+/g, '').toUpperCase();
  const [head, ...body] = await readExcel(await file.arrayBuffer()), titles = Array.from(head ? head[1] : [], t => (t || '').toLowerCase()), missing = need.filter(n => !titles.includes(n));
  if (missing.length) throw new Error(`The first row must have the column ${missing.join(' and ')}. Use the template.`);
  const rows = body.filter(([, c]) => c.some(Boolean)); if (!rows.length) throw new Error('The file has no rows under the titles.');
  if (rows.length > 5000) throw new Error('One file can have up to 5,000 rows. Split it into smaller files.');
  const who = new Map(), numbers = new Map(), bad = [], fresh = [], places = [], inFile = new Set(); let id = Math.max(...S.staff.map(x => x.id), ...S.students.map(x => x.id)), old = 0;
  for (const [list, doctor] of [[S.staff, true], [S.students, false]]) for (const p of list) { const x = { p, doctor }; if (p.email) who.set(p.email, x); if (p.no) numbers.set(p.no, x); }
  for (const [n, cells] of rows) {
    const get = t => cells[titles.indexOf(t)] || ''; let x, problem = '';
    if (accounts) { const name = get('name'), email = get('email').toLowerCase(), no = get('university number'), role = get('role').toLowerCase() || 'student', doctor = role === 'doctor' || role === 'instructor'; x = who.get(email);
      problem = !name ? 'no name' : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? `"${get('email')}" is not an email` : !doctor && role !== 'student' ? 'the role must be student or doctor' : inFile.has(email) ? 'this email is in the file twice'
        : x && x.doctor !== doctor ? `${email} already has another kind of account` : no && numbers.has(no) && numbers.get(no) !== x ? `number ${no} belongs to someone else` : '';
      if (!problem) { inFile.add(email); if (x) old++; else { x = { p: { id: ++id, name, no, email, faculty: MINE }, doctor }; fresh.push(x); } if (no) numbers.set(no, x); } }
    else { const key = get(KEY1); x = who.get(key.toLowerCase()) || numbers.get(key); problem = !key ? 'no university number or email' : !x ? `nobody has the number or email ${key}` : !get('course code') ? 'no course code' : ''; }
    const codes = get('course code').split(';').map(s => s.trim()).filter(Boolean), found = codes.map(c => S.courses.find(k => code(k.code) === code(c))), group = get('group');
    if (!problem) problem = found.includes(undefined) ? `there is no course ${codes[found.indexOf(undefined)]}` : found.some(c => !runs(c)) ? `${found.find(c => !runs(c)).code} belongs to another college` : found.length && !x.doctor && !myStudent(x.p) ? `${x.p.name} is a student of another college` : group && x.doctor ? 'only students can be in a group' : group && new Set(found).size !== 1 ? 'a group needs exactly one course code' : '';
    if (problem) bad.push(`row ${n}: ${problem}`); else for (const c of new Set(found)) places.push([x, c, group]);
  }
  if (bad.length) throw new Error('Nothing was saved. Fix these rows and upload the file again: ' + bad.slice(0, 8).join('; ') + (bad.length > 8 ? `; and ${bad.length - 8} more` : ''));
  const done = { 'accounts created': fresh.length, 'already had an account': old, 'students enrolled': 0, 'doctors assigned': 0, 'already there': 0, 'new groups': 0 };
  for (const x of fresh) (x.doctor ? S.staff : S.students).push(x.p);
  for (const [x, c, group] of places) { const list = x.doctor ? c.staff : c.students;
    if (list.includes(x.p.id)) done['already there']++; else { list.push(x.p.id); done[x.doctor ? 'doctors assigned' : 'students enrolled']++; }
    if (group) { let g = c.groups.find(k => k.name.toLowerCase() === group.toLowerCase()); if (!g) { g = { id: Math.max(0, ...S.courses.flatMap(k => k.groups.map(y => y.id))) + 1, name: group, members: [] }; c.groups.push(g); done['new groups']++; }
      if (!g.members.includes(x.p.id)) g.members.push(x.p.id); } }
  new Set(places.map(([, c]) => c)).forEach(settle);
  return 'Done: ' + Object.entries(done).filter(([, n]) => n).map(([t, n]) => `${n.toLocaleString('en')} ${t}`).join(', ');
}
async function runUpload(kind, file) {
  try { flash = await upload(kind, file); save(); } catch (e) { flash = e instanceof Error && !(e instanceof TypeError || e instanceof RangeError) ? e.message : 'This file could not be read. Use the template.'; wrong = true; }
  draw(); scrollTo(0, 0);
}
function assign(c) {
  const list = (name, people, inside) => `<section class="card"><h2>${name === 'staff' ? 'Doctors' : 'Students'} (${inside.length} in this course)</h2>${people.length > 15 ? `<input type="search" class="filter" data-list="pick-${name}" placeholder="Search by name or number" aria-label="Search">` : ''}<ul class="checklist tall" id="pick-${name}">${people.map(p => `<li><label><input type="checkbox" name="${name}" value="${p.id}" ${inside.includes(p.id) ? 'checked' : ''}> ${esc(p.name)} <small class="muted">${esc(p.no || p.faculty || '')}</small></label></li>`).join('')}</ul></section>`;
  return `${crumb('#/admin', 'Admin')}<h1><span class="code">${esc(c.code)}</span> ${esc(c.title)}</h1><p class="lead">Tick who teaches this course and who studies it. For many people at once, <a href="#/admin">upload an Excel file</a>.</p><form id="assign-form"><input type="hidden" name="course" value="${c.id}"><div class="grid2">${list('staff', S.staff, c.staff)}${list('students', S.students.filter(myStudent), c.students)}</div><button class="btn primary big">Save</button></form>`;
}

// ---------- devices: the same list, tasks and marks as the portal (app/devices.py, course.html, activity.html) ----------
// Nursovolt was made by Noureldin Elkohoky, who owns it. Its files are never edited here: new versions come from Noureldin.
const device = slug => D.devices.find(d => d.slug === slug), member = c => S.role === 'student' && c.students.includes(D.me);
const hasDevice = (c, slug) => device(slug) && (teaches(c) || (member(c) && c.devices.includes(slug)));
const task = id => S.tasks.find(t => t.id === +id), seesTask = t => teaches(course(t.course)) || (t.published && member(course(t.course)));
const worth = t => t.questions.reduce((n, q) => n + q.points, 0), answersOf = (t, i) => S.answers.filter(x => x.task === t.id && x.student === i);
const bestScore = (t, i) => { const all = answersOf(t, i); return all.length ? Math.max(...all.map(x => x.score)) : null; };
const right = (q, given) => { given = given.trim(); if (!given) return false; if (q.type === 'text') return given.toLowerCase() === q.correct.trim().toLowerCase();
  const g = Number(given.replace(',', '.')), c = Number(q.correct), t = q.tolerance.trim(); return Math.abs(g - c) <= (!t ? 1e-9 : t.endsWith('%') ? Math.abs(c) * parseFloat(t) / 100 : Math.abs(parseFloat(t))) + 1e-12; };
const trial = d => d.notice ? '<span class="pill warn">Trial</span>' : '';
const deviceRow = (c, d, on) => `<li class="device ${on ? 'on' : ''}"><div><b>${esc(d.name)}</b> ${trial(d)}<p>${esc(d.description)}</p>${d.notice ? `<p class="muted">${esc(d.notice)}</p>` : ''}<small class="muted">Developed by ${esc(d.author)}</small></div>
  <div class="row">${on ? `<a class="btn ${teaches(c) ? '' : 'primary'}" href="#/device/${c.id}/${d.slug}">Open</a>` : ''}${teaches(c) ? `<a class="btn" href="#/newtask/${c.id}/${d.slug}">+ Task</a><button class="btn ${on ? 'danger' : 'primary'}" data-act="device" data-id="${c.id}" data-slug="${d.slug}">${on ? 'Remove' : 'Add'}</button>` : ''}</div></li>`;
function deviceList(c) {
  const doc = teaches(c), mine = d => d.colleges.includes(c.faculty), on = d => c.devices.includes(d.slug), more = D.devices.filter(d => !on(d) && !mine(d));
  if (!doc && !c.devices.length) return '';
  return `<section class="card" id="devices"><h2>Devices</h2>${doc ? '<p class="muted">Add what your students should see in this course, and remove it at any time. Make a task to ask questions about a device.</p>' : ''}
  <ul class="devices">${D.devices.filter(d => on(d) || (doc && mine(d))).map(d => deviceRow(c, d, on(d))).join('')}</ul>
  ${doc ? `<details><summary>More devices in the library</summary><ul class="devices">${more.map(d => deviceRow(c, d, false)).join('') || '<li class="muted">Nothing more yet</li>'}</ul></details>` : ''}</section>`;
}
function taskList(c) {
  const doc = teaches(c), list = S.tasks.filter(t => t.course === c.id && seesTask(t)); if (!list.length && !doc) return '';
  return `<section class="card" id="device-tasks"><h2>Device tasks</h2><div class="scroll-x"><table><tr><th>Task</th><th>Device</th>${doc ? '<th>Status</th><th>Answers</th>' : '<th>Your best score</th>'}</tr>
  ${list.map(t => { const b = bestScore(t, D.me); return `<tr><td><a href="#/task/${t.id}">${esc(t.title)}</a></td><td>${esc(device(t.device).name)}</td>${doc ? `<td>${t.published ? '<span class="pill ok">published</span>' : '<span class="pill">draft</span>'}</td><td>${S.answers.filter(x => x.task === t.id).length}</td>` : `<td>${b === null ? '<span class="muted">not answered</span>' : `${num(b)} / ${num(worth(t))}`}</td>`}</tr>`; }).join('') || '<tr><td colspan="4" class="muted">No device tasks yet</td></tr>'}</table></div></section>`;
}
const RIGHTS = 'allow-scripts allow-same-origin allow-modals allow-downloads';
const deviceFrame = d => `<iframe data-device="${d.slug}" sandbox="${RIGHTS}" allow="autoplay; fullscreen" title="${esc(d.name)}"></iframe>`;
const deviceBox = (d, more) => `<div class="card preview">${deviceFrame(d)}<p class="muted small">Developed by <b>${esc(d.author)}</b></p></div>${more}`;
const newTab = (c, d) => `<a class="btn" href="#/device/${c.id}/${d.slug}/full" target="_blank" rel="opener">Open in a new tab</a>`;  // our own address: a colleague who gets this link must sign in
function devicePage(c, d, full) {
  if (full) return `<div class="device-page"><header><a href="#/device/${c.id}/${d.slug}">← ${esc(c.code)}</a><b>${esc(d.name)}</b><small>${d.notice ? 'Trial · ' : ''}Developed by ${esc(d.author)}</small></header>${deviceFrame(d)}</div>`;
  return `${crumb('#/course/' + c.id, c.code)}<div class="head-row"><h1>${esc(d.name)}</h1>${newTab(c, d)}</div>${d.notice ? `<p class="muted">${esc(d.notice)}</p>` : ''}<div class="${d.wide ? 'wide-device' : ''}">${deviceBox(d, '')}</div>`;
}
function taskPage(t) {
  const c = course(t.course), d = device(t.device), doc = teaches(c), mine = answersOf(t, D.me), last = mine[mine.length - 1], left = t.attempts ? t.attempts - mine.length : 1, unit = q => esc(q.unit);
  const box = doc ? `<h2>Questions</h2><ol>${t.questions.map(q => `<li>${esc(q.prompt)} <small class="muted">→ answer: ${esc(q.correct)} ${unit(q)}${q.tolerance ? ' ±' + esc(q.tolerance) : ''} · ${num(q.points)} pt</small></li>`).join('')}</ol>`
    : `${left > 0 ? `<h2>Your answer</h2><form id="task-answer" class="stack"><input type="hidden" name="task" value="${t.id}">${t.questions.map((q, i) => `<label>${i + 1}. ${esc(q.prompt)}<span class="answer"><input name="q${i}" ${q.type === 'number' ? 'inputmode="decimal"' : ''} required autocomplete="off">${q.unit ? `<span>${unit(q)}</span>` : ''}</span></label>`).join('')}<button class="btn primary">Submit</button>${t.attempts ? `<small class="muted">${left} attempt${left === 1 ? '' : 's'} left</small>` : ''}</form>` : '<p class="muted">You have used all your attempts.</p>'}
      ${last ? `<h3>Last attempt: ${num(last.score)} / ${num(worth(t))}</h3><ol class="results">${t.questions.map((q, i) => `<li class="${last.ok[i] ? 'ok' : 'bad'}">${esc(q.prompt)}<br>You: <b>${esc(last.given[i]) || '—'}</b> ${unit(q)} ${last.ok[i] ? '✔' : '✘'}${last.ok[i] ? '' : ` · correct: <b>${esc(q.correct)}</b> ${unit(q)}`}</li>`).join('')}</ol>` : ''}`;
  const all = S.answers.filter(x => x.task === t.id).sort((a, b) => b.at - a.at);
  return `${crumb('#/course/' + c.id, c.code)}<div class="head-row"><h1>${esc(t.title)}</h1>${doc ? `<button class="btn danger small" data-act="task-delete" data-id="${t.id}">Delete task</button>` : ''}</div>${t.instructions ? `<p class="instructions">${esc(t.instructions)}</p>` : ''}${d.notice ? `<p class="muted">${esc(d.notice)}</p>` : ''}
  <div class="${d.wide ? 'wide-device' : 'editor'}">${deviceBox(d, `<div class="card">${box}</div>`)}</div>
  ${doc ? `<section class="card"><h2>Submissions (${all.length})</h2><div class="scroll-x"><table><tr><th>Student</th><th>When</th><th>Score</th>${t.questions.map((q, i) => `<th>Q${i + 1}</th>`).join('')}</tr>${all.map(x => `<tr><td><a href="#/student/${x.student}">${esc(student(x.student).name)}</a></td><td>${when(x.at)}</td><td><b>${num(x.score)}</b> / ${num(worth(t))}</td>${x.given.map((g, i) => `<td class="${x.ok[i] ? 'ok' : 'bad'}">${esc(g) || '—'}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="9" class="muted">No submissions yet</td></tr>'}</table></div></section>` : ''}`;
}
const questionRow = (q = { prompt: '', type: 'number', correct: '', tolerance: '', unit: '', points: 1 }) => `<tr class="qrow"><td><textarea name="q_prompt" rows="2" aria-label="Question" placeholder="e.g. What is the heart rate?">${esc(q.prompt)}</textarea></td><td><select name="q_type" aria-label="Type"><option value="number" ${q.type === 'number' ? 'selected' : ''}>number</option><option value="text" ${q.type === 'text' ? 'selected' : ''}>text</option></select></td>
  <td><input name="q_correct" value="${esc(q.correct)}" size="10" aria-label="Correct answer"></td><td><input name="q_tolerance" value="${esc(q.tolerance)}" size="6" placeholder="1 or 2%" aria-label="Tolerance"></td><td><input name="q_unit" value="${esc(q.unit)}" size="5" aria-label="Unit"></td><td><input name="q_points" value="${num(q.points)}" size="3" aria-label="Points"></td><td><button type="button" class="link danger" data-act="q-remove" aria-label="Remove question">✕</button></td></tr>`;
const newTask = (c, d) => `${crumb('#/course/' + c.id, c.code)}<h1>New task: ${esc(d.name)}</h1><form id="task-form"><input type="hidden" name="course" value="${c.id}"><input type="hidden" name="device" value="${d.slug}">
  <section class="card stack"><label>Title <input name="title" required maxlength="120" value="${esc(d.name)} task"></label><label>Instructions for students <textarea name="instructions" rows="2"></textarea></label><label>Attempts allowed (0 = unlimited, as practice) <input type="number" name="attempts" min="0" max="50" value="1"></label></section>
  <section class="card"><h2>Questions</h2><p class="muted">Tolerance: blank = exact, 1 = ±1, 2% = ±2 %. The platform marks the answers by itself.</p><div class="scroll-x"><table class="qtable"><thead><tr><th>Question</th><th>Type</th><th>Correct answer</th><th>Tolerance</th><th>Unit</th><th>Points</th><th></th></tr></thead><tbody id="qbody">${d.questions.map(questionRow).join('') || questionRow()}</tbody></table></div><button type="button" class="btn small" data-act="q-add">+ Add question</button></section>
  <button class="btn primary big">Publish the task</button></form>`;
const myDevices = () => S.courses.filter(member).map(c => c.devices.length ? `<section class="card"><h2>Devices <small class="muted">${esc(c.code)}</small></h2><ul class="devices">${c.devices.map(s => deviceRow(c, device(s), true)).join('')}</ul></section>` : '').join('');

// The device's files are opened here, in the signed-in page, and handed to device-worker.js, which serves them to the frame.
const PACKS = {}, TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', mp3: 'audio/mpeg', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml' };
const allowed = slug => slug === '_sdk' || S.courses.some(c => hasDevice(c, slug)) || S.tasks.some(t => t.device === slug && seesTask(t));
async function deviceFile(path) {
  const cut = path.indexOf('/'), slug = path.slice(0, cut), name = path.slice(cut + 1); if (cut < 1 || !allowed(slug)) return null;
  const files = await (PACKS[slug] ||= getJson(`devices/${slug}.bin`).catch(x => { delete PACKS[slug]; throw x; })); if (!Object.hasOwn(files, name)) return null;
  return { type: TYPES[name.split('.').pop()] || 'text/plain; charset=utf-8', bytes: Uint8Array.from(atob(files[name]), c => c.charCodeAt(0)).buffer };
}
let worker;
const ready = () => worker ||= (async () => {
  navigator.serviceWorker.addEventListener('message', ev => { if (ev.data?.device) deviceFile(ev.data.device).catch(() => null).then(f => ev.ports[0].postMessage(f)); }); navigator.serviceWorker.startMessages();
  const reg = await navigator.serviceWorker.register('device-worker.js', { scope: 'device/' }), w = reg.active || reg.waiting || reg.installing;
  if (w.state !== 'activated') await new Promise((ok, no) => w.addEventListener('statechange', () => { if (w.state === 'activated') ok(); if (w.state === 'redundant') no(); }));
})();
function openDevices() {
  for (const f of app.querySelectorAll('iframe[data-device]')) { const d = device(f.dataset.device);
    (navigator.serviceWorker ? ready() : Promise.reject()).then(() => { if (f.isConnected) f.src = `device/${d.slug}/${d.entry}?params=${encodeURIComponent(JSON.stringify(d.params))}`; })
      .catch(() => { worker = null; f.outerHTML = '<p class="flash flash-error">This browser window can\'t open devices. Use Chrome, Edge or Safari, in a normal window (not a private one).</p>'; }); }
}
addEventListener('message', ev => { const d = ev.data; if (d?.type !== 'widget:height') return; const f = [...app.querySelectorAll('iframe[data-device]')].find(x => x.contentWindow === ev.source); if (f && !device(f.dataset.device).wide) f.style.height = Math.min(Math.max(+d.height || 0, 200), 1400) + 'px'; });

function coursePage(c) {
  const doc = S.role === 'doctor', list = activities().filter(e => e.course === c.id && seen(e)), people = c.students.map(student);
  return `${crumb('#/courses', 'My courses')}<h1><span class="code">${esc(c.code)}</span> ${esc(c.title)}</h1><p class="muted">${esc(c.faculty)}</p>
  ${c.devices.length ? deviceList(c) + taskList(c) : ''}
  ${doc && c.groups.length ? `<details class="card" id="groups"><summary>Groups (${c.groups.length})</summary>${c.groups.map(g => `<h3>${esc(g.name)} · ${g.members.length} students</h3><p class="muted">${g.members.map(i => esc(student(i).name)).join(', ')}</p>`).join('')}</details>` : ''}
  ${doc ? `<details class="card"><summary>${people.length} students</summary><ul>${people.map(s => `<li><a href="#/student/${s.id}">${esc(s.name)}</a> <small class="muted">${s.no}</small></li>`).join('')}</ul></details>` : ''}
  <section class="card"><div class="head-row"><h2>Training, assignments and exams</h2>${doc ? `<span class="row"><a class="btn" href="#/grades/${c.id}" id="gradebook">Gradebook</a>${NURSING ? '' : `<a class="btn primary" href="#/new/${c.id}" id="new-exam">+ New activity</a>`}</span>` : ''}</div>
  <div class="scroll-x"><table><tr><th>Title</th><th>Type</th>${doc ? '<th>For</th>' : ''}<th>Closes</th><th>Time</th><th>Status</th></tr>
  ${list.map(e => { const all = mineOf(e), mine = all.find(a => !a.end) || best(all);
    const st = doc ? (!e.published ? '<span class="pill">Draft</span>' : isOpen(e) ? '<span class="pill ok">Open now</span>' : '<span class="pill">Not open</span>')
      : mine ? pill(status(mine)) : isOpen(e) ? '<span class="pill ok">Open now</span>' : '<span class="pill">Not open</span>';
    return `<tr><td><a href="#/exam/${e.id}">${esc(e.title)}</a></td><td>${kind(e)}</td>${doc ? `<td>${esc(forWhom(e))}</td>` : ''}<td>${when(e.closes)}</td><td>${e.minutes} min</td><td>${st}</td></tr>`; }).join('')}
  ${list.length ? '' : '<tr><td colspan="7" class="muted">Nothing here yet</td></tr>'}</table></div></section>${c.devices.length ? '' : deviceList(c) + taskList(c)}`;
}

function rowsOf(e) {
  return audience(e).map(student).sort((a, b) => a.name.localeCompare(b.name)).map(s => { const all = S.attempts.filter(a => a.exam === e.id && a.student === s.id); return { s, a: all.find(a => !a.end) || best(all) }; });
}

function dashboard(e) {
  const rows = rowsOf(e), done = rows.filter(r => r.a && r.a.end), open = isOpen(e);
  const avg = done.length ? num(Math.round(done.reduce((t, r) => t + markOf(r.a), 0) / done.length * 10) / 10) : '—';
  const stage = {}; done.forEach(({ a }) => a.plan.forEach((p, no) => p.steps.forEach(s => (stage[s] ||= []).push(a.answers[no + '|' + s]?.score || 0))));
  const bars = Object.keys(D.steps).filter(s => stage[s]).map(s => [D.steps[s][0], Math.round(stage[s].reduce((x, y) => x + y, 0) / stage[s].length)]);
  return `${toCourse(e)}
  <div class="head-row"><h1>${esc(e.title)} ${kind(e)} <span class="pill ${open ? 'ok' : ''}">${!e.published ? 'Draft' : open ? 'Open now' : 'Not open'}</span></h1>
    <button class="btn primary" data-act="export" data-id="${e.id}">Download for Excel</button></div>
  <p class="muted">${when(e.opens)} to ${when(e.closes)} · ${e.minutes} minutes · ${e.mode === 'random' ? `${e.count} random cases per student from ${e.cases.length}` : `${e.cases.length} case${e.cases.length === 1 ? '' : 's'}, same for everyone`}</p>
  <p class="published">Published to <b>${e.group ? esc(forWhom(e)) : 'everyone in the course'}</b>: ${rows.length} students. They find it on their home page when they sign in, so there is nothing to send.</p>
  ${open ? `<details class="muted"><summary>Need a direct link for the college platform?</summary><div class="share"><label>Direct link <input id="link" readonly value="${esc(location.href.split('#')[0])}#/exam/${e.id}"></label><button type="button" class="btn" data-act="copy">Copy link</button><small class="muted">Paste it in the college platform or WhatsApp. It opens this activity directly.</small></div></details>` : ''}
  <div class="stats">
    <div><b>${rows.filter(r => r.a).length}<small> / ${rows.length}</small></b><span>Students entered</span></div>
    <div><b>${rows.filter(r => r.a && !r.a.end).length}</b><span>In the exam now</span></div>
    <div><b>${done.length}</b><span>Finished</span></div>
    <div><b>${avg}<small> / ${e.marks}</small></b><span>Average mark</span></div>
    <div><b>${done.filter(r => passed(r.a)).length}<small> / ${done.length}</small></b><span>Passed</span></div></div>
  <section class="card"><h2>Student records</h2><div class="scroll-x"><table class="records">
  <tr><th>Student</th><th>Status</th><th>Last login</th><th>Entered</th><th>Finished</th><th>Time taken</th><th>Mark</th><th>Critical errors</th><th></th></tr>
  ${rows.map(({ s, a }) => `<tr><td><a href="#/student/${s.id}">${esc(s.name)}</a><br><small class="muted">${s.no}</small></td><td>${pill(status(a))}${a && !a.end ? `<br><small class="muted">${Object.keys(a.answers).length} answered</small>` : ''}</td>
    <td>${when(S.logins[s.id], 1)}</td><td>${a ? when(a.start, 1) : '—'}</td><td>${a ? when(a.end, 1) : '—'}</td><td>${a ? dur((a.end || NOW()) - a.start) : '—'}</td>
    <td>${a && a.end ? `<b>${num(markOf(a))}</b> / ${e.marks}<br><small class="${passed(a) ? 'good' : 'danger'}">${passed(a) ? 'Pass' : 'Fail'}</small>` : '—'}</td>
    <td>${a && a.end ? a.crit : '—'}</td><td>${a ? `<a href="#/result/${a.id}">Answers</a>` : ''}</td></tr>`).join('')}</table></div>
  <small class="muted">${e.kind === 'training' ? "Training doesn't count for marks. " : ''}Passing needs ${e.pass}% and no critical safety error.</small></section>
  ${bars.length ? `<section class="card" id="stages"><h2>Where students did well and where they struggled</h2><div class="bars">${bars.map(([n, v]) => `<div class="bar ${v < e.pass ? 'weak' : ''}"><span>${n}</span><div><i style="width:${v}%"></i></div><b>${v}%</b></div>`).join('')}</div>
  <small class="muted">Average score in each stage. Stages below the ${e.pass}% pass mark are in orange.</small></section>` : ''}
  <section class="card"><h2>Cases</h2><ul class="picked">${e.cases.map(id => `<li><a href="#/case/${id}">${esc(info(id).title)}</a><small class="muted">${info(id).difficulty} · ${info(id).type}</small></li>`).join('')}</ul></section>`;
}

function startPage(e) {
  const all = mineOf(e), a = all.find(x => !x.end), done = best(all), left = (e.attempts || 1) - all.length, n = e.mode === 'random' ? e.count : e.cases.length;
  return `${toCourse(e)}<div class="card start"><h1>${esc(e.title)} ${kind(e)}</h1>${e.instructions ? `<p class="instructions">${esc(e.instructions)}</p>` : ''}
  <dl class="facts"><div><dt>Cases</dt><dd>${n}</dd></div><div><dt>Time</dt><dd>${e.minutes} min</dd></div><div><dt>Marks</dt><dd>${e.marks}</dd></div></dl>
  ${done ? `<p>You finished${all.length > 1 ? ` ${all.filter(x => x.end).length} times. Best mark:` : '.'} <b>${num(markOf(done))} / ${e.marks}</b> · <a href="#/result/${done.id}">View result</a></p>` : ''}
  ${a ? `<p>The clock is running.</p><a class="btn primary big" href="#/take/${a.id}">Continue</a>`
    : isOpen(e) && left > 0 ? `<ul class="rules"><li>The clock starts when you press the button.</li><li>Every answer is final. You can't go back to a question.</li><li>Unanswered questions get zero.</li>${e.feedback ? '<li>You see if you were right, and why, after every step.</li>' : ''}<li>${e.kind === 'training' ? "This is training. It doesn't count for marks." : 'You see your result when you finish.'}</li></ul><button class="btn primary big" data-act="start" data-id="${e.id}">${done ? 'Try again' : e.kind === 'exam' ? 'Start the exam' : 'Start'}</button>`
    : done ? '' : '<p class="pill">This is closed</p>'}</div>`;
}

function take(a) {
  const now = stepNow(a); if (a.end || !now) { finish(a, 'submitted'); return go('#/result/' + a.id), ''; }
  const [no, step] = now, c = kase(a.plan[no].case_id), p = c.patient, asked = a.asked[no] || [], [stage, question] = D.steps[step];
  const say = (t, me) => `<div class="bubble ${me ? 'me' : ''}" dir="auto">${esc(t)}</div>`, lastAsked = c.history[asked[asked.length - 1]];
  const face = (who, label) => `<figure class="face ${who}"><figcaption>${label}</figcaption><img src="${c.scene[who]}" alt="" referrerpolicy="no-referrer"></figure>`;
  const at = D.stages.findIndex(([, steps]) => steps.includes(step)), shelf = step === 'medicine', order = a.plan[no].order[step];
  const people = `${c.scene.patient ? face('pharmacist', 'Pharmacist (you)') + face('patient', 'Patient') : ''}<span class="step">Stage ${at + 1} of 7</span>`;
  const bar7 = `<ol class="stages" aria-label="Stages">${D.stages.map(([name], i) => `<li class="${i < at ? 'done' : i === at ? 'now' : 'locked'}" ${i === at ? 'aria-current="step"' : ''}><i>${i < at ? '✓' : i + 1}</i><span>${name}</span></li>`).join('')}</ol>`;
  const n = (order || []).length, several = c.need > 1, goods = shelf ? [...order.slice(0, -1).map((o, i) => ({ ...c.options.medicine[o], i })), ...(a.plan[no].stock || []).map((k, i) => ({ ...D.pool[k], i: n + i }))].sort((x, y) => x.text.toLowerCase() < y.text.toLowerCase() ? -1 : 1) : [];
  const pack = x => `<label class="pack" title="${esc(x.text)}"><input type="${several ? 'checkbox' : 'radio'}" name="choice" form="answer" value="${x.i}" ${several ? '' : 'required'} data-name="${esc(x.text)}" aria-label="${esc(x.text)}">${x.image ? `<img src="${x.image}" alt="">` : '<span class="plain">Rx</span>'}<b>${esc(x.dose || x.brand)}</b><span>${x.dose ? esc(x.brand) : ''}</span><small>${esc(x.kind)}</small></label>`;
  const racks = () => Object.entries(D.signs).map(([area, [ar, en]]) => { const here = goods.filter(x => x.bay === area);
    return here.length ? `<fieldset class="rack ${area}"><legend class="sign"><bdi>${ar}</bdi> <bdi>${esc(en)}</bdi></legend><div class="packs">${here.map(pack).join('')}</div></fieldset>` : ''; }).join('');
  const counter = shelf ? `<section class="scene open-shelf" aria-label="Pharmacy shelves">${D.canopy}<div class="ask-bar"><h1>${question}</h1><span>${several ? 'This patient may need more than one medicine' : 'Pick one medicine from the shelves'}</span></div><div class="racks">${racks()}</div>${c.scene.patient ? `<div class="front" aria-hidden="true">${D.front}${people}</div>` : ''}</section>`
    : c.scene.patient ? `<section class="scene ${step === 'history' ? 'first' : ''} ${step === 'history' || step === 'counsel' ? 'talking' : ''}" data-speaks="${{ history: 'patient', counsel: 'pharmacist' }[step] || ''}" aria-label="At the pharmacy counter">
    <div class="stagebox">${D.room}${people}</div>
    <div class="talk" data-patient="${esc(lastAsked ? lastAsked.reply : p.quote)}" data-pharmacist="${esc(lastAsked ? lastAsked.ask : D.greeting)}">${lastAsked ? say(lastAsked.ask, 1) + say(lastAsked.reply) : say(p.quote)}</div></section>` : '';
  const last = exam(a.exam).feedback && a.last ? a.answers[a.last] : null;
  const verdict = last ? `<section class="card verdict ${last.score >= 100 ? 'right' : last.score > 0 ? 'part' : 'wrong'}" role="status"><b>${last.score >= 100 ? 'Correct' : last.score > 0 ? `Partly right: ${num(last.score)}%` : 'Wrong'}${last.crit ? ', and this is a critical safety error' : ''}</b><span class="muted">${D.steps[a.last.split('|')[1]][0]}</span>
    ${last.score < 100 && !a.last.endsWith('history') ? `<p class="pre" dir="auto"><b>The right answer:</b> ${esc(last.expected)}</p>` : ''}${last.why ? `<p class="pre why" dir="auto"><b>Why:</b> ${esc(last.why)}</p>` : ''}</section>` : '';
  return `${bar7}<div class="sit ${counter ? 'at-counter' : ''} ${shelf ? 'at-shelf' : ''}">${shelf ? `<div class="told">${verdict}</div>` : ''}${counter}<details class="card patient" ${innerWidth > 800 || step === 'history' ? 'open' : ''}><summary>The patient</summary>
    <p><b>${esc(p.who)}</b><br><span class="muted">${esc(p.weight)}</span></p>${say(p.quote)}
    ${p.rx.length ? `<h3>Prescription</h3><ol class="rx">${p.rx.map(i => `<li><b>${esc(i.name)}</b><br><small>${esc(i.ingredient)}</small><br><span dir="auto">${esc(i.directions)}</span></li>`).join('')}</ol>` : ''}
    ${asked.length ? `<h3>What you asked</h3>${asked.map(i => say(c.history[i].ask, 1) + say(c.history[i].reply)).join('')}` : ''}</details>
  <div class="work">${shelf ? '' : verdict}<section class="card"><p class="stage">${stage}${at ? '' : ` <small class="muted">Page ${D.stages[0][1].indexOf(step) + 1} of 4</small>`}</p>${shelf ? '<h2>Selected from the shelf</h2>' : `<h1>${question}</h1>`}
  ${step === 'history' ? `<div class="asks">${c.history.map((h, i) => asked.includes(i) ? '' : `<button class="ask" data-act="ask" data-i="${i}" dir="auto">${esc(h.ask)}</button>`).join('') || '<p class="muted">You asked everything.</p>'}</div>
    <button class="btn primary big" data-act="asked">Done asking, continue</button>`
  : shelf ? `<form id="answer"><p class="selected" id="selected" role="status">Nothing yet. Press ${several ? 'the medicines' : 'a medicine'} on the shelves.</p><label class="option none"><input type="${several ? 'checkbox' : 'radio'}" name="choice" value="${n - 1}" ${several ? '' : 'required'} data-none data-name="Do not dispense any medicine"><span class="text">🚫 No medication dispensed (referral or advice only)</span></label>
    <button class="btn primary big">Confirm selection</button> <small class="muted">You can't change it after this.</small></form>`
  : `<form id="answer"><div class="options">${order.map((o, i) => `<label class="option"><input type="radio" name="choice" value="${i}" required><span class="text" dir="auto">${esc(c.options[step][o].text)}</span></label>`).join('')}</div>
    <button class="btn primary big">Confirm answer</button> <small class="muted">You can't change it after this.</small></form>`}</section></div></div>`;
}

// The next case in the order of the simulation page: same disease and level first, then the next level, disease and category.
function caseAfter(id) {
  const levels = Object.keys(D.minutes), all = Object.keys(D.index).map(info).filter(c => c.ready).sort((a, b) => a.cat - b.cat || a.dis - b.dis || levels.indexOf(a.difficulty) - levels.indexOf(b.difficulty) || a.title.localeCompare(b.title, 'en', { numeric: true }));
  return all[(all.findIndex(c => c.id === id) + 1) % all.length].id;
}
const after = (a, e) => `<nav class="after" aria-label="What next">${e.kind === 'practice' ? `<button class="btn big primary" data-act="simulate" data-id="${caseAfter(e.cases[0])}">Next case</button><button class="btn big" data-act="simulate" data-id="${e.cases[0]}">Try this case again</button>`
  : isOpen(e) && mineOf(e).length < e.attempts ? `<a class="btn big primary" href="#/exam/${e.id}">Try again</a>` : ''}<a class="btn big" href="#/home">Exit</a></nav>`;

function result(a) {
  const e = exam(a.exam), doc = S.role === 'doctor', open = doc || e.feedback, s = student(a.student), ok = a.end && passed(a);
  return `${e.kind === 'practice' ? (doc ? crumb('#/student/' + s.id, s.name) : crumb('#/sim', 'Clinical simulation')) : crumb('#/exam/' + e.id, e.title)}<div class="card">${doc ? `<h1><a href="#/student/${s.id}">${esc(s.name)}</a> <small class="muted">${s.no}</small></h1>` : `<h1>${e.kind === 'exam' ? 'Exam finished' : 'Finished'}</h1><p class="published">Your doctor already has this mark, your times and every answer. To see it, log out and sign in as the doctor on this device.</p>`}
  <dl class="facts">${a.end ? `<div><dt>Mark</dt><dd>${num(markOf(a))} / ${e.marks}</dd></div><div><dt>Result</dt><dd class="${ok ? 'good' : 'danger'}">${ok ? 'Pass' : 'Fail'}</dd></div><div><dt>Critical errors</dt><dd>${a.crit}</dd></div>` : ''}
  <div><dt>Entered</dt><dd>${clockOf(a.start)}</dd></div><div><dt>Finished</dt><dd>${clockOf(a.end)}</dd></div><div><dt>Time taken</dt><dd>${dur((a.end || NOW()) - a.start)}</dd></div><div><dt>Status</dt><dd>${status(a)}</dd></div></dl>
  ${a.crit ? '<p class="danger">A critical safety error means it isn\'t passed, whatever the mark.</p>' : ''}
  ${open ? '' : '<p class="muted">The correct answers appear here after the exam closes. To see what the doctor sees now, log out and sign in as the doctor on this device.</p>'}</div>
  ${a.plan.map((p, no) => `<section class="card"><div class="head-row"><h2>Case ${no + 1}${open ? ': ' + esc(info(p.case_id).title) : ''}</h2><b>${num(Math.round(caseScore(a, no) * 10) / 10)}%</b></div><p class="muted">Press a line to open the answer${open ? ' and its explanation' : ''}.</p><ol class="answers">
  ${p.steps.map(st => { const x = a.answers[no + '|' + st];
    return `<li class="${!x ? 'unanswered' : x.score >= 100 ? 'right' : x.score > 0 ? 'part' : 'wrong'}"><details ${doc ? 'open' : ''}><summary class="head-row"><span class="stage">${D.steps[st][0]}</span><b>${!x ? 'Not answered' : x.score >= 100 ? 'Correct' : x.score > 0 ? `Partly: ${num(x.score)}%` : 'Wrong'}${x && x.crit ? ' · critical safety error' : ''}</b></summary>
    ${x ? `<p dir="auto" class="pre">${esc(x.given)}</p>${open && x.score < 100 ? `<p class="muted pre" dir="auto"><b>${st === 'history' ? 'Essential questions' : 'Correct answer'}:</b> ${esc(x.expected)}</p>` : ''}${open && x.why ? `<p class="pre why" dir="auto"><b>Why:</b> ${esc(x.why)}</p>` : ''}` : '<p class="muted">You did not answer this one.</p>'}</details></li>`; }).join('')}</ol></section>`).join('')}${doc ? '' : after(a, e)}`;
}

function record(s) {
  const list = S.attempts.filter(a => a.student === s.id).sort((a, b) => b.start - a.start), tasks = S.tasks.filter(t => teaches(course(t.course)) && t.published && course(t.course).students.includes(s.id));
  return `${crumb('#/courses', 'My courses')}<h1>${esc(s.name)}</h1><p class="muted">${s.no} · last login ${when(S.logins[s.id])}</p><section class="card"><h2>Records</h2><div class="scroll-x"><table>
  <tr><th>Title</th><th>Type</th><th>Course</th><th>Entered</th><th>Finished</th><th>Time taken</th><th>Status</th><th>Mark</th><th></th></tr>${list.map(a => `<tr><td><a href="#/${exam(a.exam).kind === 'practice' ? 'result/' + a.id : 'exam/' + a.exam}">${esc(exam(a.exam).title)}</a></td><td>${kind(exam(a.exam))}</td><td>${esc(courseOf(exam(a.exam)).code)}</td><td>${when(a.start)}</td><td>${when(a.end)}</td><td>${a.end ? dur(a.end - a.start) : '—'}</td><td>${status(a)}</td>
  <td>${a.end ? `<b>${num(markOf(a))}</b> / ${exam(a.exam).marks} <small class="${passed(a) ? 'good' : 'danger'}">${passed(a) ? 'Pass' : 'Fail'}</small>` : '—'}</td><td><a href="#/result/${a.id}">Answers</a></td></tr>`).join('') || '<tr><td colspan="9" class="muted">Nothing done yet</td></tr>'}</table></div></section>${tasks.length ? `<section class="card"><h2>Device tasks</h2><div class="scroll-x"><table><tr><th>Task</th><th>Course</th><th>Best mark</th></tr>${tasks.map(t => { const m = bestScore(t, s.id); return `<tr><td><a href="#/task/${t.id}">${esc(t.title)}</a></td><td>${esc(course(t.course).code)}</td><td>${m === null ? '<span class="muted">Not answered</span>' : `<b>${num(m)}</b> / ${num(worth(t))}`}</td></tr>`; }).join('')}</table></div></section>` : ''}`;
}

function grades(c) {
  const list = activities().filter(e => e.course === c.id && e.published).sort((a, b) => a.opens - b.opens), tasks = S.tasks.filter(t => t.course === c.id && t.published);
  return `${crumb('#/course/' + c.id, c.code)}<div class="head-row"><h1>Gradebook</h1><button class="btn primary" data-act="grades" data-id="${c.id}">Download for Excel</button></div><section class="card"><div class="scroll-x"><table class="records">
  <tr><th>Student</th>${list.map(e => `<th><a href="#/exam/${e.id}">${esc(e.title)}</a><br>${e.kind === 'training' ? 'training' : 'out of ' + e.marks}</th>`).join('')}${tasks.map(t => `<th><a href="#/task/${t.id}">${esc(t.title)}</a><br>${t.attempts ? 'out of ' + num(worth(t)) : 'practice'}</th>`).join('')}<th>Total</th></tr>
  ${c.students.map(student).sort((a, b) => a.name.localeCompare(b.name)).map(s => { let total = 0, outOf = 0; const cells = list.map(e => { if (!audience(e).includes(s.id)) return '<td><small class="muted">other group</small></td>';
    if (e.kind !== 'training') outOf += e.marks; const a = best(S.attempts.filter(x => x.exam === e.id && x.student === s.id));
    if (a && e.kind !== 'training') total += markOf(a); return `<td>${a ? `<a href="#/result/${a.id}">${e.kind === 'training' ? 'Done' : num(markOf(a))}</a>` : '<span class="muted">—</span>'}</td>`; }).join('') + tasks.map(t => { const m = bestScore(t, s.id); if (t.attempts) { outOf += worth(t); total += m || 0; } return `<td>${m === null ? '<span class="muted">—</span>' : num(m)}</td>`; }).join('');
    return `<tr><td><a href="#/student/${s.id}">${esc(s.name)}</a><br><small class="muted">${s.no}</small></td>${cells}<td><b>${num(total)}</b> / ${outOf}</td></tr>`; }).join('')}
  </table></div><small class="muted">The best attempt counts. Training, and device tasks with unlimited attempts, are shown but never added to the total. A dash counts as zero.</small></section>`;
}

// category > disease > level > case, the same path as in Ziad's app. Students start a simulation, doctors open the case with its answers.
function simulation(parts) {
  const doc = S.role === 'doctor', base = doc ? '#/cases' : '#/sim', cats = Object.keys(D.tree), category = cats[parts[0]], list = category ? Object.keys(D.tree[category]) : [], disease = list[parts[1]];
  const levels = disease ? D.tree[category][disease] : {}, level = levels[parts[2]] ? parts[2] : '', all = Object.keys(D.index).map(info);
  const sum = l => Object.values(l).reduce((a, b) => a + b, 0), many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const link = (href, text, small) => `<a class="choice" href="${base}/${href}"><b>${esc(text)}</b><small>${small}</small></a>`;
  const step = (n, name, chosen, href, open) => `<div class="path-step ${chosen ? 'done' : open ? 'open' : 'locked'}"><i>${chosen ? '✓' : n}</i><span><b>${name}</b><small>${esc(chosen || (open ? 'Choose one' : 'Locked'))}</small></span>${chosen ? `<a class="btn small" href="${base}${href}">Change</a>` : ''}</div>`;
  const cases = level ? all.filter(c => c.disease === disease && c.category === category && c.difficulty === level).sort((a, b) => a.title.localeCompare(b.title, 'en', { numeric: true })) : [], ready = all.filter(c => c.ready).length;
  return `<h1>${doc ? 'Case library' : 'Clinical simulation'}</h1><p class="muted">${cats.length} categories, ${cats.reduce((t, c) => t + Object.keys(D.tree[c]).length, 0)} diseases, ${all.length.toLocaleString('en')} cases. ${ready.toLocaleString('en')} are ready, and the others are being corrected.${doc ? '' : " Practice doesn't count for marks."}</p>
  <section class="card path">${step(1, 'Therapeutic category', category, '', true)}${category ? '' : `<div class="choices">${cats.map((c, i) => link(i, c, `${many(Object.keys(D.tree[c]).length, 'disease')} · ${many(Object.values(D.tree[c]).reduce((x, l) => x + sum(l), 0), 'case')}`)).join('')}</div>`}
  ${step(2, 'Disease', D.names[disease], '/' + parts[0], category)}${category && !disease ? `<div class="choices">${list.map((d, i) => link(`${parts[0]}/${i}`, D.names[d], many(sum(D.tree[category][d]), 'case'))).join('')}</div>` : ''}
  ${step(3, 'Difficulty level', level, `/${parts[0]}/${parts[1]}`, disease)}${disease && !level ? `<div class="choices">${Object.entries(levels).filter(([, n]) => n).map(([l, n]) => link(`${parts[0]}/${parts[1]}/${l}`, l, many(n, 'case'))).join('')}</div>` : ''}
  ${step(4, 'Clinical case', '', '', level)}${level ? `<div class="choices wide">${cases.map(c => `<div class="choice ${c.ready ? '' : 'off'}"><b>${esc(c.title)}</b><small>${c.difficulty} · ${c.type} · ${D.minutes[c.difficulty]} minutes</small>${!c.ready ? '<small>Being corrected: parts of this case disagree with each other.</small>' : doc ? `<a class="btn small" href="#/case/${c.id}">Open the case</a>` : `<button class="btn primary" data-act="simulate" data-id="${c.id}">Start simulation</button>`}</div>`).join('')}</div>` : ''}</section>`;
}
function simulate(c) {
  let e = S.exams.find(x => x.kind === 'practice' && x.cases[0] === c.id);
  if (!e) { e = { id: Math.max(...S.exams.map(x => x.id)) + 1, course: S.courses.find(k => k.students.includes(D.me)).id, group: null, title: c.title, instructions: '', kind: 'practice', feedback: true, attempts: 1e6, opens: NOW(), closes: NOW() + 1e12, minutes: D.minutes[c.difficulty], mode: 'same', count: 0, marks: 100, pass: 70, show: 'end', published: true, cases: [c.id] }; S.exams.push(e); }
  return mineOf(e).find(a => !a.end) || start(e);
}

function casePage(c) {
  return `${crumb(`#/cases/${Object.keys(D.tree).indexOf(c.category)}/${Object.keys(D.tree[c.category]).indexOf(c.disease)}/${c.difficulty}`, 'Case library')}<h1>${esc(c.title)}</h1><p class="muted">${esc(c.category)} · ${c.difficulty} · ${c.type}</p>
  <section class="card"><h2>${esc(c.patient.who)} · ${esc(c.patient.weight)}</h2><p dir="auto">${esc(c.patient.quote)}</p><p class="muted" dir="rtl" lang="ar">${esc(c.patient.arabic)}</p><h3>History questions</h3>
  <ul>${c.history.map(h => `<li><span dir="auto">${esc(h.ask)}</span>${h.required ? ' <b class="good">(essential)</b>' : ''}<br><span dir="auto">${esc(h.reply)}</span><br><span class="muted" dir="rtl" lang="ar">${esc(h.arabic)}</span></li>`).join('')}</ul></section>
  <section class="card"><h2>Questions and answers</h2>${c.steps.slice(1).map(s => `<h3>${D.steps[s][0]}</h3><ul class="keys">${c.options[s].map(o => `<li class="${o.ok ? 'right' : ''}" dir="auto"><span class="pre">${esc(o.text)}</span>${o.ok ? ' <b class="good">✓ correct</b>' : o.crit ? ' <b class="danger">critical error</b>' : ''}</li>`).join('')}</ul>`).join('')}</section>`;
}

const localInput = t => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
let picked = new Set();
function newExam(c) {
  return `${crumb('#/course/' + c.id, c.code)}<h1>New activity <span class="code">${esc(c.code)}</span></h1><form id="exam-form"><input type="hidden" name="course" value="${c.id}"><fieldset class="kinds"><legend>What is it?</legend>
  ${[['training', "Right or wrong after every step. Doesn't count for marks."], ['assignment', 'Done before a deadline, with a mark.'], ['exam', 'Timed. The result shows only at the end.']].map(([k, t]) => `<label><input type="radio" name="kind" value="${k}" ${k === 'exam' ? 'checked' : ''}><span><b>${KINDS[k]}</b>${t}</span></label>`).join('')}</fieldset><div class="grid2"><section class="card stack"><h2>Details</h2>
  <label>Title <input name="title" required maxlength="80" placeholder="e.g. Assignment 2"></label>
  <div class="pair"><label>Opens <input type="datetime-local" name="opens" required value="${localInput(NOW() - 60000)}"></label><label>Closes <input type="datetime-local" name="closes" required value="${localInput(NOW() + 864e5)}"></label></div>
  <div class="pair"><label>Time per student (minutes) <input type="number" name="minutes" min="1" max="600" value="10" required><small class="muted">Filled in for you: 5 minutes for an easy case, 6 intermediate, 7 difficult.</small></label><label>Total marks <input type="number" name="marks" min="1" max="1000" value="20" required></label></div></section>
  <section class="card stack"><h2>Settings</h2><fieldset><legend>Cases</legend><label class="inline"><input type="radio" name="mode" value="same" checked> Same cases for every student</label>
  <label class="inline"><input type="radio" name="mode" value="random"> Random cases for each student</label><label class="inline indent" id="random-count" hidden>Cases per student <input class="num" type="number" name="count" min="1" value="1"></label></fieldset>
  <label>Who is it for? <select name="group"><option value="">Everyone in the course (${c.students.length})</option>${c.groups.map(g => `<option value="${g.id}">${esc(g.name)} (${g.members.length})</option>`).join('')}</select></label>
  <p class="muted" id="kind-note">The result shows at the end. Correct answers stay hidden until it closes.</p><button class="btn primary big">Publish</button></section></div>
  <section class="card"><h2>Choose cases (<span id="count">0</span> added)</h2><input type="search" class="filter" data-list="pick-case" placeholder="Search disease, category or level" aria-label="Search cases"><ul class="picked scroll-list" id="pick-case">${Object.keys(D.index).map(info).filter(c => c.ready).map(c => `<li><a href="#/case/${c.id}" target="_blank">${esc(c.title)}</a><small class="muted">${esc(c.category)} · ${c.difficulty}</small><button type="button" class="btn small" data-act="pick" data-id="${c.id}" aria-pressed="false">Add</button></li>`).join('')}</ul></section></form>`;
}

// ---------- frame and routing ----------
function frame(taking) {
  document.body.classList.toggle('home', !S.role); document.body.classList.remove('side-open');
  if (!S.role) { bar.innerHTML = ''; side.hidden = moving.hidden = true; return; }
  const doc = S.role === 'doctor', [no, step] = (taking && stepNow(taking)) || [0, 'history'];
  bar.innerHTML = (taking ? `<header class="exambar"><div><b>${esc(exam(taking.exam).title)}</b><span>Case ${no + 1} of ${taking.plan.length} · Question ${taking.plan[no].steps.indexOf(step) + 1}</span></div><div class="clock" id="clock" role="timer"></div><button class="btn small" data-act="finish">Finish</button></header>`
    : `<header class="topbar"><button class="burger" type="button" aria-label="Menu" aria-controls="side">☰</button><a class="brand" href="#/${{ admin: 'admin', student: 'home' }[S.role] || 'courses'}">EGY<span>DISPENSE</span></a>
      <div class="who"><span>${doc ? S.staff.find(d => d.id === DOCTOR).name : S.role === 'admin' ? (MINE ? MINE.replace('Faculty of ', '') + ' office' : 'IT Office') : esc(student(D.me).name)} <small class="role role-${doc ? 'instructor' : S.role}">${MINE ? 'admin' : ROLE[S.role]}</small></span><button class="switch" data-act="out">Log out</button></div></header>`)
    + (taking ? '' : `<div class="demo-note">Demo with invented students.<button class="link" data-act="reset">Start over</button></div>`);
  const page = location.hash.split('/')[1], item = ([to, icon, text]) => `<a href="#/${to}" ${page === to ? 'aria-current="page"' : ''}><i>${icon}</i>${text}</a>`;
  side.hidden = !!taking; moving.hidden = !!taking || S.role !== 'student' || NURSE;  // the bar counts pharmacy cases
  side.innerHTML = { student: [['home', '🏠', 'Home'], ['sim', '🩺', 'Clinical Simulation'], ['courses', '🎓', 'My courses'], ['study', '📖', 'Study &amp; Review'], ['progress', '📈', 'My Progress'], ['about', 'ℹ️', 'About']],
    doctor: [['courses', '🎓', 'My courses'], ['cases', '🗂️', 'Case library'], ['study', '📖', 'Study &amp; Review'], ['about', 'ℹ️', 'About']], admin: [['admin', '🛠️', 'Admin'], ['study', '📖', 'Study &amp; Review'], ['about', 'ℹ️', 'About']] }[S.role].filter(([to]) => !NURSING || !['home', 'sim', 'study', 'progress', 'cases'].includes(to)).map(item).join('');  // no nursing cases yet
}

function draw() {
  clearInterval(timer); closeLate();
  let [, page, id] = location.hash.split('/');
  if (page === 'monitor') { page = 'device'; id = D.monitor; history.replaceState(null, '', `#/device/${id}/nursovolt`); }  // the link sent on 23 Dec
  if (NURSING && ['home', 'sim', 'study', 'progress', 'cases', 'case', 'new'].includes(page)) page = 'courses';
  const doc = S.role === 'doctor', a = attempt(id), e = exam(id), full = page === 'device' && location.hash.endsWith('/full'); document.body.classList.toggle('only-device', full);
  let html = '', taking = null;
  const wants = page === 'take' && a ? a.plan.map(p => p.case_id) : page === 'case' ? [id] : [], meds = page === 'study' && !MEDS;
  if (S.role && (missing(wants) || meds)) { frame(null); app.innerHTML = '<p class="muted" role="status">Loading…</p>'; const at = location.hash;
    (meds ? getJson('medicines.bin').then(m => { MEDS = m; }) : need(wants)).then(() => { if (location.hash === at) { if (missing(wants)) location.hash = '#/'; else draw(); } }).catch(() => { app.innerHTML = '<div class="flash flash-error">This did not load. Check your connection, then refresh the page.</div>'; }); return; }
  if (page === 'study') html = !doc && S.attempts.some(x => x.student === D.me && !x.end && exam(x.exam).kind === 'exam') ? '<div class="card"><p>Study &amp; Review is closed until you finish your exam.</p></div>' : study(id);
  else if (page === 'about') html = D.about;
  else if (page === 'device' && course(id) && hasDevice(course(id), location.hash.split('/')[3])) html = devicePage(course(id), device(location.hash.split('/')[3]), full);
  else if (page === 'task' && task(id) && seesTask(task(id))) html = taskPage(task(id));
  else if (page === 'newtask' && course(id) && teaches(course(id)) && device(location.hash.split('/')[3])) html = newTask(course(id), device(location.hash.split('/')[3]));
  else if (S.role === 'student' && page === 'progress') html = progress();
  else if (S.role === 'student' && !NURSE && (!page || page === 'home')) html = studentHome();
  else if (S.role === 'admin') html = page === 'assign' && course(id) && runs(course(id)) ? assign(course(id)) : admin();
  else if (page === 'exam' && e && seen(e)) html = doc ? dashboard(e) : startPage(e);
  else if (page === 'take' && a && !doc && a.student === D.me) { html = take(a); if (!html) return; taking = a; }
  else if (page === 'result' && a && (teaches(courseOf(exam(a.exam))) || (S.role === 'student' && a.student === D.me && a.end))) html = result(a);
  else if (page === 'student' && doc && student(id) && S.courses.some(c => teaches(c) && c.students.includes(+id))) html = record(student(id));
  else if (page === 'grades' && course(id) && teaches(course(id))) html = grades(course(id));
  else if (page === 'course' && course(id) && (doc ? teaches(course(id)) : course(id).students.includes(D.me))) html = coursePage(course(id));
  else if (page === 'cases' && doc) html = simulation(location.hash.split('/').slice(2));
  else if (page === 'sim' && !doc) html = simulation(location.hash.split('/').slice(2));
  else if (page === 'case' && doc && kase(id)) html = casePage(kase(id));
  else if (page === 'new' && course(id) && teaches(course(id))) { picked = new Set(); html = newExam(course(id)); }
  else html = courses();
  frame(taking);
  app.innerHTML = (flash ? `<div class="flash flash-${wrong ? 'error' : 'ok'}" role="status">${esc(flash)}</div>` : '') + html; flash = ''; wrong = false;
  openDevices(); if (taking) sceneStarts();
  if (taking) { const tick = () => { const s = Math.max(0, Math.ceil((taking.deadline - NOW()) / 1000)), c = document.getElementById('clock');
    c.textContent = dur(s * 1000); c.classList.toggle('low', s <= 60); if (!s) { finish(taking, 'timed_out'); go('#/result/' + taking.id); } }; tick(); timer = setInterval(tick, 500); }
}

// The time follows the chosen cases until the doctor types another number.
function suggest() {
  const f = document.getElementById('exam-form'); if (f.dataset.own || !picked.size) return;
  let each = [...picked].map(id => D.minutes[info(id).difficulty]).sort((a, b) => b - a); if (f.elements.mode.value === 'random') each = each.slice(0, Math.max(1, +f.elements.count.value));
  f.elements.minutes.value = each.reduce((a, b) => a + b, 0);
}
const current = () => attempt(location.hash.split('/')[2]);
function advance(a) { save(); scrollTo(0, 0); if (!stepNow(a)) { finish(a, 'submitted'); go('#/result/' + a.id); } else draw(); }  // draw() then goes to the question on a phone

document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  if (act === 'out') window.signOut();
  if (act === 'reset') { S = fresh(); S.role = window.DEMO_ROLE; if (S.role === 'student') S.logins[D.me] = NOW(); save(); go('#/'); scrollTo(0, 0); }
  if (act === 'simulate') { b.disabled = true; b.textContent = 'Opening…'; need([b.dataset.id]).then(() => { const a = simulate(kase(b.dataset.id)); go('#/take/' + a.id); scrollTo(0, 0); }).catch(offline); }
  if (act === 'start') { b.disabled = true; need(exam(b.dataset.id).cases).then(() => { const a = start(exam(b.dataset.id)); go('#/take/' + a.id); scrollTo(0, 0); }).catch(offline); }
  if (act === 'ask') { const a = current(), no = stepNow(a)[0]; (a.asked[no] ||= []).push(+b.dataset.i); save(); draw(); }
  if (act === 'asked') { const a = current(), no = stepNow(a)[0], h = kase(a.plan[no].case_id).history, asked = a.asked[no] || [];
    const need = h.map((q, i) => i).filter(i => h[i].required), missed = need.filter(i => !asked.includes(i)), name = i => h[i].ask;
    a.answers[no + '|history'] = { given: `Asked ${asked.length} of ${h.length} questions`, expected: need.map(name).join('\n'), crit: false,
      why: missed.length ? 'Essential questions not asked: ' + missed.map(name).join('; ') : '', score: need.length ? Math.round(1000 * (need.length - missed.length) / need.length) / 10 : 100 };
    a.last = no + '|history'; advance(a); }
  if (act === 'finish' && confirm('Finish now? Questions you have not answered get zero.')) { const a = current(); finish(a, 'submitted'); go('#/result/' + a.id); }
  if (act === 'pick') { const id = b.dataset.id, on = !picked.has(id); on ? picked.add(id) : picked.delete(id); b.textContent = on ? 'Added ✓' : 'Add'; b.classList.toggle('primary', on);
    b.setAttribute('aria-pressed', on); document.getElementById('count').textContent = picked.size; suggest(); }
  if (act === 'copy') { const l = document.getElementById('link'); (navigator.clipboard ? navigator.clipboard.writeText(l.value) : Promise.reject()).catch(() => { l.select(); document.execCommand('copy'); }).then(() => { b.textContent = 'Copied'; }); }
  if (act === 'sample' && b.dataset.kind === 'assign' && !S.students.some(x => x.no === '20240001')) { flash = 'Do step 1 first: this file assigns 100 of the 1,000 students that step 1 creates.'; wrong = true; draw(); scrollTo(0, 0); }
  else if (act === 'sample') { b.disabled = true; fetch(`files/${b.dataset.file}.xlsx`).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(f => runUpload(b.dataset.kind, f)).catch(() => { flash = 'The ready file did not load. Check your connection and try again.'; wrong = true; draw(); scrollTo(0, 0); }); }
  if (act === 'device') { const c = course(b.dataset.id), d = device(b.dataset.slug); if (!teaches(c)) return; const on = !c.devices.includes(d.slug); c.devices = on ? [...c.devices, d.slug] : c.devices.filter(s => s !== d.slug); save(); flash = `${d.name}: students of this course ${on ? 'can open it now' : 'no longer see it'}.${on && c.students.includes(D.nurse) ? ' Sign in as the nursing student on this device to see it.' : ''}`; draw(); }
  if (act === 'task-delete' && confirm('Delete this task and all its answers?')) { const t = task(b.dataset.id); S.tasks = S.tasks.filter(x => x !== t); S.answers = S.answers.filter(x => x.task !== t.id); save(); go('#/course/' + t.course); }
  if (act === 'q-add') document.getElementById('qbody').insertAdjacentHTML('beforeend', questionRow());
  if (act === 'q-remove') b.closest('tr').remove();
  if (act === 'grades') downloadGrades(course(b.dataset.id));
  if (act === 'export') download(exam(b.dataset.id));
});
document.addEventListener('change', ev => { if (ev.target.name === 'kind') { const k = ev.target.value; ev.target.form.minutes.value = k === 'exam' ? 20 : 60;
    document.getElementById('kind-note').textContent = k === 'exam' ? 'The result shows at the end. Correct answers stay hidden until it closes.' : k === 'training' ? 'Students can repeat it. They see right or wrong, and why, after every step.' : 'One attempt. Students see right or wrong, and why, after every step.'; }
  if (ev.target.name === 'mode') document.getElementById('random-count').hidden = ev.target.value !== 'random'; });
document.addEventListener('submit', ev => {
  ev.preventDefault(); const f = new FormData(ev.target);
  if (ev.target.id === 'answer' && stepNow(current())[1] === 'medicine') { const a = current(), [no] = stepNow(a), c = kase(a.plan[no].case_id), part = a.plan[no], order = part.order.medicine, picks = f.getAll('choice').map(Number); if (!picks.length) return alert('Choose a medicine from the shelves first');
    const chosen = picks.map(i => i < order.length ? c.options.medicine[order[i]] : (p => ({ ...p, why: `${p.text} is not one of the medicines for this patient.` }))(D.pool[part.stock[i - order.length]])), good = chosen.filter(o => o.ok), bad = chosen.filter(o => !o.ok), right = c.options.medicine.filter(o => o.ok).map(o => o.text), many = c.need > 1;
    const score = many ? Math.round(1000 * Math.max(0, Math.min(good.length, c.need) - bad.length) / c.need) / 10 : good.length ? 100 : 0;
    a.answers[no + '|medicine'] = { given: chosen.map(o => o.text).join('\n+ '), expected: !many ? right.join('\nor: ') : right.length === c.need ? right.join('\n+ ') : `${c.need} of these: ${right.join('; ')}`, score, crit: bad.some(o => o.crit),
      why: [...(many ? [...(bad.length ? bad : good).map(o => o.why), score < 100 && `This patient needs ${c.need} medicines.`] : [chosen[0].why]), c.treat.medicine].filter(Boolean).join('\n') };
    a.last = no + '|medicine'; advance(a); }
  else if (ev.target.id === 'answer') { const a = current(), [no, step] = stepNow(a), all = kase(a.plan[no].case_id).options[step], o = all[a.plan[no].order[step][+f.get('choice')]];
    a.answers[no + '|' + step] = { given: o.text, expected: all.filter(x => x.ok).map(x => x.text).join('\nor: '), why: [o.why, step === 'dose' && kase(a.plan[no].case_id).treat.dose].filter(Boolean).join('\n'), score: o.ok ? 100 : 0, crit: o.crit && !o.ok }; a.last = no + '|' + step; advance(a); }
  const said = t => { save(); flash = t; };
  if (ev.target.id === 'task-answer') { const t = task(f.get('task')); if (t.attempts && answersOf(t, D.me).length >= t.attempts) return draw(); const given = t.questions.map((q, i) => f.get('q' + i).trim()), ok = t.questions.map((q, i) => right(q, given[i])), score = t.questions.reduce((n, q, i) => n + (ok[i] ? q.points : 0), 0);
    S.answers.push({ task: t.id, student: D.me, given, ok, score, at: NOW() }); said(`Submitted. Score ${num(score)} / ${num(worth(t))}. Your doctor can see it.`); draw(); scrollTo(0, 0); }
  if (ev.target.id === 'task-form') { const col = n => f.getAll('q_' + n).map(x => x.trim()), [prompt, type, correct, tolerance, unit, points] = ['prompt', 'type', 'correct', 'tolerance', 'unit', 'points'].map(col);
    const questions = prompt.map((p, i) => ({ prompt: p, type: type[i], correct: correct[i], tolerance: tolerance[i], unit: unit[i], points: Math.max(0, +points[i]) || 1 })).filter(q => q.prompt); if (!questions.length) return alert('Write at least one question');
    const bad = questions.findIndex(q => !q.correct || (q.type === 'number' && !Number.isFinite(Number(q.correct))) || (q.tolerance && !/^\d+(\.\d+)?%?$/.test(q.tolerance))); if (bad >= 0) return alert(`Question ${bad + 1} needs a correct answer, and a tolerance like 1 or 2%`);
    const t = { id: Math.max(0, ...S.tasks.map(x => x.id)) + 1, course: +f.get('course'), device: f.get('device'), title: f.get('title').trim(), instructions: f.get('instructions').trim(), attempts: Math.max(0, Math.floor(+f.get('attempts')) || 0), published: true, questions };
    S.tasks.push(t); said(`Task published. ${course(t.course).students.length} students can see it now.`); go('#/task/' + t.id); scrollTo(0, 0); }
  if (ev.target.classList.contains('excel')) runUpload(ev.target.dataset.kind, f.get('file'));
  if (ev.target.id === 'user-form') { const doctor = f.get('role') === 'doctor', list = doctor ? S.staff : S.students, name = f.get('name').trim(); if (!name) return;
    const id = Math.max(...S.staff.map(x => x.id), ...S.students.map(x => x.id)) + 1; list.push(doctor ? { id, name, faculty: MINE } : { id, name, no: '2023' + (900 + S.students.length), faculty: MINE }); said(`Account created for ${name}. Now assign them to a course.`); draw(); scrollTo(0, 0); }
  if (ev.target.id === 'course-form') { const c = { id: Math.max(...S.courses.map(x => x.id)) + 1, code: f.get('code').trim(), title: f.get('title').trim(), faculty: MINE || collegeName(f.get('faculty')), students: [], groups: [], staff: [], devices: [] }; S.courses.push(c); said('Course opened. Choose its people.'); go('#/assign/' + c.id); scrollTo(0, 0); }
  if (ev.target.id === 'assign-form') { const c = course(f.get('course')); if (!runs(c)) return; c.staff = f.getAll('staff').map(Number); c.students = f.getAll('students').map(Number); settle(c);
    c.groups = c.groups.map(g => ({ ...g, members: g.members.filter(i => c.students.includes(i)) })); said(`Saved. ${c.title} now has ${c.staff.length} doctor${c.staff.length === 1 ? '' : 's'} and ${c.students.length} students.`); go('#/admin'); scrollTo(0, 0); }
  if (ev.target.id === 'exam-form') {
    const opens = +new Date(f.get('opens')), closes = +new Date(f.get('closes')), count = +f.get('count');
    if (!picked.size) return alert('Add at least one case');
    if (opens >= closes) return alert('It must close after it opens');
    if (f.get('mode') === 'random' && !(count >= 1 && count <= picked.size)) return alert(`Choose between 1 and ${picked.size} cases per student`);
    const e = { id: Math.max(...S.exams.map(x => x.id)) + 1, course: +f.get('course'), group: +f.get('group') || null, title: f.get('title').trim(), instructions: '', kind: f.get('kind'), feedback: f.get('kind') !== 'exam', attempts: f.get('kind') === 'training' ? 20 : 1, opens, closes, minutes: +f.get('minutes'), mode: f.get('mode'), count, marks: +f.get('marks'), pass: 70, show: 'end', published: true, cases: [...picked] };
    S.exams.push(e); save(); flash = `${KINDS[e.kind]} published. ${audience(e).length} students can see it now.${audience(e).includes(D.me) ? ' Sign in as the student on this device to take it.' : ''}`; go('#/exam/' + e.id); scrollTo(0, 0); }
});
function saveCsv(lines, name) {
  const cell = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob(['\ufeff' + lines.map(l => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
  link.download = name.replace(/[^\w ]/g, '') + '.csv'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function downloadGrades(c) {
  const list = activities().filter(e => e.course === c.id && e.published).sort((a, b) => a.opens - b.opens), tasks = S.tasks.filter(t => t.course === c.id && t.published);
  saveCsv([['Student', 'University number', ...list.map(e => `${e.title} (${e.kind === 'training' ? 'training' : 'out of ' + e.marks})`), ...tasks.map(t => `${t.title} (${t.attempts ? 'out of ' + num(worth(t)) : 'practice'})`), 'Total', 'Out of'],
    ...c.students.map(student).map(s => { let total = 0, outOf = 0; const cells = list.map(e => { if (!audience(e).includes(s.id)) return 'Not for this student'; if (e.kind !== 'training') outOf += e.marks; const a = best(S.attempts.filter(x => x.exam === e.id && x.student === s.id)); if (!a) return ''; if (e.kind === 'training') return 'Done'; total += markOf(a); return num(markOf(a)); }).concat(tasks.map(t => { const m = bestScore(t, s.id); if (t.attempts) { outOf += worth(t); total += m || 0; } return m === null ? '' : num(m); })); return [s.name, s.no, ...cells, num(total), outOf]; })], c.code + ' grades');
}
function download(e) {
  saveCsv([['Student', 'University number', 'Status', 'Last login', 'Entered', 'Finished', 'Time taken', 'Mark out of ' + e.marks, 'Critical errors', 'Result'],
    ...rowsOf(e).map(({ s, a }) => [s.name, s.no, status(a), S.logins[s.id] ? when(S.logins[s.id]) : '', a ? when(a.start) : '', a && a.end ? when(a.end) : '', a && a.end ? dur(a.end - a.start) : '', a && a.end ? num(markOf(a)) : '', a && a.end ? a.crit : '', a && a.end ? (passed(a) ? 'Pass' : 'Fail') : ''])], e.title + ' results');
}
document.addEventListener('click', ev => { if (ev.target.closest('.burger')) document.body.classList.toggle(innerWidth >= 1100 ? 'side-closed' : 'side-open'); else if (!ev.target.closest('.side')) document.body.classList.remove('side-open'); });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') document.body.classList.remove('side-open'); });
document.addEventListener('input', ev => { if (ev.target.id === 'find' || ev.target.id === 'group') { const w = document.getElementById('find').value.trim().toLowerCase().split(/\s+/), g = document.getElementById('group').value; let n = 0; for (const m of document.querySelectorAll('.med')) { m.hidden = !(w.every(x => m.dataset.words.includes(x)) && (!g || m.dataset.group === g)); if (!m.hidden) n++; } document.getElementById('shown').textContent = `${n} medicine${n === 1 ? '' : 's'}`; }
  const f = ev.target.form; if (f && f.id === 'exam-form') { if (ev.target.name === 'minutes') f.dataset.own = 1; if (ev.target.name === 'count' || ev.target.name === 'mode') suggest(); }
  if (ev.target.dataset.name) { const t = ev.target, all = [...document.querySelectorAll('[data-name]')]; if (t.type === 'checkbox' && t.checked) all.forEach(o => { if (('none' in o.dataset) !== ('none' in t.dataset)) o.checked = false; });
    document.getElementById('selected').textContent = all.filter(o => o.checked).map(o => o.dataset.name).join('\n+ ') || 'Nothing yet. Press the medicines on the shelves.'; }
  if (!ev.target.matches('.filter')) return; const w = ev.target.value.trim().toLowerCase(); for (const li of document.getElementById(ev.target.dataset.list).children) li.hidden = !li.textContent.toLowerCase().includes(w); });
document.addEventListener('error', ev => { const img = ev.target; if (img.matches && img.matches('.scene img')) img.remove(); }, true);
if (S.role === 'student') { S.logins[D.me] = NOW(); save(); }
addEventListener('hashchange', () => { draw(); if (!location.hash.startsWith('#/take/')) scrollTo(0, 0); });
draw();
})();
