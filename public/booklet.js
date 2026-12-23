/* Contenu des PDF : livret d'un cours, livret court et livre complet d'un module, fiches seules. Chaque thème (branche de la carte mentale, ou cours dans un module) garde sa couleur partout.
   Mise en page : print.js et print.css. Lien entre les textes et les thèmes : themes.js. */
import { printDoc } from './print.js';
import { themeFinder, coverWord } from './themes.js';

// [couleur, couleur claire du dégradé, fond, texte]
const TONES = [['#6b5cf0', '#8e5bea', '#f0eeff', '#5140d6'], ['#d9820c', '#f0a932', '#fff5e0', '#8f5408'], ['#0e9c8e', '#2bbfa8', '#e3f7f3', '#0a6f65'], ['#db3d7a', '#f0659a', '#ffebf2', '#b02460'], ['#2a7fd0', '#3fa9e4', '#e7f3fd', '#1b609f'],
  ['#5b961f', '#83ba3c', '#eff7e2', '#3f6b12'], ['#de4a2f', '#f27b58', '#ffede8', '#a5321b'], ['#97663a', '#c0905c', '#f8f0e6', '#6c4720']], PLAIN = ['#5d5a78', '#85819f', '#f0eff5', '#403d5c'];
const tone = i => { const [c, c2, l, t] = i < 0 ? PLAIN : TONES[i % TONES.length]; return `--c:${c};--c2:${c2};--l:${l};--t:${t}`; };
const BANDS = { essential: '#5b4bea, #8e4fe0 60%, #d94bc0', map: '#d62f9b, #8e4fe0 60%, #3b82e0', points: '#2f6fd8, #1597c4 60%, #14a890', detail: '#0f8f86, #2b8fd0 60%, #6b5cf0', practice: '#f0573f, #e93e7e 60%, #a345d8' };

const ICONS = {
  book: 'M4 5h6a3 3 0 0 1 2 1 3 3 0 0 1 2-1h6v14h-6l-2 1-2-1H4zM12 6v13', heart: 'M12 20s-8-5-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.500C20 15 12 20 12 20z', sprout: 'M12 21v-9M12 12c0-5 3-8 8-8 0 5-3 8-8 8zM12 15c0-4-3-6-7-6 0 4 3 6 7 6z',
  pin: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zM12 7.500a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', alert: 'M12 4 2.5 20h19zM12 10v4M12 17v.1', check: 'M5 12.500l4.5 4.500L19 7', people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.500a3.5 3.5 0 0 1 0 6.500M18 14.500c2.3.8 3.5 2.7 3.5 5.5',
  clock: 'M12 3.500a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 8v4.500l3 2', bulb: 'M9 18h6M10 21h4M8 14.500A6 6 0 1 1 16 14.500c-.7.7-1 1.5-1 2.500H9c0-1-.3-1.8-1-2.500z', star: 'M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.200L12 17l-5.6 3.1 1.2-6.200L3 9.600l6.3-.8z', layers: 'M12 4l9 5-9 5-9-5zM3.5 14l8.5 4.7 8.5-4.7', pen: 'M4 20l1-4L16 5l3 3L8 19z'
};
// le dessin suit le sens du titre quand un mot est reconnu ; l'ordre compte
const PICK = [[/parcours|voyage|lieu|pays|itineraire|chemin/, 'pin'], [/cause|danger|erreur|maladie|peche|risque|piege|obstacle|insatisf|limite/, 'alert'], [/definition|sens|signif|mot|vocab|traduc|coran|verset|hadith|source|texte/, 'book'], [/coeur|amour|foi|ame|role|importance/, 'heart'], [/fruit|depend|effet|consequence|bienfait|croiss|evolution|education/, 'sprout'],
  [/pratique|action|solution|remede|methode|etape|plan|objectif|conseil/, 'check'], [/temps|epoque|histoire|date|siecle|duree/, 'clock'], [/homme|gens|humain|personne|relation|famille|communaute|autre/, 'people'], [/exemple|image|comparaison|idee|caracter/, 'bulb']];
