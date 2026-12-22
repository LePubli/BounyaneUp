/* Livrets et fiches en PDF. Les pages A4 sont composées ici, bloc par bloc, puis imprimées telles quelles : les marges, les en-têtes et les
   numéros de page ne dépendent donc pas des réglages de la fenêtre d'impression, et aucun bloc n'est coupé entre deux pages (styles : print.css).
   Le navigateur propose « Enregistrer au format PDF » dans cette fenêtre. */
import { NAME, WORDMARK, LOGO } from './brand.js';

const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k != null)); return e; };
const logo = () => { const e = el('span', 'p-logo'); e.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + LOGO + '</svg>'; return e; };
/* Espaces insécables du français : pas de « ? » ni de guillemet seul en début ou en fin de ligne. */
function glue(root) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  while ((n = walk.nextNode())) n.data = n.data.replace(/ (?=[?!:;»])/g, '\u00a0').replace(/« /g, '«\u00a0');
}

/* Coupe un paragraphe après sa n-ième lettre : [début, fin], mise en forme gardée. */
function cut(p, n) {
  const end = p.cloneNode(true), walk = document.createTreeWalker(end, NodeFilter.SHOW_TEXT), r = document.createRange();
  let node, left = n;
  while ((node = walk.nextNode()) && left > node.length) left -= node.length;
  r.setStart(end, 0); r.setEnd(node, left);
  const start = p.cloneNode(false); start.append(r.extractContents()); end.classList.remove('lead');
  return [start, end];
}
/* Remplit la place restante avec le début d'un paragraphe, en laissant au moins deux lignes de chaque côté. Rend la suite, ou null si rien ne tient. */
function split(p, body, fits) {
  const lines = e => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight));
  if (p.tagName !== 'P' || lines(p) < 4) return null;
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

/* Compose les pages dans box. */
function compose(box, { title, kind, meta, stats, sections, dirOf }) {
  box.replaceChildren();
  const named = (tag, cls, text) => { const e = el(tag, cls, text); e.dir = dirOf(text); return e; };
  let main;
  const page = first => {
    main = el('div', 'p-main');
    const cover = first && el('header', 'p-cover', el('div', 'p-brand', logo(), el('b', '', WORDMARK[0], el('span', '', WORDMARK[1])), el('i', '', kind)), named('h1', '', title),
      el('div', 'p-meta', ...meta.map(x => named('span', '', x))), stats.length ? el('div', 'p-stats', ...stats.map(([n, l]) => el('span', '', el('b', '', String(n)), l))) : null);
    box.append(el('div', 'p-page', cover || el('header', 'p-head', logo(), named('b', '', title), el('span', '', kind)), main, el('footer', 'p-foot', el('span', '', NAME + ' · ' + new Date().toLocaleDateString('fr-FR')), el('b'))));
  };
  const fits = () => main.scrollHeight <= main.clientHeight;
  page(true);
  for (const { title: name, blocks } of sections) {
    let seg, body, more = false;   // more : la carte continue une section commencée plus haut
    const open = () => { body = el('div', 'p-body'); const h2 = named('h2', '', name); if (more) h2.append(el('small', '', 'suite')); seg = el('section', 'p-card', h2, body); main.append(seg); };
    open();
    const todo = [...blocks];
    while (todo.length) {
      const b = todo.shift(); body.append(b);
      if (fits()) { more = true; continue; }
      b.remove();
      const rest = split(b, body, fits), empty = !body.childElementCount;
      if (empty && main.childElementCount === 1 && box.childElementCount > 1) {   // bloc plus haut qu'une page : il s'étend sur la suivante
        body.append(b); main.parentNode.classList.add('p-tall'); more = true;
        if (!todo.length) break;
      } else { todo.unshift(rest || b); if (empty) seg.remove(); else more = true; }
      page(false); open();
    }
  }
  [...box.children].forEach((p, i, all) => { p.querySelector('.p-foot b').textContent = 'Page ' + (i + 1) + ' / ' + all.length; });
}

/**
 * @param {object} doc
 * @param {string} doc.title                  titre de la couverture, et nom proposé pour le fichier
 * @param {string} doc.kind                   « Livret du cours », « Livret du module » ou « Fiches de révision »
 * @param {string[]} doc.meta                 informations affichées sous le titre
 * @param {[number, string][]} doc.stats      chiffres de la couverture
 * @param {string} doc.color                  couleur de la matière
 * @param {{ title: string, blocks: HTMLElement[] }[]} doc.sections   blocs jamais coupés, sauf les paragraphes (<p>), coupés entre deux lignes
 * @param {(text: string) => string} doc.dirOf   sens de lecture d'un texte
 */
export async function printDoc(doc) {
  document.getElementById('print')?.remove();
  const box = el('div'); box.id = 'print'; box.style.setProperty('--sc', doc.color); document.body.append(box);
  doc.sections.forEach(x => x.blocks.forEach(glue));
  await Promise.all(['400 16px Inter', '700 16px Inter', '400 16px "Noto Naskh Arabic"', '700 16px "Noto Naskh Arabic"'].map(f => document.fonts.load(f, f.includes('Arabic') ? 'ق' : 'a'))).catch(() => {});
  compose(box, doc);
  const count = box.children.length, last = box.lastChild.querySelector('.p-main');
  if (count > 1 && last.lastChild.getBoundingClientRect().bottom - last.getBoundingClientRect().top < last.clientHeight / 3) {
    box.className = 'p-tight'; compose(box, doc);
    if (box.children.length === count) { box.className = ''; compose(box, doc); }   // rien de gagné : on garde la version aérée
  }
  const old = document.title; document.title = (doc.title + ' - ' + doc.kind).replace(/[\\/:*?"<>|]+/g, ' '); // nom proposé pour le fichier PDF
  addEventListener('afterprint', () => { document.title = old; box.remove(); }, { once: true });
  print();
}
