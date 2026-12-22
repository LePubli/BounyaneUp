'use strict';
// Corrections valables partout : un mot mal transcrit est corrigé dans tous les cours, puis dans les suivants.
// Les règles sont dans meta.json (« fixes » : [{ id, from, to }]) ; le remplacement lui-même est dans public/terms.js, partagé avec le navigateur.
const shared = Promise.all([import('../public/passages.js'), import('../public/terms.js')]).then(([p, t]) => ({ ...p, ...t }));

const MAX_RULES = 500;
// textes seulement : ni clés, ni identifiants, ni nombres
const deep = (x, f) => typeof x === 'string' ? f(x) : Array.isArray(x) ? x.map(v => deep(v, f)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'id' || k === 'notesUsed' || (k === 'course' && /^[a-f0-9]{12}$/.test(v)) ? v : deep(v, f)])) : x;

/** Corrige un texte et tout ce qui en dépend dans un cours. Renvoie une fonction qui met à jour les renvois { note, quote } vers ce cours. */
async function fixCourse(c, rules) {
  const { correct, readable, quoteOf } = await shared, f = s => correct(s, rules);
  const quotes = new Map();
  const text = (note, old) => { // les renvois citent le début du passage : ils suivent sa correction
    const now = f(old); if (now === old) return old;
    const a = readable(old), b = readable(now);
    a.forEach((p, i) => { if (a.length === b.length) quotes.set(note + '|' + quoteOf(p.text), quoteOf(b[i].text)); });
    return now;
  };
  const move = spot => { const q = spot && quotes.get((spot.note || '') + '|' + spot.quote); return q ? { ...spot, quote: q } : spot; };
  if (c.transcript) c.transcript = text('', c.transcript);
  for (const n of c.notes || []) if (n.text) n.text = text(n.id, n.text);
  c.title = f(c.title);
  if (c.chapters) c.chapters = c.chapters.map(k => move({ ...k, title: f(k.title), gist: f(k.gist) }));
  if (c.analysis) c.analysis = deep(c.analysis, f);
  if (c.cards) c.cards = deep(c.cards, f);
  if (c.actions) c.actions = deep(c.actions, f);
  return move;
}

/** Corrige la synthèse, l'examen et la préparation d'un module. Le glossaire garde ses formes mal entendues. */
async function fixModule(mo, rules) {
  const { correct } = await shared;
  for (const k of ['synth', 'exam', 'prep', 'scores', 'asked']) if (mo[k]) mo[k] = deep(mo[k], s => correct(s, rules));
}

module.exports = function createFixes({ courses, getMeta, persist, saveMeta, newId, ask }) {
  /** Traite /api/fixes[/:id]. Renvoie [code HTTP, réponse]. */
  async function handle(method, id, query, body) {
    const { findFixes, addRule, plain } = await shared, meta = getMeta();
    if (method === 'GET' && !id) { // aperçu : où le mot apparaît
      const from = String(query.get('from') || '').trim(), hits = [];
      if (from.length > 1) for (const c of courses.values()) {
        const all = [plain(c.transcript), ...(c.notes || []).map(n => n.text || '')].join('\n');
        const n = findFixes(all, [{ ok: true, fr: '-', heard: [from] }]).reduce((t, x) => t + x.count, 0);
        if (n) hits.push({ id: c.id, title: c.title, count: n });
      }
      return [200, hits.sort((a, b) => b.count - a.count)];
    }
    if (method === 'DELETE' && id) { meta.fixes = meta.fixes.filter(x => x.id !== id); saveMeta(); return [200, meta.fixes]; }
    if (method !== 'POST' || id) return [405, { error: 'Méthode non permise' }];
    const [from, to] = [body.from, body.to].map(x => String(x || '').replace(/\s+/g, ' ').trim().slice(0, 80));
    if (from.length < 2 || !/[\p{L}\p{N}]/u.test(from) || !to) return [400, { error: 'Écris le mot mal transcrit (deux lettres au moins) et sa bonne écriture.' }];
    if (from === to) return [400, { error: 'Les deux écritures sont identiques.' }];
    if (meta.fixes.length >= MAX_RULES) return [400, { error: 'La liste est pleine (' + MAX_RULES + ' corrections).' }];
    const rule = [{ from, to }]; let changed = 0;
    for (const c of courses.values()) {
      const before = JSON.stringify(c), move = await fixCourse(c, rule);
      if (JSON.stringify(c) !== before) { persist(c); changed++; }
      ask.moveSpots(c.id, move);
    }
    for (const mo of meta.modules) await fixModule(mo, rule);
    meta.fixes = addRule(meta.fixes, from, to).map(r => r.id ? r : { id: newId(), ...r }); saveMeta();
    return [201, { fixes: meta.fixes, changed }];
  }
  return { handle };
};
module.exports.fixCourse = fixCourse;
module.exports.fixModule = fixModule;
