/* Rihla — interface. Capture audio + Whisper dans le navigateur, analyse par l'IA choisie côté serveur. */
import { AudioSaver, readSlice } from './recorder.js';
import { openSound } from './decode.js';
import { inApp, hasNative, native } from './native.js';
import { stamp, readable, locate, around, addPassage, plain } from './passages.js';
import { findFixes, applyFixes, correct, dirOf } from './terms.js';
import { NAME, NAME_AR, ICON } from './brand.js';
import { createAuth, inviteCode, isAuthPage } from './auth.js';
import { createMembers } from './members.js';
import { createAI } from './ai.js';
import { createMailPage } from './mail.js';
import { createProposals } from './proposals.js';
import { day } from './access.js';
import * as pc from './pcbackup.js';
import { conceptState, weekOf } from './progress.js';
import { families } from './graph.js';
import { createBooklets } from './booklet.js';
import { createModuleBook } from './modulebook.js';
import { letters } from './themes.js';
import { pickCards, nextClass, inDays } from './review.js';
import { todayActions } from './today.js';
const SVGNS = 'http://www.w3.org/2000/svg';
const $ = (s, r = document) => r.querySelector(s);
const SR = 16000;
const MEDIA = 'audio/*,video/*,.mp3,.m4a,.wav,.ogg,.opus,.webm,.mp4,.mkv,.aac,.flac,application/ogg';
const onPhone = /Android|iPhone|iPad/i.test(navigator.userAgent);
const canTab = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);

