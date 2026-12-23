/* Relie les textes d'un cours (paragraphes, points clés, notions, fiches) aux grandes branches de sa carte mentale, pour donner à chaque thème la même couleur
   partout dans le livret. L'analyse ne donne pas ce lien : il est retrouvé d'après les mots en commun, donc aussi pour les cours déjà analysés. */

const STOP = new Set(('ainsi alors apres aucun aussi autre autres avant avec avoir bien car cela celle celles celui ces cet cette ceux chaque chez comme comment contre dans depuis des deux dire dit donc dont elle elles encore entre est etait ete etre '
  + 'eux fait faire faut font ici ils jamais jusqu leur leurs lorsque lui mais meme memes mieux moins mon mot mots non nos notre nous ont par parce parmi pas permet peu peut peuvent plus plusieurs pour pourquoi quand que quel quelle quelles quels '
  + 'qui quoi ref sans selon ses seul seulement soi son sont sous sur tel telle tous tout toute toutes tres trois une uns vers vie voir vos votre vous cours cheikh professeur exemple chose choses notion signifie explique quelqu').split(' '));
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0652\u0670]/g, '').toLowerCase();
/** Lettres seules, pour comparer « qanâ'a », « Qana’a » et « qanaa ». */
export const letters = s => fold(s).replace(/[^\p{L}\p{N}]/gu, '');
/** Mots utiles d'un texte, réduits à leur début pour rapprocher « purifier » et « purification ». */
const words = s => new Set(fold(s).replace(/(\p{L})['’ʿʾ](?=\p{L}{1,2}(?!\p{L}))/gu, '$1').split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 && !STOP.has(w)).map(w => w.replace(/s$/, '').slice(0, 6)));

/**
 * @param {{ name: string, text: string }[]} themes      thèmes dans l'ordre, avec tout ce qu'on sait de chacun
 * @param {{ name: string, def: string }[]} concepts     notions du cours : elles font le pont quand un texte n'a aucun mot du thème
 * @param {string} common                                sujet du cours : ses mots sont partout et ne distinguent rien
 * @returns {(text: string) => number}                   rang du thème le plus proche, -1 si aucun ne ressort
 */
export function themeFinder(themes, concepts = [], common = '') {
  const skip = words(common), sets = themes.map(t => [words(t.name), words(t.text)]), df = new Map();
  for (const [a, b] of sets) for (const w of new Set([...a, ...b])) df.set(w, (df.get(w) || 0) + 1);
  const best = scores => { let at = -1, top = .45; scores.forEach((s, i) => { if (s > top + 1e-9) { top = s; at = i; } }); return at; };
  const direct = ws => sets.map(([name, text]) => { let s = 0; for (const w of ws) if (!skip.has(w) && (name.has(w) || text.has(w))) s += (name.has(w) ? 1.6 : 1) / df.get(w); return s; });
  const bridge = concepts.map(k => ({ ws: [...words(k.name)].filter(w => !skip.has(w)), at: best(direct(words(k.name + ' ' + k.def))) })).filter(k => k.ws.length && k.at >= 0);
  return text => { const ws = words(text), scores = direct(ws); for (const k of bridge) if (k.ws.every(w => ws.has(w))) scores[k.at] += .6; return best(scores); };
}

const AR = '\\u0600-\\u06ff\\u0750-\\u077f\\ufb50-\\ufdff\\ufe70-\\ufeff';
/** Suites de mots arabes dans un texte. */
export const ARABIC = new RegExp(`[${AR}]+(?:[ \\u00a0]+[${AR}]+)*`, 'g');
/** Mot arabe de la couverture : le terme du glossaire présent dans le titre ou le nom du module, sinon le mot écrit « العربية (translittération) » dans le résumé, sinon l'arabe du titre. Vide si rien n'est sûr. */
export function coverWord({ title, module = '', terms = [], text = '' }) {
  const bare = s => letters(s).replace(/^(al|ar|as|at|an|ad|az|ash)(?=\p{L}{4})/u, ''), own = String(title).match(ARABIC);
  const pairs = [...terms.filter(t => t.ok && t.ar).map(t => [t.fr, t.ar]), ...[...String(text).replace(/\*/g, '').matchAll(new RegExp(`([${AR}]+(?: [${AR}]+)?) ?\\(([^)]{3,30})\\)`, 'g'))].map(m => [m[2], m[1]])];
  for (const place of [title, module]) { const hit = pairs.find(([fr]) => bare(fr).length > 2 && letters(place).includes(bare(fr))); if (hit) return hit[1].trim(); }
  return own ? own[0] : '';
}
