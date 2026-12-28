'use strict';
// Serveur : fichiers statiques + API JSON + file d'analyse (server/ai.js). Aucune dépendance npm.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { analyze, explore, makeExam, prepare, markedPassages, extractNote, summarizeModule, plain } = require('./pipeline');
const ai = require('./ai');
const { AIError } = ai;
const createAccount = require('./account');
const createMembers = require('./members');
const createStudent = require('./student');
const createMail = require('./mail');
const createProposals = require('./proposals');
const pages = require('./pages');
const { gradeCard, countReview, clearCard, resetTargets, quizEntry, examEntry, setDay, DAY_RE } = require('./study');
const createAudio = require('./audio');
const glossary = require('./glossary');
const createAsk = require('./ask');
const createBackup = require('./backup');
const createFixes = require('./fixes');
const { fixCourse, fixModule } = createFixes;

const PORT = +process.env.PORT || 8000;
const DATA = process.env.DATA_DIR || '/data';
const PUB = path.join(__dirname, '..', 'public');
const PASSWORD = process.env.APP_PASSWORD || '';
if (!PASSWORD) { console.error('APP_PASSWORD manquant : définis-le dans le fichier .env'); process.exit(1); }
const COURSES_DIR = path.join(DATA, 'courses');
fs.mkdirSync(COURSES_DIR, { recursive: true });
const account = createAccount({ dataDir: DATA, password: PASSWORD, sessionSecret: process.env.SESSION_SECRET });
if (process.env.HOME) fs.mkdirSync(process.env.HOME, { recursive: true });

