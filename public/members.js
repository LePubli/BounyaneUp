/* Page « Élèves » du compte principal : durée d'accès et lien d'invitation de chaque module, accès de chaque élève, nouveau mot de passe, partage du son. Serveur : server/members.js. */
import { day, durationPicker } from './access.js';

const linkTo = (page, code) => location.origin + '/#/' + page + '/' + code;

/** @param {{ h: Function, icon: Function, api: Function, flash: Function, modal: Function, meta: object, toValidate: () => Node, redraw: () => void }} app   toValidate : carte des notes proposées par les élèves ; redraw redessine la page si elle est encore affichée */
export function createMembers({ h, icon, api, flash, modal, meta, toValidate, redraw }) {
  let data = null, error = '', giving = null;   // giving : { id, moduleId, rule }, l'accès en train d'être donné
  const load = () => api('/api/members').then(d => { data = d; error = ''; redraw(); }, e => { error = e.message; redraw(); });
  const call = async (path, method, body) => { try { data = await api('/api/members' + path, { method, body }); redraw(); return true; } catch (e) { flash(e.message); redraw(); return false; } };

  /** Lien à copier ou à partager depuis un téléphone. */
  function linkBox(url, text) {
    const input = h('input', { class: 'sub-in grow', readonly: true, value: url, 'aria-label': 'Lien à envoyer', onfocus: e => e.target.select() });
    const copy = async () => { try { await navigator.clipboard.writeText(url); flash('Lien copié.'); } catch { input.focus(); flash('Copie le lien sélectionné.'); } };
    return h('div', { class: 'row linkbox' }, input, h('button', { class: 'btn sm pri', onclick: copy }, 'Copier'),
      navigator.share ? h('button', { class: 'btn sm', onclick: () => navigator.share({ text, url }).catch(() => {}) }, 'Partager') : null);
  }
  /** Bouton qui demande une confirmation avant d'agir. */
  function sure(label, ask, fn) {
    let armed = null;
    const b = h('button', { class: 'btn sm ghost danger', onclick: () => {
      if (armed) { clearTimeout(armed); fn(); return; }
      b.textContent = ask; armed = setTimeout(() => { armed = null; b.textContent = label; }, 3500);
    } }, label);
    return b;
  }

  /** Case « livre du module » : décochée, l'élève garde le livret court et les livrets de cours. */
  const bookBox = mo => h('label', { class: 'row small bookperm' }, h('input', { type: 'checkbox', checked: !!mo.book, onchange: async e => {
    try { mo.book = (await api('/api/meta/modules/' + mo.id, { method: 'PATCH', body: { book: e.target.checked } })).book; flash(mo.book ? 'Les élèves peuvent télécharger le livre de ce module.' : 'Livre fermé aux élèves.'); } catch (er) { e.target.checked = !!mo.book; flash(er.message); } } }), 'Les élèves peuvent télécharger le livre du module');
  function moduleCard() {
    const row = mo => {
      const inv = data.invites.find(x => x.moduleId === mo.id), sj = meta.subjects.find(s => s.id === mo.subjectId), make = () => call('/invites', 'POST', { moduleId: mo.id });
      return h('div', { class: 'mrow' },
        h('div', { class: 'row accrow' }, h('b', { dir: 'auto', class: 'grow' }, mo.name, sj ? h('small', { class: 'mute' }, ' · ' + sj.name) : null),
          h('span', { class: 'mute small' }, 'Accès'), durationPicker({ h, label: 'Durée d’accès à ' + mo.name, rule: data.rules[mo.id] || null, onpick: rule => call('/modules/' + mo.id, 'PATCH', { rule }) }),
          inv ? null : h('button', { class: 'btn sm', onclick: make }, icon('plus', 15), 'Créer un lien')),
        inv ? [linkBox(linkTo('inscription', inv.code), 'Rejoins le module « ' + mo.name + ' » sur Rihla :'),
          h('div', { class: 'row linkfoot' }, h('span', { class: 'mute small grow' }, 'Lien ouvert jusqu’au ' + day(inv.until)), h('button', { class: 'btn sm ghost', onclick: make }, 'Nouveau lien'), h('button', { class: 'btn sm ghost danger', onclick: () => call('/invites/' + inv.code, 'DELETE') }, 'Arrêter'))] : null, bookBox(mo));
    };
    const open = meta.modules.filter(m => !m.closed), shut = meta.modules.filter(m => m.closed);
    return h('div', { class: 'card' }, h('h2', {}, 'Modules'),
      h('p', { class: 'mute' }, 'Choisis combien de temps tes élèves gardent l’accès à chaque module. La durée compte à partir du jour où chacun le rejoint, et la changer vaut aussi pour ceux déjà inscrits. Toi, tu gardes toujours l’accès.'),
      h('p', { class: 'mute' }, 'Le lien d’un module ouvre la page d’inscription. Le même sert à toute la classe pendant 30 jours.'),
      meta.modules.length ? h('div', { class: 'mlist' }, [...open, ...shut].map(row)) : h('p', { class: 'mute' }, 'Crée d’abord un module dans « Mes matières ».'));
  }
  function memberRow(it) {
    const reset = async () => { try {
      const r = await api('/api/members/' + it.id + '/reset', { method: 'POST' });
      modal('Nouveau mot de passe', it.name, h('div', { class: 'guide' }, h('p', { style: 'margin:0' }, 'Envoie ce lien à ' + it.name + '. Il sert une seule fois, jusqu’au ' + day(r.until) + '.'), linkBox(linkTo('mot-de-passe', r.token), 'Choisis ton nouveau mot de passe Rihla :')));
    } catch (e) { flash(e.message); } };
    const set = (moduleId, rule) => call('/' + it.id + '/modules/' + moduleId, 'PATCH', { rule });
    const line = a => { const mo = meta.modules.find(m => m.id === a.id); return mo && h('div', { class: 'row accrow acc' },
      h('span', { class: 'grow' }, h('b', { dir: 'auto' }, mo.name), h('small', { class: a.active ? 'mute' : 'accend' }, a.until ? (a.active ? 'jusqu’au ' : 'terminé le ') + day(a.until) : 'sans limite')),
      durationPicker({ h, label: 'Durée d’accès de ' + it.name + ' à ' + mo.name, rule: a.rule, inherit: data.rules[a.id] || null, onpick: rule => set(a.id, rule) }),
      sure('Retirer', 'Confirmer', () => call('/' + it.id + '/modules/' + a.id, 'DELETE'))); };
    const free = meta.modules.filter(mo => !it.access.some(a => a.id === mo.id)), g = giving?.id === it.id && free.some(mo => mo.id === giving.moduleId) ? giving : null;
    const give = () => g ? h('form', { class: 'row accrow acc', onsubmit: async e => { e.preventDefault(); if (await set(g.moduleId, g.rule)) { giving = null; flash('Accès donné à ' + it.name + '.'); redraw(); } } },
        h('select', { class: 'sel grow', 'aria-label': 'Module à donner à ' + it.name, onchange: e => { giving = { ...g, moduleId: e.target.value }; redraw(); } }, free.map(mo => h('option', { value: mo.id, selected: mo.id === g.moduleId }, mo.name))),
        durationPicker({ h, label: 'Durée de cet accès', rule: g.rule, inherit: data.rules[g.moduleId] || null, onpick: rule => { giving = { ...g, rule }; redraw(); } }),
        h('button', { class: 'btn sm pri', type: 'submit' }, 'Donner'), h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { giving = null; redraw(); } }, 'Annuler'))
      : free.length ? h('button', { class: 'btn sm', onclick: () => { giving = { id: it.id, moduleId: free[0].id, rule: null }; redraw(); } }, icon('plus', 15), 'Donner un accès') : null;
    return h('div', { class: 'mrow member' }, h('div', { class: 'row' }, h('span', { class: 'avatar' }, it.name[0].toUpperCase()),
      h('div', { class: 'ninfo' }, h('b', { dir: 'auto' }, it.name), h('small', { class: 'mute' }, it.email + ' · vu le ' + day(it.seen + 'T12:00:00'))),
      h('button', { class: 'btn sm ghost', onclick: reset }, 'Nouveau mot de passe'), sure('Supprimer', 'Confirmer : tout effacer', () => call('/' + it.id, 'DELETE'))),
    h('div', { class: 'acclist' }, it.access.map(line), give()));
  }
  function view() {
    if (!data) { if (!error) load(); return error ? h('div', { class: 'card empty' }, h('p', {}, error), h('button', { class: 'btn', onclick: () => { error = ''; load(); redraw(); } }, 'Réessayer')) : h('div', { class: 'card empty' }, h('span', { class: 'spin' })); }
    const n = data.members.length;
    return h('div', { class: 'narrow' }, toValidate(), moduleCard(),
      h('div', { class: 'card' }, h('h2', {}, n ? 'Élèves inscrits (' + n + ')' : 'Élèves inscrits'),
        n ? [h('p', { class: 'mute' }, 'Donne un module à un élève, ou choisis une durée rien que pour lui. Elle repart d’aujourd’hui à chaque changement. À la fin, le module se ferme pour lui et sa progression est gardée.'), h('div', { class: 'mlist' }, data.members.map(memberRow))] : h('p', { class: 'mute' }, 'Personne pour l’instant. Les élèves apparaissent ici dès leur inscription.')),
      h('div', { class: 'card' }, h('h2', {}, 'Ce que voient les élèves'),
        h('p', { class: 'mute' }, 'Les cours analysés de leurs modules : résumé, transcription, supports du professeur, fiches, quiz, examen, glossaire. Ils ne voient ni tes notes personnelles, ni tes marqueurs, ni tes scores, mais un résumé peut reprendre des idées de tes notes. Ils peuvent te proposer des notes, mais ne modifient rien sans ton accord et ne lancent pas l’IA.'),
        h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: data.shareAudio, onchange: e => call('', 'PATCH', { shareAudio: e.target.checked }) }), 'Laisser les élèves réécouter le son des cours'),
        h('p', { class: 'mute small', style: 'margin:8px 0 0' }, 'Demande d’abord l’accord de ton professeur : c’est sa voix.')));
  }
  return { view, refresh: () => { data = null; error = ''; giving = null; } };
}
