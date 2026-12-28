/* Livrets et fiches en PDF. Les pages A4 sont composées ici, bloc par bloc, puis imprimées telles quelles : les marges, les bandeaux et les numéros de page
   ne dépendent donc pas des réglages de la fenêtre d'impression, et aucun bloc n'est coupé au hasard (styles : print.css, contenu : booklet.js).
   Le navigateur propose « Enregistrer au format PDF » dans cette fenêtre. */
import { NAME, ICON } from './brand.js';
import { ARABIC } from './themes.js';

const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k != null)); return e; };
const image = (src, cls) => { const e = el('img', cls); e.src = src; e.alt = ''; return e; };
const svg = (tag, attrs, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.append(...kids); return e; };
/** Motif d'étoiles à huit branches, en filigrane. */
function stars(w, h) {
  const out = svg('svg', { class: 'p-stars', viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: 'xMidYMid slice' }), box = { x: -38, y: -38, width: 76, height: 76 };
  for (let y = 0; y * 160 < h + 80; y++) for (let x = 0; x * 160 < w + 80; x++) out.append(svg('g', { transform: `translate(${x * 160 + y % 2 * 80} ${y * 160})` }, svg('rect', box), svg('rect', { ...box, transform: 'rotate(45)' }), svg('circle', { r: 22 })));
  return out;
}
/* Typographie : pas de « ? » ni de guillemet seul en bout de ligne, et l'arabe dans sa police, isolé dans son sens de lecture. */
function polish(root) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
  for (const n of nodes) {
    n.data = n.data.replace(/ (?=[?!:;»])/g, '\u00a0').replace(/« /g, '«\u00a0');
    if (n.parentNode.closest('.ar') || !n.data.match(ARABIC)) continue;
    const parts = []; let last = 0;
    for (const m of n.data.matchAll(ARABIC)) { const b = el('bdi', 'ar', m[0]); b.lang = 'ar'; b.dir = 'rtl'; parts.push(n.data.slice(last, m.index), b); last = m.index + m[0].length; }
    n.replaceWith(...parts, n.data.slice(last));
  }
  return root;
}

/* Coupe un paragraphe après sa n-ième lettre : [début, fin], mise en forme gardée. */
function cut(p, n) {
  const end = p.cloneNode(true), walk = document.createTreeWalker(end, NodeFilter.SHOW_TEXT), r = document.createRange();
  let node, left = n;
  while ((node = walk.nextNode()) && left > node.length) left -= node.length;
  r.setStart(end, 0); r.setEnd(node, left);
  const start = p.cloneNode(false); start.append(r.extractContents());
  return [start, end];
}
/* Remplit la place restante avec le début d'un paragraphe, en laissant au moins deux lignes de chaque côté. Rend la suite, ou null si rien ne tient. */
function splitText(p, body, fits) {
  const lines = e => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight));
  if (p.tagName !== 'P') return null;
  const stops = [...p.textContent.matchAll(/[^\S\u00a0]+/g)].map(m => m.index + m[0].length); let lo = 0, hi = stops.length - 1, best = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1, [a, b] = cut(p, stops[mid]); body.append(a);
    if (fits()) { if (lines(a) >= 2) best = [a, b]; lo = mid + 1; } else hi = mid - 1;
    a.remove();
  }
  while (best) {   // la suite a au moins deux lignes, sinon on lui rend des mots
    const [a, b] = best; body.append(b); const n = lines(b); b.remove();
    if (n >= 2) { body.append(a); return lines(a) >= 2 ? b : (a.remove(), null); }
    const at = stops.filter(s => s < a.textContent.length).pop(); best = at ? cut(p, at) : null;
  }
  return null;
}
/* Coupe une carte (.p-flow : un titre puis des blocs) : le début est posé dans main, la suite est rendue. null si rien ne tient. */
function splitCard(card, main, fits) {
  const part = card.cloneNode(false), title = card.querySelector('h3'); if (title) part.append(title.cloneNode(true));
  main.append(part); const base = part.childElementCount;
  for (const kid of [...card.children].filter(k => k !== title)) {
    part.append(kid); if (fits()) continue;
    kid.remove(); const rest = splitText(kid, part, fits); card.insertBefore(rest || kid, title ? title.nextSibling : card.firstChild); break;
  }
  if (part.childElementCount === base) { part.remove(); return null; }
  if (title && !title.querySelector('small')) title.append(el('small', '', 'suite'));
  return card;
}