/* ============================== helpers ============================== */
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const kid of kids.flat(9)) { if (kid == null || kid === false) continue; e.append(kid.nodeType ? kid : document.createTextNode(String(kid))); }
  // « auto » suit la langue dominante du texte, pas sa première lettre ; un champ vide laisse le navigateur décider pendant la saisie
  if (e.dir === 'auto' && (e.value || e.textContent)) e.dir = dirOf(e.value || e.textContent);
  return e;
}
function S(tag, props, ...kids) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(props || {})) if (v != null) e.setAttribute(k, v);
  for (const kid of kids.flat(9)) { if (kid == null) continue; e.append(kid.nodeType ? kid : document.createTextNode(String(kid))); }
  return e;
}
const ICONS = {
  mic: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v3"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  graph: '<circle cx="6" cy="7" r="2.2"/><circle cx="18" cy="6" r="2.2"/><circle cx="12" cy="18" r="2.2"/><path d="M8 8l8-1M7 9l4 7M17 8l-4 8"/>',
  cards: '<rect x="3" y="7" width="14" height="12" rx="2"/><path d="M7 4h12a2 2 0 0 1 2 2v9"/>',
  down: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  logout: '<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>',
  undo: '<path d="M4 5v5h5"/><path d="M4.6 10A8 8 0 1 1 4 14"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  book: '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h10"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  users: '<circle cx="9" cy="8" r="3.4"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.9a3.4 3.4 0 0 1 0 6.2M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  dots: '<circle cx="5" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="19" cy="12" r="1.5" fill="currentColor"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeoff: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/><path d="M4 4l16 16"/>'
};
function icon(name, size) {
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ico'); s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  if (size) { s.style.width = s.style.height = size + 'px'; }
  s.innerHTML = ICONS[name] || '';
  return s;
}
const str = x => typeof x === 'string' ? x.trim() : (x == null ? '' : String(x).trim());
const arr = x => Array.isArray(x) ? x : [];
const norm = s => str(s).toLowerCase().normalize('NFD').replace(/[̀-ًͯ-ٰٟ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const clip = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
const fmtDate = t => new Date(t).toLocaleDateString('fr-FR');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const countWords = t => { const p = plain(t).trim(); return p ? p.split(/\s+/).length : 0; };
let toastT;
function flash(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 5200); }
function download(name, text, mime = 'text/plain') {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: mime + ';charset=utf-8' })), download: name.replace(/[\\/:*?"<>|]+/g, ' ') });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

// L'appli Android n'enregistre que les fichiers du serveur, et seulement depuis la version de décembre 2026 : sans ce message, le bouton ne ferait rien.
if (inApp) document.addEventListener('click', e => {
  const a = e.target.closest?.('a[download]'); if (!a || (hasNative && !a.href.startsWith('blob:'))) return;
  e.preventDefault();
  flash(hasNative ? 'Ce fichier s’enregistre depuis le navigateur : ouvre ' + location.host + ' dans Chrome.' : 'Cette version de l’application ne sait pas télécharger. Ouvre ' + location.host + ' dans Chrome, puis installe la nouvelle version depuis « Mon compte ».');
});

/* ============================== texte riche : paragraphes, mots importants en gras surligné ============================== */
const unmd = s => str(s).replace(/\*\*/g, '').replace(/\s+/g, ' ');
const foldCh = ch => { const x = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); return x.length === ch.length ? x : ch; };
const foldS = s => Array.from(String(s), foldCh).join('');
const HLN = 6;
const hlOf = t => { let n = 7; for (const ch of foldS(t)) n = (n * 31 + ch.charCodeAt(0)) >>> 0; return 'hl hl' + (n % HLN); };
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* découpe un texte en paragraphes : lignes vides d'abord, sinon retours à la ligne, sinon groupes de phrases */
function paragraphs(text) {
  const t = str(text).replace(/\r/g, '');
  if (!t) return [];
  let ps = t.split(/\n\s*\n+/).map(p => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
  if (ps.length === 1 && /\n/.test(t)) ps = t.split(/\n+/).map(p => p.trim()).filter(Boolean);
  if (ps.length > 1) return ps;
  const one = ps[0] || '';
  if (one.length < 330) return [one];
  const sents = one.split(/(?<=[.!?…])\s+(?=[A-ZÀ-ÖØ-Ý«"“(\d*])/);
  const out = []; let cur = '', n = 0;
  for (const s of sents) { cur += (cur ? ' ' : '') + s; n++; if (cur.length >= 250 || n >= 3) { out.push(cur); cur = ''; n = 0; } }
  if (cur) { if (out.length && cur.length < 90) out[out.length - 1] += ' ' + cur; else out.push(cur); }
  return out;
}

/* un paragraphe -> noeuds : **gras** d'abord ; sans balises, les notions connues sont surlignées */
function inline(text, names, cap) {
  const src = str(text); if (!src) return [];
  const segs = []; let last = 0, m, hasMarks = false; const re = /\*\*([^*]+?)\*\*/g;
  while ((m = re.exec(src))) { hasMarks = true; if (m.index > last) segs.push({ t: src.slice(last, m.index) }); segs.push({ t: m[1], hl: true }); last = m.index + m[0].length; }
  if (last < src.length) segs.push({ t: src.slice(last) });
  const clean = segs.map(s => s.t.replace(/\*+/g, ''));
  segs.forEach((s, i) => s.t = clean[i]);
  const nodes = [];
  const auto = !hasMarks && names && names.length;
  if (!auto) { segs.forEach(s => nodes.push(s.hl ? h('mark', { class: hlOf(s.t) }, s.t) : s.t)); return nodes; }
  const list = [...new Set(names.map(str).filter(n => n.length >= 3))].sort((a, b) => b.length - a.length).slice(0, 80);
  if (!list.length) return [src.replace(/\*+/g, '')];
  const rx = new RegExp('(?<![\\p{L}\\p{N}])(' + list.map(escRe).join('|') + ')(?![\\p{L}\\p{N}])', 'giu');
  const txt = src.replace(/\*+/g, ''); let pos = 0, count = 0;
  while ((m = rx.exec(txt))) {
    if (cap && count >= cap) break;
    if (m.index > pos) nodes.push(txt.slice(pos, m.index));
    nodes.push(h('mark', { class: hlOf(m[1]) }, m[1])); pos = m.index + m[1].length; count++;
  }
  if (pos < txt.length) nodes.push(txt.slice(pos));
  return nodes;
}
function richNames(a) { return a ? arr(a.concepts).map(k => k.name) : []; }
function rich(text, names) {
  const ps = paragraphs(text); if (!ps.length) return null;
  const seen = new Map();
  const use = names && names.length ? names : null;
  return h('div', { class: 'rich', dir: 'auto' }, ps.map((p, i) => h('p', { class: i === 0 ? 'lead' : '' }, inline(p, use ? use.filter(n => (seen.get(foldS(n)) || 0) < 2) : null, 6).map(n => { if (n.nodeType && n.tagName === 'MARK') { const k = foldS(n.textContent); seen.set(k, (seen.get(k) || 0) + 1); } return n; }))));
}

/* surligne les termes cherchés dans un extrait (insensible aux accents et à la casse) */
function markTerms(text, terms) {
  const t = String(text || ''), f = foldS(t), ranges = [];
  for (const q of terms || []) { if (!q) continue; let i = 0; while ((i = f.indexOf(q, i)) >= 0) { ranges.push([i, i + q.length]); i += q.length; } }
  ranges.sort((a, b) => a[0] - b[0]);
  const out = []; let pos = 0;
  for (const [s, e] of ranges) { if (s < pos) continue; if (s > pos) out.push(t.slice(pos, s)); out.push(h('mark', { class: 'q' }, t.slice(s, e))); pos = e; }
  if (pos < t.length) out.push(t.slice(pos));
  return out;
}
/* ============================== API ============================== */
async function api(path, opt = {}) {
  const r = await fetch(path, { method: opt.method || 'GET', headers: opt.body ? { 'Content-Type': 'application/json' } : {}, body: opt.body ? JSON.stringify(opt.body) : undefined, credentials: 'same-origin' });
  if (r.status === 401 && path !== '/api/login') { auth.show(); throw new Error('auth'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Erreur ' + r.status), { status: r.status });
  return j;
}

/* ============================== état ============================== */
const courses = new Map();      // id -> cours (sans transcription)
const tx = new Map();           // id -> transcription complète
const dirty = new Set();
const progress = new Map();     // id du cours -> { enregistrement: secondes transcrites }, envoyé avec le texte
let route = { name: 'home' }, tab = 'atelier', focusOn = '';   // tab : clé de COURSE_TABS ; focusOn : partie de la page à montrer
let quiz = null, rv = null, gsel = null, showCourseNodes = true, gmode = (() => { try { return localStorage.getItem('cs-graph') === 'progress' ? 'progress' : 'family'; } catch { return 'family'; } })();
const prevStage = new Map();

const meta = { subjects: [], teachers: [], students: [], modules: [], activity: {} };   // matières, modules, professeurs, élèves, nom de l'IA choisie (ai)
const aiName = () => meta.ai || 'Claude';
const account = { name: '', email: '', role: 'owner' };
const isStudent = () => account.role !== 'owner';   // un élève lit et révise ; le serveur refuse le reste (server/student.js)
const isGuest = () => account.role === 'guest';     // entré par un lien de partage, sans compte : comme un élève, mais rien n'est gardé
async function loadMeta() {
  try {
    const next = await api('/api/meta'), old = new Map(meta.modules.map(m => [m.id, m]));
    // les modules gardent leur objet : les pages déjà affichées continuent de modifier le bon
    next.modules = next.modules.map(m => { const o = old.get(m.id); if (!o) return m; for (const k in o) if (!(k in m)) delete o[k]; return Object.assign(o, m); });
    Object.assign(meta, next);
  } catch (e) { if (e.message === 'auth') throw e; }
}
const subjects = () => meta.subjects.map(s => s.name);
const GPAL = ['#7164ef', '#ff668c', '#22bfae', '#f4b740', '#36a6e8', '#ef7956'];
const subjColor = s => { if (!s) return '#8990a4'; const m = meta.subjects.find(x => x.name === s); return m ? m.color : GPAL[Math.abs([...s].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7)) % GPAL.length]; };
const teacherOf = c => meta.teachers.find(t => t.id === c.teacherId);
const moduleOf = id => meta.modules.find(m => m.id === id);
const subjectOf = id => meta.subjects.find(s => s.id === id);
const modCourses = mo => [...courses.values()].filter(c => c.moduleId === mo.id).sort((a, b) => (a.number || 1e9) - (b.number || 1e9) || a.created - b.created);
const modColor = mo => (subjectOf(mo.subjectId) || {}).color || '#8990a4';
const jobBusy = st => ['queued', 'analyzing'].includes(st?.stage);
const modWorking = mo => jobBusy(mo.status);
const PERIODS = { '': 'Périodicité', quotidien: 'Quotidien', hebdo: 'Hebdomadaire', bimensuel: 'Toutes les 2 semaines', mensuel: 'Mensuel', ponctuel: 'Ponctuel' };
const courseLabel = c => [c.subject || 'Cours', moduleOf(c.moduleId)?.name, c.number ? 'Cours n°' + c.number : '', teacherOf(c)?.name, PERIODS[c.period] && c.period ? PERIODS[c.period].toLowerCase() : '', fmtDate(c.created)].filter(Boolean).join(' · ');
const sorted = () => [...courses.values()].sort((a, b) => b.created - a.created);
const cur = () => route.name === 'course' ? courses.get(route.id) : null;

/* ============================== routage ============================== */
const COURSE_TABS = [['resume', 'Résumé'], ['points', 'Points clés'], ['chapitres', 'Chapitres'], ['mindmap', 'Carte'], ['notions', 'Notions'], ['pratique', 'Pratique'], ['fiches', 'Fiches'], ['quiz', 'Quiz'], ['atelier', 'Source']];
const TAB_PART = { notes: 'atelier', supports: 'atelier', proposals: 'atelier' };   // liens vers une partie d'un onglet : #/c/<id>/notes ouvre Source aux notes
const MODULE_TABS = [['cours', 'Cours'], ['prochain', 'Prochain cours'], ['synthese', 'Synthèse'], ['examen', 'Examen et glossaire']];
const ACCOUNT_TABS = [['profil', 'Profil'], ['securite', 'Sécurité'], ['preferences', 'Préférences'], ['ia', 'IA'], ['emails', 'E-mails'], ['sauvegardes', 'Sauvegardes']];
const accountTabs = () => isGuest() ? ACCOUNT_TABS.slice(2, 3) : isStudent() ? ACCOUNT_TABS.slice(0, 3) : ACCOUNT_TABS;
function parseHash() {
  const p = location.hash.replace(/^#\/?/, '').split('/'); focusOn = '';
  if (p[0] === 'c' && p[1]) {
    route = { name: 'course', id: p[1] }; focusOn = TAB_PART[p[2]] ? p[2] : ''; tab = TAB_PART[p[2]] || p[2];
    if (!COURSE_TABS.some(([k]) => k === tab)) tab = courses.get(p[1])?.analysis ? 'resume' : 'atelier';
  }
  else if (p[0] === 's' && p[1]) route = { name: 'subject', id: p[1] === 'none' ? '' : p[1] };
  else if (p[0] === 'm' && p[1]) route = { name: 'module', id: p[1], tab: MODULE_TABS.some(([k]) => k === p[2]) ? p[2] : 'cours' };
  else if (p[0] === 'exam' && p[1]) route = { name: 'exam', id: p[1] };
  else if (p[0] === 'graph') route = { name: 'graph', scope: ['subject', 'module', 'course'].includes(p[1]) && p[2] ? { kind: p[1], id: p[2] } : null };
  else if (p[0] === 'inscription' && p[1]) route = { name: 'join', code: p[1] };   // invitation ouverte en étant déjà connecté
  else if (p[0] === 'partage' && p[1]) route = { name: 'share', code: p[1] };   // lien de partage ouvert en étant déjà connecté
  else if (['review', 'ask', 'manage', 'recordings', 'courses', 'members'].includes(p[0])) route = { name: p[0] };
  else if (p[0] === 'account') route = { name: 'account', tab: accountTabs().some(([k]) => k === p[1]) ? p[1] : accountTabs()[0][0] };
  else if (p[0] === 'search') route = { name: 'search', q: (() => { try { return decodeURIComponent(p.slice(1).join('/')); } catch { return p.slice(1).join('/'); } })() };
  else route = { name: 'home' };
}
function go(hash) { if (location.hash === hash) { onRoute(); } else location.hash = hash; }
async function onRoute() {
  if (isGuest() && isAuthPage()) return leaveGuest();
  parseHash(); quiz = null; closeModal();
  if (route.name === 'share') return openShare(route.code);
  if (route.name === 'join') return joinModule(route.code);
  if (isStudent() && ['ask', 'manage', 'recordings', 'members'].includes(route.name)) return go('#/');
  if (route.name === 'members') { members.refresh(); refreshList().then(render).catch(e => flash(e.message)); }
  if (route.name === 'account') { aiPage.refresh(); mailPage.refresh(); }
  if ($('#main').dataset.at !== location.hash) $('#main').scrollTo({ top: 0, behavior: 'instant' });
  if (route.name === 'course') {
    if (!courses.has(route.id)) return go('#/');
    if (!tx.has(route.id)) { render(); try { const f = await api('/api/courses/' + route.id); tx.set(route.id, f.transcript || ''); } catch {} }
  }
  if (['module', 'exam'].includes(route.name) && !moduleOf(route.id)) return go('#/courses');
  if (route.name === 'subject' && route.id && !subjectOf(route.id)) return go('#/courses');
  if (route.name === 'review') startReview(null);
  if (route.name === 'recordings') await refreshList().catch(() => {});
  if (route.name === 'ask' && !asks) loadAsks().catch(e => flash(e.message));
  if (route.name === 'search') { sr.q = route.q || ''; sr.filter = ''; sr.data = null; sr.busy = sr.q.trim().length >= 2; render(); if (sr.busy) { const q = sr.q, d = await fetchSearch(q); if (route.name === 'search' && sr.q === q) { sr.data = d; sr.busy = false; } } }
  render();
  if (focusOn) $('#sec-' + focusOn)?.scrollIntoView({ block: 'start' });
}

/* ============================== invitations ============================== */
async function joinModule(code) {
  let next = '#/';
  if (!isStudent()) flash('Ce lien est pour tes élèves : toi, tu as déjà accès à tous les modules.');
  else try { const r = await api('/api/join', { method: 'POST', body: { code } }); await Promise.all([refreshList(), loadMeta()]); next = '#/m/' + r.moduleId; flash('Tu as rejoint « ' + r.module + ' ».'); } catch (e) { flash(e.message); }
  history.replaceState(null, '', next); onRoute();
}
/** Lien de partage ouvert avec une session en cours : elle reste si elle donne déjà ce module. */
async function openShare(code) {
  const open = leave => api('/api/guest', { method: 'POST', body: { code, leave } });
  let next = '#/';
  try {
    const r = await open(false).catch(e => { if (e.status !== 409) throw e; return confirm('Ce lien montre un module sans compte. L’ouvrir te déconnecte de ton compte sur cet appareil. Continuer ?') ? open(true) : null; });
    if (r) next = '#/m/' + r.moduleId;
    if ((await api('/api/me')).role === 'guest') { history.replaceState(null, '', next); return location.reload(); }
  } catch (e) { flash(e.message); }
  history.replaceState(null, '', next); onRoute();
}
/** Un visiteur sans compte passe à la connexion ou à l'inscription : sa session s'arrête, l'adresse reste. */
async function leaveGuest(hash = location.hash) {
  try { await api('/api/logout', { method: 'POST' }); history.replaceState(null, '', hash); location.reload(); } catch (e) { flash(e.message); }
}
const guestNote = () => isGuest() ? h('div', { class: 'status guestnote' }, icon('eye', 18), h('span', { class: 'grow' }, 'Tu consultes ce module sans compte' + (meta.modules[0]?.until ? ', jusqu’au ' + day(meta.modules[0].until) : '') + '. Tes réponses et tes révisions ne sont pas gardées.'), h('button', { class: 'btn sm', onclick: () => leaveGuest('#/inscription') }, 'Créer un compte')) : null;
function openJoin() {
  const input = h('input', { class: 'sub-in', required: true, autocomplete: 'off', spellcheck: 'false' });
  showModal('Rejoindre un module', 'Avec le lien ou le code que tu as reçu', h('form', { class: 'guide', onsubmit: e => { e.preventDefault(); const code = inviteCode(input.value); if (code) go('#/inscription/' + code); } },
    h('label', { class: 'field' }, h('span', {}, 'Lien ou code d’invitation'), input), h('button', { class: 'btn pri wide' }, 'Rejoindre')));
  input.focus();
}

/** Modules dont l'accès de l'élève est terminé. */
const endedNote = () => isStudent() && arr(meta.ended).length ? h('div', { class: 'status endnote' }, icon('lock', 18), h('span', { class: 'grow', dir: 'auto' }, meta.ended.map(m => 'Ton accès à « ' + m.name + ' » s’est terminé le ' + day(m.until) + '.').join(' ') + ' Ta progression est gardée. Pour continuer, demande à la personne qui gère tes cours.')) : null;

/* ============================== connexion ============================== */
let started = false;   // une session qui expire en plein cours se rouvre sans recharger l'appli
const auth = createAuth({ h, icon, api, onEnter: async () => {
  if (!started) return init();
  // un autre compte s'est connecté sur cette page : rien du précédent ne doit rester en mémoire
  try { const me = await api('/api/me'); if (me.email !== account.email || me.moduleId !== account.moduleId) location.reload(); else onRoute(); } catch (e) { flash(e.message); }
} });
const proposals = createProposals({ h, icon, api, flash, fmtSize: n => fmtSize(n), go: x => go(x), sync: () => Promise.all([refreshList(), loadMeta()]), redraw: () => render() });
const toValidate = () => isStudent() ? 0 : [...courses.values()].reduce((n, c) => n + arr(c.proposals).length, 0);   // notes d'élèves qui attendent une réponse
const members = createMembers({ h, icon, api, flash, toValidate: () => proposals.review([...courses.values()], true), modal: (...a) => showModal(...a), meta, redraw: () => { if (route.name === 'members') render(); } });

const aiPage = createAI({ h, icon, api, flash, field: auth.field, meta, redraw: () => { if (route.name === 'account' && route.tab === 'ia') renderMain(); } });
const mailPage = createMailPage({ h, icon, api, flash, field: auth.field, meta, redraw: () => { if (route.name === 'account' && route.tab === 'emails') renderMain(); } });

/* ============================== Whisper (dans le navigateur) ============================== */
const MODELS = {
  tiny: { id: 'onnx-community/whisper-tiny', label: 'Ultra léger · ~40 Mo' },
  base: { id: 'onnx-community/whisper-base', label: 'Rapide · ~80 Mo' },
  small: { id: 'onnx-community/whisper-small', label: 'Équilibré · ~250 Mo (recommandé)' },
  turbo: { id: 'onnx-community/whisper-large-v3-turbo', label: 'Précision max · ~800 Mo (carte graphique récente)', gpuOnly: true }
};
const asr = { state: 'idle', device: null, pct: 0, model: null, worker: null, files: {}, pending: new Map(), loadP: null, gpu: null, nextId: 1 };
let modelKey = localStorage.getItem('cs-model') || 'small';
async function detectGpu() {
  if (asr.gpu) return asr.gpu;
  asr.gpu = { gpu: false, f16: false };
  try { if (navigator.gpu) { const a = await navigator.gpu.requestAdapter(); if (a) asr.gpu = { gpu: true, f16: a.features.has('shader-f16') }; } } catch {}
  return asr.gpu;
}
function ensureModel() {
  if (asr.state === 'ready' && asr.model === modelKey) return Promise.resolve();
  if (asr.loadP && asr.model === modelKey) return asr.loadP;
  asr.model = modelKey; asr.state = 'loading'; asr.pct = 0; asr.files = {}; updateModelUI();
  asr.loadP = (async () => {
    const g = await detectGpu();
    let key = modelKey; if (MODELS[key].gpuOnly && !(g.gpu && g.f16)) key = 'small';
    const tryLoad = (device, id) => new Promise((resolve, reject) => {
      if (asr.worker) asr.worker.terminate();
      const w = asr.worker = new Worker('/asr-worker.js', { type: 'module' });
      w.onmessage = ({ data }) => {
        if (data.type === 'progress') {
          const p = data.p || {};
          if (p.file && p.total) { asr.files[p.file] = { l: p.loaded || 0, t: p.total }; const L = Object.values(asr.files); const tot = L.reduce((a, b) => a + b.t, 0); asr.pct = tot ? L.reduce((a, b) => a + b.l, 0) / tot : 0; updateModelUI(); }
        } else if (data.type === 'ready') { asr.device = data.device; resolve(); }
        else if (data.type === 'result') { const r = asr.pending.get(data.id); if (r) { asr.pending.delete(data.id); r.resolve(data.text); } }
        else if (data.type === 'error') { if (data.phase === 'load') reject(new Error(data.message)); else { const r = asr.pending.get(data.id); if (r) { asr.pending.delete(data.id); r.reject(new Error(data.message)); } } }
      };
      w.onerror = e => reject(new Error(e.message || 'Le module Whisper n\'a pas pu démarrer.'));
      w.postMessage({ type: 'load', model: id, device, f16: g.f16 });
    });
    try {
      if (g.gpu) await tryLoad('webgpu', MODELS[key].id);
      else await tryLoad('wasm', MODELS[key === 'turbo' ? 'small' : key].id);
    } catch (e) {
      if (!g.gpu) throw e;
      asr.files = {}; await tryLoad('wasm', MODELS[key === 'turbo' ? 'base' : (key === 'small' ? 'base' : key)].id); // repli processeur
    }
    asr.state = 'ready'; updateModelUI();
  })().catch(e => { asr.state = 'error'; asr.loadP = null; asr.err = e.message; updateModelUI(); throw e; });
  return asr.loadP;
}
function runAsr(pcm) {
  return new Promise((resolve, reject) => {
    const id = asr.nextId++; asr.pending.set(id, { resolve, reject });
    asr.worker.postMessage({ type: 'run', id, audio: pcm, lang: 'french' }, [pcm.buffer]);
  });
}
function updateModelUI() {
  const el = $('#modelchip'); if (!el) return;
  let t;
  if (asr.state === 'loading') t = 'Chargement du modèle… ' + Math.round(asr.pct * 100) + ' %';
  else if (asr.state === 'ready') t = 'Whisper prêt · ' + (asr.device === 'webgpu' ? 'carte graphique' : 'processeur, plus lent');
  else if (asr.state === 'error') t = 'Modèle indisponible : ' + clip(asr.err || 'erreur', 80);
  else t = 'Le modèle se télécharge au premier lancement';
  el.textContent = t; el.className = 'chip' + (asr.state === 'ready' ? ' ok' : asr.state === 'error' ? ' warn' : '');
  const b = $('#modelbar'); if (b) { b.parentElement.hidden = asr.state !== 'loading'; b.style.width = Math.round(asr.pct * 100) + '%'; }
}

/* ============================== capture audio ============================== */
const rec = { active: false, stopping: false, courseId: null, kind: null, t0: 0, stream: null, ctx: null, node: null, analyser: null, chunks: [], len: 0, queue: [], busy: false, pendingSec: 0, level: 0, wake: null, unlock: null, saver: null, audio: null, audioErr: '', pos: 0, gap: false, late: false };
const HALLU = /^(sous[- ]?titr\w*.*|merci d'avoir (regard|écout)\w*.*|abonnez[- ]vous.*|amara\.org.*|(sous[- ]titres?|subtitles?) (par|by).*|à bientôt.*|\*[^*]*\*|\[[^\]]*\]|\([^)]*\)|♪.*|\.+|…+)$/i;
function cleanText(t) {
  t = str(t).replace(/\s+/g, ' ');
  if (!t || t.length < 2 || HALLU.test(t.replace(/[!?.]+$/, '').trim())) return '';
  return t;
}
// À appeler directement au clic : le navigateur refuse le partage d'écran si le clic est trop ancien. Renvoie null en cas d'échec.
async function openStream(kind) {
  let stream;
  try {
    stream = kind === 'tab'
      ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, systemAudio: 'include', selfBrowserSurface: 'exclude' })
      : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
  } catch (e) { flash(e.name === 'NotAllowedError' ? 'Partage annulé ou refusé.' : 'Impossible de démarrer : ' + e.message); return null; }
  if (!stream.getAudioTracks().length) { stream.getTracks().forEach(t => t.stop()); flash('Aucun son partagé. Recommence en cochant « Partager l’audio de l’onglet » (ou du système).'); return null; }
  return stream;
}
async function startListening(kind, stream) {
  const c = cur(); if (!c || rec.active) { stream?.getTracks().forEach(t => t.stop()); return; }
  stream = stream || await openStream(kind); if (!stream) return;
  const at = stream.getAudioTracks()[0];
  try {
    // la capture démarre même si le son ne peut pas être sauvegardé : l'interface le signale
    let audio = null, audioErr = '';
    try { audio = await AudioSaver.open(c.id, kind); } catch (e) { audioErr = e.message; flash('Audio non sauvegardé : ' + e.message + '. La transcription continue.'); }
    const ctx = new AudioContext({ sampleRate: SR }); await ctx.resume();
    await ctx.audioWorklet.addModule('/pcm-worklet.js');
    const src = ctx.createMediaStreamSource(new MediaStream([at]));
    const node = new AudioWorkletNode(ctx, 'pcm'), analyser = ctx.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = .75;
    src.connect(analyser); src.connect(node);
    node.port.onmessage = e => { rec.audio?.push(e.data); rec.chunks.push(e.data); rec.len += e.data.length; drain(false); };
    Object.assign(rec, { active: true, stopping: false, courseId: c.id, kind, t0: Date.now(), stream, ctx, node, analyser, chunks: [], len: 0, queue: [], pendingSec: 0, audio, audioErr, pos: 0, gap: false, late: false });
  } catch (e) { stream.getTracks().forEach(t => t.stop()); flash('Audio impossible à initialiser : ' + e.message); return; }
  stream.getTracks().forEach(t => t.addEventListener('ended', () => stopListening()));
  if (!tx.has(c.id)) tx.set(c.id, '');
  await keepAwake();
  navigator.locks?.request('cs-rec', () => new Promise(r => rec.unlock = r));
  rec.saver = setInterval(saveAll, 10000);
  ensureModel().catch(e => flash('Whisper : ' + e.message));
  render(); tickUI();
}
// Écran éteint, le téléphone coupe le micro.
async function keepAwake() {
  if (hasNative) return native('awake', { on: true }).catch(console.error);
  try { rec.wake = await navigator.wakeLock?.request('screen'); } catch {}
}
function letSleep() { if (hasNative) native('awake', { on: false }).catch(console.error); rec.wake?.release().catch(() => {}); rec.wake = null; }
function flatten() { const out = new Float32Array(rec.len); let o = 0; for (const c of rec.chunks) { out.set(c, o); o += c.length; } return out; }
// Où couper : au moment le plus silencieux entre 16 s et 28 s, pour ne pas trancher un mot.
function quietCut(pcm) {
  const hi = Math.min(pcm.length, 28 * SR), fr = 1600; let best = hi, bestE = Infinity;
  for (let s = 16 * SR; s + fr <= hi; s += fr) { let e = 0; for (let k = s; k < s + fr; k++) e += pcm[k] * pcm[k]; if (e < bestE) { bestE = e; best = s + fr; } }
  return best;
}
function isSilent(pcm) { let e = 0; for (let i = 0; i < pcm.length; i += 8) e += pcm[i] * pcm[i]; return Math.sqrt(e / (pcm.length / 8)) < 0.003; }
function drain(force) {
  for (;;) {
    if (rec.len < SR * .8) { if (force) { rec.chunks = []; rec.len = 0; } return; }
    if (!force && rec.len < 22 * SR) return;
    const flat = flatten(), cut = flat.length >= 22 * SR ? quietCut(flat) : flat.length;
    submit(flat.slice(0, cut));
    const rest = flat.slice(cut); rec.chunks = rest.length ? [rest] : []; rec.len = rest.length;
  }
}
const MAX_LAG = 600;                       // secondes de son en attente de transcription
function submit(pcm) {
  const from = rec.pos / SR; rec.pos += pcm.length;
  if (rec.gap) return; // Whisper est tombé : le son est sauvegardé, la suite se fera avec « Reprendre »
  const dur = pcm.length / SR;
  // appareil trop lent : garder tout le cours en mémoire finirait par fermer la page. Le son est sur le serveur, la suite se transcrit à la fin.
  if (rec.audio && !rec.audio.error && rec.pendingSec > MAX_LAG) { rec.queue = []; rec.gap = rec.late = true; return; }
  rec.queue.push({ pcm: isSilent(pcm) ? null : pcm, from, dur }); rec.pendingSec += dur; pumpAsr();
}
async function pumpAsr() {
  if (rec.busy) return; rec.busy = true;
  try {
    while (rec.queue.length) {
      try { await ensureModel(); } catch (e) { rec.queue = []; rec.pendingSec = 0; rec.gap = !!rec.audio; flash('Whisper ne démarre pas : ' + e.message); break; }
      const j = rec.queue.shift();
      await transcribePiece(rec.courseId, rec.audio, j.from, j.dur, j.pcm);
      rec.pendingSec = Math.max(0, rec.pendingSec - j.dur);
    }
  } finally { rec.busy = false; }
}
// Transcrit un morceau et note l'avancement. « audio » (id, base) est absent si le son n'est pas sauvegardé : pas de repère de temps.
async function transcribePiece(id, audio, from, dur, pcm) {
  if (pcm) {
    let text;
    for (let i = 0; i < 2 && text === undefined; i++) try { text = cleanText(await runAsr(pcm.slice())); } catch (e) { console.error(e); }
    if (text === undefined) text = '(passage non transcrit' + (audio ? ' : réécoute-le' : '') + ')';
    if (text) addText(id, audio ? audio.base + from : null, text);
  }
  if (audio) { progress.set(id, { ...progress.get(id), [audio.id]: from + dur }); dirty.add(id); }
}
function addText(id, t, text) {
  tx.set(id, addPassage(tx.get(id), t, correct(text, meta.fixes))); dirty.add(id);
  const c = courses.get(id); if (c) c.words = countWords(tx.get(id));
  const ta = $('#tr');
  if (ta && route.id === id) {
    const focus = document.activeElement === ta, a = ta.selectionStart, b = ta.selectionEnd, y = ta.scrollTop;
    ta.value = tx.get(id); if (focus) { ta.setSelectionRange(a, b); ta.scrollTop = y; } else ta.scrollTop = ta.scrollHeight;
  }
  updateCount();
}
/* ---------- moments marqués pendant le cours ---------- */
const MARKS = { key: 'Important', doubt: 'Pas compris' };
let markQ = [];                            // marqueurs pas encore reçus par le serveur : { cid, id, t, kind }
function addMark(kind) {
  if (!rec.active) return;
  const t = rec.audio && !rec.audio.error ? rec.audio.base + rec.audio.samples / SR : (Date.now() - rec.t0) / 1000;
  markQ.push({ cid: rec.courseId, id: [...crypto.getRandomValues(new Uint8Array(5))].map(x => x.toString(16).padStart(2, '0')).join(''), t: Math.round(t), kind });
  flash('« ' + MARKS[kind] + ' » marqué à ' + stamp(t) + '.'); saveAll();
}
async function sendMarks() {
  for (const k of [...markQ]) {
    try { await api('/api/courses/' + k.cid + '/marks', { method: 'POST', body: { id: k.id, t: k.t, kind: k.kind } }); const c = courses.get(k.cid); if (c) c.marks = [...arr(c.marks).filter(x => x.id !== k.id), { id: k.id, t: k.t, kind: k.kind }].sort((a, b) => a.t - b.t); }
    catch (e) { if (![400, 404].includes(e.status)) return; } // réseau coupé : nouvel essai au prochain envoi
    markQ = markQ.filter(x => x !== k);
  }
}
function marksCard(c) {
  const list = arr(c.marks); if (!list.length) return null;
  const text = readable(tx.get(c.id));
  return h('div', { class: 'card' }, h('h2', {}, 'Moments marqués'), h('div', { class: 'chaps' }, list.map(k => h('div', { class: 'markrow' },
    h('button', { class: 'chap', onclick: () => openAt(c, { t: Math.max(0, k.t - 8) }) }, h('span', { class: 'n' }, k.kind === 'doubt' ? '?' : '!'), h('span', { class: 't', dir: 'auto' }, h('b', {}, MARKS[k.kind]), h('small', {}, clip(around(text, k.t) || 'Pas de texte à ce moment.', 160))), h('span', { class: 'chip' }, stamp(k.t))),
    h('button', { class: 'xbtn', 'aria-label': 'Retirer ce marqueur', onclick: async () => { try { await api('/api/courses/' + c.id + '/marks/' + k.id, { method: 'DELETE' }); c.marks = c.marks.filter(x => x !== k); renderMain(); } catch (e) { flash(e.message); } } }, icon('x', 14))))));
}
// Un seul envoi à la fois : le texte et l'avancement arrivent toujours dans l'ordre.
let saving = Promise.resolve();
function saveAll() {
  saving = saving.then(async () => {
    await sendMarks();
    for (const id of [...dirty]) {
      if (!tx.has(id)) { dirty.delete(id); continue; }
      dirty.delete(id);
      try { await api('/api/courses/' + id, { method: 'PATCH', body: { transcript: tx.get(id), progress: progress.get(id) } }); } catch (e) { if (e.status !== 404) dirty.add(id); }
    }
  });
  return saving;
}
async function stopListening() {
  if (!rec.active || rec.stopping) return;
  rec.stopping = true; const id = rec.courseId; render();
  rec.stream.getTracks().forEach(t => t.stop());
  await sleep(250);
  try { rec.node.disconnect(); } catch {}
  const saved = rec.audio ? rec.audio.finish() : null;
  drain(true);
  while (rec.queue.length || rec.busy) { await sleep(300); if (!rec.busy && rec.queue.length) pumpAsr(); }
  const audioOk = await saved, gap = rec.gap, late = rec.late && audioOk, recId = rec.audio?.id;
  if (rec.audio && !audioOk) flash('Audio incomplet : ' + rec.audio.error);
  clearInterval(rec.saver); try { rec.unlock?.(); } catch {} letSleep();
  try { await rec.ctx.close(); } catch {}
  rec.active = false; rec.stopping = false; rec.stream = null; rec.audio = null; dirty.add(id);
  await saveAll(); await refreshList().catch(() => {}); render();
  const c = courses.get(id), r = late && c && savedRecs(c).find(x => x.id === recId);
  if (r) await resumeRec(c, r);
  else if (gap) flash('Le son est sauvegardé, mais la transcription est incomplète : clique sur « Reprendre ».');
  else if (countWords(tx.get(id)) >= 15) await runAnalyze(id, true);
  else flash('Pas assez de texte capté pour lancer l’analyse.');
}
async function runAnalyze(id, auto) {
  if (tx.has(id) && correct(tx.get(id), meta.fixes) !== tx.get(id)) { tx.set(id, correct(tx.get(id), meta.fixes)); dirty.add(id); }
  try { await saveAll(); await api('/api/courses/' + id + '/analyze', { method: 'POST' }); await refreshList(); render(); if (auto) flash('Transcription terminée : ' + aiName() + ' prépare tes notes…'); }
  catch (e) { flash(e.message); }
}
function updateCount() {
  const id = route.id; const w = countWords(tx.get(id)); const e = $('#count'); if (e) e.textContent = w + ' mots';
  const b = $('#anabtn'); if (b) b.disabled = str(tx.get(id)).length < 80 && !arr(courses.get(id)?.notes).length;
}
// animation temps réel : minuteur, onde, niveau sonore
function tickUI() {
  if (!rec.active) return;
  const tm = $('#timer'); if (tm) tm.textContent = stamp((Date.now() - rec.t0) / 1000);
  const lag = $('#lagchip'); if (lag) { lag.textContent = rec.late ? 'La suite sera transcrite à la fin' : rec.pendingSec > 3 ? 'Retard de transcription : ' + Math.round(rec.pendingSec) + ' s' : 'Transcription à jour'; lag.className = 'chip' + (rec.pendingSec > 40 ? ' warn' : ' ok'); }
  const ac = $('#audchip');
  if (ac) {
    const a = rec.audio, bad = !a || a.error;
    ac.textContent = bad ? 'Audio non sauvegardé' : a.stalled ? clip(a.stalled, 90) + ' · ' + Math.round(a.waiting) + ' s d’audio en attente' : 'Audio sauvegardé';
    ac.title = bad ? (a ? a.error : rec.audioErr) : ''; ac.className = 'chip' + (bad || a.stalled ? ' warn' : ' ok');
  }
  const cv = $('#wave');
  if (cv && rec.analyser) {
    const a = rec.analyser, f = new Uint8Array(a.frequencyBinCount); a.getByteFrequencyData(f);
    const w = cv.clientWidth, hh = cv.clientHeight, dpr = devicePixelRatio || 1;
    if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = hh * dpr; }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hh);
    const n = Math.min(72, Math.floor(w / 9)), cs = getComputedStyle(document.documentElement);
    const grad = g.createLinearGradient(0, 0, w, 0); grad.addColorStop(0, cs.getPropertyValue('--acc').trim()); grad.addColorStop(1, cs.getPropertyValue('--acc2').trim());
    g.fillStyle = grad; let sum = 0;
    for (let i = 0; i < n; i++) {
      const v = f[Math.floor(Math.pow(i / n, 1.6) * 90)] / 255; sum += v;
      const bh = Math.max(3, v * hh * .95), x = i * (w / n) + 2;
      g.beginPath(); g.roundRect(x, (hh - bh) / 2, Math.max(2, w / n - 5), bh, 3); g.fill();
    }
    rec.level = rec.level * .6 + Math.min(1, sum / n * 2.2) * .4;
    const hero = $('#hero'); if (hero) hero.style.setProperty('--lvl', rec.level.toFixed(3));
  }
  requestAnimationFrame(tickUI);
}

/* ============================== données ============================== */
async function refreshList() {
  const list = await api('/api/courses');
  const ids = new Set(list.map(c => c.id));
  for (const c of list) {
    const old = courses.get(c.id), ps = prevStage.get(c.id);
    courses.set(c.id, c);
    if (ps && ['queued', 'analyzing'].includes(ps) && c.status?.stage === 'done') {
      flash('✓ « ' + c.title + ' » est prêt : résumé, fiches, mindmap, graphe.');
      if (route.name === 'course' && route.id === c.id && tab === 'atelier') { tab = 'resume'; location.hash = '#/c/' + c.id + '/resume'; }
    }
    prevStage.set(c.id, c.status?.stage);
    if (old && !tx.has(c.id)) { /* transcription chargée à la demande */ }
  }
  for (const id of [...courses.keys()]) if (!ids.has(id)) courses.delete(id);
}
const isBusy = c => ['queued', 'analyzing'].includes(c.status?.stage);
let hasApk = false;
const prevMod = new Map(), prevExam = new Map(), prevPrep = new Map();
function startPolling() {
  setInterval(async () => {
    const busy = [...courses.values()].some(isBusy), mw = meta.modules.some(mo => modWorking(mo) || jobBusy(mo.examStatus) || jobBusy(mo.prepStatus));
    if (!busy && !mw) return;
    try {
      const stages = () => JSON.stringify([[...courses.values()].map(c => c.status?.stage), meta.modules.map(m => m.status?.stage)]), before = stages();
      await refreshList(); await loadMeta();
      let redraw = ['courses', 'subject', 'module'].includes(route.name) && stages() !== before;
      for (const mo of meta.modules) {
        const ps = prevMod.get(mo.id), st = mo.status?.stage; prevMod.set(mo.id, st);
        if (ps && ['queued', 'analyzing'].includes(ps) && !['queued', 'analyzing'].includes(st)) {
          if (st === 'done') flash(mo.closed ? '✓ Module « ' + mo.name + ' » clôturé : le bilan final est prêt.' : '✓ Synthèse du module « ' + mo.name + ' » mise à jour.');
          if (route.name === 'module' && route.id === mo.id) { redraw = true; if (st === 'done' && mo.closed && mo.synth?.final && !$('#modal')) moduleBook.open(mo); }   // à la clôture, le livre est proposé
        }
        if (jobBusy(prevExam.get(mo.id)) && !jobBusy(mo.examStatus)) {
          if (mo.examStatus.stage === 'done') flash('✓ L’examen du module « ' + mo.name + ' » est prêt.');
          if (route.name === 'module' && route.id === mo.id) redraw = true;
        }
        prevExam.set(mo.id, mo.examStatus);
        if (jobBusy(prevPrep.get(mo.id)) && !jobBusy(mo.prepStatus) && route.name === 'module' && route.id === mo.id) redraw = true;
        prevPrep.set(mo.id, mo.prepStatus);
      }
      renderSide(); updateAnalysisUI(); updateModuleUI();
      if (redraw) renderMain();
    } catch {}
  }, 2500);
}
function updateModuleUI() {
  if (route.name !== 'module') return; const mo = moduleOf(route.id), b = $('#modstat'); if (!mo || !b) return;
  const t = b.querySelector('.msg'); if (t && modWorking(mo)) t.textContent = (mo.status.msg || 'Synthèse en cours…') + ' — tu peux quitter la page, ça continue sur le serveur.';
}
async function createCourse(source, extra) {
  const c = await api('/api/courses', { method: 'POST', body: { source: source === 'notes' ? 'notes' : 'audio', ...extra } });
  courses.set(c.id, { ...c, words: 0, notes: [] }); tx.set(c.id, '');
  go('#/c/' + c.id + '/atelier');
  for (let i = 0; i < 100 && route.id !== c.id; i++) await sleep(10); // la page du cours doit être ouverte avant de lancer l'écoute
  return c;
}
/* Parcours guidé : 1. où ranger le cours, 2. d'où vient le son. La suite se passe dans l'onglet Source. */
function newCourse(source, moduleId) {
  if (rec.active || imp) { flash('Termine d’abord l’écoute ou l’import en cours.'); return; }
  const open = meta.modules.filter(m => !m.closed), recent = sorted().find(c => open.some(m => m.id === c.moduleId));
  const field = (label, el) => h('label', { class: 'field' }, h('span', {}, label), el);
  const modSel = h('select', { class: 'sel' },
    [...meta.subjects, { id: '', name: 'Sans matière' }].map(sj => { const l = open.filter(m => (m.subjectId || '') === sj.id); return l.length ? h('optgroup', { label: sj.name }, l.map(m => h('option', { value: m.id }, m.name))) : null; }),
    h('option', { value: '' }, 'Sans module'), h('option', { value: '__new' }, '+ Nouveau module'));
  modSel.value = moduleId || recent?.moduleId || (open.length === 1 ? open[0].id : open.length ? '' : '__new');
  const newName = h('input', { class: 'sub-in', dir: 'auto', placeholder: 'ex. Qana’a' });
  const subSel = h('select', { class: 'sel' }, meta.subjects.map(x => h('option', { value: x.id }, x.name)), h('option', { value: '__new' }, '+ Nouvelle matière'));
  const newSubj = h('input', { class: 'sub-in', dir: 'auto', placeholder: 'ex. Spiritualité' });
  const teachSel = h('select', { class: 'sel' }, h('option', { value: '' }, 'Non précisé'), meta.teachers.map(t => h('option', { value: t.id }, t.name)), h('option', { value: '__new' }, '+ Nouveau professeur'));
  const newTeach = h('input', { class: 'sub-in', dir: 'auto', placeholder: 'Nom du professeur' });
  const num = h('input', { class: 'sub-in', type: 'number', min: 1, max: 9999, inputmode: 'numeric' }), date = h('input', { class: 'sub-in', type: 'date', value: ymd(new Date()) });
  const fNew = field('Nom du module', newName), fSub = field('Matière', subSel), fNewSub = field('Nom de la matière', newSubj), fNewTeach = field('Nom du professeur', newTeach);
  const newBox = h('div', { class: 'grow2' }, fNew, fSub, fNewSub);
  let last = null; // dernier cours du module : sert à préremplir
  const sync = () => { const nm = modSel.value === '__new'; newBox.hidden = !nm; fNewSub.hidden = subSel.value !== '__new'; fNewTeach.hidden = teachSel.value !== '__new'; };
  const prefill = () => {
    const mo = moduleOf(modSel.value), list = mo ? modCourses(mo) : []; last = list[list.length - 1] || null;
    num.value = mo || modSel.value === '__new' ? Math.max(0, ...list.map(c => c.number || 0)) + 1 : '';
    if (last?.teacherId) teachSel.value = last.teacherId;
    sync();
  };
  modSel.addEventListener('change', prefill); subSel.addEventListener('change', sync); teachSel.addEventListener('change', sync); prefill();
  const add = async (kind, name, extra) => {
    const same = meta[kind].find(x => norm(x.name) === norm(name) && (!extra || (x.subjectId === extra.subjectId && !x.closed))); if (same) return same;
    const it = await api('/api/meta/' + kind, { method: 'POST', body: { name, ...extra } }); meta[kind].push(it); return it;
  };
  let busy = false;
  const start = async (src, { kind, then } = {}) => {
    if (busy) return; busy = true;
    // le son est demandé avant de créer le cours : un partage annulé ne laisse pas de cours vide
    const stream = kind ? await openStream(kind) : null;
    if (kind && !stream) { busy = false; return; }
    try {
      const body = { moduleId: modSel.value, number: num.value, period: last?.period || '' };
      if (modSel.value === '__new') {
        const sid = subSel.value === '__new' ? (await add('subjects', newSubj.value.trim())).id : subSel.value;
        body.moduleId = (await add('modules', newName.value.trim(), { subjectId: sid })).id;
      }
      const mo = moduleOf(body.moduleId); if (mo?.subjectId) body.subjectId = mo.subjectId;
      body.teacherId = teachSel.value === '__new' ? (await add('teachers', newTeach.value.trim(), null)).id : teachSel.value;
      if (date.value && date.value !== ymd(new Date())) body.date = date.value;
      await createCourse(src, body); renderSide(); if (kind) await startListening(kind, stream); else if (then) await then();
    } catch (e) { stream?.getTracks().forEach(t => t.stop()); flash(e.message); }
    busy = false;
  };
  const step1 = h('form', { class: 'guide', onsubmit: e => {
    e.preventDefault();
    const miss = [[fNew, newName, 'Donne un nom au module.'], [fNewSub, newSubj, 'Donne un nom à la matière.'], [fNewTeach, newTeach, 'Donne le nom du professeur.']].find(([f, i]) => !f.closest('[hidden]') && !i.value.trim());
    if (miss) { flash(miss[2]); miss[1].focus(); return; }
    if (source === 'notes') start('notes'); else show(2);
  } }, field('Module', modSel), newBox, h('div', { class: 'grow2' }, field('Professeur', teachSel), fNewTeach, field('Date du cours', date), field('Numéro du cours', num)),
    h('button', { class: 'btn pri wide' }, 'Continuer', icon('chev', 16)));
  const file = h('input', { type: 'file', accept: MEDIA, hidden: true, onchange: e => { const f = e.target.files[0]; if (f) start('audio', { then: () => importAudio(f) }); } });
  const src = (ic, title, sub, fn) => h('button', { class: 'mvopt', style: '--sc:var(--acc)', onclick: fn }, icon(ic, 20), h('span', { class: 'mvt' }, h('b', {}, title), h('small', {}, sub)), icon('chev', 16));
  const step2 = h('div', { class: 'guide' }, file,
    canTab ? src('monitor', 'Zoom, onglet ou ordinateur', 'Capte le son que tu entends', () => start('audio', { kind: 'tab' })) : null,
    src('mic', 'Micro', 'Cours en salle ou dictée', () => start('audio', { kind: 'mic' })),
    src('upload', 'Fichier audio ou vidéo', 'Un cours déjà enregistré', () => file.click()),
    src('book', 'Support ou notes', 'PDF, photos ou texte collé', () => start('notes')),
    h('button', { class: 'btn ghost', onclick: () => show(1) }, 'Retour'));
  const show = n => showModal(n === 1 ? 'Où ranger ce cours ?' : 'D’où vient le cours ?', source === 'notes' ? 'Cours à partir d’un support ou de notes' : 'Étape ' + n + ' sur 4 · ensuite : écoute, puis analyse', n === 1 ? step1 : step2);
  show(1);
}
let saveTimers = {};
function patchSoon(id, body) { clearTimeout(saveTimers[id + Object.keys(body)[0]]); saveTimers[id + Object.keys(body)[0]] = setTimeout(() => api('/api/courses/' + id, { method: 'PATCH', body }).catch(e => flash(e.message)), 600); }

/* ============================== largeurs réglables ============================== */
// side : côté du panneau réglé par la poignée. La largeur est gardée dans ce navigateur.
const PANELS = { 'side-w': { label: 'Largeur du menu', side: 'left', def: 264, min: 210, max: 420 }, 'cvside-w': { label: 'Largeur du panneau du module', side: 'right', def: 300, min: 220, max: 720 } };
function setPanel(key, w) {
  const p = PANELS[key], v = Math.round(Math.min(p.max, Math.max(p.min, w)));
  document.documentElement.style.setProperty('--' + key, v + 'px');
  document.querySelectorAll('[data-panel="' + key + '"]').forEach(e => e.setAttribute('aria-valuenow', v));
  try { localStorage.setItem('cs-' + key, v); } catch {}
}
function panelWidth(key) { let v = 0; try { v = +localStorage.getItem('cs-' + key); } catch {} return v || PANELS[key].def; }
function resizer(key, panelOf, props) {
  const p = PANELS[key], dir = p.side === 'left' ? 1 : -1;
  const grip = h('div', { ...props, class: 'resizer', role: 'separator', tabindex: 0, 'data-panel': key, 'aria-orientation': 'vertical', 'aria-label': p.label, 'aria-valuemin': p.min, 'aria-valuemax': p.max, 'aria-valuenow': panelWidth(key), title: 'Glisse pour régler la largeur, double-clic pour rétablir',
    onpointerdown: e => {
      if (e.button) return; e.preventDefault(); grip.focus(); grip.setPointerCapture(e.pointerId);
      const x = e.clientX, w = panelOf().offsetWidth, move = ev => setPanel(key, w + dir * (ev.clientX - x));
      const end = () => { grip.removeEventListener('pointermove', move); grip.classList.remove('drag'); document.body.classList.remove('resizing'); };
      grip.classList.add('drag'); document.body.classList.add('resizing');
      grip.addEventListener('pointermove', move); grip.addEventListener('lostpointercapture', end, { once: true });
    },
    ondblclick: () => setPanel(key, p.def),
    onkeydown: e => { const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (s) { e.preventDefault(); setPanel(key, panelWidth(key) + dir * s * 20); } } });
  return grip;
}
for (const key of Object.keys(PANELS)) setPanel(key, panelWidth(key));
$('#app').append(resizer('side-w', () => $('#side'), { id: 'sidegrip' }));

/* ============================== navigation mobile ============================== */
const IN_SUBJECTS = ['courses', 'subject', 'module', 'exam', 'course', 'recordings', 'manage'];
function renderBottom() {
  const due = todayList().length;
  const b = (label, ic, on, fn, badge) => h('button', { class: 'bn' + (on ? ' on' : ''), onclick: fn }, icon(ic, 22), h('span', {}, label), badge ? h('i', { class: 'bnb' }, badge) : null);
  put($('#bnav'),
    b('Accueil', 'home', route.name === 'home', () => go('#/')),
    b('Matières', 'list', IN_SUBJECTS.includes(route.name), () => go('#/courses')),
    isStudent() ? null : h('button', { class: 'bn plus', 'aria-label': 'Enregistrer un cours', onclick: () => newCourse('audio') }, icon('mic', 26)),
    b('Réviser', 'cards', route.name === 'review', () => go('#/review'), due || null),
    isStudent() ? b('Graphe', 'graph', route.name === 'graph', () => go('#/graph')) : b('Demander', 'spark', route.name === 'ask', () => go('#/ask')));
}

/* ============================== rendu : coque ============================== */
function render() { renderSide(); renderMain(); renderBottom(); paintTop(); renderDock(); }
function dueList(scope) { const out = [], now = Date.now(); courses.forEach(c => { if (scope && c.id !== scope) return; arr(c.cards).forEach((card, i) => { if (!card.due || card.due <= now) out.push({ c, card, i }); }); }); return out; }
// fiches du jour : une dose limitée, les plus utiles d'abord ; « extra » ajoute une dose quand on veut continuer
const DOSES = [10, 20, 40, 100];
let extra = 0;
const dose = () => { let n = 0; try { n = +localStorage.getItem('cs-dose'); } catch {} return DOSES.includes(n) ? n : 20; };
const doneToday = () => (meta.activity || {})[ymd(new Date())] || 0;
const classOf = mo => mo.closed ? null : nextClass(mo.days);
const soonModules = () => meta.modules.filter(mo => { const n = classOf(mo); return n && n.wait <= 1; });
const todayList = () => pickCards(dueList(), { now: Date.now(), left: Math.max(0, dose() + extra - doneToday()), soon: new Set(soonModules().map(mo => mo.id)) });
const placeLabel = c => [c.subject || 'Sans matière', moduleOf(c.moduleId)?.name].filter(Boolean).join(' › ');
const put = (box, ...kids) => box.replaceChildren(...kids.flat(9).filter(k => k != null && k !== false));

function renderSide() {
  const due = todayList().length;
  const nb = (hash, ic, label, on, badge) => h('button', { class: 'navbtn' + (on ? ' on' : ''), onclick: () => go(hash) }, icon(ic), label, badge ? h('span', { class: 'badge' }, badge) : null);
  put($('#side'),
    h('div', { class: 'brand' }, h('img', { src: ICON, alt: '', width: 40, height: 40 }), h('div', {}, h('b', {}, NAME, h('span', { lang: 'ar', dir: 'rtl' }, NAME_AR)), h('small', {}, 'Apprendre · Comprendre · Retenir'))),
    isStudent() ? null : h('button', { class: 'btn pri newbtn', onclick: () => newCourse('audio') }, icon('mic', 18), 'Enregistrer un cours'),
    h('nav', { class: 'nav', 'aria-label': 'Menu' }, nb('#/', 'home', 'Accueil', route.name === 'home'), nb('#/courses', 'list', 'Mes matières', IN_SUBJECTS.includes(route.name)),
      nb('#/review', 'cards', 'Réviser', route.name === 'review', due || null), isStudent() ? null : nb('#/ask', 'spark', 'Demander', route.name === 'ask'), nb('#/graph', 'graph', 'Graphe', route.name === 'graph'),
      isStudent() ? null : nb('#/members', 'users', 'Élèves', route.name === 'members', toValidate() + (meta.asking || 0) || null)),
    h('button', { class: 'navbtn outbtn', onclick: logout }, icon('logout'), isGuest() ? 'Se connecter' : 'Se déconnecter'));
}

function renderMain() {
  const m = $('#main'); m.replaceChildren();
  let body; const focus = onAir(); document.body.classList.toggle('onair', focus);
  if (focus) body = viewLive(cur());
  else if (route.name === 'graph') body = viewGraph();
  else if (route.name === 'review') body = viewReview();
  else if (route.name === 'recordings') body = viewRecordings();
  else if (route.name === 'manage') body = viewManage();
  else if (route.name === 'ask') body = viewAsk();
  else if (route.name === 'members') body = members.view();
  else if (route.name === 'account') body = viewAccount();
  else if (route.name === 'module') body = viewModule(moduleOf(route.id));
  else if (route.name === 'exam') body = viewExam(moduleOf(route.id));
  else if (route.name === 'search') body = viewSearch();
  else if (route.name === 'courses') body = viewSubjects();
  else if (route.name === 'subject') body = viewSubject(subjectOf(route.id));
  else { const c = cur(); body = c ? viewCourse(c) : viewHome(); }
  // sur téléphone, l'onglet ouvert peut être hors de l'écran
  requestAnimationFrame(() => { const on = $('#main .tabs .on'); if (on) on.parentElement.scrollLeft = on.offsetLeft - 60; });
  // l'animation d'entrée ne rejoue pas quand la même page se redessine
  m.append(h('div', { class: 'wrap' + (m.dataset.at === location.hash ? ' still' : '') }, ['home', 'courses'].includes(route.name) ? endedNote() : null, ['home', 'courses', 'module'].includes(route.name) ? guestNote() : null, body)); m.dataset.at = location.hash;
  if (route.name === 'graph') initGraph();
  if (rec.active) tickUI();
  updateModelUI();
}
/** Bannière d'accueil : motif de zellige et « رحلة » en calligraphie (styles : .zel dans theme.css). */
const homeBanner = (tag, title, text, ...acts) => h('section', { class: 'rhero zel' },
  h('div', { class: 'rh-body' }, h('span', { class: 'pill' }, tag), h('h2', { dir: 'auto' }, title), h('p', { class: 'rh-meta', dir: 'auto' }, text), h('div', { class: 'rh-act' }, acts)),
  h('div', { class: 'zseal', 'aria-hidden': 'true' }, h('bdi', { lang: 'ar', dir: 'rtl' }, NAME_AR)));
// une couleur par module, dans l'ordre de création ; la dernière est assez foncée pour un texte blanc
const ZELLIGE = [['#6b5cf0', '#a04fe0'], ['#0b8577', '#2f78c4'], ['#d4472b', '#c93484'], ['#2563c9', '#1583a8'], ['#a35a08', '#c2453a'], ['#8a3fd1', '#cf3b8f'], ['#4c7d1b', '#0f8568'], ['#3f4fb5', '#6d4bd8']];
const zellige = mo => { const [a, b] = ZELLIGE[[...meta.modules].sort((x, y) => x.created - y.created).indexOf(mo) % ZELLIGE.length]; return '--z1:' + a + ';--z2:' + b; };
function viewWelcome() {
  if (isStudent()) return homeBanner('Bienvenue', meta.modules.length ? 'Ton module est prêt, les cours arrivent.' : 'Rejoins ton premier module.',
    meta.modules.length ? 'Chaque cours apparaît ici dès qu’il est analysé, avec son résumé, ses fiches et son quiz.' : 'Demande un lien d’invitation à la personne qui gère tes cours, puis colle-le ici.',
    isGuest() ? null : h('button', { class: 'btn' + (meta.modules.length ? '' : ' pri'), onclick: openJoin }, icon('plus'), 'Rejoindre un module'));
  return homeBanner('Bienvenue', 'Profite du cours. Je m’occupe du reste.',
    'Lance l’écoute d’un cours Zoom ou d’un replay : il est transcrit en direct, puis ' + aiName() + ' prépare le résumé, les points clés, les fiches de révision, la mindmap et relie les notions entre tous tes cours.',
    h('button', { class: 'btn pri', onclick: () => newCourse('audio') }, icon('plus'), 'Cours avec audio ou vidéo'), h('button', { class: 'btn', onclick: () => newCourse('notes') }, icon('book'), 'Cours à partir d’un support ou de notes'));
}

/* ============================== accueil : tableau de bord ============================== */
const DAYS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const DPAL = ['#7164ef', '#ff668c', '#22bfae', '#36a6e8', '#f4b740', '#af67df', '#ef7956'];
const pad2 = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
function ago(t) { const m = Math.round((Date.now() - t) / 60000); if (m < 2) return 'à l’instant'; if (m < 60) return 'il y a ' + m + ' min'; const hh = Math.round(m / 60); if (hh < 24) return 'il y a ' + hh + ' h'; const d = Math.round(hh / 24); return d < 30 ? 'il y a ' + d + ' j' : fmtDate(t); }
const meName = () => (meta.students.find(s => s.me) || {}).name || '';
const initialOf = s => (str(s)[0] || '·').toUpperCase();
function weekStats() {
  const act = meta.activity || {}, t0 = new Date(), days = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() - i); days.push({ k: ymd(d), l: DAYS[d.getDay()], rev: act[ymd(d)] || 0, add: 0 }); }
  const idx = new Map(days.map((d, i) => [d.k, i]));
  courses.forEach(c => { const i = idx.get(ymd(new Date(c.created))); if (i != null) days[i].add++; });
  let streak = 0;
  for (let i = 0; i < 400; i++) { const d = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() - i); if ((act[ymd(d)] || 0) > 0) streak++; else if (i > 0) break; }
  return { days, streak, week: days.reduce((n, d) => n + d.rev, 0), added: days.reduce((n, d) => n + d.add, 0) };
}

function rhythmChart(days) {
  const W = 540, H = 250, L = 38, R = 10, T = 12, B = 44, ph = H - T - B, max = Math.max(4, ...days.map(d => d.rev)), top = Math.ceil(max / 4) * 4;
  const slot = (W - L - R) / days.length, bw = Math.min(34, slot * .52);
  const svg = S('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Fiches revues ces sept derniers jours', class: 'rchart' });
  for (let i = 0; i <= 4; i++) {
    const y = T + ph - ph * i / 4;
    svg.append(S('line', { x1: L, x2: W - R, y1: y, y2: y, class: 'gl' }), S('text', { x: L - 8, y: y + 4, 'text-anchor': 'end', class: 'gt' }, String(Math.round(top * i / 4))));
  }
  days.forEach((d, i) => {
    const cx = L + slot * i + slot / 2, bh = d.rev ? Math.max(6, ph * d.rev / top) : 0, col = DPAL[i % DPAL.length];
    if (bh) svg.append(S('rect', { x: cx - bw / 2, y: T + ph - bh, width: bw, height: bh, rx: 8, fill: col }), S('text', { x: cx, y: T + ph - bh - 6, 'text-anchor': 'middle', class: 'gv' }, String(d.rev)));
    else svg.append(S('rect', { x: cx - bw / 2, y: T + ph - 4, width: bw, height: 4, rx: 2, class: 'gz' }));
    svg.append(S('text', { x: cx, y: H - 24, 'text-anchor': 'middle', class: 'gt' }, d.l));
    if (d.add) svg.append(S('text', { x: cx, y: H - 8, 'text-anchor': 'middle', class: 'ga' }, '+' + d.add + ' cours'));
  });
  return svg;
}

