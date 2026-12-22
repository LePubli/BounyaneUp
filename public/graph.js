/* Regroupe les notions en familles : celles qui sont très reliées entre elles forment une famille (modularité, fusion pas à pas). */

/**
 * @param {string[]} keys   notions
 * @param {[string, string][]} links   liens entre notions
 * @param {number} max   nombre de familles colorées ; les plus petites restent sans famille
 * @returns {string[][]}   familles, de la plus grande à la plus petite
 */
export function families(keys, links, max = 8) {
  const group = new Map(keys.map(k => [k, { list: [k], deg: 0, near: new Map() }]));
  const all = new Set(group.values()); let m = 0;
  for (const [a, b] of links) {
    const x = group.get(a), y = group.get(b); if (!x || !y || x === y) continue;
    m++; x.deg++; y.deg++; x.near.set(y, (x.near.get(y) || 0) + 1); y.near.set(x, (y.near.get(x) || 0) + 1);
  }
  for (;;) {
    let best = null, gain = -Infinity;
    for (const x of all) for (const [y, n] of x.near) { const g = n / m - x.deg * y.deg / (2 * m * m); if (g > gain) { gain = g; best = [x, y]; } }
    // au-delà du regroupement naturel, on continue seulement pour ne pas dépasser le nombre de couleurs
    if (!best || (gain <= 0 && [...all].filter(g => g.list.length > 1).length <= max)) break;
    const [x, y] = best;
    x.list.push(...y.list); x.deg += y.deg; all.delete(y); x.near.delete(y);
    for (const [z, n] of y.near) if (z !== x) { x.near.set(z, (x.near.get(z) || 0) + n); z.near.set(x, x.near.get(z)); z.near.delete(y); }
  }
  return [...all].map(g => g.list).filter(l => l.length > 1).sort((a, b) => b.length - a.length).slice(0, max);
}