/* ---------- carte mentale : le sujet au centre, les branches de chaque côté ---------- */
const load = b => Math.max(2, b.leaves.reduce((n, l) => n + 1 + l.kids.length * .5, 0));
function drawMap(area, { word, name, branches }, size) {
  // les premières branches vont à droite, les suivantes à gauche, en partageant au mieux la hauteur
  let k = branches.length > 1 ? 1 : branches.length, gap = Infinity; const all = branches.reduce((n, b) => n + load(b), 0);
  for (let i = 1, sum = 0; i < branches.length; i++) { sum += load(branches[i - 1]); if (Math.abs(all - 2 * sum) < gap) { gap = Math.abs(all - 2 * sum); k = i; } }
  const links = [], side = (list, cls) => el('div', 'p-side ' + cls, ...list.map(b => {
    const head = el('div', 'p-branch', b.name), leaves = b.leaves.map(l => el('div', 'p-leaf', l.name, l.kids.length ? el('small', '', l.kids.join(' · ')) : null)), row = el('div', 'p-row', head, el('div', 'p-leaves', ...leaves));
    row.style.cssText = b.tone; links.push({ head, leaves, right: cls === 'right', tone: b.tone }); return row;
  }));
  const core = el('div', 'p-core' + (word ? '' : ' plain') + (name.length > 28 ? ' long' : ''), word ? el('bdi', 'ar', word) : null, el('b', '', name));
  area.replaceChildren(side(branches.slice(k), 'left'), core, side(branches.slice(0, k), 'right')); area.dataset.size = size; polish(area);
  if ([...area.querySelectorAll('.p-side')].some(s => s.scrollHeight > s.clientHeight + 1)) return false;
  const lines = svg('svg', { class: 'p-links', width: area.clientWidth, height: area.clientHeight }), mid = e => e.offsetTop + e.offsetHeight / 2, cx = core.offsetLeft + core.offsetWidth / 2, cy = mid(core);
  for (const { head, leaves, right, tone } of links) {
    const g = svg('g', { style: tone }), d = right ? 1 : -1, near = right ? head.offsetLeft : head.offsetLeft + head.offsetWidth, far = right ? head.offsetLeft + head.offsetWidth : head.offsetLeft, y = mid(head), x0 = cx + d * 60;
    g.append(svg('path', { class: 'big', d: `M${x0} ${cy} C${cx + d * 125} ${cy} ${cx + d * 78} ${y} ${near + d * 2} ${y}` }));
    for (const l of leaves) { const lx = right ? l.offsetLeft : l.offsetLeft + l.offsetWidth, ly = mid(l), m = (far + lx) / 2; g.append(svg('path', { d: `M${far} ${y} C${m} ${y} ${m} ${ly} ${lx} ${ly}` })); }
    lines.append(g);
  }
  area.prepend(lines); return true;
}
/* Une carte trop dense passe en caractères plus petits, puis sur plusieurs pages. */
function mapPages(map, newArea) {
  const area = newArea();
  if (['l', 'm'].some(size => drawMap(area, map, size))) return;
  const { branches } = map, [only] = branches, half = Math.ceil(branches.length / 2);
  const cutLeaves = [0, 1].map(i => ({ ...only, leaves: only.leaves.slice(...(i ? [Math.ceil(only.leaves.length / 2)] : [0, Math.ceil(only.leaves.length / 2)])) }));
  if (branches.length === 1 && only.leaves.length < 2) return;
  area.closest('.p-page').remove();
  if (branches.length === 1) return mapPages({ ...map, branches: cutLeaves }, newArea);
  if (branches.length === 2 && branches[0].name === branches[1].name) { mapPages({ ...map, branches: [branches[0]] }, newArea); return mapPages({ ...map, branches: [branches[1]] }, newArea); }
  mapPages({ ...map, branches: branches.slice(0, half) }, newArea); mapPages({ ...map, branches: branches.slice(half) }, newArea);
}