// ce qui reste à faire sur un cours : reprendre sa transcription, lancer son analyse, ou rien
const pendingOf = c => isBusy(c) || imp?.id === c.id ? null : savedRecs(c).some(r => isPartial(r) && !isLive(r)) ? 'resume' : !c.analysis && ((c.words || 0) >= 15 || arr(c.notes).length) ? 'analyze' : null;
/* Une action du jour : { icon, tag, title, text, label, fn, alt: [libellé, fonction], color } */
function actionOf(a) {
  const mo = a.module || moduleOf(a.course?.moduleId), c = a.course, color = mo ? modColor(mo) : c ? subjColor(c.subject) : '#7164ef', prep = () => go('#/m/' + mo.id + '/prochain');
  return { color, ...({
    record: () => ({ icon: 'mic', tag: 'Aujourd’hui', title: 'C’est jour de cours : ' + mo.name, text: 'Lance l’enregistrement quand le cours commence. Tu peux aussi relire ta préparation avant.', label: 'Enregistrer le cours', fn: () => newCourse('audio', mo.id), alt: ['Préparer le cours', prep] }),
    prepare: () => ({ icon: 'book', tag: 'Demain', title: 'Prépare ton cours : ' + mo.name, text: 'Rappel du dernier cours, points fragiles et questions à poser.', label: 'Préparer', fn: prep }),
    resume: () => ({ icon: 'mic', tag: 'À terminer', title: 'Transcription à reprendre : ' + c.title, text: 'Le son est sauvegardé, il reste une partie à transcrire.', label: 'Reprendre', fn: () => go('#/c/' + c.id + '/atelier') }),
    analyze: () => ({ icon: 'spark', tag: 'À terminer', title: 'Cours à analyser : ' + c.title, text: aiName() + ' en tirera le résumé, les chapitres, les fiches et le quiz.', label: 'Ouvrir le cours', fn: () => go('#/c/' + c.id + '/atelier') }),
    review: () => ({ icon: 'cards', tag: 'À réviser', title: plural(a.n, 'fiche à revoir', 'fiches à revoir') + ' aujourd’hui', text: 'Environ ' + Math.max(1, Math.round(a.n * .4)) + ' min, les plus utiles d’abord.', label: 'Commencer', fn: () => go('#/review') }),
    accounts: () => ({ icon: 'users', tag: 'À valider', title: plural(a.n, 'élève demande', 'élèves demandent') + ' un compte', text: 'Valide ou refuse, et choisis le module.', label: 'Voir les demandes', fn: () => go('#/members') }),
    validate: () => ({ icon: 'users', tag: 'À valider', title: plural(a.n, 'note proposée', 'notes proposées') + ' par tes élèves', text: 'Lis, puis accepte ou refuse.', label: 'Voir les notes', fn: () => go('#/members') }),
    practice: () => ({ icon: 'check', tag: 'En pratique', title: 'As-tu appliqué ton cours aujourd’hui ?', text: 'Coche tes actions de la semaine, juste en dessous.', label: 'Voir mes actions', fn: () => $('#practice').scrollIntoView({ block: 'center', behavior: 'smooth' }) }),
    continue: () => ({ icon: 'book', tag: 'Dernier cours', title: c.title, text: placeLabel(c) + ' · modifié ' + ago(c.updated || c.created), label: 'Continuer', fn: () => go('#/c/' + c.id) }),
    new: () => ({ icon: 'mic', tag: 'Pour commencer', title: 'Enregistre ton premier cours', text: 'Il sera transcrit, résumé et transformé en fiches.', label: 'Enregistrer un cours', fn: () => newCourse('audio') })
  })[a.kind]() };
}
function viewHome() {
  if (!courses.size && (isStudent() || !meta.modules.length)) return viewWelcome();
  const open = meta.modules.filter(m => !m.closed), wk = weekStats(), practice = practiceList();
  const today = ymd(new Date()), todo = practice.some(c => c.actions.some(x => !x.days.includes(today)));
  const [first, ...rest] = todayActions({ modules: isStudent() ? [] : open, courses: [...courses.values()], pending: isStudent() ? () => null : pendingOf, due: todayList().length, practice: todo, proposed: toValidate(), asking: meta.asking || 0 }).map(actionOf);
  const next = rest.filter(x => x.icon !== 'check').slice(0, 4);   // les actions à cocher ont déjà leur bloc sur la page
  if (pcLate() && !pcState.ready && !pcBusy) next.push({ icon: 'down', color: '#36a6e8', title: 'Copier la sauvegarde sur ce PC', text: 'La copie du jour n’est pas encore faite.', fn: pcGo });
  const hero = homeBanner(first.tag, first.title, first.text, h('button', { class: 'btn pri', onclick: first.fn }, icon(first.icon, 17), first.label), first.alt ? h('button', { class: 'btn', onclick: first.alt[1] }, first.alt[0]) : null);
  const allCards = [...courses.values()].flatMap(c => arr(c.cards)), mastered = allCards.filter(k => (k.box || 0) >= 3).length;
  const mins = Math.round([...courses.values()].reduce((n, c) => n + (c.words || 0), 0) / 140), analysed = [...courses.values()].filter(c => c.analysis).length;
  const metric = (cls, ic, val, lab, sub) => h('div', { class: 'metric ' + cls }, h('span', { class: 'mi' }, icon(ic, 18)), h('b', {}, val), h('small', {}, lab + (sub ? '  ·  ' + sub : '')));
  return h('div', { class: 'dash' }, hero,
    next.length ? h('section', {}, h('div', { class: 'dsec' }, h('h3', {}, 'Ensuite')), h('div', { class: 'dlist' }, next.map(x => h('button', { class: 'drow', style: '--sc:' + x.color, onclick: x.fn }, h('span', { class: 'di' }, icon(x.icon, 17)), h('span', { class: 'dt' }, h('b', { dir: 'auto' }, x.title), h('small', { dir: 'auto' }, x.text)), icon('chev', 16))))) : null,
    practiceHome(practice),
    open.length ? h('section', {}, h('div', { class: 'dsec' }, h('h3', {}, 'Mes modules en cours'), h('button', { class: 'btn sm ghost', onclick: () => go('#/courses') }, 'Mes matières', icon('chev', 14))), h('div', { class: 'mgrid2' }, open.map(moduleTile))) : null,
    h('section', {}, h('div', { class: 'dsec' }, h('h3', {}, 'Ma semaine'), h('span', { class: 'mute small' }, plural(wk.week, 'fiche revue', 'fiches revues') + ' en 7 jours')),
      h('div', { class: 'metrics' },
        metric('m1', 'mic', mins >= 60 ? Math.floor(mins / 60) + ' h ' + pad2(mins % 60) : mins + ' min', 'Cours transcrits', '≈ estimé'),
        metric('m2', 'book', analysed + ' cours', 'Analysés par ' + aiName(), wk.added ? '+' + wk.added + ' cette semaine' : ''),
        metric('m3', 'spark', plural(mastered, 'fiche', 'fiches'), 'Solidement mémorisées', ''),
        metric('m4', 'cards', plural(wk.streak, 'jour', 'jours'), 'Série de révision', '')),
      h('div', { class: 'panel' }, h('div', { class: 'ph' }, h('div', {}, h('h3', {}, 'Rythme d’étude'), h('small', {}, 'Fiches revues par jour, et cours ajoutés')), h('span', { class: 'chip' }, '7 derniers jours')), rhythmChart(wk.days))));
}

/* ============================== barre du haut + moteur de recherche ============================== */
const KIND = { course: ['Cours', 'Cours', '#7164ef'], module: ['Module', 'Modules', '#ff668c'], concept: ['Notion', 'Notions', '#22bfae'], summary: ['Résumé', 'Résumés', '#36a6e8'], chapter: ['Chapitre', 'Chapitres', '#7fb83a'], keypoint: ['Point clé', 'Points clés', '#f4b740'], card: ['Fiche', 'Fiches', '#ef7956'], note: ['Notes', 'Notes importées', '#af67df'], transcript: ['Transcription', 'Transcriptions', '#8990a4'] };
const sr = { q: '', data: null, filter: '', busy: false };
let srSeq = 0, srTimer = 0, dropIdx = -1;
const hitUrl = r => r.kind === 'module' ? '#/m/' + r.id : '#/c/' + r.id + '/' + (r.tab || 'resume');
async function fetchSearch(q) {
  const seq = ++srSeq;
  try { const d = await api('/api/search?q=' + encodeURIComponent(q)); return seq === srSeq ? d : null; } catch (e) { if (e.message === 'auth') throw e; return null; }
}
function hitNode(r, terms) {
  const k = KIND[r.kind] || ['', '', '#8990a4'];
  const main = r.kind === 'concept' ? (r.concept || r.title) : r.title;
  const sub = r.kind === 'concept' ? r.title + ' · ' + r.place + (r.more ? '  ·  +' + r.more + ' autre' + (r.more > 1 ? 's' : '') + ' cours' : '') : r.kind === 'note' ? r.place + ' · ' + (r.note || 'notes') : r.place;
  const body = r.kind === 'course' || (r.text && foldS(r.text) === foldS(r.title)) ? '' : r.text;
  return h('button', { class: 'hit', style: '--k:' + k[2], onclick: () => { closeDrop(); go(hitUrl(r)); } },
    h('span', { class: 'hk' }, k[0]),
    h('span', { class: 'hb' }, h('b', { dir: 'auto' }, markTerms(main, terms)), h('small', { dir: 'auto' }, sub), body ? h('em', { dir: 'auto' }, markTerms(clip(body, 190), terms)) : null));
}
function closeDrop() { const d = $('#sres'); if (d) { d.hidden = true; d.replaceChildren(); } dropIdx = -1; }
async function dropSearch(v) {
  const q = v.trim(); if (q.length < 2) return closeDrop();
  const d = await fetchSearch(q), box = $('#sres'); if (!d || !box || $('#gq').value.trim() !== q) return;
  dropIdx = -1; box.hidden = false;
  box.replaceChildren(...(d.total ? [
    h('div', { class: 'sr-list' }, d.results.slice(0, 7).map(r => hitNode(r, d.terms))),
    h('button', { class: 'sr-all', onclick: () => { closeDrop(); go('#/search/' + encodeURIComponent(q)); } }, 'Voir les ' + d.total + ' résultat' + (d.total > 1 ? 's' : ''), icon('chev', 15))]
    : [h('div', { class: 'sr-none' }, 'Aucun résultat pour « ' + q + ' »')]));
}
function dropKey(e) {
  const items = [...document.querySelectorAll('#sres .hit')];
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!items.length) return; e.preventDefault(); dropIdx = (dropIdx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((n, i) => n.classList.toggle('sel', i === dropIdx)); items[dropIdx].scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter') { e.preventDefault(); if (dropIdx >= 0 && items[dropIdx]) items[dropIdx].click(); else { const v = e.target.value.trim(); if (v) { closeDrop(); go('#/search/' + encodeURIComponent(v)); } } }
  else if (e.key === 'Escape') { closeDrop(); e.target.blur(); }
}
function toggleTheme() {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t; try { localStorage.setItem('cs-theme', t); } catch {}
  const mt = document.querySelector('meta[name="theme-color"]'); if (mt) mt.content = t === 'dark' ? '#14151f' : '#7455f5';
}
function buildTop() {
  const bar = $('#topbar'); if (!bar || bar.dataset.built) return; bar.dataset.built = '1';
  const q = h('input', { id: 'gq', type: 'search', placeholder: matchMedia('(max-width: 900px)').matches ? 'Rechercher…' : 'Rechercher un cours, une notion, une phrase…', 'aria-label': 'Rechercher dans tout mon espace', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search',
    oninput: e => { clearTimeout(srTimer); const v = e.target.value; srTimer = setTimeout(() => dropSearch(v), 160); }, onkeydown: dropKey, onfocus: e => { if (e.target.value.trim().length >= 2) dropSearch(e.target.value); } });
  bar.replaceChildren(h('div', { class: 'tb-title', id: 'tbtitle' }),
    h('div', { class: 'gsearch' }, icon('search', 17), q, h('kbd', {}, 'Ctrl K'), h('div', { id: 'sres', hidden: true })),
    h('button', { class: 'ibtn', 'aria-label': 'Changer de thème', title: 'Clair / sombre', onclick: toggleTheme }, icon('sun', 18)),
    h('div', { class: 'usermenu' }, h('button', { class: 'avatar', id: 'tbav', 'aria-label': 'Mon compte et déconnexion', 'aria-expanded': 'false', 'aria-controls': 'umenu', onclick: () => toggleUserMenu() }), h('div', { id: 'umenu', hidden: true })));
  document.addEventListener('click', e => { if (!e.target.closest('.gsearch')) closeDrop(); if (!e.target.closest('.usermenu')) toggleUserMenu(false); });
  addEventListener('hashchange', () => toggleUserMenu(false));
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('#umenu').hidden) { toggleUserMenu(false); $('#tbav').focus(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); const i = $('#gq'); i.focus(); i.select(); }
    else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) { e.preventDefault(); $('#gq').focus(); }
  });
}
/** Ferme la session sur cet appareil, une fois le texte en attente enregistré. */
async function logout() {
  if (rec.active || imp) return flash('Termine d’abord l’écoute ou l’import en cours.');
  await saveAll(); if (dirty.size) return flash('Le texte de ton cours n’est pas encore enregistré. Vérifie ta connexion Internet, puis réessaie.');
  try { await api('/api/logout', { method: 'POST' }); location.hash = '#/connexion'; location.reload(); } catch (e) { flash(e.message); }
}
/** Menu ouvert par l'avatar : compte, élèves et déconnexion. */
function toggleUserMenu(open = $('#umenu').hidden) {
  const box = $('#umenu'); box.hidden = !open; $('#tbav').setAttribute('aria-expanded', String(open)); if (!open) return;
  const item = (ic, label, fn, cls = '') => h('button', { class: 'um ' + cls, onclick: () => { toggleUserMenu(false); fn(); } }, icon(ic, 18), label);
  put(box, h('div', { class: 'umhead' }, h('b', { dir: 'auto' }, account.name), h('small', {}, account.email)),
    item('user', isGuest() ? 'Préférences' : 'Mon compte', () => go('#/account')), isStudent() ? null : item('users', 'Élèves', () => go('#/members')), isGuest() ? item('logout', 'Se connecter', logout) : item('logout', 'Se déconnecter', logout, 'danger'));
}
// Mes matières > matière (ses modules) > module > cours ; null hors de ce parcours
function pathOf() {
  const root = ['Mes matières', '#/courses'], subj = id => [subjectOf(id)?.name || 'Sans matière', '#/s/' + (id || 'none')], mo = moduleOf(route.id), c = cur(), last = list => [...list.slice(0, -1), [list[list.length - 1][0]]];
  if (route.name === 'recordings') return [root, ['Mes enregistrements']];
  if (route.name === 'members') return null;
  if (route.name === 'manage') return [root, ['Organiser']];
  if (route.name === 'subject') return last([root, subj(route.id)]);
  if (route.name === 'module') return last([root, subj(mo.subjectId), [mo.name]]);
  if (route.name === 'exam') return [root, subj(mo.subjectId), [mo.name, '#/m/' + mo.id + '/examen'], ['Examen']];
  if (!c) return null;
  const inMod = moduleOf(c.moduleId);
  return [root, subj(c.subjectId), ...(inMod ? [[inMod.name, '#/m/' + inMod.id]] : []), [c.number ? 'Cours ' + c.number : c.title]];
}
function paintTop() {
  buildTop();
  const t = $('#tbtitle'), av = $('#tbav'); if (!t || !av) return;
  const nm = meName(); av.textContent = initialOf(nm || 'M'); av.title = (nm ? nm + ' · ' : '') + 'Mon compte et déconnexion';
  const q = $('#gq'); if (q && document.activeElement !== q) q.value = route.name === 'search' ? route.q || '' : '';
  const path = pathOf(); t.classList.toggle('path', !!path);
  if (path) return put(t, h('nav', { class: 'crumbs', 'aria-label': 'Fil d’Ariane' }, path.map(([label, hash], i) => [i ? icon('chev', 13) : null, hash ? h('button', { dir: 'auto', onclick: () => go(hash) }, label) : h('b', { dir: 'auto', 'aria-current': 'page' }, label)])));
  let a, b;
  if (route.name === 'home') {
    const hr = new Date().getHours(), ds = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    a = (hr < 5 ? 'Bonne nuit' : hr < 18 ? 'Bonjour' : 'Bonsoir') + (nm ? ', ' + nm : '') + ' ✦'; b = ds.charAt(0).toUpperCase() + ds.slice(1);
  } else [a, b] = { account: ['Mon compte', 'Profil, sécurité et réglages'], members: ['Élèves', 'Invitations et accès aux modules'], courses: ['Mes matières', 'Choisis une matière pour voir ses modules'], review: ['Révision espacée', 'Les fiches à revoir aujourd’hui'], graph: ['Graphe de connaissances', 'Les notions reliées entre tous tes cours'],
    search: ['Recherche', 'Cours, notions, documents, transcriptions'], ask: ['Demander à mes cours', 'Une réponse tirée de tes cours et de tes notes'] }[route.name];
  put(t, h('b', {}, a), h('small', {}, b));
}

function viewSearch() {
  const d = sr.data, q = sr.q.trim();
  const form = h('form', { class: 'bigsearch', onsubmit: e => { e.preventDefault(); const v = e.target.q.value.trim(); if (v) go('#/search/' + encodeURIComponent(v)); } },
    icon('search', 20), h('input', { name: 'q', value: q, placeholder: 'Rechercher…', autocomplete: 'off', 'aria-label': 'Rechercher' }), h('button', { class: 'btn pri', type: 'submit' }, 'Chercher'));
  let body;
  if (q.length < 2) body = h('div', { class: 'panel empty' }, h('h2', {}, 'Cherche dans tout ton espace'), h('p', {}, 'Cours, modules, notions, résumés, fiches, notes importées et transcriptions : tape au moins deux lettres.'));
  else if (sr.busy || !d) body = h('div', { class: 'panel empty' }, h('span', { class: 'spin' }), h('p', {}, 'Recherche en cours…'));
  else if (!d.total) body = h('div', { class: 'panel empty' }, h('h2', {}, 'Aucun résultat pour « ' + q + ' »'), h('p', {}, 'Essaie un mot plus court, sans accent, ou une seule notion à la fois.'));
  else {
    const order = Object.keys(KIND).filter(k => d.counts[k]);
    const chips = h('div', { class: 'schips' }, h('button', { class: 'schip' + (!sr.filter ? ' on' : ''), onclick: () => { sr.filter = ''; renderMain(); } }, 'Tout', h('i', {}, d.total)),
      order.map(k => h('button', { class: 'schip' + (sr.filter === k ? ' on' : ''), style: '--k:' + KIND[k][2], onclick: () => { sr.filter = k; renderMain(); } }, KIND[k][1], h('i', {}, d.counts[k]))));
    const groups = order.filter(k => !sr.filter || sr.filter === k).map(k => h('section', { class: 'sgroup' }, h('div', { class: 'dsec' }, h('h3', {}, KIND[k][1])), h('div', { class: 'sr-page' }, d.results.filter(r => r.kind === k).map(r => hitNode(r, d.terms)))));
    body = h('div', {}, chips, groups);
  }
  return h('div', { class: 'cv searchpg' }, h('div', { class: 'head' }, h('div', { class: 'grow' }, h('div', { class: 'eyebrow' }, 'Recherche'), h('h1', { class: 'page' }, q.length >= 2 ? '« ' + q + ' »' : 'Rechercher'))), form, body);
}

/* ============================== classer un cours (matière, module) ============================== */
async function patchLinks(c, body) {
  const prev = c.moduleId || '';
  try { await api('/api/courses/' + c.id, { method: 'PATCH', body }); } catch (e) { flash(e.message); return false; }
  if ('subjectId' in body) { const s = subjectOf(body.subjectId); c.subjectId = s ? s.id : ''; c.subject = s ? s.name : ''; const mo = c.moduleId && moduleOf(c.moduleId); if (mo && mo.subjectId && mo.subjectId !== c.subjectId) c.moduleId = ''; }
  if ('moduleId' in body) {
    const mo = moduleOf(body.moduleId);
    if (mo && mo.closed && mo.id !== prev) flash('Ce module est clôturé : rouvre-le pour y ajouter un cours.');
    else { c.moduleId = mo ? mo.id : ''; if (mo && mo.subjectId) { const sj = subjectOf(mo.subjectId); if (sj) { c.subjectId = sj.id; c.subject = sj.name; } } }
  }
  if ('teacherId' in body) c.teacherId = body.teacherId;
  if ('number' in body) c.number = parseInt(body.number, 10) || null;
  if ('period' in body) c.period = body.period;
  c.updated = Date.now();
  if ('moduleId' in body || 'subjectId' in body) await loadMeta();
  renderSide();
  if (route.name === 'course' && route.id === c.id) { const eb = $('#eyebrow'); if (eb) eb.textContent = courseLabel(c); const cv = $('.cv'); if (cv) cv.style.setProperty('--sc', subjColor(c.subject)); }
  return true;
}
function closeModal() { const m = $('#modal'); if (m) m.remove(); document.removeEventListener('keydown', modalKey); document.body.classList.remove('modal-open'); }
function modalKey(e) { if (e.key === 'Escape') closeModal(); }
function showModal(title, sub, ...kids) {
  closeModal();
  document.body.append(h('div', { class: 'modal', id: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'modalbg', onclick: closeModal }),
    h('div', { class: 'modalbox' }, h('div', { class: 'grab' }),
      h('div', { class: 'mhead' }, h('div', {}, h('h3', {}, title), sub ? h('p', { class: 'mvsub', dir: 'auto' }, sub) : null), h('button', { class: 'xbtn', 'aria-label': 'Fermer', onclick: closeModal }, icon('x', 18))),
      h('div', { class: 'mbody' }, kids))));
  document.body.classList.add('modal-open'); document.addEventListener('keydown', modalKey);
}
function openMove(c) {
  const pick = async body => {
    closeModal();
    if (await patchLinks(c, body)) { if ((route.name === 'course' && route.id === c.id) || ['subject', 'module'].includes(route.name)) renderMain(); flash('« ' + clip(c.title, 40) + ' » est classé : ' + placeLabel(c) + '.'); }
  };
  const here = (sid, mid) => (c.subjectId || '') === sid && (c.moduleId || '') === mid;
  const opt = ({ ic, label, sub, sc, on, fn, off, add, indent }) => h('button', { class: 'mvopt' + (on ? ' on' : '') + (add ? ' add' : '') + (indent ? ' in' : ''), style: '--sc:' + sc, disabled: !!off, onclick: fn },
    icon(ic, 20), h('span', { class: 'mvt', dir: 'auto' }, h('b', {}, label), sub ? h('small', {}, sub) : null), on ? h('span', { class: 'ck' }, icon('check', 18)) : null);
  const newModule = async s => {
    const mo = await createMeta('modules', 'Nom du nouveau module dans « ' + s.name + ' » ? (ex. Qana’a)', { subjectId: s.id }); if (mo) await pick({ moduleId: mo.id });
  };
  const newSubject = async () => {
    const it = await createMeta('subjects', 'Nom de la nouvelle matière ?'); if (it) await pick({ subjectId: it.id, moduleId: '' });
  };
  const blocks = meta.subjects.map(s => {
    const mods = meta.modules.filter(m => m.subjectId === s.id).sort((a, b) => a.created - b.created);
    return h('div', { class: 'mvblock', style: '--sc:' + s.color }, h('div', { class: 'mvgrp' }, h('i'), s.name),
      opt({ ic: 'book', label: 'Directement dans la matière', sub: 'Sans module', sc: s.color, on: here(s.id, ''), fn: () => pick({ subjectId: s.id, moduleId: '' }) }),
      mods.map(m => opt({ ic: m.closed ? 'lock' : 'folder', label: m.name, sub: m.closed ? 'Clôturé : ne reçoit plus de cours' : modCourses(m).length + (modCourses(m).length > 1 ? ' cours' : ' cours'), sc: s.color, on: here(s.id, m.id), fn: () => pick({ moduleId: m.id }), off: m.closed && m.id !== c.moduleId, indent: true })),
      opt({ ic: 'plus', label: 'Nouveau module…', sc: s.color, add: true, indent: true, fn: () => newModule(s) }));
  });
  showModal('Classer ce cours', (c.number ? c.number + '. ' : '') + c.title,
    blocks.length ? blocks : h('p', { class: 'mute' }, 'Aucune matière pour l’instant : crée-en une ci-dessous.'),
    h('div', { class: 'mvblock', style: '--sc:#8fa39d' }, h('div', { class: 'mvgrp' }, h('i'), 'Autre'),
      opt({ ic: 'list', label: 'Sans matière', sub: 'Ni matière, ni module', sc: '#8fa39d', on: here('', ''), fn: () => pick({ subjectId: '', moduleId: '' }) }),
      opt({ ic: 'plus', label: 'Nouvelle matière…', sc: '#8fa39d', add: true, fn: newSubject })));
}
function classChip(c) {
  const mo = moduleOf(c.moduleId);
  return h('button', { class: 'classchip', style: '--sc:' + subjColor(c.subject), title: 'Changer la matière ou le module', 'aria-label': 'Classement : ' + placeLabel(c) + '. Changer.', onclick: () => openMove(c) },
    h('i'), h('span', { class: 'cc' }, h('b', { dir: 'auto' }, c.subject || 'Sans matière'), mo ? [icon('chev', 14), h('b', { dir: 'auto' }, mo.name)] : h('em', {}, '· sans module')),
    h('span', { class: 'ccgo' }, icon('folder', 15), 'Classer'));
}
// la synthèse vivante du module, visible dans chaque cours qui en fait partie
function moduleStrip(c, lim = 380) {
  const mo = moduleOf(c.moduleId); if (!mo) return null;
  const sy = mo.synth, work = modWorking(mo), n = modCourses(mo).filter(x => x.analysis).length;
  const state = work ? 'Mise à jour…' : mo.status?.stage === 'error' ? 'Erreur' : mo.closed ? 'Clôturé' : mo.stale && sy ? 'À actualiser' : sy ? 'À jour' : 'À venir';
  return h('div', { class: 'livestrip', style: '--sc:' + modColor(mo) },
    h('div', { class: 'lh' }, h('span', { class: 'livebadge' }, h('i', { class: 'pulse' + (work ? ' busy' : '') }), mo.closed ? 'Bilan du module' : 'Synthèse vivante du module'),
      h('b', { class: 'lm', dir: 'auto' }, mo.name), h('span', { class: 'chip' + (state === 'À jour' ? ' ok' : state === 'À actualiser' || work ? ' warn' : '') }, state), h('span', { class: 'grow' }),
      h('button', { class: 'btn sm', onclick: () => go('#/m/' + mo.id) }, 'Ouvrir la synthèse', icon('chev', 14))),
    sy ? h('p', { dir: 'auto' }, clip(unmd(mo.closed && sy.conclusion ? sy.conclusion : sy.overview), lim))
      : h('p', { class: 'mute', dir: 'auto' }, c.analysis ? 'La synthèse du module est en préparation…' : 'Dès que ce cours est analysé, il rejoint la synthèse du module (' + n + ' cours déjà analysé' + (n > 1 ? 's' : '') + ').'));
}

