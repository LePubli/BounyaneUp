/* Accueil : ce qu'il y a à faire aujourd'hui, le plus utile d'abord. */
const DAY = 864e5;
const sameDay = (t, d) => new Date(t).toDateString() === d.toDateString();

/**
 * @param {object} data
 * @param {object[]} data.modules          modules ouverts : { id, days }
 * @param {object[]} data.courses          cours : { id, moduleId, created, updated }
 * @param {(c: object) => string|null} data.pending   ce qui reste à faire sur un cours : 'resume' (transcription coupée), 'analyze' ou null
 * @param {number} data.due                fiches à revoir aujourd'hui
 * @param {number} [data.proposed]       notes d'élèves à accepter ou à refuser
 * @param {number} [data.asking]         élèves qui demandent un compte
 * @param {boolean} data.practice          une action de mise en pratique n'est pas cochée aujourd'hui
 * @returns {{ kind: string, module?: object, course?: object, n?: number }[]}   jamais vide
 */
export function todayActions({ modules, courses, pending, due, practice, proposed = 0, asking = 0 }, now = new Date()) {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), on = d => m => (m.days || []).includes(d.getDay());
  const recorded = m => courses.some(c => c.moduleId === m.id && sameDay(c.created, now)), today = modules.filter(m => on(now)(m) && !recorded(m));
  const byDate = [...courses].sort((a, b) => b.created - a.created);
  const out = [
    ...today.map(module => ({ kind: 'record', module })),
    ...byDate.filter(c => now - c.created < 14 * DAY && pending(c)).map(course => ({ kind: pending(course), course })),
    ...modules.filter(m => on(tomorrow)(m) && !today.includes(m)).map(module => ({ kind: 'prepare', module }))];
  if (asking) out.push({ kind: 'accounts', n: asking });
  if (proposed) out.push({ kind: 'validate', n: proposed });
  if (due) out.push({ kind: 'review', n: due });
  if (practice) out.push({ kind: 'practice' });
  const last = [...courses].sort((a, b) => (b.updated || b.created) - (a.updated || a.created))[0];
  if (last && !out.some(a => a.course === last)) out.push({ kind: 'continue', course: last });
  return out.length ? out : [{ kind: 'new' }];
}