/* ---------- pages ---------- */
const DOUBT = 'Préparé par une IA : à vérifier avec ton professeur en cas de doute';
async function compose(box, { title, kind, word, lines, stats, sections, dirOf, onstep }) {
  const named = (tag, cls, text) => { const e = el(tag, cls, text); e.dir = dirOf(text); return e; };
  const foot = (origin = DOUBT) => el('footer', 'p-foot', el('span', '', image(ICON), named('b', '', title)), el('i', '', origin), el('strong'));
  const arabic = (cls, text) => { const e = el('bdi', 'ar ' + cls, text); e.lang = 'ar'; e.dir = 'rtl'; return e; };
  const sizeOf = (n, steps) => steps.find(([max]) => n <= max)[1];

  const front = el('div', 'p-page p-cover', stars(794, 1123), el('div', 'p-brand', image(ICON), el('b', '', NAME)),
    el('div', 'p-mid', el('small', '', kind), word ? arabic(sizeOf(word.length, [[9, 'w1'], [16, 'w2'], [Infinity, 'w3']]), word) : image(ICON, 'p-emblem'),
      named('h1', sizeOf(title.length, [[32, ''], [64, 't2'], [Infinity, 't3']]), title), el('hr'), ...lines.map(x => named('p', '', x))),
    el('div', 'p-stats', ...stats.map(([n, l]) => el('span', '', el('b', '', String(n)), l))));
  polish(front.querySelector('h1')); box.append(front);

  /* Sommaire : un intertitre par groupe, puis une ligne par partie, cliquable dans le PDF. Les numéros de page sont écrits à la fin. */
  const contents = groups => groups.flatMap(g => {
    const rows = sections.flatMap((s, i) => s.toc?.group === g ? [Object.assign(el('a', 'p-toc', s.toc.num ? el('i', '', String(s.toc.num)) : null, el('span', '', named('b', '', s.toc.label), s.toc.text ? el('small', '', s.toc.text) : null), el('strong')), { href: '#p-' + i })] : []);
    return rows.length ? [el('h4', 'p-sub', g), ...rows] : [];
  });

  const place = (s, i) => {
    const band = more => { const b = more ? el('header', 'p-band p-slim', el('h2', '', s.title, el('small', '', 'suite'))) : el('header', 'p-band', stars(794, 300), word ? arabic('p-mark', word) : null, el('div', '', el('small', '', s.sub), named('h2', sizeOf(s.title.length, [[26, ''], [52, 'h-m'], [Infinity, 'h-s']]), s.title)), s.num === '' ? null : el('strong', '', String(s.num ?? i + 1))); b.style.setProperty('--band', s.tone); return b; };
    if (s.map) {
      let first = true;
      return mapPages(s.map, () => {
        const area = el('div', 'p-map'); box.append(el('div', 'p-page p-turn', el('div', 'p-land', band(!first && box.lastElementChild.querySelector('.p-map')), area, foot(), el('div', 'p-rainbow')))); first = false; return area;
      });
    }
    if (s.images) return s.images.forEach((src, k) => { const top = band(true); if (!k) top.querySelector('small').remove(); box.append(el('div', 'p-page', top, el('div', 'p-scan', image(src)), foot(s.origin), el('div', 'p-rainbow'))); });
    const flow = tight => {
      const pages = []; let main;
      const page = () => { main = el('div', 'p-main'); const p = el('div', 'p-page' + (tight ? ' p-tight' : ''), band(pages.length > 0), main, foot(s.origin), el('div', 'p-rainbow')); pages.push(p); box.append(p); };
      const fits = () => main.scrollHeight <= main.clientHeight, used = () => main.lastElementChild ? main.lastElementChild.getBoundingClientRect().bottom - main.getBoundingClientRect().top : 0;
      page(); const todo = (s.contents ? contents(s.contents) : s.blocks()).map(polish);
      while (todo.length) {
        const b = todo.shift(); main.append(b); if (fits()) continue;
        b.remove(); const rest = b.classList.contains('p-flow') ? splitCard(b, main, fits) : null, before = main.lastElementChild, heading = !rest && before?.classList.contains('p-sub') ? before : null;
        if (!rest && main.childElementCount === (heading ? 1 : 0)) { main.append(b); pages.at(-1).classList.add('p-tall'); if (todo.length) page(); continue; }   // bloc plus haut qu'une page : elle s'allonge
        todo.unshift(rest || b); if (heading) { heading.remove(); todo.unshift(heading); }   // un intertitre reste avec ce qui le suit
        page();
      }
      const room = main.clientHeight - used();
      if (s.notes && room > 230) { const l = el('div', 'p-lines'); l.style.height = Math.floor((room - 130) / 36) * 36 + 'px'; main.append(s.notes(l)); }
      return { pages, last: used() / main.clientHeight };
    };
    const loose = flow(false);
    if (!s.long && loose.pages.length > 1 && loose.last < .5) {   // dernière page peu remplie : une version plus serrée, gardée si elle gagne une page
      const tight = flow(true); (tight.pages.length < loose.pages.length ? loose : tight).pages.forEach(p => p.remove());
    }
  };
  for (const [i, s] of sections.entries()) {
    const before = box.childElementCount; place(s, i); if (s.toc) box.children[before].id = 'p-' + i;
    onstep?.(i + 1, sections.length); await new Promise(r => setTimeout(r));   // un livre complet prend plusieurs secondes : la page reste vivante
  }
  [...box.children].forEach((p, i) => { const n = p.querySelector('.p-foot strong'); if (n) n.textContent = i + 1; });
  for (const a of box.querySelectorAll('.p-toc')) a.lastElementChild.textContent = [...box.children].indexOf(box.querySelector(a.hash)) + 1;
}