/* ------------------------------ stockage ------------------------------ */
const courses = new Map();
for (const f of fs.readdirSync(COURSES_DIR)) {
  if (!f.endsWith('.json')) continue;
  try { const c = JSON.parse(fs.readFileSync(path.join(COURSES_DIR, f), 'utf8')); courses.set(c.id, c); } catch (e) { console.error('Fichier illisible', f); }
}
const NOTES_DIR = path.join(DATA, 'notes');
fs.mkdirSync(NOTES_DIR, { recursive: true });
const ID_RE = /^[a-f0-9]{12}$/;
function persist(c) {
  c.updated = Date.now();
  const file = path.join(COURSES_DIR, c.id + '.json'), tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(c)); fs.renameSync(tmp, file);
}
/* ------------------------------ matières, professeurs, élèves ------------------------------ */
const META_FILE = path.join(DATA, 'meta.json');
const PALETTE = ['#7164ef', '#ff668c', '#22bfae', '#f4b740', '#36a6e8', '#ef7956', '#af67df', '#43a9ee', '#7fb83a', '#e0558f'];
const OLD_PALETTE = ['#3ee0b4', '#56b6ff', '#ffb454', '#ff7a93', '#b69bff', '#9be564', '#ff9f6b', '#5fd0e8', '#e58bff', '#f2d15a'];
let meta = { subjects: [], teachers: [], students: [], modules: [], activity: {}, fixes: [] };
try { const m = JSON.parse(fs.readFileSync(META_FILE, 'utf8')); meta = { subjects: m.subjects || [], teachers: m.teachers || [], students: m.students || [], modules: m.modules || [], activity: m.activity || {}, fixes: m.fixes || [] }; } catch {}
// anciennes couleurs néon -> palette claire (même rang)
for (const sj of meta.subjects) { const i = OLD_PALETTE.indexOf((sj.color || '').toLowerCase()); if (i >= 0) sj.color = PALETTE[i]; }
const newId = () => crypto.randomBytes(5).toString('hex');
const KINDS = { subjects: 'matière', teachers: 'professeur', students: 'élève' };
const saveMeta = () => { const tmp = META_FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(meta)); fs.renameSync(tmp, META_FILE); };
const colorOk = s => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);
const PERIODS = ['', 'quotidien', 'hebdo', 'bimensuel', 'mensuel', 'ponctuel'];
function subjectByName(name) {
  const n = name.trim().toLowerCase(); if (!n) return null;
  let s = meta.subjects.find(x => x.name.toLowerCase() === n);
  if (!s) { s = { id: newId(), name: name.trim().slice(0, 80), color: PALETTE[meta.subjects.length % PALETTE.length] }; meta.subjects.push(s); }
  return s;
}
// Migration : les anciens cours n'avaient qu'un nom de matière libre.
{ let changed = false;
  for (const c of courses.values()) {
    if (c.subject && !c.subjectId) { const s = subjectByName(c.subject); c.subjectId = s.id; changed = true; persistLater(c); }
  }
  if (changed) saveMeta();
}
// Migration : chaque fiche a un identifiant, auquel se rattache la progression des élèves.
for (const c of courses.values()) if ((c.cards || []).some(k => !k.id)) { c.cards = c.cards.map(k => k.id ? k : { ...k, id: newId() }); persistLater(c); }
function persistLater(c) { const file = path.join(COURSES_DIR, c.id + '.json'); fs.writeFileSync(file, JSON.stringify(c)); }
const moduleOf = id => meta.modules.find(x => x.id === id);
const moduleCourses = mo => [...courses.values()].filter(c => c.moduleId === mo.id).sort((a, b) => (a.number || 1e9) - (b.number || 1e9) || a.created - b.created);
// Un cours du module a changé : la synthèse est à refaire (automatiquement tant que le module n'est pas clôturé).
function touchModule(id) {
  const mo = id && moduleOf(id); if (!mo) return;
  mo.rev = (mo.rev || 0) + 1; mo.stale = true; saveMeta();
  if (!mo.closed && (mo.synth || moduleCourses(mo).some(x => x.analysis))) enqueueModule(mo.id);
}
function applyLinks(c, b) {
  const prevMod = c.moduleId || '';
  if ('subjectId' in b) { const s = meta.subjects.find(x => x.id === b.subjectId); c.subjectId = s ? s.id : ''; c.subject = s ? s.name : ''; }
  else if (typeof b.subject === 'string') { const s = subjectByName(b.subject); c.subjectId = s ? s.id : ''; c.subject = s ? s.name : ''; saveMeta(); }
  if ('teacherId' in b) c.teacherId = meta.teachers.some(x => x.id === b.teacherId) ? b.teacherId : '';
  if ('number' in b) { const n = parseInt(b.number, 10); c.number = Number.isFinite(n) && n > 0 && n < 10000 ? n : null; }
  if ('period' in b) c.period = PERIODS.includes(b.period) ? b.period : '';
  if ('source' in b) c.source = b.source === 'notes' ? 'notes' : 'audio';
  if (typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date)) { const t = Date.parse(b.date + 'T12:00:00'); if (t > 9.46e11 && t < 4.1e12) c.created = t; }
  // le module doit appartenir à la matière du cours
  if (c.moduleId) { const mo = moduleOf(c.moduleId); if (!mo || (mo.subjectId && mo.subjectId !== c.subjectId)) c.moduleId = ''; }
  if ('moduleId' in b) {
    const mo = moduleOf(b.moduleId);
    if (!mo) c.moduleId = '';
    else if (mo.closed && mo.id !== prevMod) { /* module clôturé : plus de nouveau cours */ }
    else { c.moduleId = mo.id; if (mo.subjectId && c.subjectId !== mo.subjectId) { const s = meta.subjects.find(x => x.id === mo.subjectId); if (s) { c.subjectId = s.id; c.subject = s.name; } } }
  }
  if ((c.moduleId || '') !== prevMod && c.analysis) { touchModule(prevMod); touchModule(c.moduleId); }
}
const words = t => (t || '').trim() ? t.trim().split(/\s+/).length : 0;
const light = c => { const { transcript, notes, proposals: asked, ...rest } = c; return { ...rest, proposals: proposals.waiting(c), words: words(plain(transcript)), notes: (notes || []).map(({ text, ...n }) => ({ ...n, chars: (text || '').length })) }; };
const noteFile = (c, n) => path.join(NOTES_DIR, c.id, n.id + '.' + n.ext);
const FILE_TYPES = { pdf: ['application/pdf', 'pdf'], jpg: ['image/jpeg', 'jpg'], png: ['image/png', 'png'], webp: ['image/webp', 'webp'] };
function sniff(b) {
  if (b.length < 12) return null;
  if (b.slice(0, 4).toString('latin1') === '%PDF') return 'pdf';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.slice(1, 4).toString('latin1') === 'PNG') return 'png';
  if (b.slice(0, 4).toString('latin1') === 'RIFF' && b.slice(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}
/** Note à partir d'un texte collé, ou { error }. */
function textNote(c, b) {
  const text = String(b.text || '').trim(); if (text.length < 20) return { error: 'Colle au moins quelques phrases.' };
  return { id: newId(), name: String(b.name || '').trim().slice(0, 120) || 'Notes collées', ext: 'txt', kind: 'text', size: Buffer.byteLength(text), added: Date.now(), text: text.slice(0, 90000), error: '' };
}
/** Note à partir d'un fichier envoyé, écrit sur le disque, ou { error }. */
function fileNote(c, buf, name) {
  const kind = sniff(buf); if (!kind) return { error: 'Format non pris en charge : envoie un PDF ou une image (JPG, PNG, WEBP).' };
  const n = { id: newId(), name: (name || '').replace(/[\u0000-\u001f\\/]/g, ' ').trim().slice(0, 120) || 'notes.' + kind, ext: FILE_TYPES[kind][1], kind: kind === 'pdf' ? 'pdf' : 'image', size: buf.length, added: Date.now(), text: '', error: '' };
  fs.mkdirSync(path.join(NOTES_DIR, c.id), { recursive: true }); fs.writeFileSync(noteFile(c, n), buf);
  return n;
}
/** Auteur choisi pour une note, sinon le titulaire du compte principal. */
const authorId = id => meta.students.some(x => x.id === id) ? id : (meta.students.find(x => x.me) || {}).id || '';
/** Fiche d'auteur d'un élève inscrit : la sienne, celle déjà créée à son nom, ou une nouvelle. */
function authorFor(member, name) {
  const named = n => meta.students.find(x => x.name.toLowerCase() === n.toLowerCase());
  let it = meta.students.find(x => x.member === member) || [named(name)].find(x => x && !x.me && !x.member);
  if (!it) {
    let free = name; for (let i = 2; named(free); i++) free = name + ' ' + i;
    it = { id: newId(), name: free, color: PALETTE[meta.students.length % PALETTE.length], me: false }; meta.students.push(it);
  }
  it.member = member; saveMeta(); return it.id;
}
function sendNote(res, c, n) {
  if (n.kind === 'text') { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(n.text || ''); }
  let data; try { data = fs.readFileSync(noteFile(c, n)); } catch { return send(res, 404, { error: 'Fichier introuvable' }); }
  res.writeHead(200, { 'Content-Type': (Object.values(FILE_TYPES).find(t => t[1] === n.ext) || ['application/octet-stream'])[0], 'Content-Disposition': 'inline', 'Cache-Control': 'private, max-age=3600' }); return res.end(data);
}
const isSupport = n => n.role === 'support';   // document donné par le professeur ; sinon, notes d'un élève
const authorOf = n => (meta.students.find(x => x.id === n.studentId) || {}).name || 'un élève';

/* ------------------------------ file d'analyse ------------------------------ */
const queue = [];
let running = false;
// « only » : ne refait que les chapitres et le glossaire, sans toucher au résumé ni aux fiches.
function enqueue(id, only = false) {
  const c = courses.get(id); if (!c) return;
  c.only = only;
  if (!queue.includes(id) && !(running === id)) queue.push(id);
  c.status = { stage: 'queued', msg: "En attente d'analyse…" }; persist(c);
  pump();
}
// Travaux d'un module : la clé dans la file est « type:module », l'avancement est gardé dans le champ indiqué.
const JOBS = { mod: { field: 'status', run: runModule }, exam: { field: 'examStatus', run: runExam }, prep: { field: 'prepStatus', run: runPrep } };
function enqueueModule(mid, job = 'mod') {
  const mo = moduleOf(mid); if (!mo) return;
  const key = job + ':' + mid;
  if (!queue.includes(key) && running !== key) queue.push(key);
  mo[JOBS[job].field] = { stage: 'queued', msg: 'En attente…' }; saveMeta();
  pump();
}
async function runModule(mid) {
  const mo = moduleOf(mid); if (!mo) return pump();
  running = 'mod:' + mid;
  const set = (stage, msg) => { mo.status = { stage, msg }; saveMeta(); };
  const rev0 = mo.rev || 0;
  try {
    const list = moduleCourses(mo).filter(c => c.analysis);
    if (!list.length) { mo.synth = null; mo.stale = false; set('idle', ''); }
    else {
      const final = !!mo.closed;
      set('analyzing', final ? 'Bilan final du module…' : 'Synthèse du module…');
      const s = await summarizeModule(mo, (meta.subjects.find(x => x.id === mo.subjectId) || {}).name || '', list, final);
      if (s.progression.length === list.length) s.progression.forEach((p, i) => { p.id = list[i].id; });
      mo.synth = { ...s, final, at: Date.now(), count: list.length, courses: list.map(c => ({ id: c.id, title: c.title, number: c.number || null })) };
      await fixModule(mo, meta.fixes);
      mo.stale = (mo.rev || 0) !== rev0;
      set('done', final ? 'Module clôturé' : 'Synthèse à jour');
    }
  } catch (e) {
    console.error('Synthèse du module échouée :', e.message);
    mo.stale = true; set('error', e instanceof AIError ? e.message : 'Erreur pendant la synthèse : ' + e.message);
  }
  running = false;
  if (mo.stale && !mo.closed && mo.status.stage === 'done') enqueueModule(mid); else pump();
}
async function runExam(mid) {
  const mo = moduleOf(mid); if (!mo) return pump();
  running = 'exam:' + mid;
  const set = (stage, msg) => { mo.examStatus = { stage, msg }; saveMeta(); };
  try {
    const list = moduleCourses(mo).filter(c => c.analysis);
    if (!list.length) throw new AIError('Il faut au moins un cours analysé dans ce module.');
    set('analyzing', ai.name() + ' prépare les questions…');
    const old = (mo.asked || []).slice(-60);
    mo.exam = { at: Date.now(), questions: await makeExam(mo, list, old) };
    await fixModule(mo, meta.fixes);
    mo.asked = [...old, ...mo.exam.questions.map(q => q.q)].slice(-60);
    set('done', '');
  } catch (e) {
    console.error('Examen échoué :', e.message);
    set('error', e instanceof AIError ? e.message : 'Erreur pendant la préparation : ' + e.message);
  }
  running = false; pump();
}
async function runPrep(mid) {
  const mo = moduleOf(mid); if (!mo) return pump();
  running = 'prep:' + mid;
  const set = (stage, msg) => { mo.prepStatus = { stage, msg }; saveMeta(); };
  try {
    const list = moduleCourses(mo).filter(c => c.analysis), last = list[list.length - 1];
    if (!last) throw new AIError('Il faut au moins un cours analysé dans ce module.');
    set('analyzing', ai.name() + ' prépare ton prochain cours…');
    const missed = list.flatMap(c => (c.cards || []).filter(k => k.miss)).sort((a, b) => (a.box || 0) - (b.box || 0) || b.miss - a.miss).slice(0, 12).map(k => `- ${k.q} (réponse : ${k.a})`);
    const exam = (mo.scores || []).slice(-1).flatMap(s => s.wrong).slice(0, 8).map(w => '- ' + w.q);
    const doubts = (await Promise.all(list.slice(-2).map(c => markedPassages(c, 'doubt')))).flat();
    mo.prep = { ...await prepare(mo, last, [...missed, ...exam], doubts), at: Date.now(), course: last.id };
    await fixModule(mo, meta.fixes);
    set('done', '');
  } catch (e) {
    console.error('Préparation échouée :', e.message);
    set('error', e instanceof AIError ? e.message : 'Erreur pendant la préparation : ' + e.message);
  }
  running = false; pump();
}
async function pump() {
  if (running) return;
  const id = queue.shift(); if (!id) return;
  const [job, mid] = id.split(':'); if (mid) return JOBS[job].run(mid);
  const c = courses.get(id); if (!c) return pump();
  running = id;
  const set = (stage, msg) => { c.status = { stage, msg }; persist(c); };
  try {
    set('analyzing', 'Préparation…');
    const names = []; courses.forEach(o => { if (o.id !== id && o.analysis) o.analysis.concepts.forEach(k => names.push(k.name)); });
    for (const n of (c.notes || [])) {
      if (!n.text) {
        const label = 'Lecture ' + (isSupport(n) ? 'du support' : 'des notes de ' + authorOf(n)) + ' (' + n.name + ')';
        set('analyzing', label + '…');
        try { Object.assign(n, await extractNote(fs.readFileSync(noteFile(c, n)), n.ext, isSupport(n) ? 'un support de cours donné par le professeur' : 'des notes de cours écrites par ' + authorOf(n), c, part => set('analyzing', label + ', ' + part + '…')), { error: '' }); }
        catch (e) { if (e.fatal) throw e; n.error = (e.message || 'Lecture impossible').slice(0, 200); }
        persist(c);
      }
    }
    await fixCourse(c, meta.fixes);
    // les supports d'abord : sans transcription, les chapitres suivent leur ordre
    const notes = (c.notes || []).filter(n => n.text).sort((a, b) => isSupport(b) - isSupport(a)).map(n => ({ id: n.id, name: n.name, text: n.text, ...(isSupport(n) ? { title: 'SUPPORT DU PROFESSEUR', of: 'du support' } : { title: 'NOTES DE ' + authorOf(n).toUpperCase(), of: 'des notes de ' + authorOf(n) }) }));
    set('analyzing', 'Chapitres et termes arabes…');
    try {
      const found = await explore({ ...c, glossary: glossary.toText(moduleOf(c.moduleId)) }, notes), mo = moduleOf(c.moduleId);
      if (found.chapters.length) c.chapters = found.chapters;
      // les actions ajoutées à la main ou déjà cochées restent ; les autres sont remplacées
      const kept = (c.actions || []).filter(a => a.own || a.days.length);
      c.actions = [...kept, ...found.actions.filter(t => !kept.some(a => a.text === t)).map(text => ({ id: newId(), text, days: [] }))].slice(0, MAX_ACTIONS);
      if (mo) { glossary.merge(mo, found.terms, c.id, newId); saveMeta(); }
    } catch (e) { if (c.only || !(e instanceof AIError) || e.fatal) throw e; console.error('Chapitres et glossaire non mis à jour :', e.message); }
    await fixCourse(c, meta.fixes);
    if (c.only) { set('done', 'Chapitres prêts'); running = false; return pump(); }
    const r = await analyze({ ...c, glossary: glossary.toText(moduleOf(c.moduleId)) }, [...new Set(names)], m => set('analyzing', m), notes);
    r.analysis.notesUsed = notes.map(n => n.id);
    await fixCourse(r, meta.fixes); // { title, analysis, cards }
    // une fiche dont la question n'a pas changé garde sa progression
    const known = new Map((c.cards || []).map(k => [k.q, k]));
    c.analysis = r.analysis; c.cards = r.cards.map(k => { const o = known.get(k.q); return o ? { ...k, id: o.id, box: o.box, due: o.due, miss: o.miss } : { ...k, id: newId() }; });
    if (c.autoTitle && r.title) c.title = r.title;
    set('done', 'Analyse terminée');
    if (c.moduleId) touchModule(c.moduleId);
  } catch (e) {
    console.error('Analyse échouée :', e.message);
    set('error', e instanceof AIError ? e.message : 'Erreur pendant l\'analyse : ' + e.message);
  }
  running = false; pump();
}
for (const c of courses.values()) if (c.status && ['queued', 'analyzing'].includes(c.status.stage)) enqueue(c.id, c.only);
for (const mo of meta.modules) for (const job in JOBS) if (['queued', 'analyzing'].includes((mo[JOBS[job].field] || {}).stage)) enqueueModule(mo.id, job);

/* ------------------------------ authentification ------------------------------ */
const members = createMembers({ dataDir: DATA, sessionSecret: process.env.SESSION_SECRET, newId, hasModule: id => !!moduleOf(id), isOwnerEmail: b => account.isEmail(b) });
const mail = createMail({ dataDir: DATA });
/** Prévient un élève ; renvoie 'sent', 'off' ou la raison de l'échec. */
function notify({ kind, name, email, moduleId, token, until }) {
  const by = account.info().name, mo = moduleOf(moduleId), course = mo ? ' Tu as accès au module « ' + mo.name + ' ».' : '', hi = 'Bonjour ' + name + ',';
  const end = until && 'Ce lien sert une seule fois, jusqu’au ' + new Date(until).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) + '.';
  return mail.send({ to: email, ...{
    created: { subject: 'Ton compte Rihla est créé', lines: [hi, by + ' t’a créé un compte sur Rihla pour suivre ses cours.' + course, 'Il te reste à choisir ton mot de passe. ' + end], button: ['Choisir mon mot de passe', 'mot-de-passe/' + token] },
    accepted: { subject: 'Ton compte Rihla est validé', lines: [hi, by + ' a validé ton compte.' + course, 'Connecte-toi avec ton e-mail et le mot de passe que tu as choisi.'], button: ['Me connecter', 'connexion'] },
    welcome: { subject: 'Bienvenue sur Rihla', lines: [hi, 'Ton inscription est confirmée.' + course, 'Pour revenir, connecte-toi avec ton e-mail et ton mot de passe.'], button: ['Ouvrir Rihla', 'connexion'] },
    reset: { subject: 'Ton nouveau mot de passe Rihla', lines: [hi, by + ' t’envoie un lien pour choisir un nouveau mot de passe. ' + end], button: ['Choisir mon mot de passe', 'mot-de-passe/' + token] }
  }[kind] });
}
const sign = (user, v) => crypto.createHmac('sha256', user.secret()).update(v).digest('hex');
// Jeton de session : « échéance[k][-élève].signature » ; « k » pour « rester connecté », sans élève pour le compte principal.
function newToken(user, keep) { const v = Date.now() + (keep ? 30 : 1) * 864e5 + (keep ? 'k' : '') + (user.id && '-' + user.id); return v + '.' + sign(user, v); }
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(s => s.trim().split('=')).filter(p => p[0]).map(([k, ...v]) => [k, v.join('=')]));
/** Compte connecté : le compte principal (account.js), celui d'un élève (members.js) ou null. */
function sessionUser(req) {
  const [v, sig] = String(cookies(req).cs || '').split('.'); if (!v || !sig || !(parseInt(v, 10) > Date.now())) return null;
  const id = v.split('-')[1], user = id ? members.user(id) : account.exists ? account : null; if (!user) return null;
  const a = Buffer.from(sig), b = Buffer.from(sign(user, v)); return a.length === b.length && crypto.timingSafeEqual(a, b) ? user : null;
}
const attempts = new Map();
const ipOf = req => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