const iconFor = (name, i) => { const f = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').toLowerCase(), hit = PICK.find(([re]) => re.test(f)); return hit ? hit[1] : ['star', 'layers', 'bulb'][Math.max(0, i) % 3]; };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const pairs = (list, n = 2) => { const out = []; for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out; };
/** « Une idée : son explication » devient un titre et un texte ; une phrase sans deux-points reste entière. */
export function headline(text) {
  const m = text.match(/^(.{6,75}?)\s?:\s+(.{12,})$/s);
  return m && (m[1].match(/\*\*/g) || []).length % 2 === 0 && (m[1].match(/[«(]/g) || []).length === (m[1].match(/[»)]/g) || []).length ? [m[1].replace(/\*\*/g, ''), cap(m[2])] : ['', text];
}
const plain = s => s.replace(/\*\*/g, '');

/** @param {{ h: Function, inline: Function, paragraphs: Function, dirOf: Function, stamp: Function }} app   inline : texte avec ses mots importants surlignés ; paragraphs : découpe un texte ; stamp : durée affichée */
export function createBooklets({ h, inline, paragraphs, dirOf, stamp }) {
  const svg = name => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', ICONS[name]); s.append(p); return s; };
  const text = (tag, cls, ...kids) => h(tag, { class: cls, dir: 'auto' }, ...kids);
  const sub = t => h('h4', { class: 'p-sub' }, t);
  const grid = (list, n = 2) => pairs(list, n).map(row => h('div', { class: 'p-grid', style: '--n:' + n }, row));
  const card = (i, title, kids, icon) => h('article', { class: 'p-art p-flow', style: tone(i) }, title ? h('h3', {}, h('i', { class: 'p-ic' }, svg(icon || iconFor(title, i))), text('span', '', title)) : null, kids);

  /** Texte suivi, une carte par thème : la première en pleine largeur, les courtes deux par deux. */
  function story(body, names, themes, find) {
    const parts = [], used = new Set();
    for (const p of paragraphs(body)) {
      const at = find(p), last = parts.at(-1);
      if (last && at >= 0 && last.at === at) { last.list.push(p); continue; }
      const term = [...p.matchAll(/\*\*([^*]{3,38})\*\*/g)].map(m => m[1].replace(/[«»"]/g, '').trim()).find(t => /^\p{Script=Latin}/u.test(t));
      parts.push({ at, list: [p], title: at >= 0 && !used.has(at) ? themes[at].name : term ? cap(term) : 'À retenir' }); used.add(at);
    }
    const make = x => card(x.at, x.title, x.list.map(p => text('p', '', inline(p, names, 6)))), short = x => x && x.list.length === 1 && x.list[0].length < 640, out = [];
    for (let i = 0; i < parts.length; i++) { if (i && short(parts[i]) && short(parts[i + 1])) out.push(h('div', { class: 'p-grid', style: '--n:2' }, make(parts[i]), make(parts[++i]))); else out.push(make(parts[i])); }
    return out;
  }
  const quote = list => { const q = list.slice(0, 3).find(k => plain(k).length < 230); return q ? text('blockquote', '', inline(q, [], 0)) : null; };
  const legend = (themes, used) => used.size > 1 ? h('div', { class: 'p-legend' }, themes.map((t, i) => used.has(i) ? h('span', { style: tone(i), dir: 'auto' }, t.name) : null)) : null;
  const points = (list, names, find) => grid(list.map((k, i) => { const [title, body] = headline(k); return h('div', { class: 'p-point', style: tone(find(k)) }, h('i', {}, i + 1), h('div', { dir: 'auto' }, title ? h('b', { dir: 'auto' }, title) : null, text('p', '', inline(body, names, 2)))); }));
  function terms(list, find) {
    const ok = list.filter(t => t.ok).sort((a, b) => a.fr.localeCompare(b.fr, 'fr')); if (!ok.length) return [];
    const longest = Math.max(...ok.map(t => (t.def || '').length));
    return [sub('Les mots du cours'), ...grid(ok.map(t => h('div', { class: 'p-term', style: tone(find(t.fr + ' ' + t.def)) }, t.ar ? h('bdi', { class: 'ar', lang: 'ar', dir: 'rtl' }, t.ar) : null, h('b', { dir: 'auto' }, t.fr), t.def ? text('span', '', t.def) : null)), longest > 170 ? 2 : longest > 80 || ok.length % 4 === 1 && ok.length > 1 || ok.length === 3 ? 3 : 4)];
  }
  const cards = (list, find) => grid(list.map(k => h('div', { class: 'p-fiche', style: tone(find(k.q + ' ' + k.a)) }, h('div', {}, h('small', {}, 'Question'), text('b', '', k.q)), text('p', '', k.a))));
  const steps = list => list.map((k, i) => h('div', { class: 'p-step', style: tone(k.at) }, h('i', {}, i + 1), h('div', {}, text('b', '', k.title), k.gist ? text('p', '', k.gist) : null), k.time ? h('small', {}, k.time) : null));
  const letter = i => String.fromCharCode(65 + i);
  const quiz = (list, find) => list.length ? [sub('Quiz'), ...grid(list.map((q, i) => h('div', { class: 'p-quiz', style: tone(find([q.q, q.choices[q.answer], q.explain].join(' '))) }, text('b', '', i + 1 + '. ' + q.q), q.choices.map((c, j) => h('div', { dir: 'auto' }, h('i', {}, letter(j)), h('span', {}, c)))))),
    card(-1, 'Réponses du quiz', list.map((q, i) => text('p', 'p-answer', h('b', {}, i + 1 + '. ' + letter(q.answer)), q.explain ? ' · ' + q.explain : '')), 'check')] : [];
  const notes = lines => h('article', { class: 'p-art', style: tone(0) }, h('h3', {}, h('i', { class: 'p-ic' }, svg('pen')), 'Mes notes'), lines);
  const print = doc => printDoc({ ...doc, dirOf, lines: doc.lines.filter(Boolean), stats: doc.stats.filter(([n]) => n), sections: doc.sections.filter(s => s && (s.images ? s.images.length : s.map ? s.map.branches.length : s.blocks().length)) });
  const longDate = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const joined = (...list) => list.filter(Boolean).join(' · ');

  /* ---------- cours ---------- */
  const leavesOf = n => n.c.map(l => ({ name: l.t, kids: l.c.map(k => k.t) })), deepText = n => [n.t, ...n.c.map(deepText)].join(' ');
  function courseThemes(c) {
    const a = c.analysis, branches = a.mindmap.c.filter(b => b.t && b.t !== '…'), themes = branches.map(b => ({ name: cap(b.t), text: deepText(b) }));
    return { branches, themes, find: themeFinder(themes, a.concepts, c.title + ' ' + a.mindmap.t) };
  }
  const mapOf = (c, word, branches) => ({ word, name: c.analysis.mindmap.t && c.analysis.mindmap.t !== '…' ? c.analysis.mindmap.t : c.title, branches: branches.map((b, i) => ({ name: cap(b.t), tone: tone(i), leaves: leavesOf(b) })) });
  const facts = (c, info) => ({ title: c.title, word: coverWord({ title: c.title, module: info.module, terms: info.terms, text: c.analysis.summary }), lines: [info.teacher, joined(c.subject, info.module, longDate(c.created))] });
  const practice = c => (c.actions || []).length ? [h('article', { class: 'p-art', style: tone(2) }, h('h3', {}, h('i', { class: 'p-ic' }, svg('sprout')), 'Ma pratique de la semaine'), c.actions.map(x => h('div', { class: 'p-check' }, h('i'), text('span', '', x.text))))] : [];
  /** @param {{ module: string, terms: object[], teacher: string, supports: string[] }} info */
  function course(c, info) {
    const a = c.analysis, names = a.concepts.map(k => k.name), { branches, themes, find } = courseThemes(c), head = facts(c, info), chapters = c.chapters || [];
    return print({ ...head, kind: 'Livret du cours' + (c.number ? ' n°' + c.number : ''), stats: [[a.keyPoints.length, 'points clés'], [a.concepts.length, 'notions'], [c.cards.length, 'fiches']], sections: [
      { title: 'L’essentiel', sub: 'Le cours en résumé', tone: BANDS.essential, blocks: () => [quote(a.keyPoints), ...story(a.summary, names, themes, find)].filter(Boolean) },
      { title: 'La carte mentale', sub: 'Tout le cours d’un coup d’œil', tone: BANDS.map, map: mapOf(c, head.word, branches) },
      { title: info.terms.some(t => t.ok) ? 'Points clés et glossaire' : 'Points clés', sub: 'Les idées à garder', tone: BANDS.points, blocks: () => [legend(themes, new Set(a.keyPoints.map(find))), ...points(a.keyPoints, names, find), ...terms(info.terms, find)].filter(Boolean) },
      { title: 'Comprendre en détail', sub: 'Chapitres et notions', tone: BANDS.detail, blocks: () => [
        ...(chapters.length ? [sub('Le fil du cours'), ...steps(chapters.map(k => ({ ...k, at: find(k.title + ' ' + k.gist), time: k.t != null && !k.note ? stamp(k.t) : '' })))] : []),
        ...(a.concepts.length ? [sub('Toutes les notions'), ...grid(a.concepts.map(k => h('div', { class: 'p-note', style: tone(find(k.name + ' ' + k.def)) }, text('b', '', k.name), k.def ? text('p', '', k.def) : null, k.links.length ? h('div', {}, k.links.map(l => h('span', { dir: 'auto' }, (l.rel ? l.rel + ' : ' : '') + l.to))) : null)))] : []),
        ...(info.supports.length ? [sub('Supports du professeur'), h('ul', { class: 'p-list' }, info.supports.map(n => h('li', { dir: 'auto' }, n)))] : [])] },
      { title: 'Réviser et pratiquer', sub: 'À toi de jouer', tone: BANDS.practice, notes, blocks: () => [
        ...practice(c), ...(c.cards.length ? [sub('Fiches de révision'), ...cards(c.cards, find)] : []), ...quiz(a.quiz, find)] }] });
  }
  function fiches(c, info) {
    const { themes, find } = courseThemes(c);
    return print({ ...facts(c, info), kind: 'Fiches de révision', stats: [[c.cards.length, 'fiches']], sections: [
      { title: 'Fiches de révision', sub: 'À toi de jouer', tone: BANDS.practice, blocks: () => [legend(themes, new Set(c.cards.map(k => find(k.q + ' ' + k.a)))), ...cards(c.cards, find)].filter(Boolean) }] });
  }

  /* ---------- module : ici, un thème est un cours ---------- */
  function moduleParts(mo, list) {
    const s = mo.synth || {}, themes = list.map(c => ({ name: c.title, text: [deepText(c.analysis.mindmap), ...c.analysis.concepts.map(k => k.name)].join(' ') })), find = themeFinder(themes, [], mo.name), names = [...new Set(list.flatMap(c => c.analysis.concepts.map(k => k.name)))];
    const word = coverWord({ title: mo.name, terms: mo.terms || [], text: [s.overview, ...list.map(c => c.analysis.summary)].join('\n') }), all = s.keyPoints || [], only = i => () => i;
    const head = { title: mo.name, word, stats: [[list.length, 'cours'], [names.length, 'notions'], [list.reduce((n, c) => n + c.cards.length, 0), 'fiches']] };
    return { head,
      essential: { title: 'L’essentiel', sub: 'Le module en résumé', tone: BANDS.essential, blocks: () => [quote(s.retain || []), ...story(s.overview || '', names, themes, find), ...((s.retain || []).length > 1 ? [card(0, 'À retenir absolument', s.retain.map(k => text('p', 'p-item', inline(k, names, 2))), 'star')] : [])].filter(Boolean) },
      map: { title: 'La carte du module', sub: 'Tous les cours d’un coup d’œil', tone: BANDS.map, map: { word, name: mo.name, branches: list.map((c, i) => ({ name: c.title, tone: tone(i), leaves: c.analysis.mindmap.c.map(b => ({ name: cap(b.t), kids: [] })) })) } },
      path: { title: 'Cours après cours', sub: 'Le chemin parcouru', tone: BANDS.detail, blocks: () => [...steps((s.progression || []).map((k, i) => ({ title: k.course, gist: k.gist, at: Math.min(i, list.length - 1) }))), ...((s.themes || []).length ? [sub('Les fils rouges'), ...grid(s.themes.map(t => h('div', { class: 'p-note', style: tone(-1) }, text('b', '', t.name), text('p', '', inline(t.text, names, 2)))))] : [])] },
      points: { title: 'Points essentiels', sub: 'Les idées à garder', tone: BANDS.points, blocks: () => all.length ? [legend(themes, new Set(all.map(find))), ...points(all, names, find)].filter(Boolean) : [] },
      glossary: { title: 'Glossaire', sub: 'Les mots du module', tone: BANDS.points, blocks: () => terms(mo.terms || [], find).slice(1) },
      review: { title: 'Bilan', sub: 'Ce que le module a permis de comprendre', tone: BANDS.essential, blocks: () => s.conclusion ? story(s.conclusion, names, themes, find) : [] },
      cards: { title: 'Fiches de révision', sub: 'À toi de jouer', tone: BANDS.practice, notes, blocks: () => list.flatMap((c, i) => c.cards.length ? [sub(c.title), ...cards(c.cards, only(i))] : []) } };
  }
  const moduleLines = (mo, info) => [info.subject, mo.closed ? 'Module clôturé' : 'Module en cours'];
  /** Livret court : le module sans le détail de ses cours. @param {object[]} list   cours analysés, dans l'ordre */
  function module(mo, list, info) {
    const { head, essential, map, path, points: key, glossary, review, cards: all } = moduleParts(mo, list), both = key.blocks().length && glossary.blocks().length;
    const keys = both ? [{ ...key, title: 'Points essentiels et glossaire', blocks: () => [...key.blocks(), sub('Les mots du module'), ...glossary.blocks()] }] : [key, glossary];
    return print({ ...head, kind: 'Livret du module', lines: moduleLines(mo, info), sections: [essential, map, path, ...keys, review, all] });
  }

  /**
   * Livre complet du module : sommaire, module, un chapitre par cours, glossaire, fiches, puis les annexes demandées.
   * @param {{ subject: string, teachers: string[], onstep: Function }} info
   * @param {{ c: object, info: object, notes: object[], passages: { t: number, text: string }[], docs: object[] }[]} chapters
   *   un par cours analysé, dans l'ordre ; info : comme pour course(). notes et docs : { name, by, text } ou { name, by, images }, vides si l'annexe n'est pas demandée ; passages : la transcription
   */
  function book(mo, chapters, info) {
    const { head, ...m } = moduleParts(mo, chapters.map(x => x.c)), own = 'Le module', lessons = 'Les cours', review = 'Réviser', extra = 'Annexes';
    const entry = (s, group, label = s.title, more = {}) => ({ num: '', ...s, toc: { group, label, ...more } });
    const lesson = ({ c, info: i }, k) => {
      const a = c.analysis, names = a.concepts.map(x => x.name), { branches, themes, find } = courseThemes(c), num = c.number || k + 1, todo = practice(c).length > 0;
      const parts = [
        { title: c.title, sub: joined('Cours n°' + num, i.teacher, longDate(c.created)), tone: BANDS.detail, blocks: () => [quote(a.keyPoints), ...story(a.summary, names, themes, find)].filter(Boolean) },
        { title: 'Carte mentale', sub: c.title, tone: BANDS.map, map: mapOf(c, facts(c, i).word, branches) },
        { title: todo ? 'Points clés et pratique' : 'Points clés', sub: c.title, tone: BANDS.points, blocks: () => [a.keyPoints.length ? legend(themes, new Set(a.keyPoints.map(find))) : null, ...points(a.keyPoints, names, find), ...practice(c)].filter(Boolean) }];
      const gist = ['Résumé', branches.length && 'carte mentale', a.keyPoints.length && 'points clés', todo && 'mise en pratique'].filter(Boolean).join(', ');
      return parts.map((s, j) => ({ ...s, num, ...(j ? {} : { toc: { group: lessons, label: c.title, text: gist, num } }) }));
    };
    const label = (c, k) => 'Cours n°' + (c.number || k + 1);
    /** Documents d'un cours : le texte en page courante, un PDF ou une photo en pleine page. */
    const annex = (list, kind, tint) => chapters.flatMap(({ c, ...x }, k) => x[list].map(n => ({ title: n.name, sub: joined(kind, label(c, k), n.by), tone: tint, origin: joined(kind, n.by), num: '', toc: { group: extra, label: n.name, text: joined(kind, label(c, k), n.by) },
      ...(n.images ? { images: n.images } : { long: true, blocks: () => n.text.split(/\n\s*\n/).filter(t => t.trim()).map(t => h('div', { class: 'p-flow p-said' }, text('p', '', t.trim()))) }) })));
    const said = chapters.flatMap(({ c, passages }, k) => passages.length ? [{ title: 'Transcription', sub: joined(label(c, k), c.title), tone: BANDS.detail, origin: 'Transcription automatique : des mots peuvent être mal reconnus', num: '', long: true, toc: { group: extra, label: 'Transcription du cours n°' + (c.number || k + 1), text: c.title },
      blocks: () => passages.map(x => h('div', { class: 'p-flow p-said' }, text('p', '', x.t == null ? null : h('small', {}, stamp(x.t)), x.text))) }] : []);
    return print({ ...head, kind: 'Livre du module', lines: [info.teachers.join(', '), joined(...moduleLines(mo, info))], onstep: info.onstep, sections: [
      { title: 'Sommaire', sub: mo.name, tone: BANDS.essential, num: '', contents: [own, lessons, review, extra], blocks: () => [1] },
      entry(m.essential, own), entry(m.map, own), entry(m.path, own), entry(m.points, own), entry(m.review, own),
      ...chapters.flatMap(lesson), entry(m.glossary, review), entry(m.cards, review), ...annex('notes', 'Notes', BANDS.essential), ...said, ...annex('docs', 'Document du professeur', BANDS.practice)] });
  }
  return { course, fiches, module, book };
}
