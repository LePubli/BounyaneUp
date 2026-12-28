/* Page « Élèves » du compte principal : comptes à valider ou à créer, durée d'accès et liens de chaque module (inscription, ou partage sans compte), accès de chaque élève, nouveau mot de passe, partage du son. Serveur : server/members.js. */
import { day, durationPicker } from './access.js';

const linkTo = (page, code) => location.origin + '/#/' + page + '/' + code;

/** @param {{ h: Function, icon: Function, api: Function, flash: Function, modal: Function, meta: object, toValidate: () => Node, redraw: () => void }} app   toValidate : carte des notes proposées par les élèves ; redraw redessine la page si elle est encore affichée */
export function createMembers({ h, icon, api, flash, modal, meta, toValidate, redraw }) {
  let data = null, error = '', giving = null, adding = null, chosen = {};   // giving : { id, moduleId, rule }, l'accès en train d'être donné ; adding : compte en train d'être créé ; chosen : { <demande>: { moduleId, rule } }
  const take = d => { data = d; meta.asking = d.members.filter(x => x.pending).length; };
  const load = () => api('/api/members').then(d => { take(d); error = ''; redraw(); }, e => { error = e.message; redraw(); });
  const call = async (path, method, body) => { try { const r = await api('/api/members' + path, { method, body }); take(r); redraw(); return r; } catch (e) { flash(e.message); redraw(); return null; } };
  /** Ce qu'est devenu l'e-mail d'un élève, selon la réponse du serveur : 'sent', 'off' ou la raison de l'échec. */
  const mailText = (state, name) => state === 'sent' ? 'Un e-mail vient de partir vers ' + name + '.' : state === 'off' ? 'Aucune boîte d’envoi n’est connectée : préviens ' + name + ' toi-même.' : 'L’e-mail n’est pas parti. ' + state;
  const firstModule = () => (meta.modules.find(m => !m.closed) || meta.modules[0])?.id || '';
  /** Module et durée d'un accès à donner ; onpick reçoit le nouveau choix. */
  const accessFields = (who, pick, list, onpick) => [
    h('select', { class: 'sel grow', 'aria-label': 'Module à donner à ' + who, onchange: e => onpick({ ...pick, moduleId: e.target.value }) }, list.map(mo => h('option', { value: mo.id, selected: mo.id === pick.moduleId }, mo.name)), pick.moduleId ? null : h('option', { value: '', selected: true }, 'Aucun module')),
    pick.moduleId ? durationPicker({ h, label: 'Durée de l’accès de ' + who, rule: pick.rule, inherit: data.rules[pick.moduleId] || null, onpick: rule => onpick({ ...pick, rule }) }) : null];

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
      const inv = data.invites.find(x => x.moduleId === mo.id), sh = data.shares.find(x => x.moduleId === mo.id), sj = meta.subjects.find(s => s.id === mo.subjectId), make = () => call('/invites', 'POST', { moduleId: mo.id }), share = () => call('/shares', 'POST', { moduleId: mo.id });
      return h('div', { class: 'mrow' },
        h('div', { class: 'row accrow' }, h('b', { dir: 'auto', class: 'grow' }, mo.name, sj ? h('small', { class: 'mute' }, ' · ' + sj.name) : null),
          h('span', { class: 'mute small' }, 'Accès'), durationPicker({ h, label: 'Durée d’accès à ' + mo.name, rule: data.rules[mo.id] || null, onpick: rule => call('/modules/' + mo.id, 'PATCH', { rule }) })),
        inv && sh ? null : h('div', { class: 'row linkadd' }, inv ? null : h('button', { class: 'btn sm', onclick: make }, icon('plus', 15), 'Lien d’inscription'), sh ? null : h('button', { class: 'btn sm', onclick: share }, icon('eye', 15), 'Lien sans compte')),
        inv ? [h('b', { class: 'linkname' }, 'Lien d’inscription'), linkBox(linkTo('inscription', inv.code), 'Rejoins le module « ' + mo.name + ' » sur Rihla :'),
          h('div', { class: 'row linkfoot' }, h('span', { class: 'mute small grow' }, 'Lien ouvert jusqu’au ' + day(inv.until)), h('button', { class: 'btn sm ghost', onclick: make }, 'Nouveau lien'), h('button', { class: 'btn sm ghost danger', onclick: () => call('/invites/' + inv.code, 'DELETE') }, 'Arrêter'))] : null,
        sh ? [h('b', { class: 'linkname' }, 'Lien sans compte'), linkBox(linkTo('partage', sh.code), 'Consulte le module « ' + mo.name + ' » sur Rihla, sans compte :'),
          h('div', { class: 'row linkfoot' }, h('span', { class: 'mute small grow' }, sh.until ? 'Ouvert jusqu’au ' + day(sh.until) : 'Ouvert sans limite'), durationPicker({ h, label: 'Durée du lien sans compte de ' + mo.name, rule: sh.until ? { until: sh.until } : null, onpick: rule => call('/shares/' + sh.code, 'PATCH', { rule }) }),
            h('button', { class: 'btn sm ghost', onclick: share }, 'Nouveau lien'), h('button', { class: 'btn sm ghost danger', onclick: () => call('/shares/' + sh.code, 'DELETE') }, 'Arrêter'))] : null, bookBox(mo));
    };
    const open = meta.modules.filter(m => !m.closed), shut = meta.modules.filter(m => m.closed);
    return h('div', { class: 'card' }, h('h2', {}, 'Modules'),
      h('p', { class: 'mute' }, 'Choisis combien de temps tes élèves gardent l’accès à chaque module. La durée compte à partir du jour où chacun le rejoint, et la changer vaut aussi pour ceux déjà inscrits. Toi, tu gardes toujours l’accès.'),
      h('p', { class: 'mute' }, h('b', {}, 'Lien d’inscription : '), 'l’élève crée son compte et entre tout de suite, sans validation. Le même sert à toute la classe pendant 30 jours.'),
      h('p', { class: 'mute' }, h('b', {}, 'Lien sans compte : '), 'toute personne qui l’a peut lire ce module, avec la transcription et les supports PDF, mais sans le son. « Arrêter » coupe l’accès tout de suite.'),
      meta.modules.length ? h('div', { class: 'mlist' }, [...open, ...shut].map(row)) : h('p', { class: 'mute' }, 'Crée d’abord un module dans « Mes matières ».'));
  }
  /** Lien à usage unique pour choisir son mot de passe, à envoyer si l'e-mail n'est pas parti. */
  const passwordLink = (name, title, link, state) => modal(title, name, h('div', { class: 'guide' }, h('p', { style: 'margin:0' }, mailText(state, name) + (state === 'sent' ? ' Tu peux aussi lui envoyer ce lien.' : ' Envoie-lui ce lien.') + ' Il sert à choisir son mot de passe, une seule fois, jusqu’au ' + day(link.until) + '.'), linkBox(linkTo('mot-de-passe', link.token), 'Choisis ton mot de passe Rihla :')));
  /** Demandes de compte faites sans invitation. */
  function askingCard() {
    const list = data.members.filter(x => x.pending); if (!list.length) return null;
    const row = it => {
      const pick = chosen[it.id] || { moduleId: firstModule(), rule: null };
      const accept = async e => { e.preventDefault(); const r = await call('/' + it.id + '/accept', 'POST', pick); if (r) flash('Compte validé. ' + mailText(r.mail, it.name)); };
      return h('form', { class: 'mrow member', onsubmit: accept }, h('div', { class: 'row' }, h('span', { class: 'avatar' }, it.name[0].toUpperCase()), h('div', { class: 'ninfo' }, h('b', { dir: 'auto' }, it.name), h('small', { class: 'mute' }, it.email + ' · demande du ' + day(it.created)))),
        h('div', { class: 'row accrow acc' }, accessFields(it.name, pick, meta.modules, next => { chosen[it.id] = next; redraw(); }), h('button', { class: 'btn sm pri', type: 'submit' }, 'Valider'), sure('Refuser', 'Confirmer', () => call('/' + it.id, 'DELETE'))));
    };
    return h('div', { class: 'card' }, h('h2', {}, 'Comptes à valider (' + list.length + ')'), h('p', { class: 'mute' }, 'Ces personnes se sont inscrites sans invitation. Elles ne voient rien tant que tu n’as pas validé. Refuser efface la demande.'), h('div', { class: 'mlist' }, list.map(row)));
  }
  /** Création d'un compte par le compte principal. */
  function addCard() {
    const open = () => { adding = { name: '', email: '', moduleId: firstModule(), rule: null }; redraw(); };
    if (!adding) return h('button', { class: 'btn', onclick: open }, icon('plus', 17), 'Créer un compte élève');
    const input = (key, label, props) => h('label', { class: 'field' }, h('span', {}, label), h('input', { class: 'sub-in', required: true, value: adding[key], oninput: e => { adding[key] = e.target.value; }, ...props }));
    return h('form', { class: 'mrow addform', onsubmit: async e => {
      e.preventDefault(); const { name } = adding, r = await call('', 'POST', adding);
      if (r) { adding = null; redraw(); passwordLink(name.trim(), 'Compte créé', r.link, r.mail); }
    } }, h('div', { class: 'grow2' }, input('name', 'Nom', { maxlength: 80, autocomplete: 'off', dir: 'auto' }), input('email', 'E-mail', { type: 'email', autocomplete: 'off' })),
      h('div', { class: 'row accrow' }, accessFields('ce nouvel élève', adding, meta.modules, next => { adding = next; redraw(); }), h('button', { class: 'btn sm pri', type: 'submit' }, 'Créer le compte'), h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { adding = null; redraw(); } }, 'Annuler')));
  }
  function memberRow(it) {
    const reset = async () => { try {
      const r = await api('/api/members/' + it.id + '/reset', { method: 'POST' });
      passwordLink(it.name, 'Nouveau mot de passe', r, r.mail);
    } catch (e) { flash(e.message); } };
    const set = (moduleId, rule) => call('/' + it.id + '/modules/' + moduleId, 'PATCH', { rule });
    const line = a => { const mo = meta.modules.find(m => m.id === a.id); return mo && h('div', { class: 'row accrow acc' },
      h('span', { class: 'grow' }, h('b', { dir: 'auto' }, mo.name), h('small', { class: a.active ? 'mute' : 'accend' }, a.until ? (a.active ? 'jusqu’au ' : 'terminé le ') + day(a.until) : 'sans limite')),
      durationPicker({ h, label: 'Durée d’accès de ' + it.name + ' à ' + mo.name, rule: a.rule, inherit: data.rules[a.id] || null, onpick: rule => set(a.id, rule) }),
      sure('Retirer', 'Confirmer', () => call('/' + it.id + '/modules/' + a.id, 'DELETE'))); };
    const free = meta.modules.filter(mo => !it.access.some(a => a.id === mo.id)), g = giving?.id === it.id && free.some(mo => mo.id === giving.moduleId) ? giving : null;
    const give = () => g ? h('form', { class: 'row accrow acc', onsubmit: async e => { e.preventDefault(); if (await set(g.moduleId, g.rule)) { giving = null; flash('Accès donné à ' + it.name + '.'); redraw(); } } },
        accessFields(it.name, g, free, next => { giving = { ...g, ...next }; redraw(); }),
        h('button', { class: 'btn sm pri', type: 'submit' }, 'Donner'), h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { giving = null; redraw(); } }, 'Annuler'))
      : free.length ? h('button', { class: 'btn sm', onclick: () => { giving = { id: it.id, moduleId: free[0].id, rule: null }; redraw(); } }, icon('plus', 15), 'Donner un accès') : null;
    return h('div', { class: 'mrow member' }, h('div', { class: 'row' }, h('span', { class: 'avatar' }, it.name[0].toUpperCase()),
      h('div', { class: 'ninfo' }, h('b', { dir: 'auto' }, it.name), h('small', { class: 'mute' }, it.email + ' · ' + (it.seen ? 'vu le ' + day(it.seen + 'T12:00:00') : it.ready ? 'pas encore venu' : 'n’a pas encore choisi son mot de passe'))),
      h('button', { class: 'btn sm ghost', onclick: reset }, it.ready ? 'Nouveau mot de passe' : 'Renvoyer le lien'), sure('Supprimer', 'Confirmer : tout effacer', () => call('/' + it.id, 'DELETE'))),
    h('div', { class: 'acclist' }, it.access.map(line), give()));
  }
  function view() {
    if (!data) { if (!error) load(); return error ? h('div', { class: 'card empty' }, h('p', {}, error), h('button', { class: 'btn', onclick: () => { error = ''; load(); redraw(); } }, 'Réessayer')) : h('div', { class: 'card empty' }, h('span', { class: 'spin' })); }
    const list = data.members.filter(x => !x.pending), n = list.length;
    return h('div', { class: 'narrow' }, askingCard(), toValidate(),
      h('div', { class: 'card' }, h('h2', {}, n ? 'Élèves inscrits (' + n + ')' : 'Élèves inscrits'),
        n ? [h('p', { class: 'mute' }, 'Donne un module à un élève, ou choisis une durée rien que pour lui. Elle repart d’aujourd’hui à chaque changement. À la fin, le module se ferme pour lui et sa progression est gardée.'), h('div', { class: 'mlist' }, list.map(memberRow))] : h('p', { class: 'mute' }, 'Personne pour l’instant. Crée un compte, ou envoie un lien d’inscription.'),
        addCard(), meta.mail ? null : h('p', { class: 'mute small mailhint' }, 'Aucun e-mail ne part vers tes élèves pour l’instant. ', h('a', { href: '#/account/emails' }, 'Connecter une boîte d’envoi'))),
      moduleCard(),
      h('div', { class: 'card' }, h('h2', {}, 'Inscriptions et droits'),
        h('p', { class: 'mute' }, 'Les cours analysés de leurs modules : résumé, transcription, supports du professeur, fiches, quiz, examen, glossaire. Ils ne voient ni tes notes personnelles, ni tes marqueurs, ni tes scores, mais un résumé peut reprendre des idées de tes notes. Ils peuvent te proposer des notes, mais ne modifient rien sans ton accord et ne lancent pas l’IA.'),
        h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: data.open, onchange: e => call('', 'PATCH', { open: e.target.checked }) }), 'Accepter les demandes de compte sans invitation (tu les valides ici)'),
        h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: data.shareAudio, onchange: e => call('', 'PATCH', { shareAudio: e.target.checked }) }), 'Laisser les élèves réécouter le son des cours'),
        h('p', { class: 'mute small', style: 'margin:8px 0 0' }, 'Demande d’abord l’accord de ton professeur : c’est sa voix.')));
  }
  return { view, refresh: () => { data = null; error = ''; giving = null; adding = null; chosen = {}; } };
}