/* ------------------------------ http helpers ------------------------------ */
function send(res, code, obj, headers = {}) {
  const body = typeof obj === 'string' ? obj : JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': typeof obj === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}
function readBody(req, limit = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', d => { size += d.length; if (size > limit) { reject(new Error('Trop volumineux')); req.destroy(); } else chunks.push(d); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new Error('JSON invalide')); } });
    req.on('error', reject);
  });
}
function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', d => { size += d.length; if (size > limit) { reject(new Error('Trop volumineux')); req.destroy(); } else chunks.push(d); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.apk': 'application/vnd.android.package-archive' };
function serveStatic(req, res, pathname) {
  let p = path.normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '');
  if (!p || p.endsWith('/') || p.endsWith('\\')) p += 'index.html';
  const file = path.join(PUB, p);
  if (!file.startsWith(PUB)) return send(res, 403, 'Interdit');
  fs.readFile(file, (err, data) => {
    if (err) {
      if (path.extname(p)) return send(res, 404, 'Introuvable');
      return fs.readFile(path.join(PUB, 'index.html'), (e, d) => {
        if (e) return send(res, 404, 'Introuvable');
        res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' }); res.end(d);
      });
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ...(file.endsWith('.apk') ? { 'Content-Disposition': 'attachment; filename="Rihla.apk"' } : {}) });
    res.end(data);
  });
}