// titre qui passe à la ligne au lieu d'être coupé
function titleBox(c) {
  const t = h('textarea', { class: 'title-in', rows: 1, dir: 'auto', 'aria-label': 'Titre',
    oninput: e => { fit(); c.title = e.target.value; c.autoTitle = false; patchSoon(c.id, { title: e.target.value }); },
    onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }, onchange: renderSide }, c.title);
  const fit = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
  requestAnimationFrame(fit); addEventListener('resize', fit, { once: true });
  return t;
}
/* ============================== mes matières, puis les modules d'une matière ============================== */
const courseStat = c => isBusy(c) ? ['busy', 'Analyse en cours'] : c.status?.stage === 'error' ? ['err', 'Erreur']
  : c.analysis ? (notesPending(c).length ? ['warn', 'Document à intégrer'] : ['ok', 'Analysé']) : arr(c.notes).length ? ['warn', 'À analyser'] : ['', 'Pas analysé'];
const plural = (n, one, many) => n + ' ' + (n > 1 ? many : one);
function courseRow(c) {
  const st = courseStat(c);
  return h('div', { class: 'crow', style: '--sc:' + subjColor(c.subject) },
    h('button', { class: 'cmain', onclick: () => go('#/c/' + c.id) }, h('span', { class: 'cn' }, c.number || '·'),
      h('span', { class: 'ct' }, h('b', { dir: 'auto' }, c.title), h('small', {}, [teacherOf(c)?.name, fmtDate(c.created)].filter(Boolean).join(' · '))), isStudent() ? null : h('span', { class: 'st ' + st[0] }, st[1])),
    isStudent() ? null : h('button', { class: 'mv', title: 'Changer la matière ou le module', 'aria-label': 'Classer « ' + c.title + ' »', onclick: () => openMove(c) }, icon('dots', 18)));
}
const courseRows = list => h('section', { class: 'modcard' }, list.map(courseRow));
function moduleTile(mo) {
  const sy = mo.synth, list = modCourses(mo), done = list.filter(c => c.analysis).length, work = modWorking(mo), next = classOf(mo);
  return h('button', { class: 'mlive', style: '--sc:' + modColor(mo), onclick: () => go('#/m/' + mo.id) },
    h('div', { class: 'zel zstrip', style: zellige(mo) }),
    h('div', { class: 'lh' }, h('span', { class: 'livebadge' }, h('i', { class: 'pulse' + (work ? ' busy' : '') }), subjectOf(mo.subjectId)?.name || 'Sans matière'),
      mo.closed ? h('span', { class: 'chip ok' }, 'Clôturé') : work ? h('span', { class: 'chip warn' }, 'Mise à jour…') : next ? h('span', { class: 'chip' }, 'Cours ' + inDays(next.wait)) : null),
    h('h3', { dir: 'auto' }, mo.name),
    h('p', { dir: 'auto' }, sy ? clip(unmd(mo.closed && sy.conclusion ? sy.conclusion : sy.overview), 170) : done ? 'La synthèse arrive…' : 'La synthèse se crée dès qu’un cours est analysé.'),
    h('div', { class: 'bar' }, h('span', { style: 'width:' + (list.length ? Math.round(done / list.length * 100) : 0) + '%' })),
    h('small', {}, list.length ? done + ' / ' + list.length + ' cours analysés' : 'Aucun cours'));
}
async function createMeta(kind, question, extra) {
  const name = (prompt(question) || '').trim(); if (!name) return null;
  try { const it = await api('/api/meta/' + kind, { method: 'POST', body: { name, ...extra } }); meta[kind].push(it); return it; } catch (e) { flash(e.message); return null; }
}
function viewSubjects() {
  const tile = (id, name, color) => {
    const mods = meta.modules.filter(m => (m.subjectId || '') === id), list = [...courses.values()].filter(c => (c.subjectId || '') === id);
    if (!id && !mods.length && !list.length) return null;
    return h('button', { class: 'subj', style: '--sc:' + color, onclick: () => go('#/s/' + (id || 'none')) }, h('span', { class: 'si' }, icon('book', 20)),
      h('span', { class: 'sn' }, h('b', { dir: 'auto' }, name), h('small', {}, plural(mods.length, 'module', 'modules') + ' · ' + list.length + ' cours')), icon('chev', 18));
  };
  const tool = (hash, ic, title, sub) => h('button', { class: 'subj tool', onclick: () => go(hash) }, h('span', { class: 'si' }, icon(ic, 20)), h('span', { class: 'sn' }, h('b', {}, title), h('small', {}, sub)), icon('chev', 18));
  const recs = [...courses.values()].reduce((n, c) => n + savedRecs(c).length, 0);
  return h('div', {}, h('div', { class: 'subjs' }, meta.subjects.map(s => tile(s.id, s.name, s.color)), tile('', 'Sans matière', '#8990a4'),
      isGuest() ? null : isStudent() ? h('button', { class: 'subj add', onclick: openJoin }, h('span', { class: 'si' }, icon('plus', 20)), h('span', { class: 'sn' }, h('b', {}, 'Rejoindre un module'))) : h('button', { class: 'subj add', onclick: async () => { const s = await createMeta('subjects', 'Nom de la nouvelle matière ?'); if (s) go('#/s/' + s.id); } }, h('span', { class: 'si' }, icon('plus', 20)), h('span', { class: 'sn' }, h('b', {}, 'Nouvelle matière')))),
    isStudent() ? null : [h('div', { class: 'dsec' }, h('h3', {}, 'Retrouver et ranger')),
    h('div', { class: 'subjs' }, tool('#/members', 'users', 'Élèves', 'Invitations et accès aux modules'), tool('#/graph', 'graph', 'Graphe', 'Les notions reliées entre tes cours'), tool('#/recordings', 'mic', 'Mes enregistrements', recs ? plural(recs, 'enregistrement', 'enregistrements') + ' sur ton serveur' : 'Le son de tes cours'), tool('#/manage', 'folder', 'Organiser', 'Matières, modules, professeurs, auteurs des notes, corrections'))]);
}
function viewSubject(sj) {
  const id = sj?.id || '', mods = meta.modules.filter(m => (m.subjectId || '') === id).sort((a, b) => a.created - b.created), open = mods.filter(m => !m.closed), shut = mods.filter(m => m.closed);
  const loose = sorted().filter(c => (c.subjectId || '') === id && !moduleOf(c.moduleId)), analysed = [...courses.values()].some(c => (c.subjectId || '') === id && c.analysis);
  const newMod = async () => { const mo = await createMeta('modules', 'Nom du nouveau module dans « ' + sj.name + ' » ? (ex. Qana’a)', { subjectId: id }); if (mo) go('#/m/' + mo.id); };
  return h('div', {}, h('div', { class: 'head pagehead', style: '--sc:' + (sj?.color || '#8990a4') }, h('div', { class: 'grow' }, h('div', { class: 'eyebrow', dir: 'auto' }, sj?.name || 'Sans matière'), h('h1', { class: 'page' }, 'Mes modules')),
      sj ? h('div', { class: 'row' }, h('button', { class: 'btn ghost', disabled: !analysed, onclick: () => go('#/graph/subject/' + id) }, icon('graph', 17), 'Graphe'), isStudent() ? null : h('button', { class: 'btn', onclick: newMod }, icon('plus', 17), 'Nouveau module')) : null),
    open.length ? h('div', { class: 'mgrid2' }, open.map(moduleTile)) : null,
    mods.length || loose.length ? null : h('div', { class: 'card empty' }, h('h2', {}, 'Aucun module pour l’instant'), h('p', {}, 'Un module regroupe une série de cours, avec sa propre synthèse et son examen.')),
    loose.length ? [h('div', { class: 'dsec' }, h('h3', {}, 'Cours sans module')), courseRows(loose)] : null,
    shut.length ? [h('div', { class: 'dsec' }, h('h3', {}, 'Modules clôturés')), h('div', { class: 'mgrid2' }, shut.map(moduleTile))] : null);
}

/* ============================== vue cours ============================== */
let editFor = '';
function courseAside(c) {
  const mo = moduleOf(c.moduleId); if (!mo) return null;
  const list = modCourses(mo), i = list.findIndex(x => x.id === c.id), prev = list[i - 1], next = list[i + 1];
  const pn = (x, label, ic) => h('button', { class: 'btn sm pn', disabled: !x, title: x ? x.title : '', onclick: () => x && go('#/c/' + x.id + '/' + tab) }, ic === 'l' ? '‹ ' + label : label + ' ›');
  return h('aside', { class: 'cvside' }, moduleStrip(c, 170),
    h('div', { class: 'card modlist' }, h('div', { class: 'eyebrow' }, 'Dans ce module'),
      list.map((x, k) => h('button', { class: 'ml' + (x.id === c.id ? ' on' : ''), onclick: () => go('#/c/' + x.id + '/' + (x.analysis ? 'resume' : 'atelier')) }, h('span', { class: 'n' }, x.number || k + 1), h('span', { class: 't', dir: 'auto' }, x.title)))),
    h('div', { class: 'pnrow' }, pn(prev, prev && prev.number ? 'Cours ' + prev.number : 'Précédent', 'l'), pn(next, next && next.number ? 'Cours ' + next.number : 'Suivant', 'r')));
}
const tabBar = (tabs, on, hash, counts = {}) => h('nav', { class: 'tabs', 'aria-label': 'Parties de la page' }, tabs.map(([k, l]) => h('button', { class: 'tab' + (on === k ? ' on' : ''), 'aria-current': on === k ? 'page' : null, onclick: () => go(hash(k)) }, l, counts[k] ? h('i', {}, counts[k]) : null)));
function viewCourse(c) {
  let del = null;
  const delBtn = h('button', { class: 'btn sm ghost danger', onclick: async () => { if (!del) { delBtn.textContent = 'Confirmer la suppression'; del = setTimeout(() => { del = null; delBtn.textContent = 'Supprimer'; }, 3000); } else { await api('/api/courses/' + c.id, { method: 'DELETE' }).catch(e => flash(e.message)); courses.delete(c.id); tx.delete(c.id); go('#/'); } } }, 'Supprimer');
  const setLinks = body => patchLinks(c, body);
  const teachers = meta.teachers.filter(t => !c.subjectId || !(t.subjectIds || []).length || t.subjectIds.includes(c.subjectId) || t.id === c.teacherId);
  const teachSel = h('select', { class: 'sel pick', 'aria-label': 'Professeur', onchange: async e => {
    if (e.target.value === '__new') { const it = await createMeta('teachers', 'Nom du professeur ?'); if (!it) { e.target.value = c.teacherId || ''; return; } await setLinks({ teacherId: it.id }); renderMain(); return; }
    await setLinks({ teacherId: e.target.value }); } },
    h('option', { value: '' }, 'Professeur…'), teachers.map(t => h('option', { value: t.id, selected: t.id === c.teacherId }, t.name)), h('option', { value: '__new' }, '+ Nouveau professeur'));
  const numIn = h('input', { class: 'sub-in num', type: 'number', min: 1, max: 9999, inputmode: 'numeric', placeholder: 'N°', value: c.number || '', 'aria-label': 'Numéro du cours', onchange: e => setLinks({ number: e.target.value }) });
  const isoDay = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const dateIn = h('input', { class: 'sub-in date', type: 'date', value: isoDay(c.created), 'aria-label': 'Date du cours', onchange: async e => { if (!e.target.value) return; await setLinks({ date: e.target.value }); c.created = Date.parse(e.target.value + 'T12:00:00'); renderSide(); const eb = $('#eyebrow'); if (eb) eb.textContent = courseLabel(c); } });
  const perSel = h('select', { class: 'sel pick', 'aria-label': 'Périodicité', onchange: e => setLinks({ period: e.target.value }) }, Object.entries(PERIODS).map(([k, l]) => h('option', { value: k, selected: k === (c.period || '') }, l)));
  const st = courseStat(c), open = editFor === c.id;
  const pill = (ic, t) => h('span', { class: 'cpill' }, ic ? icon(ic, 14) : null, t);
  const pills = h('div', { class: 'pillrow', hidden: open }, c.number ? pill('list', 'Cours n°' + c.number) : null, pill('book', fmtDate(c.created)), teacherOf(c) ? pill('home', teacherOf(c).name) : null,
    c.period && PERIODS[c.period] ? pill('spark', PERIODS[c.period]) : null, isStudent() ? null : h('span', { class: 'cpill st ' + st[0] }, st[1]));
  const meta2 = h('div', { class: 'metarow editrow', hidden: !open }, classChip(c), dateIn, teachSel, numIn, perSel, delBtn);
  const editBtn = h('button', { class: 'btn sm', onclick: () => { editFor = editFor === c.id ? '' : c.id; const o = editFor === c.id; pills.hidden = o; meta2.hidden = !o; editBtn.textContent = o ? 'Terminé' : 'Modifier'; if (!o) renderMain(); } }, open ? 'Terminé' : 'Modifier');
  const head = h('div', { class: 'head' },
    h('div', { class: 'grow' }, isStudent() ? h('h1', { class: 'page', dir: 'auto' }, c.title) : titleBox(c)),
    h('div', { class: 'row' }, c.analysis ? pdfBtn('le livret du cours', () => printCourse(c)) : null, isStudent() ? null : editBtn, h('button', { class: 'btn sm ghost', disabled: !c.analysis, onclick: () => go('#/graph/course/' + c.id) }, icon('graph', 16), 'Graphe')));
  // sans analyse, seuls Résumé et Source ont un contenu ; un élève ne voit pas les onglets sans contenu pour lui
  const tabs = COURSE_TABS.filter(([k]) => ['resume', 'atelier'].includes(k) || (c.analysis && !(isStudent() && ((k === 'chapitres' && !arr(c.chapters).length) || (k === 'pratique' && !arr(c.actions).length)))));
  const at = tabs.some(([k]) => k === tab) ? tab : 'resume';
  const content = at === 'atelier' ? (isStudent() ? readSource(c) : viewSource(c))
    : !c.analysis ? h('div', { class: 'card empty' }, h('h2', {}, 'Pas encore d’analyse'), h('p', {}, isBusy(c) ? aiName() + ' y travaille…' : 'Ajoute le son, le texte, un support ou tes notes dans « Source », puis lance l’analyse.'), h('button', { class: 'btn pri', onclick: () => go('#/c/' + c.id + '/atelier') }, 'Ouvrir la source'))
    : h('div', {}, isBusy(c) ? statusBanner(c) : null, COURSE_PARTS[at](c));
  const side = courseAside(c);
  return h('div', { class: 'cv', style: '--sc:' + subjColor(c.subject) }, head, pills, meta2,
    h('div', { class: 'ctabs' + (tabs.length > 2 ? ' many' : '') }, tabBar(tabs, at, k => '#/c/' + c.id + '/' + k, { fiches: arr(c.cards).length })),
    h('div', { class: 'cvgrid' + (side ? '' : ' solo') }, h('div', { class: 'cvmain' }, content), side ? resizer('cvside-w', () => side) : null, side));
}

/* ============================== supports du professeur et notes (PDF, photos) ============================== */
const fmtSize = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' Mo' : Math.max(1, Math.round(n / 1e3)) + ' Ko';
let noteAuthor = '', uploading = '', textOpen = false;   // uploading : 'support' ou 'note' pendant un envoi
const isSupport = n => n.role === 'support';
const supportsOf = c => arr(c.notes).filter(isSupport);
const fileUrl = (c, n) => '/api/courses/' + c.id + '/notes/' + n.id + '/file';
function myId() { return (meta.students.find(s => s.me) || {}).id || ''; }
async function uploadDocs(c, files, role) {
  const okType = f => /pdf|image\/(jpeg|png|webp)/.test(f.type) || /\.(pdf|jpe?g|png|webp)$/i.test(f.name);
  const list = [...files].filter(okType);
  if (!list.length) { flash('Formats acceptés : PDF, JPG, PNG, WEBP.'); return; }
  if (arr(c.notes).length + list.length > 20) { flash('Maximum 20 supports et notes par cours.'); return; }
  const who = role === 'support' ? '&role=support' : '&student=' + encodeURIComponent(noteAuthor || myId());
  uploading = role; if (route.name === 'course' && tab === 'atelier') renderMain();
  let sent = 0;
  for (const f of list) {
    if (f.size > 40e6) { flash('« ' + f.name + ' » dépasse 40 Mo.'); continue; }
    try {
      const r = await fetch('/api/courses/' + c.id + '/notes?name=' + encodeURIComponent(f.name) + who, { method: 'POST', headers: { 'Content-Type': f.type || 'application/octet-stream' }, body: f, credentials: 'same-origin' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Envoi impossible (' + r.status + ')');
      c.notes = [...arr(c.notes), j]; sent++;
    } catch (e) { flash(e.message); }
  }
  uploading = ''; render();
  if (sent) flash((role === 'support' ? 'Support ajouté' : 'Notes ajoutées') + '. Lance l’analyse pour que ' + aiName() + ' en tienne compte.');
}
/** Liens vers les supports du professeur ; « from » donne le cours de chacun quand la liste en couvre plusieurs. */
const supportLinks = (list, from) => h('div', { class: 'doclist' }, list.map(({ c, n }) => h('a', { class: 'doc', href: fileUrl(c, n), target: '_blank', rel: 'noopener' }, icon('book', 18), h('span', { dir: 'auto' }, n.name, from ? h('small', {}, (c.number ? 'Cours ' + c.number + ' · ' : '') + c.title) : null), icon('chev', 14))));
function notesPending(c) { const used = new Set(arr(c.analysis?.notesUsed)); return arr(c.notes).filter(n => !used.has(n.id)); }
function textForm(c) {
  const name = h('input', { class: 'sub-in grow', dir: 'auto', placeholder: 'Titre (ex. Notes de Sara, cours 3)', 'aria-label': 'Titre des notes' });
  const ta = h('textarea', { class: 'transcript', dir: 'auto', placeholder: 'Colle ici des notes tapées : un document, un message, un résumé d’un camarade…', 'aria-label': 'Texte des notes', style: 'min-height:180px' });
  const add = async () => {
    if (ta.value.trim().length < 20) { flash('Colle au moins quelques phrases.'); return; }
    try { const n = await api('/api/courses/' + c.id + '/notes/text', { method: 'POST', body: { name: name.value, text: ta.value, studentId: noteAuthor || myId() } }); c.notes = [...arr(c.notes), n]; textOpen = false; render(); flash('Texte ajouté. Lance l’analyse pour que ' + aiName() + ' en tienne compte.'); }
    catch (e) { flash(e.message); }
  };
  return h('div', { class: 'card' }, h('h2', { style: 'margin:0 0 12px;font:600 20px var(--serif)' }, 'Coller des notes en texte'), h('div', { class: 'row', style: 'margin-bottom:10px' }, name), ta,
    h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'btn pri', onclick: add }, icon('plus'), 'Ajouter ces notes'), h('button', { class: 'btn ghost', onclick: () => { textOpen = false; renderMain(); } }, 'Annuler')));
}
function dropzone(c, role, label, hint) {
  const input = h('input', { type: 'file', accept: 'application/pdf,image/jpeg,image/png,image/webp,.pdf', multiple: true, hidden: true, onchange: e => { uploadDocs(c, e.target.files, role); e.target.value = ''; } });
  const drop = h('div', { class: 'dropzone', tabindex: 0, role: 'button', 'aria-label': label,
    onclick: () => input.click(), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } },
    ondragover: e => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'),
    ondrop: e => { e.preventDefault(); e.stopPropagation(); /* la page importe elle-même les fichiers audio déposés ailleurs */ drop.classList.remove('over'); uploadDocs(c, e.dataTransfer.files, role); } },
    h('div', { class: 'dzico' }, icon('upload', 26)), h('b', {}, uploading === role ? 'Envoi en cours…' : label), h('span', { class: 'mute small' }, hint), input);
  return drop;
}
function docRow(c, n) {
  const students = meta.students, st = students.find(s => s.id === n.studentId), used = !notesPending(c).includes(n);
  const state = n.error ? h('span', { class: 'chip bad', title: n.error }, 'Lecture impossible') : used ? h('span', { class: 'chip ok' }, isSupport(n) ? 'Intégré' : 'Intégrée') : h('span', { class: 'chip' }, n.chars ? 'À intégrer' : 'À lire');
  let del = null;
  const url = '/api/courses/' + c.id + '/notes/' + n.id;
  const delBtn = h('button', { class: 'btn sm ghost danger', onclick: async () => {
    if (!del) { delBtn.textContent = 'Confirmer'; del = setTimeout(() => { del = null; delBtn.textContent = 'Retirer'; }, 3000); return; }
    try { await api(url, { method: 'DELETE' }); c.notes = c.notes.filter(x => x.id !== n.id); render(); } catch (e) { flash(e.message); } } }, 'Retirer');
  const who = h('select', { class: 'sel mini', 'aria-label': 'Auteur', onchange: async e => {
    const role = e.target.value === 'support' ? 'support' : '';
    try { Object.assign(n, await api(url, { method: 'PATCH', body: { role, studentId: role ? '' : e.target.value } })); if (c.analysis) c.analysis.notesUsed = arr(c.analysis.notesUsed).filter(x => x !== n.id); renderMain(); flash('Auteur modifié. Relance l’analyse pour que ' + aiName() + ' en tienne compte.'); } catch (er) { flash(er.message); renderMain(); } } },
    h('option', { value: 'support', selected: isSupport(n) }, 'Professeur (support)'), h('option', { value: '', selected: !isSupport(n) && !st }, 'Auteur inconnu'), students.map(s => h('option', { value: s.id, selected: s === st }, s.name + (s.me ? ' (moi)' : ''))));
  return h('div', { class: 'note' }, h('div', { class: 'nico', style: '--sc:' + (isSupport(n) ? subjColor(c.subject) : st?.color || '#8fa39d') }, icon(n.kind === 'pdf' ? 'book' : n.kind === 'text' ? 'spark' : 'upload', 20)),
    h('div', { class: 'ninfo' }, h('a', { class: 'nname', href: fileUrl(c, n), target: '_blank', rel: 'noopener', dir: 'auto' }, n.name),
      h('div', { class: 'row small mute', style: 'gap:8px;flex-wrap:wrap' }, who, fmtSize(n.size), state, n.cut ? h('span', { class: 'chip warn' }, 'Trop long : la fin n’est pas lue') : null)), delBtn);
}
/** Bouton qui (re)lance l'analyse avec les supports et les notes, sous la liste où il reste un document à intégrer. */
function integrate(c, list) {
  const wait = notesPending(c).filter(n => list.includes(n)).length;
  return h('div', { class: 'row', style: 'margin-top:16px' }, h('button', { class: 'btn' + (wait ? ' pri' : ''), disabled: isBusy(c), onclick: () => runAnalyze(c.id) }, icon('spark'), isBusy(c) ? aiName() + ' travaille…' : !c.analysis ? 'Analyser avec ' + aiName() : wait ? 'Mettre à jour l’analyse (' + wait + (wait > 1 ? ' nouveaux)' : ' nouveau)') : 'Relancer l’analyse'),
    h('span', { class: 'mute small' }, str(tx.get(c.id)).length >= 80 ? 'Le résumé, les fiches, la mindmap et le graphe sont recalculés.' : 'Pas de transcription : l’analyse part de tes supports et de tes notes.'));
}
function viewSupports(c) {
  const list = supportsOf(c);
  return h('div', { class: 'card', id: 'sec-supports' }, h('h2', {}, 'Supports du professeur'),
    h('p', { class: 'mute small', style: 'margin:0 0 14px' }, 'Les documents donnés par ton professeur. ' + aiName() + ' s’en sert comme référence, au même titre que la transcription, et tu peux les rouvrir depuis le cours et le module.'),
    dropzone(c, 'support', 'Dépose les PDF du professeur ici', 'ou touche pour choisir · PDF, JPG, PNG · 40 Mo max chacun'),
    list.length ? [h('div', { class: 'nlist', style: 'margin-top:14px' }, list.map(n => docRow(c, n))), integrate(c, list)] : null);
}
function viewNotes(c) {
  const students = meta.students, list = arr(c.notes).filter(n => !isSupport(n));
  const authorSel = h('select', { class: 'sel pick', 'aria-label': 'Auteur des notes', onchange: async e => {
    if (e.target.value === '__new') {
      const name = (prompt('Nom de l’élève ?') || '').trim(); e.target.value = noteAuthor || myId(); if (!name) return;
      try { const it = await api('/api/meta/students', { method: 'POST', body: { name, me: !students.length } }); meta.students.push(it); noteAuthor = it.id; renderMain(); } catch (er) { flash(er.message); }
      return;
    }
    noteAuthor = e.target.value; } },
    students.map(s => h('option', { value: s.id, selected: s.id === (noteAuthor || myId()) }, s.name + (s.me ? ' (moi)' : ''))), h('option', { value: '' , selected: !students.length }, students.length ? 'Auteur inconnu' : 'Auteur : moi'), h('option', { value: '__new' }, '+ Nouvel élève'));
  return h('div', { id: 'sec-notes' },
    h('div', { class: 'card' }, h('h2', {}, 'Mes notes'),
      h('p', { class: 'mute small', style: 'margin:0 0 14px' }, 'Tes notes (même manuscrites) et celles de tes camarades. ' + aiName() + ' les lit, les compare à la transcription, complète le cours, corrige les erreurs et signale les divergences en citant l’élève.'),
      h('div', { class: 'row', style: 'margin-bottom:12px' }, h('span', { class: 'mute small' }, 'Auteur des prochains fichiers :'), authorSel, h('button', { class: 'btn sm', onclick: () => { textOpen = !textOpen; renderMain(); } }, 'Coller du texte')),
      dropzone(c, 'note', 'Dépose tes PDF ou photos de notes ici', 'ou touche pour choisir · PDF, JPG, PNG · 40 Mo max chacun · l’écriture manuscrite est lue par ' + aiName() + ' · tu peux aussi coller du texte')),
    textOpen ? textForm(c) : null,
    list.length ? h('div', { class: 'card' }, h('div', { class: 'nlist' }, list.map(n => docRow(c, n))), integrate(c, list)) : null);
}

