'use strict';
// Règles de révision, identiques pour le compte principal (server.js) et pour les élèves (student.js) : fiches espacées, scores, jours cochés.
const STEP = [1, 2, 4, 8, 16, 32], DAY = 864e5;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Fiche réussie : elle revient plus tard. Fiche ratée : elle revient demain. */
function gradeCard(card, ok) {
  if (ok) { card.box = Math.min(5, (card.box || 0) + 1); card.due = Date.now() + STEP[card.box] * DAY; }
  else { card.box = 0; card.miss = (card.miss || 0) + 1; card.due = Date.now() + DAY; }
}
/** Ajoute une fiche au compte du jour ; 120 jours gardés. */
function countReview(activity) {
  const d = new Date(), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  activity[k] = (activity[k] || 0) + 1;
  const keys = Object.keys(activity).sort(); while (keys.length > 120) delete activity[keys.shift()];
}
/** Remet une fiche à zéro : elle redevient nouvelle, donc à revoir tout de suite. */
function clearCard(card) { card.box = 0; card.due = 0; delete card.miss; }
/** Cours visés par une remise à zéro { course | module, cards, quiz }, parmi ceux que la personne peut voir ; null si la demande est incomplète. */
const resetTargets = (list, b) => (b.course || b.module) && (b.cards === true || b.quiz === true) ? list.filter(c => b.course ? c.id === b.course : c.moduleId === b.module) : null;
/** Score d'un quiz, ou null s'il est impossible. */
function quizEntry(c, { score }) {
  const total = ((c.analysis && c.analysis.quiz) || []).length;
  return total && Number.isInteger(score) && score >= 0 && score <= total ? { at: Date.now(), score, total } : null;
}
/** Corrige un examen ; null si les réponses portent sur un examen remplacé depuis. */
function examEntry(mo, { at, answers }) {
  const qs = (mo.exam && mo.exam.questions) || [];
  if (at !== (mo.exam && mo.exam.at) || !Array.isArray(answers) || answers.length !== qs.length) return null;
  const wrong = qs.filter((q, i) => q.answer !== answers[i]);
  return { at: Date.now(), score: qs.length - wrong.length, total: qs.length, wrong: wrong.map(q => ({ q: q.q, course: q.course })) };
}
/** Coche ou décoche un jour ; « day » doit déjà respecter DAY_RE. */
const setDay = (days, { day, on }) => [...days.filter(d => d !== day), ...(on ? [day] : [])].sort().slice(-400);

module.exports = { gradeCard, countReview, clearCard, resetTargets, quizEntry, examEntry, setDay, DAY_RE };