const audio = createAudio({ dataDir: DATA, courses, persist, send, readBody, readRaw });

/* ------------------------------ recherche ------------------------------ */
const fold = s => Array.from(String(s == null ? '' : s), ch => { const x = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); return x.length === ch.length ? x : ch; }).join('');
function snip(text, f, terms) {
  let at = -1; for (const t of terms) { const i = f.indexOf(t); if (i >= 0 && (at < 0 || i < at)) at = i; }
  if (at < 0) at = 0;
  const a = Math.max(0, at - 70), b = Math.min(text.length, at + 150);
  return (a > 0 ? '… ' : '') + text.slice(a, b).replace(/\*\*/g, '').replace(/\s+/g, ' ').trim() + (b < text.length ? ' …' : '');
}
function search(q, list, modules) {
  const terms = fold(q).split(/\s+/).filter(Boolean).slice(0, 6);
  if (!terms.length || fold(q).length < 2) return { q, terms, total: 0, counts: {}, results: [] };
  const res = [];
  const hit = (txt, w, base) => { if (!txt) return; const t = String(txt).replace(/\*\*/g, ''), f = fold(t); if (terms.every(x => f.includes(x))) res.push({ ...base, score: w + (f.startsWith(terms[0]) ? 2 : 0), text: base.show != null ? base.show : snip(t, f, terms) }); };
  for (const c of list) {
    const mo = c.moduleId && moduleOf(c.moduleId), tc = meta.teachers.find(t => t.id === c.teacherId);
    const place = [c.subject || 'Sans matière', mo && mo.name].filter(Boolean).join(' › ');
    const base = (kind, tab) => ({ kind, id: c.id, title: (c.number ? c.number + '. ' : '') + c.title, place, tab });
    hit([c.title, c.subject, mo && mo.name, tc && tc.name, c.number ? 'cours ' + c.number : ''].filter(Boolean).join(' · '), 12, base('course', 'resume'));
    const a = c.analysis;
    if (a) {
      hit(a.summary, 6, base('summary', 'resume'));
      (a.keyPoints || []).forEach(k => hit(k, 6, base('keypoint', 'resume')));
      (c.chapters || []).forEach(k => hit(k.title + ' — ' + k.gist, 6, base('chapter', 'resume')));
      (a.concepts || []).forEach(k => { hit(k.name, 9, { ...base('concept', 'resume'), concept: k.name, show: k.def || '' }); hit(k.def, 5, { ...base('concept', 'resume'), concept: k.name }); });
    }
    (c.cards || []).forEach(k => hit(k.q + ' — ' + k.a, 4, base('card', 'fiches')));
    (c.notes || []).forEach(n => hit(n.text, 3, { ...base('note', 'notes'), note: n.name }));
    hit(plain(c.transcript), 2, base('transcript', 'atelier'));
  }
  for (const mo of modules) {
    const sy = mo.synth, sj = meta.subjects.find(x => x.id === mo.subjectId);
    const base = { kind: 'module', id: mo.id, title: mo.name, place: sj ? sj.name : 'Sans matière' };
    hit(mo.name, 12, base);
    (mo.terms || []).forEach(t => hit([t.fr, t.ar, t.def].filter(Boolean).join(' · '), 8, base));
    if (sy) [sy.overview, sy.conclusion, sy.next, ...(sy.keyPoints || []), ...(sy.retain || []), ...(sy.progression || []).map(p => p.gist), ...(sy.themes || []).map(t => t.name + ' : ' + t.text)].forEach(x => hit(x, 6, base));
  }
  // un seul résultat par cours/module et par type de contenu ; au plus 3 extraits par cours
  const seen = new Map(), per = new Map(), out = [];
  for (const r of res.sort((x, y) => y.score - x.score)) {
    if (r.kind === 'concept') { const ck = 'concept:' + fold(r.concept); if (seen.has(ck)) { const f0 = seen.get(ck); if (f0.id !== r.id && !f0.ids.has(r.id)) { f0.ids.add(r.id); f0.res.more = (f0.res.more || 0) + 1; } continue; } seen.set(ck, { id: r.id, ids: new Set([r.id]), res: r }); out.push(r); continue; }
    const key = r.kind + ':' + r.id + ':' + (r.note || '') + ':' + (r.kind === 'card' || r.kind === 'keypoint' ? r.text : '');
    if (seen.has(key)) continue; seen.set(key, 1);
    const n = per.get(r.id) || 0; if (r.kind !== 'course' && r.kind !== 'module' && n >= 4) continue; per.set(r.id, n + 1);
    out.push(r);
  }
  const counts = {}; for (const r of out) counts[r.kind] = (counts[r.kind] || 0) + 1;
  return { q, terms, total: out.length, counts, results: out.slice(0, 80) };
}

const ask = createAsk({ dataDir: DATA, courses, getMeta: () => meta, fold, newId });
const proposals = createProposals({ courses, persist, readBody, readRaw, sendNote, noteFile, textNote, fileNote, authorFor });
const student = createStudent({ courses, proposals, getMeta: () => meta, members, send, readBody, audio, sendNote, search, light });
const backup = createBackup({ dataDir: DATA });
ai.init({ dataDir: DATA });
const fixes = createFixes({ courses, getMeta: () => meta, persist, saveMeta, newId, ask });

