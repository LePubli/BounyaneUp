/* Suivi : où en est chaque notion, d'après les fiches et les examens qui en parlent, et jours de pratique de la semaine. */
const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const stems = s => fold(s).split(' ').filter(w => w.length > 2).map(w => w.length > 4 ? w.replace(/(?:s|x)$/, '') : w);
/** Le texte parle-t-il de la notion ? Tous les mots importants de son nom doivent y être. */
export function mentions(text, name) {
  const words = stems(name); if (!words.length) return false;
  const inText = new Set(stems(text)); return words.every(w => inText.has(w));
}

/**
 * État d'une notion : { state, cards } avec state = 'weak' (ratée), 'new' (jamais révisée), 'solid' (acquise) ou 'going' (en cours).
 * @param {string} name   notion
 * @param {object[]} cards   fiches des cours où elle apparaît
 * @param {string[]} wrong   questions ratées au dernier examen de ses modules
 */
export function conceptState(name, cards, wrong = []) {
  const own = cards.filter(k => mentions(k.q + ' ' + k.a, name)), seen = own.filter(k => k.due);
  const state = seen.some(k => !k.box) || wrong.some(q => mentions(q, name)) ? 'weak' : !seen.length ? 'new' : seen.length === own.length && own.every(k => k.box >= 3) ? 'solid' : 'going';
  return { state, cards: own.length };
}

/** Les 7 jours de la semaine en cours, du lundi au dimanche. */
export function weekOf(now = new Date()) {
  const back = (now.getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - back + i));
}