/* ============================== matières, professeurs, élèves ============================== */
const KIND_UI = {
  subjects: ['Matières', 'Chaque matière a sa couleur, utilisée partout : liste, fiches, graphe.', 'Ajouter une matière…'],
  teachers: ['Professeurs', 'Rattache chaque professeur à ses matières ; il sera proposé dans les cours de ces matières.', 'Ajouter un professeur…'],
  students: ['Auteurs des notes', 'Toi et les camarades dont tu ajoutes les notes (PDF) pour enrichir les cours. Les comptes se gèrent dans « Élèves ».', 'Ajouter un auteur…']
};
function metaCard(kind) {
  const [title, hint, ph] = KIND_UI[kind];
  const input = h('input', { class: 'sub-in grow', dir: 'auto', placeholder: ph, 'aria-label': ph });
  const add = async () => {
    const name = input.value.trim(); if (!name) return;
    try { const it = await api('/api/meta/' + kind, { method: 'POST', body: { name, me: kind === 'students' && !meta.students.length } }); meta[kind].push(it); renderMain(); renderSide(); }
    catch (e) { flash(e.message); }
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
  const rows = meta[kind].map(it => metaRow(kind, it));
  return h('div', { class: 'card mcard' }, h('h2', {}, title), h('p', { class: 'mute small', style: 'margin:0 0 14px' }, hint),
    h('div', { class: 'row', style: 'margin-bottom:14px' }, input, h('button', { class: 'btn pri sm', onclick: add }, icon('plus'), 'Ajouter')),
    h('div', { class: 'mlist' }, rows.length ? rows : h('div', { class: 'mute small' }, 'Aucun pour l’instant.')));
}
function metaRow(kind, it) {
  const used = [...courses.values()].filter(c => kind === 'subjects' ? c.subjectId === it.id : kind === 'teachers' ? c.teacherId === it.id : false).length;
  const upd = async body => { try { Object.assign(it, await api('/api/meta/' + kind + '/' + it.id, { method: 'PATCH', body })); for (const c of courses.values()) if (kind === 'subjects' && c.subjectId === it.id) c.subject = it.name; renderSide(); } catch (e) { flash(e.message); name.value = it.name; } };
  const name = h('input', { class: 'mname', dir: 'auto', value: it.name, 'aria-label': 'Nom', onchange: e => upd({ name: e.target.value }) });
  const color = h('input', { class: 'swatch', type: 'color', value: it.color || '#7164ef', 'aria-label': 'Couleur', onchange: e => upd({ color: e.target.value }) });
  let del = null;
  const delBtn = h('button', { class: 'btn sm ghost danger', onclick: async () => {
    if (!del) { delBtn.textContent = 'Confirmer'; del = setTimeout(() => { del = null; delBtn.textContent = 'Retirer'; }, 3000); return; }
    try { await api('/api/meta/' + kind + '/' + it.id, { method: 'DELETE' }); meta[kind] = meta[kind].filter(x => x !== it); for (const c of courses.values()) { if (kind === 'subjects' && c.subjectId === it.id) { c.subjectId = ''; c.subject = ''; } if (kind === 'teachers' && c.teacherId === it.id) c.teacherId = ''; } renderMain(); renderSide(); }
    catch (e) { flash(e.message); } } }, 'Retirer');
  const extra = [];
  if (kind === 'teachers') extra.push(h('div', { class: 'chips', style: 'margin-top:8px' }, meta.subjects.length ? meta.subjects.map(s => { const on = (it.subjectIds || []).includes(s.id);
    return h('button', { class: 'chipbtn' + (on ? ' on' : ''), style: '--sc:' + s.color, 'aria-pressed': String(on), onclick: () => upd({ subjectIds: on ? it.subjectIds.filter(x => x !== s.id) : [...(it.subjectIds || []), s.id] }).then(renderMain) }, s.name); }) : h('span', { class: 'mute small' }, 'Crée d’abord des matières.')));
  if (kind === 'students') extra.push(h('label', { class: 'small mute row', style: 'margin-top:8px' }, h('input', { type: 'radio', name: 'me', checked: !!it.me, onchange: () => api('/api/meta/students/' + it.id, { method: 'PATCH', body: { me: true } }).then(() => { meta.students.forEach(s => { s.me = s === it; }); renderMain(); }).catch(e => flash(e.message)) }), 'C’est moi'));
  return h('div', { class: 'mrow' }, h('div', { class: 'row' }, color, name, used ? h('span', { class: 'chip' }, used + (used > 1 ? ' cours' : ' cours')) : null, it.me ? h('span', { class: 'chip ok' }, 'moi') : null, delBtn), extra);
}
function moduleCard() {
  const input = h('input', { class: 'sub-in grow', dir: 'auto', placeholder: 'Nom du module (ex. Qana’a)', 'aria-label': 'Nom du module' });
  const subSel = h('select', { class: 'sel pick', 'aria-label': 'Matière du module' }, h('option', { value: '' }, 'Matière…'), meta.subjects.map(x => h('option', { value: x.id }, x.name)));
  const add = async () => {
    const name = input.value.trim(); if (!name) return; if (!subSel.value) { flash('Choisis la matière du module.'); return; }
    try { const mo = await api('/api/meta/modules', { method: 'POST', body: { name, subjectId: subSel.value } }); meta.modules.push(mo); renderMain(); renderSide(); } catch (e) { flash(e.message); }
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
  const rows = [...meta.modules].sort((a, b) => (subjectOf(a.subjectId)?.name || '~').localeCompare(subjectOf(b.subjectId)?.name || '~', 'fr') || a.created - b.created).map(mo => {
    const n = modCourses(mo).length, name = h('input', { class: 'mname', dir: 'auto', value: mo.name, 'aria-label': 'Nom du module', onchange: async e => { try { Object.assign(mo, await api('/api/meta/modules/' + mo.id, { method: 'PATCH', body: { name: e.target.value } })); renderSide(); } catch (er) { flash(er.message); name.value = mo.name; } } });
    let del = null;
    const delBtn = h('button', { class: 'btn sm ghost danger', onclick: async () => {
      if (!del) { delBtn.textContent = 'Confirmer'; del = setTimeout(() => { del = null; delBtn.textContent = 'Retirer'; }, 3000); return; }
      try { await api('/api/meta/modules/' + mo.id, { method: 'DELETE' }); meta.modules = meta.modules.filter(x => x !== mo); for (const c of courses.values()) if (c.moduleId === mo.id) c.moduleId = ''; renderMain(); renderSide(); } catch (e) { flash(e.message); } } }, 'Retirer');
    const sj = subjectOf(mo.subjectId);
    return h('div', { class: 'mrow' }, h('div', { class: 'row' }, h('span', { class: 'swatch', style: 'background:' + modColor(mo) }), name, h('span', { class: 'chip' }, n + (n > 1 ? ' cours' : ' cours')), mo.closed ? h('span', { class: 'chip ok' }, 'clôturé') : null, h('button', { class: 'btn sm ghost', onclick: () => go('#/m/' + mo.id) }, 'Ouvrir'), delBtn),
      h('div', { class: 'mute small', style: 'margin-top:6px' }, sj ? sj.name : 'Sans matière'));
  });
  return h('div', { class: 'card mcard' }, h('h2', {}, 'Modules'), h('p', { class: 'mute small', style: 'margin:0 0 14px' }, 'Un module regroupe une série de cours d’une matière (ex. Spiritualité › Qana’a). Il a sa propre synthèse, mise à jour à chaque cours, et peut être clôturé.'),
    h('div', { class: 'row', style: 'margin-bottom:14px;flex-wrap:wrap' }, input, subSel, h('button', { class: 'btn pri sm', onclick: add }, icon('plus'), 'Ajouter')),
    h('div', { class: 'mlist' }, rows.length ? rows : h('div', { class: 'mute small' }, 'Aucun pour l’instant.')));
}
function viewManage() {
  return h('div', {}, h('div', { class: 'head' }, h('div', { class: 'grow' }, h('div', { class: 'eyebrow' }, 'Organisation'), h('h2', { style: 'margin:0;font-family:var(--serif);font-size:32px' }, 'Matières, modules, professeurs, auteurs des notes'))),
    h('div', { class: 'mgrid' }, metaCard('subjects'), moduleCard(), metaCard('teachers'), metaCard('students'), rulesCard()));
}

/* ============================== mon compte ============================== */
function viewAccount() {
  return h('div', { class: 'narrow' }, tabBar(accountTabs(), route.tab, k => '#/account/' + k), { profil: accountProfile, securite: accountSecurity, preferences: accountPrefs, ia: aiPage.view, emails: mailPage.view, sauvegardes: () => [backupCard()] }[route.tab]());
}
/** Carte avec un formulaire du compte : l'envoi met à jour le compte affiché. */
function accountForm(title, hint, fields, button, path, body, done) {
  const btn = h('button', { class: 'btn pri' }, button);
  return h('form', { class: 'card', onsubmit: async e => {
    e.preventDefault(); btn.disabled = true;
    try { Object.assign(account, await api(path, { method: 'POST', body: body() })); await loadMeta(); render(); flash(done); } catch (er) { flash(er.message); btn.disabled = false; }
  } }, h('h2', {}, title), h('p', { class: 'mute' }, hint), h('div', { class: 'grow2' }, fields), h('div', { class: 'row', style: 'margin-top:18px' }, btn));
}
function accountProfile() {
  const [name, fName] = auth.field('Nom', { value: account.name, autocomplete: 'name', maxlength: 80, dir: 'auto' });
  const [now, fNow] = auth.field('Mot de passe actuel', { type: 'password', autocomplete: 'current-password', required: false }, 'Pour changer d’e-mail, confirme que c’est bien toi.');
  const [mail, fMail] = auth.field('E-mail', { type: 'email', value: account.email, autocomplete: 'username', oninput: () => { fNow.hidden = !(now.required = mail.value.trim().toLowerCase() !== account.email); } }, 'Il sert à te connecter et à te prévenir.');
  fNow.hidden = true;
  return [h('div', { class: 'card me' }, h('span', { class: 'avatar big' }, initialOf(account.name)), h('div', {}, h('h2', { dir: 'auto' }, account.name), h('span', { class: 'mute' }, account.email)), h('span', { class: 'chip' }, courses.size + ' cours · ' + meta.modules.length + (meta.modules.length > 1 ? ' modules' : ' module'))),
    accountForm('Profil', isStudent() ? 'Ton nom et ton e-mail sont visibles par la personne qui gère tes cours.' : 'Ton nom apparaît sur l’accueil, comme auteur de tes notes et sur tes invitations.', [fName, fMail, fNow], 'Enregistrer', '/api/account', () => ({ name: name.value, email: mail.value, current: now.value }), 'Profil enregistré.')];
}
function accountSecurity() {
  const [now, fNow] = auth.field('Mot de passe actuel', { type: 'password', autocomplete: 'current-password' }), [next, fNext] = auth.field('Nouveau mot de passe', { type: 'password', autocomplete: 'new-password', minlength: 8, maxlength: 200 }, '8 caractères au minimum.');
  return [accountForm('Mot de passe', 'Le changer déconnecte tes autres appareils.', [fNow, fNext], 'Changer le mot de passe', '/api/account/password', () => ({ current: now.value, password: next.value }), 'Mot de passe changé : tes autres appareils sont déconnectés.'),
    h('div', { class: 'card' }, h('h2', {}, 'Appareils connectés'), h('p', { class: 'mute' }, 'Téléphone perdu ou ordinateur partagé ? Déconnecte tout, sauf l’appareil que tu utilises maintenant.'),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: async () => { try { await api('/api/account/sessions', { method: 'POST', body: {} }); flash('Tes autres appareils sont déconnectés.'); } catch (e) { flash(e.message); } } }, icon('lock', 17), 'Déconnecter les autres appareils'),
        h('button', { class: 'btn ghost danger', onclick: logout }, icon('logout', 17), 'Se déconnecter ici'))),
    isStudent() ? deleteCard() : null];
}
/** Un élève voit ce qui est gardé sur lui et peut effacer son compte. */
function deleteCard() {
  const [now, fNow] = auth.field('Mot de passe actuel', { type: 'password', autocomplete: 'current-password' });
  return h('form', { class: 'card', onsubmit: async e => {
    e.preventDefault(); if (!confirm('Effacer ton compte et toute ta progression ? C’est définitif.')) return;
    try { await api('/api/account/delete', { method: 'POST', body: { current: now.value } }); location.hash = '#/connexion'; location.reload(); } catch (er) { flash(er.message); }
  } }, h('h2', {}, 'Tes données'), h('p', { class: 'mute' }, 'Sont gardés sur le serveur : ton nom, ton e-mail, ton mot de passe sous forme illisible, tes modules, tes révisions et tes résultats. La personne qui gère tes cours voit ton nom, ton e-mail, tes modules et le jour de ta dernière visite.'),
    h('p', { class: 'mute' }, 'Tu peux effacer ton compte ici. Une copie de tes révisions, sans ton nom, peut rester 7 jours dans les sauvegardes du serveur.'),
    fNow, h('div', { class: 'row', style: 'margin-top:14px' }, h('button', { class: 'btn ghost danger' }, 'Effacer mon compte')));
}
function accountPrefs() {
  const dark = document.documentElement.dataset.theme === 'dark', theme = (on, label) => h('button', { class: 'chipbtn' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: () => { if (!on) { toggleTheme(); renderMain(); } } }, label);
  return [h('div', { class: 'card' }, h('h2', {}, 'Cet appareil'), h('p', { class: 'mute' }, 'Ces réglages ne changent que sur l’appareil que tu utilises.'),
    h('div', { class: 'grow2' }, h('div', { class: 'field' }, h('span', {}, 'Thème'), h('div', { class: 'row' }, theme(!dark, 'Clair'), theme(dark, 'Sombre'))), isStudent() ? null : h('label', { class: 'field' }, h('span', {}, 'Modèle de transcription'), modelSelect()))),
  hasApk ? h('div', { class: 'card' }, h('h2', {}, 'Application Android'), h('p', { class: 'mute' }, 'Installe Rihla sur ton téléphone. Si une ancienne version est déjà installée, désinstalle-la avant.'), h('a', { class: 'btn', href: '/downloads/cours-studio.apk', download: 'Rihla.apk' }, icon('down', 17), 'Télécharger l’application')) : null];
}
/* ============================== questions sur les cours ============================== */
let asks = null, askMod = '', askText = '';
async function loadAsks() {
  const old = JSON.stringify(asks); asks = await api('/api/asks'); if (route.name === 'ask' && JSON.stringify(asks) !== old) renderMain();
  if (asks.some(a => a.status === 'busy')) setTimeout(() => loadAsks().catch(() => setTimeout(() => loadAsks().catch(e => flash(e.message)), 5000)), 2000);
}
function viewAsk() {
  const busy = arr(asks).some(a => a.status === 'busy');
  const input = h('textarea', { class: 'sub-in', rows: 2, maxlength: 500, dir: 'auto', 'aria-label': 'Ta question', placeholder: 'Exemple : quelle différence le cheikh fait-il entre le contentement et la patience ?', oninput: e => { askText = e.target.value; } });
  input.value = askText;
  const form = h('form', { class: 'guide', onsubmit: async e => {
    e.preventDefault();
    try { const a = await api('/api/asks', { method: 'POST', body: { q: askText, moduleId: askMod } }); askText = ''; asks = [...arr(asks), a]; renderMain(); setTimeout(() => loadAsks().catch(er => flash(er.message)), 1500); } catch (er) { flash(er.message); }
  } }, input, h('div', { class: 'row' },
    h('select', { class: 'sel', 'aria-label': 'Où chercher', onchange: e => { askMod = e.target.value; } }, h('option', { value: '' }, 'Dans tous mes cours'), meta.modules.map(m => h('option', { value: m.id, selected: m.id === askMod }, m.name))),
    h('button', { class: 'btn pri', disabled: busy }, icon('spark', 17), 'Demander')));
  const source = (s, i) => { const c = courses.get(s.course); return h('button', { class: 'chap', disabled: !c, onclick: () => s.spot ? openAt(c, s.spot) : go('#/c/' + c.id + '/resume') }, h('span', { class: 'n' }, i + 1), h('span', { class: 't', dir: 'auto' }, h('b', {}, c ? c.title : s.title + ' (supprimé)'), h('small', {}, clip(s.text, 160))), h('span', { class: 'chip' }, clip(s.label, 40))); };
  return h('div', { class: 'narrow' },
    h('div', { class: 'card' }, h('h2', {}, 'Pose une question à tes cours'), form, h('p', { class: 'mute small', style: 'margin:12px 0 0' }, aiName() + ' répond seulement avec ce qui est dit dans tes cours et tes notes. Pour un avis religieux, demande à ton cheikh.')),
    asks == null ? h('div', { class: 'card empty' }, h('span', { class: 'spin' })) : [...asks].reverse().map(a => h('div', { class: 'card askitem' },
      h('div', { class: 'head', style: 'margin:0 0 10px' }, h('h2', { dir: 'auto', style: 'margin:0;flex:1' }, a.q), a.status === 'busy' ? null : h('button', { class: 'xbtn', 'aria-label': 'Supprimer cette question', onclick: async () => { try { await api('/api/asks/' + a.id, { method: 'DELETE' }); asks = asks.filter(x => x.id !== a.id); renderMain(); } catch (e) { flash(e.message); } } }, icon('x', 14))),
      a.status === 'busy' ? h('div', { class: 'status' }, h('span', { class: 'spin' }), h('span', {}, aiName() + ' relit tes cours…')) : a.status === 'error' ? h('div', { class: 'status err' }, a.error) : [
        a.found ? null : h('span', { class: 'chip warn' }, 'Pas trouvé dans tes cours'),
        h('div', { class: 'summary', dir: 'auto' }, rich(a.answer)),
        a.sources.length ? h('div', {}, h('div', { class: 'eyebrow' }, 'Passages utilisés'), h('div', { class: 'chaps' }, a.sources.map(source))) : null],
      h('p', { class: 'mute small', style: 'margin:10px 0 0' }, fmtDate(a.at) + (a.moduleId ? ' · ' + (moduleOf(a.moduleId)?.name || 'module supprimé') : '')))));
}

/* ============================== PDF ============================== */
const booklets = createBooklets({ h, inline, paragraphs, dirOf, stamp });
const printing = p => p.catch(e => { console.error(e); flash('Impression impossible : ' + e.message); });
function printInfo(c) {
  const mo = moduleOf(c.moduleId), all = arr(mo?.terms).filter(t => t.ok), a = c.analysis, inCourse = letters([tx.get(c.id), a.summary, ...a.keyPoints, ...a.concepts.map(k => k.name + ' ' + k.def)].join(' '));
  const seen = all.filter(t => [t.fr, t.ar, ...arr(t.heard)].some(x => letters(x).length > 2 && inCourse.includes(letters(x))));   // seulement les mots de ce cours, ou tout le glossaire si aucun n'est reconnu
  return { module: mo?.name || '', terms: seen.length ? seen : all, teacher: teacherOf(c)?.name || '', supports: supportsOf(c).map(n => n.name) };
}
const printCourse = c => printing(booklets.course(c, printInfo(c)));
const printCards = c => printing(booklets.fiches(c, printInfo(c)));
const moduleInfo = mo => ({ subject: subjectOf(mo.subjectId)?.name });
// bouton de l'en-tête d'un cours ou d'un module, visible dans tous les onglets
const pdfBtn = (what, onclick) => h('button', { class: 'btn sm pri pdfbtn', 'aria-label': 'Télécharger ' + what + ' en PDF', onclick }, icon('down', 16), 'Télécharger le PDF');
const printModule = mo => printing(booklets.module(mo, modCourses(mo).filter(c => c.analysis), moduleInfo(mo)));
const moduleBook = createModuleBook({ h, icon, api, flash, showModal, booklets, readable, isSupport, moduleInfo, coursesOf: mo => modCourses(mo), info: printInfo, isOwner: () => !isStudent(),
  authorOf: n => meta.students.find(s => s.id === n.studentId)?.name || '',
  transcript: async c => { if (!tx.has(c.id)) tx.set(c.id, (await api('/api/courses/' + c.id)).transcript || ''); return tx.get(c.id); } });

/* ============================== sauvegardes ============================== */
function backupCard() {
  const box = h('div', {}, h('span', { class: 'spin' })), size = n => n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' Ko' : (n / 1e6).toFixed(1).replace('.', ',') + ' Mo';
  const link = (href, label, cls = '') => h('a', { class: 'btn ' + cls, href, download: '' }, icon('down', 17), label);
  api('/api/backups').then(b => put(box, b.error ? h('div', { class: 'status err' }, 'La dernière copie automatique a échoué : ' + b.error) : null,
    b.list.length ? h('details', { class: 'how2' }, h('summary', {}, 'Copies automatiques (' + b.list.length + ')'), h('div', { class: 'row', style: 'margin-top:10px' }, b.list.map(x => link('/api/backups/' + x.name, fmtDate(x.at) + ' · ' + size(x.size), 'sm')))) : h('p', { class: 'mute' }, 'La première copie automatique arrive dans un instant.')), e => put(box, h('p', { class: 'mute' }, e.message)));
  return h('div', { class: 'card' }, h('h2', {}, 'Sauvegardes'), h('p', { class: 'mute' }, 'Une copie de tes cours est faite chaque jour, et les 7 dernières sont gardées. Elles restent sur ton serveur : garde aussi une copie sur ton PC.'),
    h('div', { class: 'row', style: 'margin-bottom:12px' }, link('/api/backups/full', 'Sauvegarde complète', 'pri'), link('/api/backups/full?audio=1', 'Avec les enregistrements')), box, pcBox());
}

/* ---------- copie sur ce PC ---------- */
let pcState = null, pcBusy = false;
const pcLate = () => pcState && ymd(new Date(pcState.at)) !== ymd(new Date());
async function pcCopy(manual) {
  if (pcBusy) return; pcBusy = true; if (route.name === 'account') renderMain();
  try {
    await refreshList();
    const sounds = [...courses.values()].flatMap(c => savedRecs(c).filter(r => r.done && r.size).map(r => ({ course: c.id, id: r.id, size: r.size, url: recUrl(c, r) })));
    await pc.run(pcState, ymd(new Date()), sounds); if (manual) flash('Sauvegarde copiée sur ton PC.');
  } catch (e) { console.error(e); flash('Copie sur ton PC impossible : ' + (e.name === 'NotFoundError' ? 'le dossier choisi n’existe plus.' : e.message)); }
  pcBusy = false; pcState = await pc.state(); if (['account', 'home'].includes(route.name)) renderMain();
}
// une copie par jour, dès que l'appli est ouverte sur ce PC, jamais pendant une écoute
async function pcDaily() { pcState = await pc.state(); if (pcLate() && pcState.ready && !rec.active) await pcCopy(); else if (route.name === 'home' && pcLate()) renderMain(); }
const pcGo = async () => { try { if (await pc.allow(pcState)) await pcCopy(true); else flash('L’accès au dossier a été refusé.'); } catch (e) { flash(e.message); } };
function pcBox() {
  if (!pc.supported) return h('p', { class: 'mute small' }, 'Pour une copie automatique sur ton PC, ouvre cette page avec Chrome ou Edge sur ton PC.');
  const pick = h('button', { class: 'btn', disabled: pcBusy, onclick: async () => { try { await pc.choose(); pcState = await pc.state(); await pcCopy(true); } catch (e) { if (e.name !== 'AbortError') flash(e.message); } } }, icon('folder', 17), pcState ? 'Changer de dossier' : 'Choisir un dossier de ce PC');
  return h('div', { class: 'pcbox' }, h('h3', {}, 'Copie automatique sur ce PC'),
    h('p', { class: 'mute' }, pcBusy ? 'Copie en cours…' : pcState ? 'Dossier « ' + pcState.dir.name + ' ». ' + (pcState.at ? 'Dernière copie : ' + fmtDate(pcState.at) + '.' : 'Aucune copie pour l’instant.') : 'Choisis un dossier une fois. Ensuite, tes cours et tes enregistrements y sont copiés chaque jour où tu ouvres l’appli.'),
    h('div', { class: 'row' }, pcState ? h('button', { class: 'btn pri', disabled: pcBusy, onclick: pcGo }, icon('down', 17), 'Copier maintenant') : null, pick,
      pcState ? h('button', { class: 'btn ghost', disabled: pcBusy, onclick: async () => { await pc.forget(); pcState = null; renderMain(); } }, 'Arrêter') : null));
}

/* ============================== préparation du prochain cours ============================== */
function prepCard(mo, done) {
  const st = mo.prepStatus?.stage, busy = jobBusy(mo.prepStatus), pr = mo.prep, next = classOf(mo), last = done[done.length - 1], days = arr(mo.days);
  const setDay = async d => {
    try { Object.assign(mo, await api('/api/meta/modules/' + mo.id, { method: 'PATCH', body: { days: days.includes(d) ? days.filter(x => x !== d) : [...days, d] } })); render(); } catch (e) { flash(e.message); }
  };
  return h('div', { class: 'card' }, h('h2', {}, 'Prochain cours' + (next ? ' : ' + inDays(next.wait) : '')),
    h('div', { class: 'row', style: 'gap:6px;margin-bottom:14px' }, h('span', { class: 'mute small' }, 'Jours de cours :'), [1, 2, 3, 4, 5, 6, 0].map(d => h('button', { class: 'chipbtn' + (days.includes(d) ? ' on' : ''), 'aria-pressed': String(days.includes(d)), onclick: () => setDay(d) }, DAYS[d]))),
    busy ? h('div', { class: 'status' }, h('span', { class: 'spin' }), h('span', {}, mo.prepStatus.msg)) : st === 'error' ? h('div', { class: 'status err' }, mo.prepStatus.msg) : null,
    pr ? h('div', { dir: 'auto' }, last && pr.course !== last.id ? h('p', { class: 'mute small' }, 'Un cours s’est ajouté depuis cette préparation.') : null,
      h('div', { class: 'eyebrow' }, 'Rappel du dernier cours'), h('div', { class: 'summary' }, rich(pr.recap)),
      pr.weak.length ? h('div', {}, h('div', { class: 'eyebrow' }, 'Tes points fragiles'), h('ul', { class: 'kp' }, pr.weak.map(w => h('li', {}, h('span', {}, h('b', {}, w.point), w.help ? ' : ' + w.help : ''))))) : null,
      pr.questions.length ? h('div', {}, h('div', { class: 'eyebrow' }, 'Questions à poser'), h('ul', { class: 'kp' }, pr.questions.map(q => h('li', {}, h('span', {}, q))))) : null)
      : h('p', { class: 'mute' }, aiName() + ' rappelle le dernier cours, reprend tes erreurs et les passages pas compris, puis te propose des questions à poser.'),
    h('button', { class: 'btn' + (pr ? '' : ' pri'), disabled: busy || !done.length, onclick: async () => {
      try { Object.assign(mo, await api('/api/meta/modules/' + mo.id + '/prep', { method: 'POST' })); prevPrep.set(mo.id, mo.prepStatus); renderMain(); } catch (e) { flash(e.message); } } }, icon('spark', 17), pr ? 'Refaire la préparation' : 'Préparer le prochain cours'));
}

/* ============================== examen du module ============================== */
let ex = null;                             // examen en cours : { mid, at, i, answers, result }
const scoreText = s => s.score + ' / ' + s.total;
function scoreList(list) {
  const last = arr(list).slice(-6); if (!last.length) return null;
  return h('div', { class: 'scores' }, last.map(s => h('div', { class: 'scorerow' }, h('span', { class: 'mute small' }, fmtDate(s.at)), h('div', { class: 'bar' }, h('i', { style: 'width:' + Math.round(s.score / s.total * 100) + '%' })), h('b', {}, scoreText(s)))));
}
async function askExam(mo) {
  try { Object.assign(mo, await api('/api/meta/modules/' + mo.id + '/exam', { method: 'POST' })); ex = null; prevExam.set(mo.id, mo.examStatus); renderMain(); } catch (e) { flash(e.message); }
}
function examCard(mo, done) {
  if (!done.length) return h('div', { class: 'card empty' }, h('h2', {}, 'Pas encore d’examen'), h('p', {}, 'Il se prépare dès qu’un cours du module est analysé.'));
  const st = mo.examStatus?.stage, busy = jobBusy(mo.examStatus), n = mo.exam ? mo.exam.questions.length : 0;
  return h('div', { class: 'card' }, h('h2', {}, 'Examen du module'),
    h('p', { class: 'mute small', style: 'margin:-4px 0 14px' }, 'Des questions sur tous les cours analysés du module, avec ou sans audio.'),
    busy ? h('div', { class: 'status' }, h('span', { class: 'spin' }), h('span', {}, mo.examStatus.msg)) : st === 'error' ? h('div', { class: 'status err' }, mo.examStatus.msg) : null,
    h('div', { class: 'row' }, n && !busy ? h('button', { class: 'btn pri', onclick: () => { ex = null; go('#/exam/' + mo.id); } }, 'Passer l’examen (' + n + ' questions)') : null,
      isStudent() ? (n ? null : h('span', { class: 'mute' }, 'Aucun examen n’est encore prêt pour ce module.')) : h('button', { class: 'btn' + (n ? '' : ' pri'), disabled: busy, onclick: () => askExam(mo) }, icon('spark', 17), n ? 'Nouvelles questions' : 'Préparer un examen')),
    scoreList(mo.scores));
}
function viewExam(mo) {
  const qs = mo.exam?.questions;
  if (!qs) return h('div', { class: 'card empty' }, h('h2', {}, 'Pas encore d’examen'), h('button', { class: 'btn pri', onclick: () => go('#/m/' + mo.id + '/examen') }, 'Ouvrir le module'));
  if (!ex || ex.at !== mo.exam.at) ex = { at: mo.exam.at, i: 0, answers: qs.map(() => null), result: null };
  const head = h('div', { class: 'head' }, h('div', { class: 'grow' }, h('div', { class: 'eyebrow' }, 'Examen · ' + mo.name), h('h1', { class: 'page' }, ex.result ? scoreText(ex.result) : 'Question ' + (ex.i + 1) + ' / ' + qs.length)), h('button', { class: 'btn sm ghost', onclick: () => go('#/m/' + mo.id + '/examen') }, 'Quitter'));
  if (ex.result) return h('div', {}, head, h('div', { class: 'card' }, scoreList(mo.scores), h('div', { class: 'row', style: 'margin-top:16px' }, h('button', { class: 'btn pri', onclick: () => { ex = null; renderMain(); } }, 'Recommencer'), isStudent() ? null : h('button', { class: 'btn', onclick: () => { askExam(mo); go('#/m/' + mo.id + '/examen'); } }, icon('spark', 17), 'Nouvelles questions'))),
    qs.map((q, i) => {
      const ok = ex.answers[i] === q.answer, c = courses.get(q.course), k = c && arr(c.chapters).find(x => x.title === q.chapter);
      return h('div', { class: 'card', dir: 'auto' }, h('div', { class: 'row' }, h('span', { class: 'chip ' + (ok ? 'ok' : 'warn') }, ok ? 'Juste' : 'À revoir'), h('b', { style: 'flex:1' }, q.q)),
        ok ? null : h('p', { class: 'mute' }, 'Ta réponse : ' + (ex.answers[i] == null ? 'aucune' : q.choices[ex.answers[i]])), h('p', {}, 'Bonne réponse : ', h('b', {}, q.choices[q.answer])), q.explain ? h('p', { class: 'mute' }, q.explain) : null,
        c ? h('button', { class: 'btn sm', onclick: () => k ? openAt(c, k) : go('#/c/' + c.id + '/resume') }, icon('book', 15), 'Revoir : ' + clip(k ? k.title : c.title, 60)) : null);
    }));
  const q = qs[ex.i], last = ex.i === qs.length - 1, left = ex.answers.filter(a => a == null).length;
  const finish = async () => {
    if (left && !confirm(left + (left > 1 ? ' questions sont' : ' question est') + ' sans réponse. Terminer quand même ?')) return;
    try { const r = await api('/api/meta/modules/' + mo.id + '/score', { method: 'POST', body: { at: ex.at, answers: ex.answers } }); mo.scores = [...arr(mo.scores), r]; ex.result = r; renderMain(); $('#main').scrollTop = 0; } catch (e) { flash(e.message); }
  };
  return h('div', {}, head, h('div', { class: 'bar', style: 'margin:0 0 18px' }, h('i', { style: 'width:' + Math.round((qs.length - left) / qs.length * 100) + '%' })),
    h('div', { class: 'card' }, h('h2', { dir: 'auto', style: 'font-size:22px;margin:0 0 14px' }, q.q),
      q.choices.map((ch, i) => h('button', { class: 'choice' + (ex.answers[ex.i] === i ? ' sel' : ''), 'aria-pressed': String(ex.answers[ex.i] === i), dir: 'auto', onclick: () => { ex.answers[ex.i] = i; renderMain(); } }, ch)),
      h('div', { class: 'row', style: 'margin-top:16px;justify-content:space-between' }, h('button', { class: 'btn', disabled: !ex.i, onclick: () => { ex.i--; renderMain(); } }, 'Précédente'),
        last ? h('button', { class: 'btn pri', onclick: finish }, 'Terminer') : h('button', { class: 'btn pri', onclick: () => { ex.i++; renderMain(); } }, 'Suivante'))));
}

/* ============================== glossaire du module ============================== */
function editTerm(mo, t) {
  const inp = (label, value, props) => { const i = h('input', { class: 'sub-in', value: value || '', ...props }); return [i, h('label', { class: 'field' }, h('span', {}, label), i)]; };
  const [fr, fFr] = inp('Terme en lettres latines', t?.fr, { required: true, placeholder: 'ex. qanâ’a' }), [ar, fAr] = inp('En arabe', t?.ar, { dir: 'rtl', lang: 'ar' });
  const [def, fDef] = inp('Sens', t?.def, { dir: 'auto' }), [heard, fHeard] = inp('Formes mal transcrites, séparées par des virgules', arr(t?.heard).join(', '), { placeholder: 'ex. canaa, la cana' });
  showModal(t ? 'Modifier le terme' : 'Ajouter un terme', mo.name, h('form', { class: 'guide', onsubmit: async e => {
    e.preventDefault();
    if (await saveTerm(mo, t, { fr: fr.value, ar: ar.value, def: def.value, heard: heard.value.split(',') })) closeModal();
  } }, h('div', { class: 'grow2' }, fFr, fAr), fDef, fHeard, h('button', { class: 'btn pri wide' }, t ? 'Enregistrer et valider' : 'Ajouter')));
}
async function saveTerm(mo, t, body) {
  try {
    const it = await api('/api/meta/modules/' + mo.id + '/terms' + (t ? '/' + t.id : ''), { method: t ? 'PATCH' : 'POST', body });
    if (t) Object.assign(t, it); else mo.terms = [...arr(mo.terms), it];
    renderMain(); return true;
  } catch (e) { flash(e.message); return false; }
}
function glossaryCard(mo) {
  if (isStudent() && !arr(mo.terms).length) return null;
  const all = [...arr(mo.terms)].sort((a, b) => a.fr.localeCompare(b.fr, 'fr')), wait = all.filter(t => !t.ok);
  const row = t => h('div', { class: 'term' + (t.ok ? '' : ' wait') },
    h('div', { class: 'tw' }, h('b', { dir: 'auto' }, t.fr), t.ar ? h('span', { lang: 'ar', dir: 'rtl' }, t.ar) : null),
    h('div', { class: 'td', dir: 'auto' }, t.def || '—', t.heard.length ? h('small', { class: 'mute' }, 'Transcrit aussi : ' + t.heard.join(', ')) : null),
    isStudent() ? null : h('div', { class: 'row' }, t.ok ? null : h('button', { class: 'btn sm pri', onclick: () => saveTerm(mo, t, {}) }, 'Valider'),
      h('button', { class: 'btn sm ghost', 'aria-label': 'Modifier ' + t.fr, onclick: () => editTerm(mo, t) }, 'Modifier'),
      h('button', { class: 'btn sm ghost danger', 'aria-label': 'Retirer ' + t.fr, onclick: async () => {
        try { await api('/api/meta/modules/' + mo.id + '/terms/' + t.id, { method: 'DELETE' }); mo.terms = mo.terms.filter(x => x !== t); renderMain(); } catch (e) { flash(e.message); } } }, 'Retirer')));
  return h('div', { class: 'card' }, h('div', { class: 'head', style: 'margin:0 0 12px;align-items:center' }, h('h2', { style: 'margin:0;flex:1' }, 'Glossaire'), isStudent() ? null : h('button', { class: 'btn sm', onclick: () => editTerm(mo) }, icon('plus', 15), 'Ajouter un terme')),
    h('p', { class: 'mute small', style: 'margin:0 0 12px' }, isStudent() ? 'Les termes arabes vus dans ce module.' : all.length ? aiName() + ' relève les termes arabes à chaque analyse et utilise ceux que tu as validés pour les cours suivants.' : 'Les termes arabes arriveront ici dès la prochaine analyse d’un cours de ce module.'),
    wait.length ? h('div', {}, h('div', { class: 'eyebrow' }, 'À vérifier (' + wait.length + ')'), wait.map(row)) : null,
    all.length > wait.length ? h('div', {}, wait.length ? h('div', { class: 'eyebrow', style: 'margin-top:16px' }, 'Validés') : null, all.filter(t => t.ok).map(row)) : null);
}
// Propose de remplacer, dans la transcription, les formes mal entendues par les termes validés du module.
function openFixes(c, fixes) {
  const boxes = fixes.map(f => h('input', { type: 'checkbox', checked: true }));
  showModal('Corriger les termes', 'Décoche ce qui ne doit pas changer.', h('div', { class: 'guide' }, fixes.map((f, i) => h('label', { class: 'fix' }, boxes[i], h('span', { dir: 'auto' }, f.from), icon('chev', 14), h('b', { dir: 'auto' }, f.to), h('small', { class: 'mute' }, f.count + ' fois'))),
    h('button', { class: 'btn pri wide', onclick: async () => {
      tx.set(c.id, applyFixes(tx.get(c.id), fixes.filter((f, i) => boxes[i].checked))); c.words = countWords(tx.get(c.id)); dirty.add(c.id);
      closeModal(); await saveAll(); renderMain(); flash('Transcription corrigée.');
    } }, 'Corriger la transcription')));
}