/**
 * @param {object} doc
 * @param {string} doc.title                  titre de la couverture, et nom proposé pour le fichier
 * @param {string} doc.kind                   « Livret du cours n°1 », « Livret du module », « Fiches de révision »
 * @param {string} doc.word                   mot arabe de la couverture et des bandeaux, ou vide
 * @param {string[]} doc.lines                lignes sous le titre : professeur, puis matière et date
 * @param {[number, string][]} doc.stats      chiffres de la couverture
 * @param {{ title: string, sub: string, tone: string, blocks?: () => HTMLElement[], notes?: (lines: HTMLElement) => HTMLElement, map?: object }[]} doc.sections
 *   blocks : blocs jamais coupés, sauf les cartes « p-flow » ; recréés à chaque essai de mise en page. notes : carte à remplir dans la place restante.
 *   num : chiffre du bandeau, '' pour aucun (par défaut, le rang de la partie). origin : mention du pied de page. long : texte suivi, sans essai de version serrée.
 *   images : adresses d'images, une par page. toc : { group, label, text, num }, ligne du sommaire. contents : noms des groupes, dans l'ordre ; la partie est alors le sommaire.
 *   map : { word, name, branches: [{ name, tone, leaves: [{ name, kids: string[] }] }] }, dessinée sur une page en paysage
 * @param {(text: string) => string} doc.dirOf   sens de lecture d'un texte
 * @param {(done: number, total: number) => void} [doc.onstep]   avancement de la mise en page
 * @returns {Promise<void>} quand la fenêtre d'impression est fermée
 */
export async function printDoc(doc) {
  if (/; wv\)/.test(navigator.userAgent)) throw new Error('l’appli Android ne sait pas créer de PDF. Ouvre Rihla dans Chrome.');   // print() y reste sans effet, sans erreur
  document.getElementById('print')?.remove();
  const box = el('div'); box.id = 'print'; document.body.append(box);
  await Promise.all(['400 16px Inter', '700 16px Inter', '400 16px Amiri'].map(f => document.fonts.load(f, f.includes('Amiri') ? 'ق' : 'a'))).catch(() => {});
  try { await compose(box, doc); await Promise.all([...box.querySelectorAll('img')].map(x => x.decode().catch(() => {}))); } catch (e) { box.remove(); throw e; }
  const old = document.title; document.title = (doc.title + ' - ' + doc.kind).replace(/[\\/:*?"<>|]+/g, ' '); // nom proposé pour le fichier PDF
  const closed = new Promise(r => addEventListener('afterprint', () => { document.title = old; box.remove(); r(); }, { once: true }));
  print(); return closed;
}
