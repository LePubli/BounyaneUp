/* Page « Élèves » du compte principal : liens d'invitation, accès aux modules, nouveau mot de passe, partage du son. Serveur : server/members.js. */

const day = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const linkTo = (page, code) => location.origin + '/#/' + page + '/' + code;

/** @param {{ h: Function, icon: Function, api: Function, flash: Function, modal: Function, meta: object, redraw: () => void }} app   redraw redessine la page si elle est encore affichée */
export function createMembers({ h, icon, api, flash, modal, meta, redraw }) {
  let data = null, error = '';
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

  function inviteCard() {
    const row = mo => {
      const inv = data.invites.find(x => x.moduleId === mo.id), sj = meta.subjects.find(s => s.id === mo.subjectId), make = () => call('/invites', 'POST', { moduleId: mo.id });
      return h('div', { class: 'mrow' }, h('div', { class: 'row' }, h('b', { dir: 'auto', style: 'flex:1' }, mo.name, sj ? h('small', { class: 'mute' }, ' · ' + sj.name) : null),
        inv ? [h('span', { class: 'mute small' }, 'Valable jusqu’au ' + day(inv.until)), h('button', { class: 'btn sm ghost', onclick: make }, 'Nouveau lien'), h('button', { class: 'btn sm ghost danger', onclick: () => call('/invites/' + inv.code, 'DELETE') }, 'Arrêter')]
          : h('button', { class: 'btn sm', onclick: make }, icon('plus', 15), 'Créer un lien')),
      inv ? linkBox(linkTo('inscription', inv.code), 'Rejoins le module « ' + mo.name + ' » sur Rihla :') : null);
    };
    const open = meta.modules.filter(m => !m.closed), shut = meta.modules.filter(m => m.closed);
    return h('div', { class: 'card' }, h('h2', {}, 'Inviter'),
      h('p', { class: 'mute' }, 'Envoie le lien d’un module à tes élèves : il ouvre la page d’inscription, puis le module. Le même lien sert à toute la classe pendant 30 jours. En créer un nouveau annule l’ancien.'),
      meta.modules.length ? h('div', { class: 'mlist' }, [...open, ...shut].map(row)) : h('p', { class: 'mute' }, 'Crée d’abord un module dans « Mes matières ».'));
  }
  function memberRow(it) {
    const toggle = mo => call('/' + it.id, 'PATCH', { modules: it.modules.includes(mo.id) ? it.modules.filter(x => x !== mo.id) : [...it.modules, mo.id] });
    const reset = async () => { try {
      const r = await api('/api/members/' + it.id + '/reset', { method: 'POST' });
      modal('Nouveau mot de passe', it.name, h('div', { class: 'guide' }, h('p', { style: 'margin:0' }, 'Envoie ce lien à ' + it.name + '. Il sert une seule fois, jusqu’au ' + day(r.until) + '.'), linkBox(linkTo('mot-de-passe', r.token), 'Choisis ton nouveau mot de passe Rihla :')));
    } catch (e) { flash(e.message); } };
    return h('div', { class: 'mrow member' }, h('div', { class: 'row' }, h('span', { class: 'avatar' }, it.name[0].toUpperCase()),
      h('div', { class: 'ninfo' }, h('b', { dir: 'auto' }, it.name), h('small', { class: 'mute' }, it.email + ' · vu le ' + day(it.seen + 'T12:00:00'))),
      h('button', { class: 'btn sm ghost', onclick: reset }, 'Nouveau mot de passe'), sure('Supprimer', 'Confirmer : tout effacer', () => call('/' + it.id, 'DELETE'))),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Modules ouverts à ' + it.name }, meta.modules.map(mo => { const on = it.modules.includes(mo.id); return h('button', { class: 'chipbtn' + (on ? ' on' : ''), 'aria-pressed': String(on), dir: 'auto', onclick: () => toggle(mo) }, on ? icon('check', 13) : null, mo.name); })));
  }
  function view() {
    if (!data) { if (!error) load(); return error ? h('div', { class: 'card empty' }, h('p', {}, error), h('button', { class: 'btn', onclick: () => { error = ''; load(); redraw(); } }, 'Réessayer')) : h('div', { class: 'card empty' }, h('span', { class: 'spin' })); }
    const n = data.members.length;
    return h('div', { class: 'narrow' }, inviteCard(),
      h('div', { class: 'card' }, h('h2', {}, n ? 'Élèves inscrits (' + n + ')' : 'Élèves inscrits'),
        n ? [h('p', { class: 'mute' }, 'Touche un module pour l’ouvrir ou le fermer à un élève.'), h('div', { class: 'mlist' }, data.members.map(memberRow))] : h('p', { class: 'mute' }, 'Personne pour l’instant. Les élèves apparaissent ici dès leur inscription.')),
      h('div', { class: 'card' }, h('h2', {}, 'Ce que voient les élèves'),
        h('p', { class: 'mute' }, 'Les cours analysés de leurs modules : résumé, transcription, supports du professeur, fiches, quiz, examen, glossaire. Ils ne voient ni tes notes personnelles, ni tes marqueurs, ni tes scores, mais un résumé peut reprendre des idées de tes notes. Ils ne peuvent rien modifier, ni lancer Claude avec ton abonnement.'),
        h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: data.shareAudio, onchange: e => call('', 'PATCH', { shareAudio: e.target.checked }) }), 'Laisser les élèves réécouter le son des cours'),
        h('p', { class: 'mute small', style: 'margin:8px 0 0' }, 'Demande d’abord l’accord de ton professeur : c’est sa voix.')));
  }
  return { view, refresh: () => { data = null; error = ''; } };
}