/* ---------- corrections valables pour tous les cours ---------- */
// mot sélectionné dans la transcription, s'il est court
function pickedText() {
  const ta = $('#tr'), s = ta && ta.selectionEnd > ta.selectionStart ? ta.value.slice(ta.selectionStart, ta.selectionEnd) : String(getSelection());
  const t = s.replace(/\s+/g, ' ').trim(); return t.length <= 80 ? t : '';
}
function openRule(word) {
  const from = h('input', { class: 'sub-in', dir: 'auto', value: word, maxlength: 80, required: true, oninput: () => { clearTimeout(timer); timer = setTimeout(look, 300); } }), to = h('input', { class: 'sub-in', dir: 'auto', maxlength: 80, required: true });
  const info = h('div', { class: 'mute small', 'aria-live': 'polite' }), btn = h('button', { class: 'btn pri wide' }, 'Corriger partout'); let timer;
  const look = async () => {
    const w = from.value.trim(); if (w.length < 2) { info.textContent = 'Écris le mot tel qu’il apparaît dans la transcription.'; return; }
    try {
      const hits = await api('/api/fixes?from=' + encodeURIComponent(w)); if (w !== from.value.trim()) return;
      const n = hits.reduce((t, x) => t + x.count, 0);
      put(info, n ? 'Trouvé ' + n + ' fois : ' + hits.slice(0, 4).map(x => x.title + ' (' + x.count + ')').join(', ') + (hits.length > 4 ? '…' : '.') + ' Vérifie que ce mot n’est jamais juste ailleurs.' : 'Absent de tes cours pour l’instant. La correction servira pour les prochains.');
    } catch (e) { info.textContent = e.message; }
  };
  showModal('Corriger un mot partout', 'Dans tous tes cours, leurs fiches, et les prochains.', h('form', { class: 'guide', onsubmit: async e => {
    e.preventDefault(); btn.disabled = true;
    const rule = { from: from.value.replace(/\s+/g, ' ').trim(), to: to.value.replace(/\s+/g, ' ').trim() };
    try {
      await saveAll(); const r = await api('/api/fixes', { method: 'POST', body: rule });
      for (const [id, text] of tx) tx.set(id, correct(text, [rule])); // même règle que sur le serveur, y compris pour le cours en train d'être écouté
      asks = null; await Promise.all([refreshList(), loadMeta()]); closeModal(); render(); flash(r.changed ? 'Corrigé dans ' + r.changed + ' cours.' : 'Correction gardée pour les prochains cours.');
    } catch (er) { flash(er.message); btn.disabled = false; }
  } }, h('label', { class: 'field' }, h('span', {}, 'Mot mal transcrit'), from), h('label', { class: 'field' }, h('span', {}, 'Bonne écriture'), to), info, btn));
  (word ? to : from).focus(); look();
}
function rulesCard() {
  const list = arr(meta.fixes);
  return h('div', { class: 'card' }, h('div', { class: 'head', style: 'margin:0 0 12px;align-items:center' }, h('h2', { style: 'margin:0;flex:1' }, 'Corrections automatiques'), h('button', { class: 'btn sm', onclick: () => openRule('') }, icon('plus', 15), 'Ajouter')),
    h('p', { class: 'mute small', style: 'margin:0 0 12px' }, list.length ? 'Ces mots sont corrigés dans chaque nouveau cours. Retirer une ligne arrête la correction, sans changer les textes déjà corrigés.' : 'Corrige un mot mal transcrit une seule fois : il le sera dans tous tes cours.'),
    [...list].reverse().map(r => h('div', { class: 'fix' }, h('span', { dir: 'auto' }, r.from), icon('chev', 14), h('b', { dir: 'auto', style: 'flex:1' }, r.to), h('button', { class: 'xbtn', 'aria-label': 'Retirer la correction de ' + r.from, onclick: async () => { try { meta.fixes = await api('/api/fixes/' + r.id, { method: 'DELETE' }); renderMain(); } catch (e) { flash(e.message); } } }, icon('x', 14)))));
}

/* ============================== vue module ============================== */
function mdOfModule(mo) {
  const sy = mo.synth, sj = subjectOf(mo.subjectId);
  return '# ' + mo.name + '\n\n' + (sj ? 'Matière : ' + sj.name + '\n' : '') + (mo.closed ? 'Module clôturé le ' + fmtDate(mo.closedAt) : 'Module en cours') + '\n\n' +
    (sy.conclusion ? '## Bilan final\n\n' + sy.conclusion + '\n\n' : '') + '## Vue d’ensemble\n\n' + sy.overview + '\n\n## Cours après cours\n\n' + sy.progression.map((p, i) => (i + 1) + '. **' + p.course + '** — ' + p.gist).join('\n') +
    '\n\n## Points essentiels\n\n' + sy.keyPoints.map(k => '- ' + k).join('\n') + '\n\n## Fils rouges\n\n' + sy.themes.map(t => '- **' + t.name + '** : ' + t.text).join('\n') + '\n\n## À retenir\n\n' + sy.retain.map(k => '- ' + k).join('\n') + '\n';
}
function viewModule(mo) {
  const noPrep = mo.closed || isStudent(), at = noPrep && route.tab === 'prochain' ? 'cours' : route.tab;
  const sj = subjectOf(mo.subjectId), list = modCourses(mo), done = list.filter(c => c.analysis), sy = mo.synth, working = modWorking(mo);
  const concepts = new Set(); done.forEach(c => c.analysis.concepts.forEach(k => concepts.add(norm(k.name))));
  const nCards = done.reduce((n, c) => n + arr(c.cards).length, 0);
  const modNames = [...new Set(done.flatMap(c => richNames(c.analysis)))];
  const call = async act => {
    try { Object.assign(mo, await api('/api/meta/modules/' + mo.id + '/' + act, { method: 'POST' })); prevMod.set(mo.id, mo.status?.stage); renderSide(); renderMain(); } catch (e) { flash(e.message); }
  };
  const closeIt = () => { if (confirm('Clôturer le module « ' + mo.name + ' » ?\n\n' + aiName() + ' écrit le bilan final à partir de tous les cours. Tu pourras le rouvrir si besoin.')) call('close'); };
  const title = h('input', { class: 'title-in', dir: 'auto', value: mo.name, 'aria-label': 'Nom du module', onchange: async e => {
    const name = e.target.value.trim(); if (!name) { e.target.value = mo.name; return; }
    try { Object.assign(mo, await api('/api/meta/modules/' + mo.id, { method: 'PATCH', body: { name } })); renderSide(); } catch (er) { flash(er.message); e.target.value = mo.name; } } });
  let del = null;
  const delBtn = h('button', { class: 'btn sm ghost danger', onclick: async () => {
    if (!del) { delBtn.textContent = 'Confirmer (les cours sont gardés)'; del = setTimeout(() => { del = null; delBtn.textContent = 'Supprimer'; }, 3500); return; }
    try { await api('/api/meta/modules/' + mo.id, { method: 'DELETE' }); meta.modules = meta.modules.filter(x => x !== mo); for (const c of courses.values()) if (c.moduleId === mo.id) c.moduleId = ''; go('#/s/' + (mo.subjectId || 'none')); } catch (e) { flash(e.message); } } }, 'Supprimer');
  const subjSel = h('select', { class: 'sel pick', 'aria-label': 'Matière du module', onchange: async e => {
    try { Object.assign(mo, await api('/api/meta/modules/' + mo.id, { method: 'PATCH', body: { subjectId: e.target.value } })); const s2 = subjectOf(mo.subjectId); for (const c of list) { c.subjectId = s2 ? s2.id : ''; c.subject = s2 ? s2.name : ''; } renderSide(); renderMain(); } catch (er) { flash(er.message); e.target.value = mo.subjectId || ''; } } },
    h('option', { value: '' }, 'Sans matière'), meta.subjects.map(x => h('option', { value: x.id, selected: x.id === mo.subjectId }, x.name)));
  const closedFinal = !!(mo.closed && sy && sy.final && sy.conclusion);
  const t = (n, l, col) => h('div', { class: 'stat', style: '--tc:' + col }, h('b', {}, String(n)), h('span', {}, l));
  const banner = working ? h('div', { class: 'status', id: 'modstat' }, h('span', { class: 'spin' }), h('span', { class: 'msg' }, (mo.status.msg || 'Synthèse en cours…') + ' — tu peux quitter la page, ça continue sur le serveur.'))
    : mo.status?.stage === 'error' ? h('div', { class: 'status err', id: 'modstat' }, h('span', { style: 'flex:1' }, mo.status.msg), h('button', { class: 'btn sm', onclick: () => call('synthesize') }, 'Réessayer'))
    : (mo.stale && sy && done.length) ? h('div', { class: 'status', id: 'modstat' }, h('span', { style: 'flex:1' }, mo.closed ? 'Un cours a changé depuis la clôture : le bilan n’est plus à jour.' : 'Un cours a changé depuis la dernière synthèse.'), h('button', { class: 'btn sm', onclick: () => call('synthesize') }, mo.closed ? 'Régénérer le bilan' : 'Mettre à jour'))
    : null;
  const acts = h('div', { class: 'row modacts' },
    isStudent() ? null : [h('button', { class: 'btn' + (sy ? '' : ' pri'), disabled: working || !done.length, onclick: () => call('synthesize') }, icon('spark', 18), sy ? 'Mettre à jour la synthèse' : 'Générer la synthèse'),
    mo.closed ? h('button', { class: 'btn', onclick: () => call('reopen') }, icon('folder', 18), 'Rouvrir le module') : h('button', { class: 'btn closebtn', disabled: working || !done.length, onclick: closeIt }, icon('lock', 18), 'Clôturer le module')],
    sy ? h('button', { class: 'btn ghost', onclick: () => download(mo.name + ' - synthèse.md', mdOfModule(mo), 'text/markdown') }, icon('down', 18), 'Synthèse (.md)') : null);
  const open = editFor === mo.id;
  const head = h('div', { class: 'head zel zhead', style: zellige(mo) }, h('div', { class: 'grow' }, isStudent() ? h('h1', { class: 'page', dir: 'auto' }, mo.name) : title),
    h('div', { class: 'row' }, !done.length ? null : isStudent() && !mo.book ? pdfBtn('le livret du module', () => printModule(mo)) : pdfBtn('le livre du module', () => moduleBook.open(mo)),
      isStudent() ? null : h('button', { class: 'btn sm', onclick: () => { editFor = open ? '' : mo.id; renderMain(); } }, open ? 'Terminé' : 'Modifier'),
      h('button', { class: 'btn sm ghost', disabled: !done.length, onclick: () => go('#/graph/module/' + mo.id) }, icon('graph', 16), 'Graphe')));
  const supports = list.flatMap(c => supportsOf(c).map(n => ({ c, n }))), next = classOf(mo), pill = (ic, x, cls = '') => h('span', { class: 'cpill ' + cls }, ic ? icon(ic, 14) : null, x);
  const info = open ? h('div', { class: 'metarow editrow' }, subjSel, delBtn)
    : h('div', { class: 'pillrow' }, mo.closed ? pill('lock', 'Clôturé le ' + fmtDate(mo.closedAt), 'st ok') : next ? pill('book', 'Prochain cours ' + inDays(next.wait)) : null, mo.until ? pill('lock', 'Accès jusqu’au ' + day(mo.until)) : null, pill('list', list.length + ' cours' + (isStudent() ? '' : ', ' + done.length + (done.length > 1 ? ' analysés' : ' analysé'))));
  const body = [];
  if (sy) {
    if (closedFinal) body.push(h('div', { class: 'card' }, h('h2', {}, 'Vue d’ensemble'), h('p', { class: 'mute small', style: 'margin:-4px 0 14px' }, 'Basée sur ' + sy.count + ' cours analysé' + (sy.count > 1 ? 's' : '') + ' · mise à jour le ' + fmtDate(sy.at)), h('div', { class: 'summary', dir: 'auto' }, rich(sy.overview, modNames))));
    if (sy.progression.length) body.push(h('div', { class: 'card' }, h('h2', {}, 'Cours après cours'), h('div', { class: 'prog' }, sy.progression.map((p, i) => {
      const c = p.id && courses.get(p.id), inner = [h('span', { class: 'pn' }, (c && c.number) || i + 1), h('span', { class: 'pt' }, h('b', { dir: 'auto' }, c ? c.title : p.course), h('small', { dir: 'auto' }, inline(p.gist, modNames, 2)))];
      return c ? h('button', { class: 'prow', onclick: () => go('#/c/' + c.id + '/resume') }, inner) : h('div', { class: 'prow' }, inner); }))));
    if (sy.keyPoints.length) body.push(h('div', { class: 'card' }, h('h2', {}, 'Points essentiels'), h('ul', { class: 'kp', dir: 'auto' }, sy.keyPoints.map(k => h('li', {}, h('span', {}, inline(k, modNames, 2)))))));
    if (sy.themes.length) body.push(h('div', { class: 'card' }, h('h2', {}, 'Fils rouges'), h('div', { class: 'themes' }, sy.themes.map(x => h('div', { class: 'theme', dir: 'auto' }, h('b', {}, x.name), h('p', {}, inline(x.text, modNames, 3)))))));
    if (sy.retain.length) body.push(h('div', { class: 'card' }, h('h2', {}, 'À retenir'), h('ul', { class: 'kp', dir: 'auto' }, sy.retain.map(k => h('li', {}, h('span', {}, inline(k, modNames, 2)))))));
    if (!mo.closed && sy.next) body.push(h('div', { class: 'card' }, h('h2', {}, 'Pour la suite'), h('div', { class: 'summary', dir: 'auto' }, rich(sy.next, modNames))));
  }
  const hero = h('div', { class: 'card livehero' + (closedFinal ? ' finalcard' : '') },
    h('div', { class: 'lh' }, h('span', { class: 'livebadge' }, h('i', { class: 'pulse' + (working ? ' busy' : '') }), closedFinal ? 'Point final · bilan du module' : mo.closed ? 'Module clôturé' : 'Synthèse vivante'),
      sy ? h('span', { class: 'mute small' }, 'Basée sur ' + sy.count + ' cours analysé' + (sy.count > 1 ? 's' : '') + ' · mise à jour le ' + fmtDate(closedFinal ? mo.closedAt : sy.at)) : null),
    sy ? h('div', { class: 'summary', dir: 'auto' }, rich(closedFinal ? sy.conclusion : sy.overview, modNames)) : working ? null : h('p', { class: 'mute' }, done.length ? 'La synthèse n’est pas encore écrite.' : 'Dès qu’un cours du module est analysé, la synthèse se crée toute seule, puis se met à jour à chaque nouveau cours.'), acts);
  const part = {
    cours: () => [mo.closed || isStudent() ? null : h('div', { class: 'row', style: 'margin-bottom:16px' }, h('button', { class: 'btn pri', onclick: () => newCourse('audio', mo.id) }, icon('mic', 18), 'Enregistrer un cours'), h('button', { class: 'btn', onclick: () => newCourse('notes', mo.id) }, icon('book', 17), 'À partir d’un support ou de notes'), h('button', { class: 'btn ghost', onclick: () => go('#/members') }, icon('users', 17), 'Inviter des élèves')),
      list.length ? courseRows(list) : h('div', { class: 'card empty' }, h('h2', {}, 'Aucun cours dans ce module'), h('p', {}, isStudent() ? 'Les cours apparaissent ici dès qu’ils sont analysés.' : 'Enregistre ton premier cours, ou pars d’un support ou de tes notes.')),
      supports.length ? h('div', { class: 'card', style: 'margin-top:16px' }, h('h2', {}, 'Supports du professeur'), supportLinks(supports, true)) : null,
      done.length ? h('div', { class: 'stats' }, t(done.length, 'cours analysés', 'var(--acc)'), t(concepts.size, 'notions distinctes', 'var(--warm)'), t(nCards, 'fiches de révision', 'var(--rose)')) : null,
      h('div', { class: 'row', style: 'margin-top:16px' }, resetBtn('Remettre les fiches et les quiz du module à zéro', list, { module: mo.id }, { cards: true, quiz: true }))],
    prochain: () => prepCard(mo, done),
    synthese: () => [hero, body],
    examen: () => [examCard(mo, done), glossaryCard(mo)]
  }[at]();
  return h('div', { class: 'cv mv', style: '--sc:' + modColor(mo) }, head, info, tabBar(noPrep ? MODULE_TABS.filter(([k]) => k !== 'prochain') : MODULE_TABS, at, k => '#/m/' + mo.id + '/' + k), ['cours', 'synthese'].includes(at) ? banner : null, part);
}

/* ============================== graphe : périmètre ============================== */
const inScope = c => { const sc = route.scope; if (!sc) return true; return sc.kind === 'subject' ? c.subjectId === sc.id : sc.kind === 'module' ? c.moduleId === sc.id : c.id === sc.id; };
function graphScopeBar() {
  const sc = route.scope, kind = sc ? sc.kind : 'all';
  const optsFor = k => k === 'subject' ? meta.subjects.map(x => [x.id, x.name])
    : k === 'module' ? meta.modules.map(m => [m.id, (subjectOf(m.subjectId) ? subjectOf(m.subjectId).name + ' › ' : '') + m.name])
    : k === 'course' ? [...courses.values()].filter(c => c.analysis).sort((a, b) => a.title.localeCompare(b.title, 'fr')).map(c => [c.id, (c.number ? c.number + '. ' : '') + c.title]) : [];
  const kindSel = h('select', { class: 'sel', 'aria-label': 'Périmètre du graphe', onchange: e => {
    gsel = null; const k = e.target.value, o = optsFor(k);
    if (k !== 'all' && !o.length) { flash(k === 'module' ? 'Aucun module pour l’instant.' : k === 'subject' ? 'Aucune matière pour l’instant.' : 'Aucun cours analysé pour l’instant.'); e.target.value = kind; return; }
    go(k === 'all' ? '#/graph' : '#/graph/' + k + '/' + o[0][0]); } },
    [['all', 'Tout confondu'], ['subject', 'Par matière'], ['module', 'Par module'], ['course', 'Par cours']].map(([k, l]) => h('option', { value: k, selected: k === kind }, l)));
  const idSel = kind === 'all' ? null : h('select', { class: 'sel pick', 'aria-label': 'Choix', onchange: e => { gsel = null; go('#/graph/' + kind + '/' + e.target.value); } },
    optsFor(kind).map(([id, n]) => h('option', { value: id, selected: id === sc.id }, n)));
  return h('div', { class: 'metarow', style: 'margin:0 0 16px' }, kindSel, idSel);
}

function stepper(c) {
  const mine = rec.active && rec.courseId === c.id, w = c.words || 0, st = c.status?.stage;
  const s = [
    ['Préparation', 'done'],
    ['Écoute', mine ? 'now' : (w > 0 ? 'done' : '')],
    ['Transcription', mine && (rec.pendingSec > 0 || asr.state === 'loading') ? 'now' : (w > 0 && !mine ? 'done' : '')],
    ['Analyse ' + aiName(), isBusy(c) ? 'now' : st === 'error' ? 'fail' : (c.analysis ? 'done' : '')]];
  const out = [];
  s.forEach(([label, state], i) => { if (i) out.push(h('div', { class: 'stepline' })); out.push(h('div', { class: 'step ' + state }, h('span', { class: 'n' }, state === 'done' ? '✓' : i + 1), label)); });
  return h('div', { class: 'steps', id: 'steps' }, out);
}
function statusBanner(c) {
  const st = c.status?.stage;
  if (isBusy(c)) return h('div', { class: 'status', id: 'banner' }, h('span', { class: 'spin' }), h('span', {}, (c.status.msg || 'Analyse…') + ' — tu peux quitter la page, ça continue sur le serveur.'));
  if (st === 'error') return h('div', { class: 'status err', id: 'banner' }, h('span', { style: 'flex:1' }, c.status.msg), h('button', { class: 'btn sm', onclick: () => runAnalyze(c.id) }, 'Réessayer'));
  return h('div', { id: 'banner', hidden: true });
}
function updateAnalysisUI() {
  const c = cur(); if (!c) return;
  const b = $('#banner'); if (b) b.replaceWith(statusBanner(c));
  const s = $('#steps'); if (s && !c.analysis) s.replaceWith(stepper(c));
}
function modelSelect() {
  const g = asr.gpu;
  return h('select', { class: 'sel', 'aria-label': 'Modèle de transcription', onchange: e => { modelKey = e.target.value; localStorage.setItem('cs-model', modelKey); asr.state = asr.model === modelKey ? asr.state : 'idle'; updateModelUI(); } },
    Object.entries(MODELS).filter(([, m]) => !m.gpuOnly || (g && g.gpu && g.f16)).map(([k, m]) => h('option', { value: k, selected: k === modelKey }, m.label)));
}
const trText = c => {
  const ta = h('textarea', { id: 'tr', class: 'transcript', dir: 'auto', 'aria-label': 'Transcription', placeholder: 'La transcription apparaît ici en direct. Tu peux aussi coller un texte, ou corriger à la main.', oninput: e => { tx.set(c.id, e.target.value); c.words = countWords(e.target.value); dirty.add(c.id); patchTranscriptSoon(c.id); updateCount(); } });
  ta.value = tx.get(c.id) || ''; if (ta.value) ta.dir = dirOf(ta.value);
  return ta;
};
/* Mode cours : pendant l'enregistrement, seulement le temps, l'état du son, les marqueurs et la fin. */
const onAir = () => rec.active && route.name === 'course' && route.id === rec.courseId;
function viewLive(c) {
  return h('div', { class: 'air', id: 'hero' },
    h('div', { class: 'airtop' }, h('span', { class: 'mute small', dir: 'auto' }, placeLabel(c) + (c.number ? ' › Cours ' + c.number : '')), h('button', { class: 'btn sm ghost', onclick: () => go('#/') }, 'Revenir à l’appli')),
    h('div', { class: 'airstate' }, h('span', { class: 'dot busy', style: 'background:var(--bad)' }), rec.stopping ? 'Je termine la transcription…' : rec.kind === 'tab' ? 'J’écoute le son partagé' : 'J’écoute le micro'),
    h('div', { class: 'timer', id: 'timer' }, stamp((Date.now() - rec.t0) / 1000)), h('canvas', { class: 'wave', id: 'wave' }),
    h('div', { class: 'chips' }, h('span', { class: 'chip', id: 'audchip' }), h('span', { class: 'chip ok', id: 'lagchip' }, 'Transcription à jour'), h('span', { class: 'chip', id: 'modelchip' })),
    h('div', { class: 'bar', hidden: true }, h('i', { id: 'modelbar' })),
    rec.stopping ? null : h('div', { class: 'marks' }, h('button', { class: 'btn', onclick: () => addMark('key') }, h('b', {}, '!'), MARKS.key), h('button', { class: 'btn', onclick: () => addMark('doubt') }, h('b', {}, '?'), MARKS.doubt)),
    h('button', { class: 'btn endbtn', onclick: stopListening, disabled: rec.stopping }, icon('stop', 18), 'Terminer le cours'),
    h('p', { class: 'mute small' }, rec.stopping ? 'Si c’est long, tu peux fermer la page dès que « Audio sauvegardé » s’affiche et cliquer sur « Reprendre » plus tard.' : 'Garde cette page ouverte. Le son part sur ton serveur toutes les 5 secondes, et l’analyse démarre toute seule à la fin.'),
    h('details', { class: 'airtext' }, h('summary', {}, 'Voir le texte en direct (', h('span', { id: 'count' }, countWords(tx.get(c.id)) + ' mots'), ')'), trText(c)));
}
const importHero = c => h('div', { class: 'hero' }, h('div', { class: 'eyebrow' }, imp.title || 'Import en cours'), h('h2', { dir: 'auto' }, imp.name),
      h('div', { class: 'impnum' }, h('b', { id: 'imppct' }, Math.round(imp.pct * 100) + ' %'), h('span', { id: 'impeta', class: 'mute' }, imp.phase)),
      h('div', { class: 'bar big' }, h('i', { id: 'impbar', style: 'width:' + Math.round(imp.pct * 100) + '%' })),
      h('div', { class: 'row', style: 'margin-top:16px' }, h('button', { class: 'btn', onclick: () => { imp.cancel = true; } }, imp.title ? 'Mettre en pause' : 'Annuler'), h('span', { class: 'chip', id: 'modelchip' }), h('span', { class: 'mute small' }, 'Tu peux changer de page, la transcription continue tant que cet onglet reste ouvert.')),
      h('div', { class: 'bar', hidden: true }, h('i', { id: 'modelbar' })));
function captureHero(c) {
  const other = rec.active;
  detectGpu().then(() => { if (!$('select.sel option[value="turbo"]') && asr.gpu.gpu && asr.gpu.f16 && route.name === 'course' && tab === 'atelier' && !rec.active) renderMain(); });
  return h('div', { class: 'hero' }, h('h2', {}, 'Profite du cours, je m’occupe du reste.'),
      h('div', { class: 'mute' }, 'Écoute en direct (Zoom) ou en replay : transcription automatique, puis résumé, fiches, mindmap et graphe.'),
      other ? h('div', { class: 'status', style: 'margin-top:16px' }, 'Une écoute est déjà en cours dans un autre cours.') : h('div', { class: 'sources' },
        !canTab ? null : h('button', { class: 'source main', onclick: () => startListening('tab') }, h('span', { class: 'ic' }, icon('monitor', 24)), h('b', {}, 'Onglet ou ordinateur'), h('span', {}, 'Zoom, replay vidéo, YouTube… capte le son que tu entends.')),
        h('button', { class: 'source' + (canTab ? '' : ' main'), onclick: () => startListening('mic') }, h('span', { class: 'ic' }, icon('mic', 24)), h('b', {}, 'Micro'), h('span', {}, 'Pour un cours en salle ou une dictée.')),
        importTile(), notesTile(c)),
      !canTab ? h('p', { class: 'mute small', style: 'margin:18px 0 0' }, 'Sur téléphone, le navigateur ne peut pas capter le son d’un autre onglet : utilise le micro, importe un enregistrement, ou pars de tes notes. La capture du son d’un Zoom se fait depuis un ordinateur (Chrome ou Edge).') : h('ol', { class: 'how' },
        h('li', {}, 'Ouvre ton cours (Zoom dans le navigateur ou la vidéo du replay) dans un onglet.'),
        h('li', {}, 'Clique sur « Onglet ou ordinateur », choisis l’onglet du cours et coche « Partager l’audio de l’onglet ».'),
        h('li', {}, 'Avec l’appli Zoom installée : choisis « Écran entier » et coche « Partager l’audio du système ».'),
        h('li', {}, 'À la fin du cours (ou quand tu arrêtes le partage), tout est généré automatiquement.')),
      h('div', { class: 'row', style: 'margin-top:16px' }, modelSelect(), h('span', { class: 'chip', id: 'modelchip' }), h('button', { class: 'btn sm ghost', onclick: () => ensureModel().catch(e => flash(e.message)) }, 'Précharger'),
        h('span', { class: 'mute small' }, 'Chrome ou Edge sur ordinateur.')),
      h('div', { class: 'bar', hidden: true }, h('i', { id: 'modelbar' })));
}
/* Onglet Source d'un élève : le texte et les supports, en lecture seule. */
function readSource(c) {
  const list = supportsOf(c), text = !!str(tx.get(c.id));
  return h('div', {}, list.length ? h('div', { class: 'card', id: 'sec-supports' }, h('h2', {}, 'Supports du professeur'), supportLinks(list.map(n => ({ c, n })))) : null,
    text ? h('div', { class: 'card' }, h('h2', {}, 'Transcription'), h('p', { class: 'mute small' }, 'Écrite automatiquement pendant le cours : elle peut contenir des erreurs.'), listenView(c)) : list.length ? null : h('div', { class: 'card empty' }, h('p', {}, 'Ce cours n’a ni transcription ni support à lire.')), isGuest() ? null : proposals.propose(c));
}
/* Onglet Source : le son, le texte, les supports et les notes d'un cours. Les consignes d'enregistrement ne s'affichent que pour un cours encore vide. */
function viewSource(c) {
  const importing = imp?.id === c.id, hasText = !!str(tx.get(c.id)), hasSound = savedRecs(c).length > 0, canRead = !importing && hasText;
  const empty = !hasText && !hasSound && !arr(c.notes).length && c.source !== 'notes';
  const reading = canRead && listenFor === c.id, fixes = importing ? [] : findFixes(tx.get(c.id), moduleOf(c.moduleId)?.terms);
  const text = h('div', { class: 'card' }, h('div', { class: 'head', style: 'margin:0 0 12px;align-items:center' }, h('h2', { style: 'margin:0;flex:1' }, 'Transcription'),
      canRead ? h('button', { class: 'btn sm', onclick: () => { listenFor = reading ? '' : c.id; renderMain(); } }, icon(reading || !hasSound ? 'book' : 'play', 15), reading ? 'Modifier le texte' : hasSound ? 'Réécouter' : 'Lire par passages') : null,
      h('span', { id: 'count', class: 'mute small' }, countWords(tx.get(c.id)) + ' mots')), reading ? listenView(c) : trText(c),
    h('div', { class: 'row', style: 'margin-top:14px' },
      h('button', { id: 'anabtn', class: 'btn' + (c.analysis ? '' : ' pri'), disabled: (str(tx.get(c.id)).length < 80 && !arr(c.notes).length) || isBusy(c) || importing, onclick: () => runAnalyze(c.id) }, icon('spark'), c.analysis ? 'Relancer l’analyse' : 'Analyser avec ' + aiName()),
      h('button', { class: 'btn', onclick: () => download(c.title + ' - transcription.txt', tx.get(c.id) || '') }, icon('down'), 'Exporter le texte'),
      savedRecs(c).filter(r => !isLive(r)).map((r, i, l) => h('a', { class: 'btn', href: recUrl(c, r) + '?dl=1', download: '' }, icon('down'), 'Télécharger le son' + (l.length > 1 ? ' ' + (i + 1) : ''))),
      h('button', { class: 'btn', onmousedown: e => e.preventDefault(), onclick: () => openRule(pickedText()) }, icon('check', 17), 'Corriger un mot partout'),
      fixes.length ? h('button', { class: 'btn', onclick: () => openFixes(c, fixes) }, icon('check', 17), 'Corriger ' + fixes.length + (fixes.length > 1 ? ' termes' : ' terme')) : null));
  const sound = [text, importing ? null : marksCard(c)], supports = viewSupports(c), notes = [proposals.review([c]), viewNotes(c)];
  return h('div', {}, importing ? importHero(c) : empty ? captureHero(c) : null, c.analysis ? null : stepper(c), statusBanner(c),
    importing ? null : savedRecs(c).filter(isPartial).map(r => resumeBanner(c, r)),
    c.source === 'notes' && !hasText ? [supports, notes, sound] : [sound, supports, notes],
    importing || empty ? null : h('details', { class: 'how2 more' }, h('summary', {}, hasSound || hasText ? 'Ajouter un autre enregistrement ou un fichier' : 'Ajouter un enregistrement ou un fichier'), captureHero(c)));
}
let ptT; function patchTranscriptSoon(id) { clearTimeout(ptT); ptT = setTimeout(saveAll, 900); }

