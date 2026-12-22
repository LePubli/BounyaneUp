'use strict';
// Glossaire d'un module : termes arabes ou techniques relevés par Claude, puis validés ou corrigés à la main.
//   module.terms   = [{ id, fr, ar, def, heard: [formes mal transcrites], ok: validé ou non, course: cours d'origine }]
//   module.ignored = clés des termes supprimés, pour ne pas les proposer à nouveau
const MAX_TERMS = 400;

const text = (v, n) => (typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim().slice(0, n);
/** Forme comparable : sans accents, voyelles brèves arabes, apostrophes ni majuscules. */
const key = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0670ʿʾ'’‘`-]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const heardList = (list, fr) => {
  const out = [];
  for (const x of Array.isArray(list) ? list : []) { const w = text(x, 60); if (w.length >= 4 && w.toLowerCase() !== fr.toLowerCase() && !out.some(o => o.toLowerCase() === w.toLowerCase())) out.push(w); }
  return out.slice(0, 12);
};
const clean = t => { const fr = text(t.fr, 80); return { fr, ar: text(t.ar, 80), def: text(t.def, 300), heard: heardList(t.heard, fr) }; };
const same = (a, b) => key(a.fr) === key(b.fr) || (!!key(a.ar) && key(a.ar) === key(b.ar));

/** Ajoute les termes trouvés dans un cours. Ne modifie jamais ce qui est déjà écrit : complète seulement les champs vides. */
function merge(mo, found, courseId, newId) {
  mo.terms = mo.terms || [];
  for (const raw of found) {
    const t = clean(raw || {});
    if (!key(t.fr) || (mo.ignored || []).includes(key(t.fr))) continue;
    const old = mo.terms.find(x => same(x, t));
    if (old) { old.ar = old.ar || t.ar; old.def = old.def || t.def; old.heard = heardList([...old.heard, ...t.heard], old.fr); }
    else if (mo.terms.length < MAX_TERMS) mo.terms.push({ id: newId(), ...t, ok: raw.sure === true, course: courseId });
  }
}

/** Crée (id vide), modifie ou supprime un terme. Renvoie [code HTTP, réponse]. */
function edit(mo, id, method, body, newId) {
  mo.terms = mo.terms || [];
  const it = mo.terms.find(x => x.id === id);
  if (id && !it) return [404, { error: 'Terme introuvable' }];
  if (method === 'DELETE' && it) {
    mo.terms = mo.terms.filter(x => x !== it);
    mo.ignored = [...new Set([...(mo.ignored || []), key(it.fr)])].slice(-MAX_TERMS);
    return [200, { ok: true }];
  }
  if (method !== (id ? 'PATCH' : 'POST')) return [405, { error: 'Méthode non permise' }];
  const next = clean({ ...it, ...body });
  if (!key(next.fr)) return [400, { error: 'Écris le terme en lettres latines.' }];
  if (mo.terms.some(x => x !== it && same(x, next))) return [409, { error: 'Ce terme est déjà dans le glossaire.' }];
  if (!it && mo.terms.length >= MAX_TERMS) return [400, { error: 'Le glossaire est plein (' + MAX_TERMS + ' termes).' }];
  mo.ignored = (mo.ignored || []).filter(k => k !== key(next.fr));
  if (it) return [200, Object.assign(it, next, { ok: true })];
  const t = { id: newId(), ...next, ok: true, course: '' }; mo.terms.push(t);
  return [201, t];
}

/** Termes validés, une ligne par terme, pour les demandes à Claude. */
const toText = mo => ((mo && mo.terms) || []).filter(t => t.ok).map(t => `- ${t.fr}${t.ar ? ' (' + t.ar + ')' : ''}${t.def ? ' : ' + t.def : ''}${t.heard.length ? ' [souvent transcrit : ' + t.heard.join(', ') + ']' : ''}`).join('\n');

module.exports = { merge, edit, toText };
