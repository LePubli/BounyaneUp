/* Correction des termes du glossaire dans une transcription : remplace les formes mal entendues par le terme validé. */
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
const flat = s => s.toLowerCase().replace(/\s+/g, ' ');
const matcher = forms => new RegExp('(?<![\\p{L}\\p{N}])(?:' + forms.sort((a, b) => b.length - a.length).map(esc).join('|') + ')(?![\\p{L}\\p{N}])', 'giu');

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