/* ---------- enregistrements sauvegardés ---------- */
let listenFor = '';                        // cours affiché en mode « Réécouter »
const REC_KIND = { tab: 'Son partagé', mic: 'Micro', import: 'Fichier importé' };
const savedRecs = c => arr(c.recordings).filter(r => !r.deleted && r.dur > 0);
const isLive = r => !r.done && Date.now() - r.last < 45000;   // en cours d'enregistrement, ici ou sur un autre appareil
const isPartial = r => r.dur - r.tr > 2;
const recUrl = (c, r) => '/api/courses/' + c.id + '/audio/' + r.id;
function resumeBanner(c, r) {
  if (isLive(r)) return h('div', { class: 'status' }, h('span', { style: 'flex:1' }, 'Un enregistrement de ce cours est en cours dans un autre onglet ou sur un autre appareil, ou vient d’être coupé. Tu pourras reprendre dans une minute.'), h('button', { class: 'btn sm', onclick: () => refreshList().then(render).catch(e => flash(e.message)) }, 'Actualiser'));
  return h('div', { class: 'status' }, h('span', { style: 'flex:1' }, 'Transcription incomplète : ' + stamp(r.tr) + ' sur ' + stamp(r.dur) + '. Le son est sauvegardé.'), h('button', { class: 'btn sm pri', disabled: rec.active || !!imp, onclick: () => resumeRec(c, r) }, 'Reprendre'));
}
let jumpTo = null;                         // passage à ouvrir dès l'affichage du texte : { t, quote, quiet } ; quiet : sans lancer le son
/* Ouvre un cours au passage voulu : le son démarre s'il existe, sinon le texte (transcription ou note importée) s'affiche au bon endroit. */
function openAt(c, spot) {
  if (spot.note) return openNoteText(c, spot);
  listenFor = c.id; jumpTo = spot; go('#/c/' + c.id + '/atelier');
}
/* ---------- barre du bas : le lecteur reste ouvert d'une page à l'autre, et l'enregistrement en cours reste visible ---------- */
const player = h('audio', { controls: true, preload: 'metadata', 'aria-label': 'Lecteur audio' });
let loaded = null;                         // son chargé : { c, r }, identifiants du cours et de l'enregistrement
const dockTitle = h('button', { class: 'dockname', onclick: () => { const x = playingNow(); if (x) openAt(x.c, { t: x.r.base + player.currentTime, quiet: true }); } }), dockClose = h('button', { class: 'xbtn', 'aria-label': 'Fermer le lecteur', onclick: () => { player.pause(); loaded = null; renderDock(); } }, icon('x', 14));
const dockPlayer = h('div', { class: 'dockrow' }, dockTitle, player, dockClose), dockRec = h('button', { class: 'dockrow dockrec', onclick: () => go('#/c/' + rec.courseId + '/atelier') });
$('#dock').append(dockPlayer, dockRec);
const playingNow = () => { const c = loaded && courses.get(loaded.c), r = c && savedRecs(c).find(x => x.id === loaded.r); return r ? { c, r } : null; };
function loadSound(c, r) { if (loaded?.r === r.id) return; loaded = { c: c.id, r: r.id }; player.src = recUrl(c, r); }
/* Lance le son d'un cours à l'instant t (secondes depuis le début du cours). */
function playAt(c, t) {
  if (rec.active) { flash('Le son se réécoute une fois l’enregistrement terminé.'); return; }
  const r = savedRecs(c).find(x => t >= x.base && t < x.base + x.dur); if (!r) return;
  loadSound(c, r);
  const seek = () => { player.currentTime = t - r.base; };
  if (player.readyState) seek(); else { player.addEventListener('loadedmetadata', seek, { once: true }); player.load(); }
  player.play().catch(e => { if (e.name !== 'AbortError') flash('Lecture impossible : ' + e.message); });
  renderDock();
}
player.addEventListener('ended', () => { const x = playingNow(), next = x && savedRecs(x.c).filter(r => r.base > x.r.base).sort((a, b) => a.base - b.base)[0]; if (next) playAt(x.c, next.base); });
function renderDock() {
  const c = cur(), first = c && savedRecs(c)[0];
  if (loaded && (rec.active || !playingNow())) { player.pause(); player.removeAttribute('src'); loaded = null; }
  // sur la page d'un cours, le lecteur propose le son de ce cours, sauf si un autre est en train de jouer
  if (!rec.active && first && player.paused && loaded?.c !== c.id) loadSound(c, first);
  const x = playingNow();
  if (x) put(dockTitle, icon('play', 14), h('span', { dir: 'auto' }, (x.c.number ? x.c.number + '. ' : '') + x.c.title));
  if (rec.active) put(dockRec, h('span', { class: 'dot busy', style: 'background:var(--bad)' }), h('b', {}, rec.stopping ? 'Fin de la transcription…' : 'Cours en cours d’enregistrement'), h('span', { class: 'btn sm' }, 'Revenir au cours'));
  dockPlayer.hidden = !x || (player.paused && x.c.id !== c?.id); dockRec.hidden = !rec.active || onAir();
  const shown = !dockPlayer.hidden || !dockRec.hidden; $('#dock').hidden = !shown; document.body.classList.toggle('docked', shown);
}
async function openNoteText(c, spot) {
  const n = arr(c.notes).find(x => x.id === spot.note); if (!n) { flash('Ce document a été retiré du cours.'); return; }
  try {
    const list = readable((await api('/api/courses/' + c.id + '/notes/' + n.id + '/text')).text), at = locate(list, spot);
    const rows = list.map((p, i) => h('p', { dir: 'auto', class: i === at ? 'here' : '' }, p.text));
    showModal(n.name, c.title, h('div', {}, n.kind === 'text' ? null : h('p', { style: 'margin:0 0 12px' }, h('a', { class: 'btn sm', href: fileUrl(c, n), target: '_blank', rel: 'noopener' }, icon('book', 15), 'Ouvrir le document')), h('div', { class: 'notetext' }, rows))); rows[at]?.scrollIntoView({ block: 'center' });
  } catch (e) { flash(e.message); }
}
function listenView(c) {
  const recs = savedRecs(c), list = readable(tx.get(c.id));
  const plays = list.map(p => p.t != null && recs.some(x => p.t >= x.base && p.t < x.base + x.dur) ? () => playAt(c, p.t) : null);
  const select = i => rows.forEach((x, k) => x.classList.toggle('on', k === i));
  const rows = list.map((p, i) => h('div', { class: 'passage' },
    plays[i] ? h('button', { class: 'btn sm', 'aria-label': 'Réécouter à ' + stamp(p.t), onclick: () => { select(i); plays[i](); } }, icon('play', 13), stamp(p.t)) : h('span', { class: 'mute small' }, p.t != null ? stamp(p.t) : ''),
    h('p', { dir: 'auto' }, p.text)));
  if (jumpTo) {
    const i = locate(list, jumpTo), quiet = jumpTo.quiet; jumpTo = null;
    if (i >= 0) requestAnimationFrame(() => { select(i); rows[i].scrollIntoView({ block: 'center' }); if (!quiet) plays[i]?.(); });
    else flash('Ce passage a changé depuis l’analyse.');
  }
  return h('div', { class: 'passages' }, rows);
}
function viewRecordings() {
  const all = sorted().flatMap(c => savedRecs(c).map(r => ({ c, r }))).sort((a, b) => b.r.created - a.r.created);
  if (!all.length) return h('div', { class: 'card empty' }, h('h2', {}, 'Aucun enregistrement'), h('p', {}, 'Le son de tes prochains cours sera gardé ici, en privé sur ton serveur.'), h('button', { class: 'btn pri', onclick: () => newCourse('audio') }, icon('plus'), 'Nouveau cours'));
  return h('div', {}, h('p', { class: 'mute' }, all.length + (all.length > 1 ? ' enregistrements · ' : ' enregistrement · ') + fmtSize(all.reduce((n, x) => n + x.r.size, 0)) + ' sur ton serveur'), all.map(({ c, r }) => {
    const live = isLive(r); let armed = null;
    const del = h('button', { class: 'btn sm ghost danger', disabled: live, onclick: async () => {
      if (!armed) { del.textContent = 'Confirmer la suppression'; armed = setTimeout(() => { armed = null; del.textContent = 'Supprimer le son'; }, 3000); return; }
      clearTimeout(armed);
      try { await api(recUrl(c, r), { method: 'DELETE' }); await refreshList(); render(); flash('Son supprimé. Le texte du cours est conservé.'); } catch (e) { flash(e.message); }
    } }, 'Supprimer le son');
    return h('div', { class: 'card reccard' },
      h('div', { class: 'row' }, h('a', { class: 'rectitle', href: '#/c/' + c.id + '/atelier', dir: 'auto' }, c.title), h('span', { class: 'chip' + (live || isPartial(r) ? ' warn' : ' ok') }, live ? 'En cours' : isPartial(r) ? 'Transcrit jusqu’à ' + stamp(r.tr) : 'Transcrit')),
      h('p', { class: 'mute small', dir: 'auto' }, [placeLabel(c), REC_KIND[r.kind], r.name, new Date(r.created).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }), stamp(r.dur), fmtSize(r.size)].filter(Boolean).join(' · ')),
      h('div', { class: 'row' }, live ? null : h('button', { class: 'btn sm', onclick: () => playAt(c, r.base) }, icon('play', 14), 'Écouter'), !live && isPartial(r) ? h('button', { class: 'btn sm pri', disabled: rec.active || !!imp, onclick: () => resumeRec(c, r) }, 'Reprendre la transcription') : null,
        h('a', { class: 'btn sm', href: recUrl(c, r) + '?dl=1', download: '' }, icon('down', 15), 'Télécharger'), del));
  }));
}

