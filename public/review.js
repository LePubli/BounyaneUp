/* Révision : choix des fiches du jour et date du prochain cours. */
const DAY = 864e5;

/**
 * Fiches à revoir maintenant, les plus utiles d'abord : modules dont un cours approche, puis fiches ratées, puis fiches en retard, puis nouvelles.
 * @param {{ card: object, c: object, i: number }[]} list   toutes les fiches
 * @param {{ now: number, left?: number, soon?: Set<string> }} opt   left : combien en garder ; soon : modules dont le cours approche
 */
export function pickCards(list, { now, left = Infinity, soon = new Set() }) {
  const rank = ({ card, c }) => (soon.has(c.moduleId) ? 0 : 3) + (card.due && !card.box ? 0 : card.due ? 1 : 2);
  return list.filter(x => !x.card.due || x.card.due <= now)
    .map((x, n) => ({ x, n, r: rank(x) }))
    .sort((a, b) => a.r - b.r || (b.x.card.miss || 0) - (a.x.card.miss || 0) || (a.x.card.due || 0) - (b.x.card.due || 0) || a.n - b.n)
    .slice(0, left).map(o => o.x);
}

/** Prochain cours selon les jours de la semaine (0 = dimanche) : { wait: jours d'attente, date }, ou null. Aujourd'hui compte. */
export function nextClass(days, now = new Date()) {
  if (!days || !days.length) return null;
  for (let wait = 0; wait < 7; wait++) { const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + wait); if (days.includes(date.getDay())) return { wait, date }; }
  return null;
}
export const inDays = n => n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : 'dans ' + n + ' jours';
