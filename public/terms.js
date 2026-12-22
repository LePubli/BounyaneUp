/* Correction des termes du glossaire dans une transcription : remplace les formes mal entendues par le terme validé. */
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
const flat = s => s.toLowerCase().replace(/\s+/g, ' ');
const matcher = forms => new RegExp('(?<![\\p{L}\\p{N}])(?:' + forms.sort((a, b) => b.length - a.length).map(esc).join('|') + ')(?![\\p{L}\\p{N}])', 'giu');

/** Sens de lecture : « rtl » seulement si le texte est surtout en arabe. Une phrase française qui commence par un mot arabe reste de gauche à droite. */
export function dirOf(text) {
  const ar = (String(text).match(/\p{Script=Arabic}/gu) || []).length, all = (String(text).match(/\p{L}/gu) || []).length;
  return ar > all / 2 ? 'rtl' : 'ltr';
}

/** Corrections possibles : [{ from, to, count }]. Seuls les termes validés comptent. */
export function findFixes(text, terms) {
  const to = new Map();
  for (const t of terms || []) if (t.ok) for (const w of t.heard || []) if (!to.has(flat(w))) to.set(flat(w), t.fr);
  if (!to.size) return [];
  const found = new Map();
  for (const m of String(text || '').matchAll(matcher([...to.keys()]))) found.set(flat(m[0]), (found.get(flat(m[0])) || 0) + 1);
  return [...found].map(([from, count]) => ({ from, to: to.get(from), count })).sort((a, b) => b.count - a.count);
}

/** Applique les corrections choisies, en une seule passe : un mot remplacé n'est jamais remplacé deux fois. */
export function applyFixes(text, fixes) {
  if (!fixes.length) return text;
  const to = new Map(fixes.map(f => [f.from, f.to]));
  return text.replace(matcher([...to.keys()]), w => to.get(flat(w)));
}

/** Corrections enregistrées, valables pour tous les cours : [{ from, to }]. Une majuscule en début de mot est gardée. */
export function correct(text, rules) {
  if (!text || !rules || !rules.length) return text;
  const to = new Map(rules.map(r => [flat(r.from), r.to]));
  return text.replace(matcher([...to.keys()]), w => { const x = to.get(flat(w)), up = w[0] !== w[0].toLowerCase() && w.slice(1) === w.slice(1).toLowerCase(); return up ? x[0].toUpperCase() + x.slice(1) : x; });
}

/** Ajoute une correction à la liste. Les corrections qui menaient à l'ancien mot suivent, pour qu'elles ne se contredisent jamais. */
export function addRule(rules, from, to) {
  const kept = rules.filter(r => flat(r.from) !== flat(from)).map(r => flat(r.to) === flat(from) ? { ...r, to } : r).filter(r => r.from !== r.to && flat(r.from) !== flat(r.to));
  return [...kept, { from, to }];
}