/* ---------- import de fichiers audio / vidéo ---------- */
let imp = null;
function notesTile(c) { return h('button', { class: 'source', onclick: () => go('#/c/' + c.id + '/notes') }, h('span', { class: 'ic' }, icon('book', 24)), h('b', {}, 'Support ou notes'), h('span', {}, 'Pas d’audio ? Pars d’un support du professeur ou de tes notes : PDF, photos (même manuscrites) ou texte collé.')); }
function importTile() {
  const inp = h('input', { type: 'file', accept: MEDIA, hidden: true, onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) importAudio(f); } });
  return h('button', { class: 'source drop', onclick: () => inp.click() }, inp, h('span', { class: 'ic' }, icon('upload', 24)), h('b', {}, 'Importer un fichier'), h('span', {}, 'Audio ou vidéo du cours (mp3, m4a, wav, mp4…). Tu peux aussi le glisser ici.'));
}
function toMono(ab) { const n = ab.length, out = new Float32Array(n), ch = ab.numberOfChannels; for (let c = 0; c < ch; c++) { const d = ab.getChannelData(c); for (let i = 0; i < n; i++) out[i] += d[i] / ch; } return out; }
function impUI() { if (!imp) return; const p = $('#imppct'); if (p) p.textContent = Math.round(imp.pct * 100) + ' %'; const b = $('#impbar'); if (b) b.style.width = Math.round(imp.pct * 100) + '%'; const e = $('#impeta'); if (e) e.textContent = imp.phase; }
async function importAudio(file) {
  const c = cur(); if (!c || rec.active || imp) { flash('Termine d’abord l’écoute ou l’import en cours.'); return; }
  if (file.size > 1.5e9) { flash('Fichier trop volumineux (max 1,5 Go).'); return; }
  const id = c.id; imp = { id, name: file.name, pct: 0, phase: 'Lecture du fichier…', cancel: false }; render();
  let saver = null, whole = null;
  const phase = (t, pct) => { imp.phase = t; imp.pct = pct; impUI(); };
  const drop = () => { if (!saver) return; saver.fail('Import annulé'); return api(saver.url, { method: 'DELETE' }).catch(() => {}); };   // pas de son tronqué sur le serveur
  try { saver = await AudioSaver.open(id, 'import', file.name); } catch (e) { flash('Audio non sauvegardé : ' + e.message + '. La transcription continue.'); }
  try {
    const sound = saver && await openSound(file).catch(e => { console.error(e); return null; });
    if (sound) for await (const pcm of sound.blocks()) {
      await saver.pushAll(pcm, () => imp.cancel); if (imp.cancel || saver.error) break;
      phase('Préparation du son…', Math.min(1, saver.samples / SR / sound.duration));
    } else {
      const ctx = new AudioContext({ sampleRate: SR });
      whole = toMono(await ctx.decodeAudioData(await file.arrayBuffer()).finally(() => ctx.close()));
      if (saver) await saver.pushAll(whole, () => imp.cancel);
    }
    if (saver && !saver.error && !imp.cancel && !saver.samples) throw new Error('aucun son dans ce fichier');
  } catch (e) { await drop(); imp = null; await refreshList().catch(() => {}); render(); flash('Impossible de lire ce fichier : ' + (e.message || 'format non pris en charge') + '. Essaie mp3, m4a, wav ou mp4.'); return; }
  if (saver && !imp.cancel) {
    let ok; saver.finish().then(x => { ok = x; });
    while (ok === undefined && !imp.cancel) { phase('Envoi du son vers ton serveur…' + (saver.stalled ? ' ' + saver.stalled : ''), saver.savedTo * SR / saver.samples); await sleep(300); }
    if (ok === false) { const why = saver.error; await drop(); imp = null; await refreshList().catch(() => {}); render(); flash('Envoi du son impossible : ' + why); return; }
  }
  if (imp.cancel) { await drop(); imp = null; await refreshList().catch(() => {}); render(); return; }
  imp.pct = 0;
  // le son est relu depuis le serveur, comme pour une reprise : rien de long ne reste en mémoire, et un autre appareil peut continuer
  if (saver) { whole = null; await transcribeAll({ audio: { id: saver.id, base: saver.base }, from: 0, total: saver.samples / SR, read: (a, b) => readSlice(id, saver.id, a, b) }); }
  else await transcribeAll({ from: 0, total: whole.length / SR, read: (a, b) => whole.slice(Math.round(a * SR), Math.round(b * SR)) });
}
// Reprend une transcription interrompue à partir du son gardé sur le serveur.
async function resumeRec(c, r) {
  if (rec.active || imp) { flash('Termine d’abord l’écoute ou l’import en cours.'); return; }
  imp = { id: c.id, name: r.name || c.title, title: 'Reprise de la transcription', pct: r.tr / r.dur, phase: 'Lecture du son…', cancel: false };
  if (route.name === 'course' && route.id === c.id && tab === 'atelier') render(); else go('#/c/' + c.id + '/atelier');
  try { if (!tx.has(c.id)) tx.set(c.id, (await api('/api/courses/' + c.id)).transcript || ''); } catch (e) { imp = null; render(); flash(e.message); return; }
  await transcribeAll({ audio: r, from: r.tr, total: r.dur, read: (a, b) => readSlice(c.id, r.id, a, b) });
}
// Boucle commune à l'import et à la reprise. read(a, b) rend le son entre deux instants (secondes).
async function transcribeAll({ audio, from, total, read }) {
  const id = imp.id, t0 = Date.now();
  let pos = from, n = 0, failure = '';
  imp.phase = 'Chargement du modèle Whisper…'; impUI(); updateModelUI();
  try {
    if (!imp.cancel) await ensureModel();
    while (total - pos > .05 && !imp.cancel) {
      const win = await read(pos, Math.min(total, pos + 28));
      if (!win.length) break;
      const piece = total - pos > 28 ? win.slice(0, quietCut(win)) : win, dur = total - pos > 28 ? piece.length / SR : total - pos;
      await transcribePiece(id, audio, pos, dur, isSilent(piece) ? null : piece);
      pos += dur; imp.pct = pos / total;
      const el = (Date.now() - t0) / 1000;
      imp.phase = 'Transcription · ' + stamp(pos) + ' sur ' + stamp(total) + (el > 8 ? ' · reste environ ' + stamp(el / (pos - from) * (total - pos)) : ''); impUI();
      if (++n % 4 === 0) saveAll();
    }
  } catch (e) { failure = e.message || 'erreur inconnue'; }
  const cancelled = imp.cancel; imp = null; dirty.add(id); await saveAll(); await refreshList().catch(() => {}); render();
  if (failure) flash('Transcription arrêtée : ' + failure + (audio ? '. Le son est gardé, tu peux reprendre.' : ''));
  else if (cancelled) flash('Transcription mise en pause : le texte déjà transcrit est conservé.');
  else if (countWords(tx.get(id)) >= 15) await runAnalyze(id, true);
  else flash('Aucune parole détectée.');
}
addEventListener('dragover', e => { if (!isStudent() && route.name === 'course' && tab === 'atelier' && e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
addEventListener('drop', e => { if (!isStudent() && route.name === 'course' && tab === 'atelier' && e.dataTransfer?.files?.length) { e.preventDefault(); importAudio(e.dataTransfer.files[0]); } });

/* ---------- résumé ---------- */
const wl = s => str(s).replace(/[\[\]#^|\\/:]/g, ' ').replace(/\s+/g, ' ').trim();
function mdOf(c) {
  const a = c.analysis, tree = (n, d) => '  '.repeat(d) + '- ' + n.t + '\n' + n.c.map(k => tree(k, d + 1)).join('');
  return `# ${c.title}\n\n${c.subject ? "Matière : " + c.subject + "\n" : ""}${moduleOf(c.moduleId) ? "Module : " + moduleOf(c.moduleId).name + "\n" : ""}${c.number ? "Cours n°" + c.number + "\n" : ""}${teacherOf(c) ? "Professeur : " + teacherOf(c).name + "\n" : ""}Date : ${fmtDate(c.created)}\n\n## Résumé\n\n${a.summary}${arr(c.chapters).length ? '\n\n## Chapitres\n\n' + c.chapters.map((k, i) => (i + 1) + '. ' + (k.t != null ? stamp(k.t) + ' ' : '') + k.title + ' : ' + k.gist).join('\n') : ''}\n\n## Points clés\n\n${a.keyPoints.map(k => '- ' + k).join('\n')}\n\n## Notions\n\n${a.concepts.map(k => `- [[${wl(k.name)}]] : ${k.def}${k.links.length ? '\n' + k.links.map(l => `  - ${l.rel || 'lié à'} [[${wl(l.to)}]]`).join('') : ''}`).join('\n')}\n\n## Mindmap\n\n${tree(a.mindmap, 0)}\n## Fiches\n\n${arr(c.cards).map(f => f.q.replace(/\n/g, ' ') + ' :: ' + f.a.replace(/\n/g, ' ')).join('\n')}\n`;
}
const ankiOf = c => arr(c.cards).map(f => f.q.replace(/[\t\n]+/g, ' ') + '\t' + f.a.replace(/[\t\n]+/g, ' ')).join('\n');
function chaptersCard(c) {
  const list = arr(c.chapters);
  if (!list.length) return isBusy(c) || isStudent() ? null : h('div', { class: 'status' }, h('span', { style: 'flex:1' }, 'Ce cours n’est pas encore découpé en chapitres.'), h('button', { class: 'btn sm', onclick: async () => {
    try { await api('/api/courses/' + c.id + '/chapters', { method: 'POST' }); await refreshList(); render(); } catch (e) { flash(e.message); } } }, 'Créer les chapitres'));
  const recs = savedRecs(c), sound = k => !k.note && k.t != null && recs.some(r => k.t >= r.base && k.t < r.base + r.dur);
  return h('div', { class: 'card' }, h('h2', {}, 'Chapitres'), h('div', { class: 'chaps' }, list.map((k, i) => h(k.locked ? 'div' : 'button', { class: 'chap', onclick: k.locked ? null : () => sound(k) ? playAt(c, k.t) : openAt(c, k) },
    h('span', { class: 'n' }, i + 1), h('span', { class: 't', dir: 'auto' }, h('b', {}, k.title), h('small', {}, k.gist)),
    k.locked ? null : h('span', { class: 'chip' }, icon(sound(k) ? 'play' : 'book', 13), sound(k) ? stamp(k.t) : k.note ? (supportsOf(c).some(n => n.id === k.note) ? 'Support' : 'Notes') : 'Texte')))));
}
/* ---------- mise en pratique ---------- */
// une ligne par action, avec les jours de la semaine à cocher
function actionRow(c, a, where) {
  const today = ymd(new Date()), send = async (method, body) => { try { c.actions = await api('/api/courses/' + c.id + '/actions/' + a.id, { method, body }); renderMain(); } catch (e) { flash(e.message); } };
  return h('div', { class: 'action' }, h('div', { class: 'at', dir: 'auto' }, a.text, where ? h('small', {}, where) : null),
    h('div', { class: 'days' }, weekOf().map(d => { const k = ymd(d), on = a.days.includes(k); return h('button', { class: 'day' + (on ? ' on' : '') + (k === today ? ' today' : ''), disabled: k > today, 'aria-pressed': String(on), 'aria-label': 'Fait le ' + d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' }), onclick: () => send('PATCH', { day: k, on: !on }) }, on ? icon('check', 15) : DAYS[d.getDay()][0]); })),
    where || isStudent() ? null : h('button', { class: 'xbtn', 'aria-label': 'Retirer cette action', onclick: () => { if (!a.days.length || confirm('Retirer cette action et ses jours cochés ?')) send('DELETE'); } }, icon('x', 14)));
}
function practiceCard(c) {
  if (isStudent() && !arr(c.actions).length) return null;
  const list = arr(c.actions), input = h('input', { class: 'sub-in grow', dir: 'auto', maxlength: 200, placeholder: 'Ajouter une action…', 'aria-label': 'Ajouter une action' });
  return h('div', { class: 'card' }, h('h2', {}, 'Mise en pratique'),
    h('p', { class: 'mute small', style: 'margin:0 0 8px' }, list.length ? 'Coche chaque jour où tu l’as fait. Les actions de ton dernier cours sont aussi sur l’accueil.' : c.actions ? aiName() + ' n’a pas trouvé d’action concrète dans ce cours. Tu peux en ajouter une.' : aiName() + ' peut relever une ou deux actions concrètes dans ce cours.'),
    list.map(a => actionRow(c, a)),
    c.actions || isBusy(c) ? null : h('div', { class: 'row', style: 'margin-bottom:10px' }, h('button', { class: 'btn sm', onclick: async () => { try { await api('/api/courses/' + c.id + '/chapters', { method: 'POST' }); await refreshList(); render(); } catch (e) { flash(e.message); } } }, icon('spark', 15), 'Chercher des actions')),
    isStudent() ? null : h('form', { class: 'row', style: 'margin-top:12px', onsubmit: async e => { e.preventDefault(); if (!input.value.trim()) return; try { c.actions = await api('/api/courses/' + c.id + '/actions', { method: 'POST', body: { text: input.value } }); renderMain(); } catch (er) { flash(er.message); } } }, input, h('button', { class: 'btn sm' }, icon('plus', 15), 'Ajouter')));
}
// accueil : les actions du dernier cours de chaque module ouvert, et des cours sans module des deux dernières semaines
const practiceList = () => meta.modules.filter(mo => !mo.closed).map(mo => modCourses(mo).filter(c => arr(c.actions).length).sort((a, b) => b.created - a.created)[0]).filter(Boolean)
  .concat([...courses.values()].filter(c => !c.moduleId && arr(c.actions).length && Date.now() - c.created < 14 * 864e5));
function practiceHome(list) {
  if (!list.length) return null;
  return h('section', { class: 'panel', id: 'practice', style: 'margin-top:18px' }, h('div', { class: 'ph' }, h('div', {}, h('h3', {}, 'À mettre en pratique cette semaine'), h('small', {}, 'Coche chaque jour où tu l’as fait'))), list.flatMap(c => c.actions.map(a => actionRow(c, a, c.title))));
}

/* Contenu de chaque onglet d'un cours analysé ; l'onglet Source a ses propres vues. */
const COURSE_PARTS = {
  resume: c => { const a = c.analysis; return [
    h('div', { class: 'card' }, h('h2', {}, 'Résumé'), h('div', { class: 'summary', dir: 'auto' }, rich(a.summary, richNames(a))), h('p', { class: 'mute small', style: 'margin:14px 0 0' }, 'Préparé par une IA à partir du cours : elle peut se tromper. En cas de doute, demande à ton professeur.')),
    supportsOf(c).length ? h('div', { class: 'card' }, h('h2', {}, 'Supports du professeur'), supportLinks(supportsOf(c).map(n => ({ c, n })))) : null,
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => download(c.title + '.md', mdOf(c), 'text/markdown') }, icon('down'), 'Notes Obsidian (.md)'))]; },
  points: c => h('div', { class: 'card' }, h('h2', {}, 'Points clés'), h('ul', { class: 'kp', dir: 'auto' }, c.analysis.keyPoints.map(k => h('li', {}, h('span', {}, inline(k, richNames(c.analysis), 2)))))),
  chapitres: c => chaptersCard(c) || h('div', { class: 'card empty' }, h('p', {}, 'Les chapitres arrivent dès la fin de l’analyse.')),
  mindmap: c => h('div', { class: 'card' }, h('h2', {}, 'Carte mentale'), mindmap(c)),
  notions: c => h('div', { class: 'card ccard' }, h('h2', {}, 'Notions du cours'), c.analysis.concepts.length ? c.analysis.concepts.map(k => h('div', { class: 'concept', dir: 'auto' }, h('b', {}, k.name), k.def ? ' — ' + k.def : '', k.links.length ? h('div', {}, k.links.map(l => h('span', { class: 'tag' }, (l.rel ? l.rel + ' → ' : '→ ') + l.to))) : null)) : h('span', { class: 'mute' }, 'Aucune notion extraite.')),
  pratique: practiceCard,
  fiches: tabFiches,
  quiz: tabQuiz
};
/* Bouton qui remet à zéro les fiches, les quiz ou les deux, pour un cours ou un module. Absent s'il n'y a rien à effacer, et sans compte : rien n'est gardé. */
const seenCards = list => list.flatMap(c => arr(c.cards)).filter(k => k.due).length;
function resetBtn(label, list, target, what) {
  const cards = what.cards ? seenCards(list) : 0, scores = what.quiz ? list.reduce((n, c) => n + arr(c.quizScores).length, 0) : 0;
  if (isGuest() || !cards && !scores) return null;
  const lost = [cards ? 'la progression de ' + plural(cards, 'fiche', 'fiches') : '', scores ? plural(scores, 'score de quiz', 'scores de quiz') : ''].filter(Boolean).join(' et ');
  return h('button', { class: 'btn ghost', onclick: async () => {
    if (!confirm(label + ' ?\n\nCela efface ' + lost + ', c’est définitif. Les questions restent les mêmes.')) return;
    try { await api('/api/progress/reset', { method: 'POST', body: { ...target, ...what } }); } catch (e) { return flash(e.message); }
    for (const c of list) { if (what.cards) { arr(c.cards).forEach(k => { k.box = 0; k.due = 0; delete k.miss; }); rv = null; } if (what.quiz) { c.quizScores = []; quiz = null; } }
    flash('✓ Remis à zéro. Tu peux tout repasser.'); render();
  } }, icon('undo', 17), label);
}
let allCards = '';                         // cours dont toutes les fiches sont affichées
function tabFiches(c) {
  const due = dueList(c.id).length, list = arr(c.cards), shown = allCards === c.id ? list : list.slice(0, 6);
  return h('div', {}, h('div', { class: 'card' }, h('h2', {}, 'Fiches'), h('div', { class: 'row', style: 'margin-bottom:16px' }, h('button', { class: 'btn pri', disabled: !list.length, onclick: () => { startReview(c.id, true); go('#/review'); } }, icon('cards'), 'Réviser ces fiches (' + list.length + ')'), h('button', { class: 'btn', onclick: () => printCards(c) }, icon('down'), 'Fiches en PDF'), h('button', { class: 'btn', onclick: () => download(c.title + ' - fiches Anki.txt', ankiOf(c)) }, icon('down'), 'Fiches Anki (.txt)'), resetBtn('Remettre les fiches à zéro', [c], { course: c.id }, { cards: true }), h('span', { class: 'mute small' }, due + ' à revoir aujourd’hui · touche une fiche pour la retourner')),
      h('div', { class: 'fcs' }, shown.map(f => { const el = h('button', { class: 'fc', onclick: () => el.classList.toggle('flip') }, h('div', {}, h('div', { class: 'f', dir: 'auto' }, f.q), h('div', { class: 'b', dir: 'auto' }, f.a))); return el; })),
      shown.length < list.length ? h('button', { class: 'btn', style: 'margin-top:14px', onclick: () => { allCards = c.id; renderMain(); } }, 'Voir les ' + list.length + ' fiches') : null));
}
function tabQuiz(c) {
  const qs = c.analysis.quiz;
  if (!qs.length) return h('div', { class: 'card empty' }, 'Pas de quiz pour ce cours.');
  if (!quiz || quiz.id !== c.id) quiz = { id: c.id, i: 0, score: 0, picked: null };
  const wipe = resetBtn('Remettre le quiz à zéro', [c], { course: c.id }, { quiz: true });
  if (quiz.i >= qs.length) return h('div', { class: 'card empty' }, h('h2', {}, 'Score : ' + quiz.score + ' / ' + qs.length), scoreList(c.quizScores), h('div', { class: 'row', style: 'justify-content:center' }, h('button', { class: 'btn pri', onclick: () => { quiz = null; renderMain(); } }, 'Recommencer'), wipe));
  const q = qs[quiz.i], ans = Math.min(q.answer, q.choices.length - 1);
  return h('div', { class: 'card' }, h('div', { class: 'eyebrow' }, 'Question ' + (quiz.i + 1) + ' sur ' + qs.length),
    h('h2', { dir: 'auto', style: 'font-size:22px;margin:8px 0 14px' }, q.q),
    q.choices.map((ch, i) => h('button', { class: 'choice' + (quiz.picked != null ? (i === ans ? ' ok' : i === quiz.picked ? ' no' : '') : ''), dir: 'auto', disabled: quiz.picked != null, onclick: () => { quiz.picked = i; if (i === ans) quiz.score++; renderMain(); } }, ch)),
    quiz.picked != null ? h('div', { style: 'margin-top:12px' }, q.explain ? h('p', { dir: 'auto', class: 'soft', style: 'color:var(--soft)' }, q.explain) : null, h('button', { class: 'btn pri', onclick: async () => {
      quiz.i++; quiz.picked = null;
      if (quiz.i >= qs.length) try { c.quizScores = await api('/api/courses/' + c.id + '/quiz', { method: 'POST', body: { score: quiz.score } }); } catch (e) { flash('Score non enregistré : ' + e.message); }
      renderMain();
    } }, quiz.i + 1 >= qs.length ? 'Voir le score' : 'Question suivante')) : quiz.i || !wipe ? null : h('div', { class: 'row', style: 'margin-top:12px' }, wipe));
}

/* ---------- mindmap ---------- */
function mindmap(c) {
  const root = JSON.parse(JSON.stringify(c.analysis.mindmap)); if (!root.t || root.t === '…') root.t = c.title;
  const rowH = 36, cw = t => Math.min(t.length, 46) * 7.4 + 30;
  let y = 0; const cols = [];
  (function walk(n, d) { n.d = d; cols[d] = Math.max(cols[d] || 0, cw(n.t)); if (!n.c.length) { n.y = y; y += rowH; } else { n.c.forEach(k => walk(k, d + 1)); n.y = (n.c[0].y + n.c[n.c.length - 1].y) / 2; } })(root, 0);
  const gap = 64, xs = []; let x = 14; cols.forEach((w, i) => { xs[i] = x; x += w + gap; });
  const W = x - gap + 16, H = Math.max(y, rowH) + 16;
  let zoom = 1;
  const svg = S('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Mindmap' });
  const edges = S('g', { fill: 'none' }), nodes = S('g'); svg.append(edges, nodes);
  (function draw(n, color) {
    const w = cw(n.t), nx = xs[n.d], cy = n.y + 16;
    n.c.forEach((k, i) => {
      const kc = n.d === 0 ? GPAL[i % GPAL.length] : color, kx = xs[k.d], ky = k.y + 16, x1 = nx + w;
      edges.append(S('path', { d: `M${x1} ${cy} C${x1 + gap / 2} ${cy} ${kx - gap / 2} ${ky} ${kx} ${ky}`, stroke: kc, 'stroke-width': n.d === 0 ? 2.6 : 1.8, 'stroke-opacity': .7 }));
      draw(k, kc);
    });
    const root0 = n.d === 0;
    nodes.append(S('g', {}, S('title', {}, n.t),
      S('rect', { x: nx, y: n.y + 2, width: w, height: 28, rx: 14, fill: root0 ? 'url(#g0)' : color, 'fill-opacity': root0 ? 1 : .16, stroke: root0 ? 'none' : color, 'stroke-width': 1.3 }),
      S('text', { x: nx + 15, y: n.y + 21, style: root0 ? 'fill:#fff;font-weight:700' : '' }, clip(n.t, 46))));
  })(root, '#7164ef');
  svg.prepend(S('defs', {}, S('linearGradient', { id: 'g0', x1: 0, x2: 1 }, S('stop', { offset: 0, 'stop-color': '#8064f8' }), S('stop', { offset: 1, 'stop-color': '#b15de2' }))));
  const setZ = z => { zoom = Math.min(2.2, Math.max(.4, z)); svg.setAttribute('width', W * zoom); svg.setAttribute('height', H * zoom); };
  setZ(Math.min(1.6, Math.max(1, 980 / W))); // la carte remplit la largeur disponible
  return h('div', {}, h('div', { class: 'row', style: 'margin-bottom:12px' }, h('button', { class: 'btn sm', onclick: () => setZ(zoom * 1.2) }, 'Zoom +'), h('button', { class: 'btn sm', onclick: () => setZ(zoom / 1.2) }, 'Zoom −'), h('button', { class: 'btn sm', onclick: () => setZ(1) }, 'Taille réelle'), h('span', { class: 'mute small' }, 'Survole un nœud pour lire son texte complet.')), h('div', { class: 'mapbox' }, svg));
}

/* ============================== révision ============================== */
function startReview(scope, force) {
  let q = scope ? pickCards(dueList(scope), { now: Date.now() }) : todayList();
  if (!q.length && force && scope) { const c = courses.get(scope); q = arr(c.cards).map((card, i) => ({ c, card, i })); }
  rv = { queue: q, shown: false, done: 0, total: q.length };
}
function viewReview() {
  if (!rv) startReview(null);
  const doseSel = h('label', { class: 'row small mute' }, 'Fiches par jour ', h('select', { class: 'sel', onchange: e => { try { localStorage.setItem('cs-dose', e.target.value); } catch {} startReview(null); render(); } }, DOSES.map(n => h('option', { value: n, selected: n === dose() }, n))));
  if (!rv.queue.length && dueList().length) return h('div', { class: 'card empty' }, h('h2', {}, 'Dose du jour terminée'), h('p', {}, dueList().length + ' fiches peuvent attendre demain. Les fiches ratées reviendront en premier.'),
    h('div', { class: 'row', style: 'justify-content:center' }, h('button', { class: 'btn', onclick: () => { extra = doneToday() - dose() + 10; startReview(null); render(); } }, 'Encore 10 fiches'), doseSel));
  if (!rv.queue.length) return h('div', { class: 'card empty' }, h('h2', {}, rv.total ? 'Bravo, c’est fini !' : 'Rien à réviser pour l’instant'), h('p', {}, rv.total ? rv.total + ' fiches passées en revue. Les fiches ratées reviennent demain, les réussies plus tard.' : 'Les fiches arrivent dès qu’un cours est analysé, puis reviennent selon tes réponses.'));
  const it = rv.queue[0];
  const answer = async ok => {
    const r = rv.queue[0]; rv.shown = false;
    if (ok) { rv.queue.shift(); rv.done++; } else rv.queue.push(rv.queue.shift());
    try { const res = await api('/api/courses/' + r.c.id + '/cards/' + r.i + '/review', { method: 'POST', body: { ok } }); r.c.cards[r.i] = res.card; meta.activity[ymd(new Date())] = doneToday() + 1; } catch (e) { flash(e.message); }
    renderSide(); renderMain();
  };
  window.__rvKey = e => { if (route.name !== 'review' || !rv?.queue.length) return; if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); rv.shown = true; renderMain(); } else if (rv.shown && e.key === '1') answer(false); else if (rv.shown && e.key === '2') answer(true); };
  return h('div', {}, h('div', { class: 'head' }, h('div', { class: 'grow' }, h('div', { class: 'eyebrow' }, 'Révision espacée'), h('h1', { class: 'page' }, rv.done + ' / ' + rv.total)), doseSel), h('div', { class: 'bar', style: 'margin:0 0 18px' }, h('i', { style: 'width:' + Math.round(rv.done / rv.total * 100) + '%' })),
    h('div', { class: 'card bigcard' + (rv.shown ? ' ans' : ''), dir: 'auto', onclick: () => { rv.shown = true; renderMain(); } },
      h('span', { class: 'flabel' }, (rv.shown ? 'Réponse' : 'Question') + ' · ' + (it.c.subject || it.c.title)), h('span', { class: 'ftext' }, rv.shown ? it.card.a : it.card.q)),
    rv.shown ? h('div', { class: 'row', style: 'justify-content:center' }, h('button', { class: 'btn', onclick: () => answer(false) }, 'À revoir ', h('kbd', {}, '1')), h('button', { class: 'btn pri', onclick: () => answer(true) }, 'Je savais ', h('kbd', {}, '2')))
      : h('div', { class: 'mute small', style: 'text-align:center' }, 'Touche la carte ou appuie sur ', h('kbd', {}, 'Espace'), ' pour voir la réponse · ', it.c.title));
}
addEventListener('keydown', e => { if (window.__rvKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) window.__rvKey(e); });

/* ============================== graphe de connaissances (canvas) ============================== */
let G = null;
function buildGraph() {
  const nodes = new Map(), edgeSet = new Map();
  const node = name => { const k = norm(name); if (!k) return null; let n = nodes.get(k); if (!n) { n = { k, name, def: '', courses: new Set(), subject: '', type: 'c', x: 0, y: 0, vx: 0, vy: 0, deg: 0 }; nodes.set(k, n); } return n; };
  const link = (a, b, rel) => { if (!a || !b || a === b) return; const key = a.k < b.k ? a.k + '|' + b.k : b.k + '|' + a.k; if (!edgeSet.has(key)) { edgeSet.set(key, { a, b, rel }); a.deg++; b.deg++; } };
  const struct = (k, name, type, subject, ref, cid) => { let n = nodes.get(k); if (!n) { n = { k, name, def: '', courses: new Set(), subject, type, ref, x: 0, y: 0, vx: 0, vy: 0, deg: 0 }; nodes.set(k, n); } n.courses.add(cid); return n; };
  courses.forEach(c => {
    if (!c.analysis || !inScope(c)) return;
    const cn = showCourseNodes ? { k: 'course:' + c.id, name: c.title, def: '', courses: new Set([c.id]), subject: c.subject, type: 'course', ref: c.id, x: 0, y: 0, vx: 0, vy: 0, deg: 0 } : null;
    if (cn) {
      nodes.set(cn.k, cn);
      const mo = c.moduleId && moduleOf(c.moduleId), sj = subjectOf(c.subjectId) || (mo && subjectOf(mo.subjectId));
      const sn = sj ? struct('subject:' + sj.id, sj.name, 'subject', sj.name, sj.id, c.id) : null;
      const mn = mo ? struct('module:' + mo.id, mo.name, 'module', sj ? sj.name : '', mo.id, c.id) : null;
      if (mn) { link(mn, cn, ''); if (sn) link(sn, mn, ''); } else if (sn) link(sn, cn, '');
    }
    c.analysis.concepts.forEach(k => {
      const n = node(k.name); if (!n) return;
      if (k.def && k.def.length > n.def.length) n.def = k.def; n.courses.add(c.id); if (!n.subject) n.subject = c.subject;
      if (cn) link(cn, n, '');
      k.links.forEach(l => { const m = node(l.to); if (m) { if (!m.courses.size) m.courses.add(c.id); if (!m.subject) m.subject = c.subject; link(n, m, l.rel); } });
    });
  });
  let list = [...nodes.values()]; if (list.length > 400) { list.sort((a, b) => b.deg - a.deg); list = list.slice(0, 400); }
  const keep = new Set(list), edges = [...edgeSet.values()].filter(e => keep.has(e.a) && keep.has(e.b));
  list.forEach((n, i) => { const ang = i * 2.399963, r = 14 * Math.sqrt(i + 1); n.x = Math.cos(ang) * r; n.y = Math.sin(ang) * r; });
  return { nodes: list, edges };
}
function viewGraph() {
  const any = [...courses.values()].some(c => c.analysis && inScope(c)), sc = route.scope;
  const name = !sc ? 'Tout confondu' : sc.kind === 'subject' ? (subjectOf(sc.id) || {}).name : sc.kind === 'module' ? (moduleOf(sc.id) || {}).name : (courses.get(sc.id) || {}).title;
  return h('div', {}, h('div', { class: 'head' }, h('div', { class: 'grow' }, h('div', { class: 'eyebrow' }, 'Carte de ce que tu sais' + (sc ? ' · ' + (sc.kind === 'subject' ? 'matière' : sc.kind === 'module' ? 'module' : 'cours') : '')), h('h1', { class: 'page', dir: 'auto' }, sc && name ? 'Graphe · ' + name : 'Graphe de connaissances')),
    h('label', { class: 'small mute row' }, h('input', { type: 'checkbox', checked: showCourseNodes, onchange: e => { showCourseNodes = e.target.checked; gsel = null; renderMain(); } }), 'Afficher matières, modules et cours')),
    h('div', { class: 'row gmode', role: 'group', 'aria-label': 'Couleurs du graphe' }, h('span', { class: 'mute small' }, 'Couleurs :'), [['family', 'Familles'], ['progress', 'Ma progression']].map(([k, label]) => h('button', { class: 'chipbtn' + (gmode === k ? ' on' : ''), 'aria-pressed': String(gmode === k), onclick: () => { gmode = k; try { localStorage.setItem('cs-graph', k); } catch {} renderMain(); } }, label))),
    graphScopeBar(),
    any ? h('div', {}, h('div', { class: 'gwrap', id: 'gwrap' }), h('div', { class: 'card', id: 'gdetail', style: 'margin-top:16px' }, h('span', { class: 'mute' }, (gmode === 'progress' ? 'La couleur vient de tes fiches et de ton dernier examen. ' : 'Chaque couleur est une famille de notions très reliées entre elles. ') + 'Touche une notion pour voir sa définition et les cours où elle apparaît. Glisse le fond pour te déplacer, la molette pour zoomer, tire un nœud pour le déplacer.')))
      : h('div', { class: 'card empty' }, h('h2', {}, sc ? 'Rien à afficher ici' : 'Le graphe se remplit au fil des cours'), h('p', {}, sc ? 'Aucun cours analysé dans ce périmètre pour l’instant.' : 'Chaque cours analysé ajoute ses notions. Celles qui reviennent d’un cours à l’autre se rejoignent automatiquement.')));
}
const FAMILY = ['#7164ef', '#f0457f', '#12a594', '#e8930c', '#2a93dd', '#e5603c', '#6a9e1f', '#a855d8'];   // couleurs des familles, lisibles sur fond clair et sombre
// état d'une notion : libellé, couleur, explication
const STATES = {
  solid: ['Acquise', '#1f9d63', 'Tu réussis toutes ses fiches depuis plusieurs révisions.'], going: ['En cours', '#2a93dd', 'Tu as commencé à la réviser.'],
  weak: ['Fragile', '#e5603c', 'Tu as raté une fiche ou une question d’examen qui en parle.'], new: ['Jamais révisée', '#8c93ad', 'Aucune de ses fiches n’a encore été révisée.'] };
function stateOf(n) {
  const list = [...n.courses].map(id => courses.get(id)).filter(Boolean), mods = [...new Set(list.map(c => c.moduleId).filter(Boolean))].map(moduleOf).filter(Boolean);
  return conceptState(n.name, list.flatMap(c => arr(c.cards)), mods.flatMap(mo => arr(mo.scores).slice(-1)).flatMap(s => s.wrong.map(w => w.q)));
}
function initGraph() {
  const box = $('#gwrap'); if (!box) return;
  G = buildGraph(); const { nodes, edges } = G, N = nodes.length; if (!N) return;
  const cv = h('canvas'); box.append(cv);
  const view = { k: 1, x: 0, y: 0 }; let alpha = 1, hover = null, drag = null, pan = null, moved = 0, need = true, W = 0, Hh = 0, dpr = 1;
  const isC = n => n.type === 'c', inner = edges.filter(e => isC(e.a) && isC(e.b));   // liens entre notions
  const rad = n => n.type === 'subject' ? 12 : n.type === 'module' ? 10 : n.type === 'course' ? 8 : 5 + Math.min(9, Math.sqrt(n.deg) * 1.8);
  // une couleur par famille de notions très reliées ; la famille porte le nom de sa notion la plus reliée
  const byKey = new Map(nodes.map(n => [n.k, n]));
  const fams = families(nodes.filter(isC).map(n => n.k), inner.map(e => [e.a.k, e.b.k]), FAMILY.length).map((keys, i) => {
    const list = keys.map(k => byKey.get(k)).sort((a, b) => b.deg - a.deg); list.forEach(n => { n.fam = i; });
    return { name: list[0].name, col: FAMILY[i], list };
  });
  const progress = gmode === 'progress'; let only = null;   // « only » : état mis en avant depuis la légende
  nodes.forEach(n => { if (isC(n)) n.st = stateOf(n); n.col = !isC(n) ? '#8c93ad' : progress ? STATES[n.st.state][1] : n.fam != null ? fams[n.fam].col : '#8c93ad'; });
  const sim = () => {
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const a = nodes[i], b = nodes[j]; let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy; if (d2 > 250000) continue; if (d2 < 1) { dx = Math.random() - .5; dy = Math.random() - .5; d2 = 1; }
      const d = Math.sqrt(d2), f = 6500 / d2 * alpha; a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f;
    }
    edges.forEach(e => { const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, d = Math.sqrt(dx * dx + dy * dy) || .01, own = isC(e.a) && isC(e.b), len = !own ? 150 : e.a.fam === e.b.fam ? 85 : 170, f = (d - len) * (own ? .03 : .008) * alpha; e.a.vx += dx / d * f; e.a.vy += dy / d * f; e.b.vx -= dx / d * f; e.b.vy -= dy / d * f; });
    fams.forEach(f => { // chaque famille reste groupée
      const x = f.list.reduce((t, n) => t + n.x, 0) / f.list.length, y = f.list.reduce((t, n) => t + n.y, 0) / f.list.length;
      f.list.forEach(n => { n.vx += (x - n.x) * .02 * alpha; n.vy += (y - n.y) * .02 * alpha; });
    });
    nodes.forEach(n => { n.vx -= n.x * .006 * alpha * Math.min(1, Hh / W); n.vy -= n.y * .006 * alpha * Math.min(1, W / Hh); if (n === drag) { n.vx = n.vy = 0; return; } n.vx *= .8; n.vy *= .8; n.x += n.vx; n.y += n.vy; });
    alpha *= .985;
  };
  W = box.clientWidth; Hh = box.clientHeight;
  for (let i = 0; i < 260; i++) sim(); alpha = .02;
  const fit = () => {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; nodes.forEach(n => { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); });
    view.k = Math.min(2, Math.min(W / (x1 - x0 + 160), Hh / (y1 - y0 + 160))); view.x = W / 2 - (x0 + x1) / 2 * view.k; view.y = Hh / 2 - (y0 + y1) / 2 * view.k; need = true;
  };
  const resize = () => { dpr = devicePixelRatio || 1; W = box.clientWidth; Hh = box.clientHeight; cv.width = W * dpr; cv.height = Hh * dpr; need = true; };
  resize(); fit(); new ResizeObserver(() => { const w = W; resize(); if (Math.abs(W - w) > 80) fit(); }).observe(box);
  const setSel = n => { gsel = n; only = null; detail(); need = true; };
  const toWorld = (px, py) => [(px - view.x) / view.k, (py - view.y) / view.k];
  const pick = (px, py) => { const [wx, wy] = toWorld(px, py); let best = null, bd = 1e9; nodes.forEach(n => { const d = Math.hypot(n.x - wx, n.y - wy); if (d < rad(n) + 6 / view.k && d < bd) { bd = d; best = n; } }); return best; };
  const draw = () => {
    const ctx = cv.getContext('2d'), sk = Math.sqrt(view.k), css = getComputedStyle(box), INK = css.getPropertyValue('--g-ink').trim(), PAPER = css.getPropertyValue('--g-paper').trim();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, Hh);
    ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, dpr * view.y);
    const focus = gsel || hover, fnb = new Set(); if (focus) edges.forEach(e => { if (e.a === focus) fnb.add(e.b); if (e.b === focus) fnb.add(e.a); });
    ctx.lineCap = 'round';
    edges.forEach(e => { // liens fins ; ceux de la notion choisie ressortent
      const hot = focus && (e.a === focus || e.b === focus), own = isC(e.a) && isC(e.b), kin = own && e.a.fam != null && e.a.fam === e.b.fam;
      ctx.beginPath(); ctx.moveTo(e.a.x, e.a.y); ctx.lineTo(e.b.x, e.b.y);
      ctx.strokeStyle = hot && isC(focus) ? focus.col : kin && !progress ? e.a.col : '#8c93ad';
      ctx.globalAlpha = only ? .06 : focus ? (hot ? .85 : .05) : kin ? .42 : own ? .2 : .1; ctx.lineWidth = (hot ? 2 : 1) / sk; ctx.stroke();
    });
    const labels = [];
    nodes.forEach(n => {
      const r = rad(n), dim = only ? n.st?.state !== only : focus && n !== focus && !fnb.has(n);
      ctx.globalAlpha = dim ? .16 : 1; ctx.fillStyle = n.col; ctx.strokeStyle = PAPER; ctx.lineWidth = 2 / sk; ctx.beginPath();
      if (n.type === 'course') { ctx.moveTo(n.x, n.y - r); ctx.lineTo(n.x + r, n.y); ctx.lineTo(n.x, n.y + r); ctx.lineTo(n.x - r, n.y); ctx.closePath(); }
      else if (n.type === 'module') { if (ctx.roundRect) ctx.roundRect(n.x - r, n.y - r, 2 * r, 2 * r, 4); else ctx.rect(n.x - r, n.y - r, 2 * r, 2 * r); }
      else if (n.type === 'subject') { for (let k = 0; k < 6; k++) { const an = Math.PI / 3 * k - Math.PI / 6; ctx[k ? 'lineTo' : 'moveTo'](n.x + Math.cos(an) * r, n.y + Math.sin(an) * r); } ctx.closePath(); }
      else ctx.arc(n.x, n.y, r, 0, 6.283);
      ctx.fill(); ctx.stroke();
      if (n === gsel || (isC(n) && n.courses.size > 1)) { ctx.strokeStyle = n === gsel ? INK : n.col; ctx.lineWidth = (n === gsel ? 2.4 : 1.3) / sk; ctx.beginPath(); ctx.arc(n.x, n.y, r + 3.5, 0, 6.283); ctx.stroke(); }
      if (!dim) labels.push({ n, r, t: clip(n.name, 30), p: (n === focus ? 4 : fnb.has(n) || n.type === 'subject' || n.type === 'module' ? 3 : n.type === 'course' ? 2 : fams[n.fam]?.list[0] === n ? 2.5 : 1) + n.deg / 100 });
    });
    // étiquettes de taille constante, au-dessous ou au-dessus ; les prioritaires d'abord, jamais l'une sur l'autre ni sur une notion
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = PAPER; ctx.fillStyle = INK;
    const boxes = nodes.map(n => { const r = rad(n) * view.k; return { n, x: n.x * view.k + view.x - r, y: n.y * view.k + view.y - r, w: 2 * r, h: 2 * r }; });
    labels.sort((a, b) => b.p - a.p).forEach(L => {
      ctx.font = (isC(L.n) ? '500 ' : '700 ') + '12.5px ' + css.fontFamily;
      const w = ctx.measureText(L.t).width + 6, cx = L.n.x * view.k + view.x, cy = L.n.y * view.k + view.y, r = L.r * view.k;
      const free = y => !boxes.some(b => b.n !== L.n && cx - w / 2 < b.x + b.w && cx + w / 2 > b.x && y < b.y + b.h && y + 16 > b.y);
      const y = [cy + r + 5, cy - r - 21].find(free) ?? (L.n === focus ? cy + r + 5 : null); if (y == null) return;
      boxes.push({ n: null, x: cx - w / 2, y, w, h: 16 }); ctx.strokeText(L.t, cx, y + 12); ctx.fillText(L.t, cx, y + 12);
    });
  };
  let theme = '';
  (function loop() {
    if (!cv.isConnected) return;
    const th = document.documentElement.dataset.theme || ''; if (th !== theme) { theme = th; need = true; }
    if (alpha > .012 || drag) { sim(); need = true; } if (need) { need = false; draw(); } requestAnimationFrame(loop);
  })();
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => { const [px, py] = pos(e), n = pick(px, py); moved = 0; cv.setPointerCapture(e.pointerId); if (n) { drag = n; alpha = Math.max(alpha, .3); } else pan = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; cv.style.cursor = 'grabbing'; });
  cv.addEventListener('pointermove', e => {
    const [px, py] = pos(e);
    if (drag) { const [wx, wy] = toWorld(px, py); drag.x = wx; drag.y = wy; moved++; alpha = Math.max(alpha, .15); }
    else if (pan) { view.x = pan.vx + e.clientX - pan.x; view.y = pan.vy + e.clientY - pan.y; moved++; need = true; }
    else { const n = pick(px, py); if (n !== hover) { hover = n; cv.style.cursor = n ? 'pointer' : 'grab'; need = true; } }
  });
  const up = e => { if (moved < 4) { const [px, py] = pos(e), n = pick(px, py); setSel(n && n === gsel ? null : n); } drag = null; pan = null; cv.style.cursor = hover ? 'pointer' : 'grab'; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { drag = null; pan = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); const [px, py] = pos(e), f = e.deltaY > 0 ? .88 : 1.14, k = Math.min(5, Math.max(.2, view.k * f)); view.x = px - (px - view.x) * (k / view.k); view.y = py - (py - view.y) * (k / view.k); view.k = k; need = true; }, { passive: false });
  const zb = (txt, f) => h('button', { class: 'btn sm', 'aria-label': txt, onclick: () => { const k = Math.min(5, Math.max(.2, view.k * f)); view.x = W / 2 - (W / 2 - view.x) * (k / view.k); view.y = Hh / 2 - (Hh / 2 - view.y) * (k / view.k); view.k = k; need = true; } }, txt);
  box.append(h('div', { class: 'gctl' }, zb('+', 1.3), zb('−', 1 / 1.3), h('button', { class: 'btn sm', onclick: fit }, 'Recentrer')));
  box.append(h('div', { class: 'glegend' }, progress ? Object.entries(STATES).map(([k, [label, col]]) => { const n = nodes.filter(x => x.st?.state === k).length; return h('button', { disabled: !n, onclick: () => { const next = only === k ? null : k; setSel(null); only = next; } }, h('i', { style: 'background:' + col }), label + ' · ' + n); }) : fams.map(f => h('button', { onclick: () => setSel(f.list[0]), title: f.list.length + ' notions' }, h('i', { style: 'background:' + f.col }), clip(f.name, 22))),
    showCourseNodes ? h('span', {}, '⬢ matière  ■ module  ◆ cours') : null, h('span', {}, '◎ présente dans plusieurs cours')));
  function detail() {
    const d = $('#gdetail'); if (!d) return; const n = gsel;
    if (!n) { d.replaceChildren(h('span', { class: 'mute' }, 'Touche une notion pour voir sa définition et les cours où elle apparaît.')); return; }
    const nbs = []; edges.forEach(e => { if (e.a === n) nbs.push([e.b, e.rel]); else if (e.b === n) nbs.push([e.a, e.rel]); });
    const st = n.st && STATES[n.st.state], label = { course: 'Cours', module: 'Module', subject: 'Matière', c: 'Notion' }[n.type];
    const openBtn = n.type === 'course' ? h('button', { class: 'btn sm', onclick: () => go('#/c/' + n.ref + '/resume') }, 'Ouvrir ce cours')
      : n.type === 'module' ? h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: () => go('#/m/' + n.ref) }, 'Ouvrir le module'), h('button', { class: 'btn sm ghost', onclick: () => go('#/graph/module/' + n.ref) }, 'Graphe de ce module'))
      : n.type === 'subject' ? h('div', { class: 'row' }, h('span', { class: 'mute small' }, n.courses.size + (n.courses.size > 1 ? ' cours analysés' : ' cours analysé')), h('button', { class: 'btn sm ghost', onclick: () => go('#/graph/subject/' + n.ref) }, 'Graphe de cette matière'))
      : h('p', { dir: 'auto', style: 'margin:0 0 10px;color:var(--soft)' }, n.def || 'Pas de définition.');
    d.replaceChildren(h('div', { class: 'eyebrow' }, label), h('h2', { dir: 'auto', style: 'margin:4px 0 8px' }, n.name), openBtn,
      st ? h('p', { class: 'small', style: 'margin:0 0 10px' }, h('span', { class: 'gdot', style: 'background:' + st[1] }), h('b', {}, st[0]), ' : ' + (n.st.state === 'new' && !n.st.cards ? 'aucune fiche ne porte sur cette notion.' : st[2])) : null,
      n.type !== 'c' ? null : h('div', {}, h('span', { class: 'mute small' }, 'Vu dans : '), [...n.courses].map(id => courses.get(id)).filter(Boolean).map(c => h('button', { class: 'tag', style: 'cursor:pointer', onclick: () => go('#/c/' + c.id + '/resume') }, c.title))),
      nbs.length ? h('div', { style: 'margin-top:8px' }, h('span', { class: 'mute small' }, 'Liens : '), nbs.map(([m, rel]) => h('button', { class: 'tag', dir: 'auto', style: 'cursor:pointer', onclick: () => setSel(m) }, (rel ? rel + ' → ' : '') + m.name))) : null);
  }
  if (gsel) { const again = nodes.find(n => n.k === gsel.k); setSel(again || null); }
}

/* ============================== démarrage ============================== */
async function init() {
  try { const [, , me] = await Promise.all([refreshList(), loadMeta(), api('/api/me')]); Object.assign(account, me); } catch { return; }
  started = true; render(); await onRoute(); startPolling();
  if (!isStudent()) { pcDaily().catch(console.error); setInterval(() => pcDaily().catch(console.error), 3600e3); }
  fetch('/downloads/cours-studio.apk', { method: 'HEAD' }).then(r => { if (r.ok) { hasApk = true; if (route.name === 'account') renderMain(); } }).catch(() => {});
}
addEventListener('hashchange', () => auth.isOpen() ? auth.onHash() : onRoute());
addEventListener('beforeunload', e => { if (rec.active || imp) { e.preventDefault(); e.returnValue = ''; } });
// le navigateur retire le maintien de l'écran quand la page passe en arrière-plan
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && rec.active && rec.wake?.released !== false) keepAwake(); });
// Sans carte graphique exploitable, Whisper « small » tourne à peu près en temps réel (1 h de cours = 1 h d'attente) :
// on démarre alors sur « base », environ 3 à 4 fois plus rapide, tant que tu n'as pas choisi un autre modèle.
// Sur téléphone aussi : « small » prend trop de mémoire à côté de l'enregistrement.
const gpuReady = detectGpu().then(g => { if ((!g.gpu || onPhone) && !localStorage.getItem('cs-model')) modelKey = 'base'; });
(async () => { try { await gpuReady; await api('/api/me'); await init(); } catch { /* la page de connexion est déjà ouverte */ } })();