/* ------------------------------ API ------------------------------ */
const MAX_ACTIONS = 10;
async function api(req, res, url) {
  const m = req.method, p = url.pathname.replace(/\/+$/, '');
  const secure = (req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https';

  // « Rester connecté » : 30 jours ; sinon la session s'arrête avec le navigateur, et au plus tard après un jour.
  const sessionCookie = (user, keep) => ({ 'Set-Cookie': `cs=${newToken(user, keep)}; HttpOnly; SameSite=Lax; Path=/${keep ? '; Max-Age=' + 30 * 86400 : ''}${secure ? '; Secure' : ''}` });
  // Vérifie un mot de passe ou un code en limitant les échecs par adresse IP et, si elle est donnée, par adresse e-mail ; répond elle-même en cas d'échec.
  const checkPassword = async (verify, failure, code, email) => {
    if (attempts.size > 5000) for (const [key, a] of attempts) if (Date.now() - a.t > 10 * 60e3) attempts.delete(key);
    const marks = [[ipOf(req), 20], ...(email ? [['@' + String(email).trim().toLowerCase().slice(0, 200), 30]] : [])].map(([key, max]) => {
      let a = attempts.get(key); if (!a || Date.now() - a.t > 10 * 60e3) attempts.set(key, a = { n: 0, t: Date.now() });
      return { a, max };
    });
    if (marks.some(({ a, max }) => a.n >= max)) { send(res, 429, { error: 'Trop d\'essais, réessaie dans quelques minutes.' }); return false; }
    marks.forEach(({ a }) => a.n++); // compté avant la vérification, qui est asynchrone
    // une réussite retire son propre essai, pas les échecs d'avant : un élève connecté ne peut pas remettre le compteur à zéro
    if (await verify()) { marks.forEach(({ a }) => a.n--); return true; }
    send(res, code, { error: failure }); return false;
  };

  // le nom du compte est aussi celui de « moi » parmi les élèves
  const syncMe = () => {
    const { name } = account.info(), self = meta.students.find(x => x.me), other = meta.students.find(x => x !== self && x.name.toLowerCase() === name.toLowerCase());
    if (other) { if (self) self.me = false; other.me = true; }
    else if (self) self.name = name;
    else meta.students.push({ id: newId(), name, color: PALETTE[meta.students.length % PALETTE.length], me: true });
    saveMeta();
  };

  if (p === '/api/session' && m === 'GET') return send(res, 200, { account: account.exists, canReset: account.canReset, open: members.open });
  const NO_INVITE = 'Cette invitation n’est pas valable ou a expiré. Demande un nouveau lien.', inviteView = inv => { const mo = moduleOf(inv.moduleId); return { moduleId: mo.id, module: mo.name, subject: (meta.subjects.find(x => x.id === mo.subjectId) || {}).name || '', by: account.info().name, rule: members.rule(mo.id) }; };
  const im = p.match(/^\/api\/invites\/([A-Za-z0-9-]{1,40})$/);
  if (im && m === 'GET') { // ce que montre la page d'inscription avant de créer un compte
    if (await checkPassword(() => members.invite(im[1]), NO_INVITE, 404)) send(res, 200, inviteView(members.invite(im[1])));
    return;
  }
  if (p === '/api/signup' && m === 'POST') { // le premier compte gère les cours et demande le code du serveur ; les suivants sont des élèves, invités ou qui demandent un compte
    const b = await readBody(req, 4096);
    if (!account.exists) {
      if (!await checkPassword(() => account.isCode(b.code), 'Le code du serveur est incorrect.', 403)) return;
      const error = await account.signup(b); if (error) return send(res, 400, { error });
      syncMe(); return send(res, 201, account.info(), sessionCookie(account, true));
    }
    if (!b.code && members.open) { // sans invitation : une demande, que le compte principal valide. Cinq essais par adresse IP en dix minutes
      const key = 'demande ' + ipOf(req), old = attempts.get(key), a = old && Date.now() - old.t < 10 * 60e3 ? old : { n: 0, t: Date.now() }; attempts.set(key, a);
      if (a.n++ >= 5) return send(res, 429, { error: 'Trop d\'essais, réessaie dans quelques minutes.' });
      const { error, user } = await members.signup(b); if (error) return send(res, 400, { error });
      const who = user.info(); mail.send({ to: account.info().email, subject: 'Un élève demande un compte', lines: [who.name + ' (' + who.email + ') demande un compte sur Rihla.', 'Valide ou refuse sa demande dans la page « Élèves ».'], button: ['Voir la demande', 'members'] });
      return send(res, 202, { pending: true });
    }
    if (!await checkPassword(() => members.invite(b.code), NO_INVITE, 403)) return;
    const inv = members.invite(b.code), { error, user } = await members.signup(b, inv); if (error) return send(res, 400, { error });
    notify({ kind: 'welcome', ...user.info(), moduleId: inv.moduleId });
    return send(res, 201, user.info(), sessionCookie(user, true));
  }
  if (p === '/api/login' && m === 'POST') {
    const b = await readBody(req, 4096), user = account.isEmail(b) ? account : members.byEmail(b);
    // adresse inconnue : le même calcul est fait, pour ne pas la révéler par le temps de réponse
    if (await checkPassword(async () => await (user || account).isPassword(b.password) && !!user, 'E-mail ou mot de passe incorrect.', 401, b.email)) {
      if (user.pending) send(res, 403, { error: 'Ton compte attend encore d’être validé par la personne qui gère les cours.' });
      else send(res, 200, { ok: true }, sessionCookie(user, !!b.keep));
    }
    return;
  }
  if (p === '/api/guest' && m === 'POST') { // lien de partage d'un module, sans compte
    const b = await readBody(req, 1024); if (!await checkPassword(() => members.guest(b.code), 'Ce lien n’est plus ouvert. Demande un nouveau lien à la personne qui te l’a envoyé.', 404)) return;
    const guest = members.guest(b.code), [moduleId] = guest.modules, me = sessionUser(req);
    if (me === account || (me && me.modules.includes(moduleId))) return send(res, 200, { moduleId });   // déjà l'accès : la session en cours reste
    if (me && me.role === 'student' && !b.leave) return send(res, 409, { error: 'Ouvrir ce lien ferme ta session.' });
    return send(res, 200, { moduleId }, sessionCookie(guest, true));
  }
  if (p === '/api/reset' && m === 'POST') { // élève : lien reçu ; compte principal : nouveau code du serveur
    const b = await readBody(req, 4096), user = b.token ? members.resetUser(b.token) : account;
    if (!await checkPassword(() => b.token ? !!user : account.canReset && account.isCode(b.code), b.token ? 'Ce lien a déjà servi ou a expiré. Demande un nouveau lien.' : 'Ce code ne convient pas. Change APP_PASSWORD, redéploie, puis entre sa nouvelle valeur.', 403)) return;
    const error = await user.setPassword(b.password); if (error) return send(res, 400, { error });
    return send(res, 200, user.info(), sessionCookie(user, true));
  }
  const CLOSED = { 'Set-Cookie': 'cs=; HttpOnly; Path=/; Max-Age=0' };
  if (p === '/api/logout' && m === 'POST') return send(res, 200, { ok: true }, CLOSED);
  const user = sessionUser(req);
  if (!user) return send(res, 401, { error: 'Connexion requise.' });
  if (p === '/api/me') return send(res, 200, user.info());
  if (user.role === 'guest') return student(req, res, url, p, user);   // sans compte : ni réglages, ni invitation
  const own = p.match(/^\/api\/account(?:\/(password|sessions|delete))?$/);
  if (own && m === 'POST') {
    const b = await readBody(req, 4096), confirm = () => checkPassword(() => user.isPassword(b.current), 'Le mot de passe actuel est incorrect.', 403);
    if (own[1] === 'delete') { // un élève efface son compte ; celui qui gère les cours n'est pas effaçable d'ici
      if (user === account) return send(res, 403, { error: 'Le compte qui gère les cours ne s’efface pas ici.' });
      if (!await confirm()) return;
      proposals.forget(user.id); user.remove(); return send(res, 200, { ok: true }, CLOSED);
    }
    if (own[1] === 'sessions') user.closeSessions();
    else if ((own[1] || !user.isEmail(b)) && !await confirm()) return;   // le nom seul se change sans mot de passe
    const error = own[1] === 'sessions' ? '' : own[1] ? await user.setPassword(b.password) : user === account && members.byEmail(b) ? 'Cette adresse e-mail est déjà celle d’un élève.' : user.setIdentity(b);
    if (error) return send(res, 400, { error });
    if (!own[1] && user === account) syncMe();
    return send(res, 200, user.info(), sessionCookie(user, /^\d+k/.test(cookies(req).cs)));
  }
  if (user !== account) {
    user.touch();
    if (p !== '/api/join' || m !== 'POST') return student(req, res, url, p, user);
    const { code } = await readBody(req, 1024); if (!await checkPassword(() => members.invite(code), NO_INVITE, 404)) return;
    const inv = members.invite(code), error = user.join(inv.moduleId); return error ? send(res, 403, { error }) : send(res, 200, inviteView(inv));
  }
  /* ---------- à partir d'ici : compte principal seulement ---------- */
  const em = p.match(/^\/api\/members(?:\/([a-zA-Z0-9]+)(?:\/([a-zA-Z0-9]+)(?:\/([a-zA-Z0-9]+))?)?)?$/);
  if (em) {
    const [code, out, notice] = members.handle(m, em.slice(1), ['POST', 'PATCH'].includes(m) ? await readBody(req, 16384) : {});
    if (m === 'DELETE' && em[1] && !em[2] && code === 200) proposals.forget(em[1]);
    if (notice) out.mail = await notify(notice);
    return send(res, code, out);
  }
  if (p === '/api/mail') return send(res, ...await mail.handle(m, m === 'POST' ? await readBody(req, 4096) : {}, account.info().email));
  const aim = p.match(/^\/api\/ai(?:\/([a-z]{2,20})(?:\/(test))?)?$/);
  if (aim) return send(res, ...await ai.handle(m, aim[1], aim[2], ['POST', 'PATCH'].includes(m) ? await readBody(req, 4096) : {}));

  const am = p.match(/^\/api\/asks(?:\/([a-f0-9]{10}))?$/);
  if (am) return send(res, ...ask.handle(m, am[1], m === 'POST' ? await readBody(req, 4096) : {}));
  const fm = p.match(/^\/api\/fixes(?:\/([a-f0-9]{10}))?$/);
  if (fm) return send(res, ...await fixes.handle(m, fm[1], url.searchParams, m === 'POST' ? await readBody(req, 4096) : {}));
  const bm = p.match(/^\/api\/backups(?:\/([a-z0-9.-]+))?$/);
  if (bm && m === 'GET') return backup.handle(res, bm[1], url.searchParams.get('audio') === '1', send);
  if (p === '/api/search' && m === 'GET') return send(res, 200, search(url.searchParams.get('q') || '', courses.values(), meta.modules));
  if (p === '/api/meta' && m === 'GET') return send(res, 200, { ...meta, ai: ai.name(), asking: members.asking, mail: mail.on });
  if (p === '/api/progress/reset' && m === 'POST') {   // fiches et quiz à repasser : seuls la progression et les scores partent, pas les questions
    const b = await readBody(req, 1024), list = resetTargets([...courses.values()], b);
    if (!list) return send(res, 400, { error: 'Choisis un cours ou un module, et ce qu’il faut remettre à zéro.' });
    if (!list.length) return send(res, 404, { error: 'Cours introuvable' });
    for (const c of list) { if (b.cards) (c.cards || []).forEach(clearCard); if (b.quiz) c.quizScores = []; persist(c); }
    return send(res, 200, { ok: true });
  }
  const mdm = p.match(/^\/api\/meta\/modules(?:\/([a-f0-9]{10})(?:\/(synthesize|close|reopen|exam|score|prep))?)?$/);
  if (mdm) {
    const id = mdm[1], act = mdm[2];
    const sameName = (name, sid, except) => meta.modules.some(x => x !== except && (x.subjectId || '') === (sid || '') && x.name.toLowerCase() === name.toLowerCase());
    if (!id && m === 'POST') {
      const b = await readBody(req, 4096), name = String(b.name || '').trim().slice(0, 80);
      if (!name) return send(res, 400, { error: 'Le nom du module est obligatoire.' });
      const sid = meta.subjects.some(x => x.id === b.subjectId) ? b.subjectId : '';
      if (sameName(name, sid)) return send(res, 409, { error: 'Ce module existe déjà dans cette matière.' });
      const mo = { id: newId(), name, subjectId: sid, closed: false, closedAt: 0, created: Date.now(), stale: false, rev: 0, synth: null, status: { stage: 'idle', msg: '' } };
      meta.modules.push(mo); saveMeta(); return send(res, 201, mo);
    }
    const mo = moduleOf(id); if (!mo) return send(res, 404, { error: 'Module introuvable' });
    if (!act) {
      if (m === 'PATCH') {
        const b = await readBody(req, 4096);
        const name = typeof b.name === 'string' && b.name.trim() ? b.name.trim().slice(0, 80) : mo.name;
        const sid = 'subjectId' in b ? (meta.subjects.some(x => x.id === b.subjectId) ? b.subjectId : '') : mo.subjectId;
        if (sameName(name, sid, mo)) return send(res, 409, { error: 'Ce module existe déjà dans cette matière.' });
        if (Array.isArray(b.days)) mo.days = [...new Set(b.days)].filter(d => Number.isInteger(d) && d >= 0 && d <= 6).sort();
        if (typeof b.book === 'boolean') mo.book = b.book;   // les élèves peuvent télécharger le livre
        const moved = sid !== mo.subjectId;
        mo.name = name; mo.subjectId = sid;
        if (moved) { const s = meta.subjects.find(x => x.id === sid); for (const c of moduleCourses(mo)) { c.subjectId = s ? s.id : ''; c.subject = s ? s.name : ''; persist(c); } }
        saveMeta(); return send(res, 200, mo);
      }
      if (m === 'DELETE') {
        for (const c of moduleCourses(mo)) { c.moduleId = ''; persist(c); }
        meta.modules = meta.modules.filter(x => x !== mo); queue.splice(0, queue.length, ...queue.filter(k => !k.endsWith(':' + mo.id))); saveMeta(); return send(res, 200, { ok: true });
      }
      return send(res, 405, { error: 'Méthode non permise' });
    }
    if (m !== 'POST') return send(res, 405, { error: 'Méthode non permise' });
    const list = moduleCourses(mo);
    if (act === 'reopen') {
      mo.closed = false; mo.closedAt = 0; mo.stale = true; mo.rev = (mo.rev || 0) + 1;
      if (mo.synth) { mo.synth.final = false; mo.synth.conclusion = ''; }
      saveMeta(); return send(res, 200, mo);
    }
    if (!list.some(c => c.analysis)) return send(res, 400, { error: 'Il faut au moins un cours analysé dans ce module.' });
    if (act === 'prep') { enqueueModule(mo.id, 'prep'); return send(res, 202, mo); }
    if (act === 'exam') { enqueueModule(mo.id, 'exam'); return send(res, 202, mo); }
    if (act === 'score') {
      const entry = examEntry(mo, await readBody(req, 8192)); if (!entry) return send(res, 409, { error: 'Cet examen a été remplacé par un autre : recommence.' });
      mo.scores = [...(mo.scores || []), entry].slice(-50); saveMeta(); return send(res, 201, entry);
    }
    if (act === 'close') {
      if (list.some(c => ['queued', 'analyzing'].includes(c.status && c.status.stage))) return send(res, 400, { error: 'Attends la fin de l’analyse des cours du module avant de le clôturer.' });
      mo.closed = true; mo.closedAt = Date.now(); saveMeta(); enqueueModule(mo.id); return send(res, 202, mo);
    }
    enqueueModule(mo.id); return send(res, 202, mo); // synthesize
  }
  const gm = p.match(/^\/api\/meta\/modules\/([a-f0-9]{10})\/terms(?:\/([a-f0-9]{10}))?$/);
  if (gm) {
    const mo = moduleOf(gm[1]); if (!mo) return send(res, 404, { error: 'Module introuvable' });
    const [code, out] = glossary.edit(mo, gm[2], m, await readBody(req, 8192), newId);
    if (code < 300) saveMeta();
    return send(res, code, out);
  }
  const km = p.match(/^\/api\/meta\/(subjects|teachers|students)(?:\/([a-f0-9]{10}))?$/);
  if (km) {
    const kind = km[1], list = meta[kind], id = km[2];
    if (!id && m === 'POST') {
      const b = await readBody(req, 4096), name = String(b.name || '').trim().slice(0, 80);
      if (!name) return send(res, 400, { error: 'Le nom est obligatoire.' });
      if (list.some(x => x.name.toLowerCase() === name.toLowerCase())) return send(res, 409, { error: 'Ce nom existe déjà.' });
      const it = { id: newId(), name, color: colorOk(b.color) ? b.color : PALETTE[list.length % PALETTE.length] };
      if (kind === 'teachers') it.subjectIds = (Array.isArray(b.subjectIds) ? b.subjectIds : []).filter(s => meta.subjects.some(x => x.id === s));
      if (kind === 'students') it.me = !!b.me && !list.some(x => x.me);
      list.push(it); saveMeta(); return send(res, 201, it);
    }
    const it = list.find(x => x.id === id); if (!it) return send(res, 404, { error: KINDS[kind][0].toUpperCase() + KINDS[kind].slice(1) + ' introuvable' });
    if (m === 'PATCH') {
      const b = await readBody(req, 4096);
      if (typeof b.name === 'string' && b.name.trim()) {
        const name = b.name.trim().slice(0, 80);
        if (list.some(x => x !== it && x.name.toLowerCase() === name.toLowerCase())) return send(res, 409, { error: 'Ce nom existe déjà.' });
        it.name = name;
      }
      if (colorOk(b.color)) it.color = b.color;
      if (kind === 'teachers' && Array.isArray(b.subjectIds)) it.subjectIds = b.subjectIds.filter(s => meta.subjects.some(x => x.id === s));
      if (kind === 'students' && typeof b.me === 'boolean') { if (b.me) list.forEach(x => { x.me = false; }); it.me = b.me; }
      if (kind === 'subjects') for (const c of courses.values()) if (c.subjectId === it.id && c.subject !== it.name) { c.subject = it.name; persist(c); }
      saveMeta(); return send(res, 200, it);
    }
    if (m === 'DELETE') {
      meta[kind] = list.filter(x => x !== it);
      if (kind === 'subjects') { meta.modules.forEach(mo => { if (mo.subjectId === it.id) mo.subjectId = ''; }); meta.teachers.forEach(t => { t.subjectIds = (t.subjectIds || []).filter(s => s !== it.id); }); for (const c of courses.values()) if (c.subjectId === it.id) { c.subjectId = ''; c.subject = ''; persist(c); } }
      if (kind === 'teachers') for (const c of courses.values()) if (c.teacherId === it.id) { c.teacherId = ''; persist(c); }
      saveMeta(); return send(res, 200, { ok: true });
    }
    return send(res, 405, { error: 'Méthode non permise' });
  }

  if (p === '/api/courses' && m === 'GET') return send(res, 200, [...courses.values()].map(light));
  if (p === '/api/courses' && m === 'POST') {
    const b = await readBody(req, 4096);
    const id = crypto.randomBytes(6).toString('hex');
    const c = { id, title: String(b.title || '').slice(0, 120) || 'Cours du ' + new Date().toLocaleDateString('fr-FR'), autoTitle: !b.title, subject: '', subjectId: '', teacherId: '', number: null, period: '', source: 'audio', created: Date.now(), updated: Date.now(), transcript: '', analysis: null, cards: [], status: { stage: 'idle', msg: '' } };
    applyLinks(c, b);
    courses.set(id, c); persist(c); return send(res, 201, c);
  }
  const tm = p.match(/^\/api\/courses\/([a-f0-9]{12})\/notes\/text$/);
  if (tm && m === 'POST') {
    const c = courses.get(tm[1]); if (!c) return send(res, 404, { error: 'Cours introuvable' });
    c.notes = c.notes || [];
    if (c.notes.length >= 20) return send(res, 400, { error: 'Maximum 20 supports et notes par cours.' });
    const b = await readBody(req, 2 * 1024 * 1024), made = textNote(c, b); if (made.error) return send(res, 400, { error: made.error });
    const n = { ...made, studentId: authorId(b.studentId) };
    c.notes.push(n); persist(c); const { text: _t, ...out } = n; return send(res, 201, { ...out, chars: n.text.length });
  }
  const pm = p.match(/^\/api\/courses\/([a-f0-9]{12})\/proposals\/([a-f0-9]{10})(?:\/(file))?$/);
  if (pm) {
    const c = courses.get(pm[1]); if (!c) return send(res, 404, { error: 'Cours introuvable' });
    const out = await proposals.owner(req, res, c, pm[2], pm[3]); return out && send(res, ...out);
  }
  const nm = p.match(/^\/api\/courses\/([a-f0-9]{12})\/notes(?:\/([a-f0-9]{10})(?:\/(file|text|pages)(?:\/(\d{1,3}))?)?)?$/);
  if (nm) {
    const c = courses.get(nm[1]); if (!c) return send(res, 404, { error: 'Cours introuvable' });
    c.notes = c.notes || [];
    if (!nm[2] && m === 'POST') {
      if (c.notes.length >= 20) return send(res, 400, { error: 'Maximum 20 supports et notes par cours.' });
      const q = url.searchParams, made = fileNote(c, await readRaw(req, 40 * 1024 * 1024), q.get('name')); if (made.error) return send(res, 400, { error: made.error });
      const n = { ...made, ...(q.get('role') === 'support' ? { role: 'support', studentId: '' } : { studentId: authorId(q.get('student')) }) };
      c.notes.push(n); persist(c); const { text, ...out } = n; return send(res, 201, out);
    }
    const n = c.notes.find(x => x.id === nm[2]); if (!n) return send(res, 404, { error: 'Fichier introuvable' });
    if (nm[3] === 'text' && m === 'GET') return send(res, 200, { text: n.text || '' });
    if (nm[3] === 'pages' && m === 'GET') { // PDF en images, pour le livre du module
      if (n.ext !== 'pdf') return send(res, 400, { error: 'Ce document n’est pas un PDF.' });
      if (!nm[4]) return send(res, 200, await pages.count(noteFile(c, n)));
      const img = await pages.render(noteFile(c, n), +nm[4]); if (!img) return send(res, 404, { error: 'Page illisible' });
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' }); return res.end(img);
    }
    if (nm[3] && m === 'GET') return sendNote(res, c, n);
    if (m === 'PATCH') {
      const b = await readBody(req, 4096);
      if ('studentId' in b || 'role' in b) { // changer d'auteur : l'analyse est à refaire avec ce document
        n.role = b.role === 'support' ? 'support' : ''; n.studentId = !isSupport(n) && meta.students.some(x => x.id === b.studentId) ? b.studentId : '';
        if (c.analysis && c.analysis.notesUsed) c.analysis.notesUsed = c.analysis.notesUsed.filter(x => x !== n.id);
      }
      if (typeof b.name === 'string' && b.name.trim()) n.name = b.name.trim().slice(0, 120);
      persist(c); const { text, ...out } = n; return send(res, 200, out);
    }
    if (m === 'DELETE') {
      c.notes = c.notes.filter(x => x !== n); try { fs.unlinkSync(noteFile(c, n)); } catch {}
      persist(c); return send(res, 200, { ok: true });
    }
    return send(res, 405, { error: 'Méthode non permise' });
  }
  if (await audio.handle(req, res, url, p)) return;
  const ma = p.match(/^\/api\/courses\/([a-f0-9]{12})\/actions(?:\/([a-f0-9]{10}))?$/);
  if (ma) { // actions à mettre en pratique : { id, text, days: ['2026-12-22', …], own: ajoutée à la main }
    const c = courses.get(ma[1]); if (!c) return send(res, 404, { error: 'Cours introuvable' });
    const list = c.actions || [], it = list.find(a => a.id === ma[2]);
    if (ma[2] && !it) return send(res, 404, { error: 'Action introuvable' });
    if (m === 'DELETE' && it) c.actions = list.filter(a => a !== it);
    else if (m === 'PATCH' && it) {
      const b = await readBody(req, 1024);
      if (!DAY_RE.test(b.day)) return send(res, 400, { error: 'Jour invalide.' });
      it.days = setDay(it.days, b);
    } else if (m === 'POST' && !it) {
      const text = String((await readBody(req, 4096)).text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      if (!text) return send(res, 400, { error: 'Écris l’action.' });
      if (list.length >= MAX_ACTIONS) return send(res, 400, { error: 'Ce cours a déjà ' + MAX_ACTIONS + ' actions.' });
      c.actions = [...list, { id: newId(), text, days: [], own: true }];
    } else return send(res, 405, { error: 'Méthode non permise' });
    persist(c); return send(res, 200, c.actions);
  }
  const mk = p.match(/^\/api\/courses\/([a-f0-9]{12})\/marks(?:\/([a-f0-9]{10}))?$/);
  if (mk) { // moments marqués pendant le cours : l'identifiant vient du navigateur, un envoi répété ne crée pas de doublon
    const c = courses.get(mk[1]); if (!c) return send(res, 404, { error: 'Cours introuvable' });
    c.marks = c.marks || [];
    if (m === 'DELETE' && mk[2]) { c.marks = c.marks.filter(k => k.id !== mk[2]); persist(c); return send(res, 200, { ok: true }); }
    if (m !== 'POST' || mk[2]) return send(res, 405, { error: 'Méthode non permise' });
    const b = await readBody(req, 1024);
    if (!/^[a-f0-9]{10}$/.test(b.id) || !['key', 'doubt'].includes(b.kind) || !Number.isFinite(b.t) || b.t < 0) return send(res, 400, { error: 'Marqueur invalide.' });
    if (!c.marks.some(k => k.id === b.id) && c.marks.length < 300) { c.marks.push({ id: b.id, t: Math.round(b.t), kind: b.kind }); c.marks.sort((x, y) => x.t - y.t); persist(c); }
    return send(res, 201, { ok: true });
  }
  const mm = p.match(/^\/api\/courses\/([a-f0-9]{12})(?:\/(analyze|chapters|quiz|cards\/(\d+)\/review))?$/);
  if (!mm) return send(res, 404, { error: 'Introuvable' });
  const c = courses.get(mm[1]); if (!c) return send(res, 404, { error: 'Cours introuvable' });

  if (!mm[2]) {
    if (m === 'GET') return send(res, 200, c);
    if (m === 'DELETE') { courses.delete(c.id); audio.removeAll(c); fs.rmSync(path.join(NOTES_DIR, c.id), { recursive: true, force: true }); try { fs.unlinkSync(path.join(COURSES_DIR, c.id + '.json')); } catch {} if (c.moduleId && c.analysis) touchModule(c.moduleId); return send(res, 200, { ok: true }); }
    if (m === 'PATCH') {
      const b = await readBody(req);
      if (typeof b.title === 'string') { c.title = b.title.trim().slice(0, 120) || 'Sans titre'; c.autoTitle = false; }
      applyLinks(c, b);
      if (typeof b.transcript === 'string') { c.transcript = b.transcript; audio.setProgress(c, b.progress); }
      persist(c); return send(res, 200, { ok: true, updated: c.updated });
    }
  }
  if (mm[2] === 'analyze' && m === 'POST') {
    if (plain(c.transcript).trim().length < 80 && !(c.notes || []).length) return send(res, 400, { error: 'Ajoute une transcription (au moins quelques phrases) un support ou des notes (PDF, photos) pour lancer l’analyse.' });
    enqueue(c.id); return send(res, 202, { ok: true });
  }
  if (mm[2] === 'chapters' && m === 'POST') {
    if (!c.analysis) return send(res, 400, { error: 'Analyse d’abord ce cours.' });
    enqueue(c.id, true); return send(res, 202, { ok: true });
  }
  if (mm[2] === 'quiz' && m === 'POST') {
    const entry = quizEntry(c, await readBody(req, 1024)); if (!entry) return send(res, 400, { error: 'Score invalide.' });
    c.quizScores = [...(c.quizScores || []), entry].slice(-50);
    persist(c); return send(res, 201, c.quizScores);
  }
  if (mm[3] !== undefined && m === 'POST') {
    const card = (c.cards || [])[+mm[3]]; if (!card) return send(res, 404, { error: 'Fiche introuvable' });
    gradeCard(card, !!(await readBody(req, 1024)).ok); countReview(meta.activity); saveMeta();
    persist(c); return send(res, 200, { ok: true, card });
  }
  return send(res, 405, { error: 'Méthode non permise' });
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'display-capture=(self), microphone=(self), camera=()');
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Méthode non permise');
    return serveStatic(req, res, url.pathname);
  } catch (e) {
    console.error(e.message);
    if (!res.headersSent) send(res, /Trop volumineux|JSON/.test(e.message) ? 400 : 500, { error: e.message });
  }
});
server.listen(PORT, '0.0.0.0', () => console.log('Rihla prêt sur le port ' + PORT));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => server.close(() => process.exit(0)));
