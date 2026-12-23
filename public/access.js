/* Durée d'accès à un module : choix proposés et textes, pour la page « Élèves », l'inscription et la vue de l'élève. Règles : server/members.js. */

const DURATIONS = [[0, 'Sans limite'], [7, '1 semaine'], [30, '1 mois'], [90, '3 mois'], [180, '6 mois'], [365, '1 an']];

/** Date en toutes lettres, avec l'année si ce n'est pas celle en cours. */
export const day = t => { const d = new Date(t); return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }); };
/** « 3 mois », « jusqu’au 30 juin 2027 » ou « sans limite ». */
export const ruleText = rule => !rule || rule.days === 0 ? 'sans limite' : rule.until ? 'jusqu’au ' + day(rule.until) : (DURATIONS.find(([n]) => n === rule.days) || [0, rule.days + ' jours'])[1];

/**
 * Liste de durées. « Choisir une date… » la remplace par un calendrier.
 * @param {{ h: Function, label: string, rule: object|null, inherit?: object|null, onpick: (rule: object|null) => void }} o   inherit : durée du module, si « Comme le module » est proposé (choix null)
 */
export function durationPicker({ h, label, rule, inherit, onpick }) {
  const canInherit = inherit !== undefined, days = rule ? rule.days : canInherit ? undefined : 0;
  const pick = v => {
    if (v !== 'date') return onpick(v === 'module' ? null : { days: +v });
    const min = new Date(); min.setMinutes(min.getMinutes() - min.getTimezoneOffset());
    const input = h('input', { type: 'date', class: 'sub-in', min: min.toISOString().slice(0, 10), 'aria-label': label + ' : dernier jour d’accès', onchange: () => { if (input.value >= input.min) onpick({ until: new Date(input.value + 'T23:59:59').getTime() }); } });
    box.replaceChildren(input); input.focus(); try { input.showPicker(); } catch { /* le calendrier s'ouvre alors au clic */ }
  };
  const box = h('span', { class: 'durbox' }, h('select', { class: 'sel', 'aria-label': label, onchange: e => pick(e.target.value) },
    canInherit ? h('option', { value: 'module', selected: !rule }, 'Comme le module (' + ruleText(inherit) + ')') : null,
    rule?.until ? h('option', { value: '', selected: true, disabled: true }, 'Jusqu’au ' + day(rule.until)) : null,
    DURATIONS.map(([n, text]) => h('option', { value: n, selected: days === n }, text)),
    h('option', { value: 'date' }, 'Choisir une date…')));
  return box;
}
