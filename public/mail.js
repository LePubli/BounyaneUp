/* Onglet « E-mails » de « Mon compte » : la boîte qui envoie les e-mails aux élèves. Serveur : server/mail.js. */

// Réglages relevés le 28/12/2026.
const SERVICES = {
  gmail: { name: 'Gmail', host: 'smtp.gmail.com', port: 465, user: 'Ton adresse Gmail', pass: 'Mot de passe d’application',
    steps: [['Active la validation en deux étapes de ton compte Google.', 'https://myaccount.google.com/security'], ['Crée un mot de passe d’application, nommé « Rihla ».', 'https://myaccount.google.com/apppasswords'], ['Colle ici les 16 lettres affichées. Ton mot de passe habituel ne marche pas.']] },
  brevo: { name: 'Brevo', host: 'smtp-relay.brevo.com', port: 587, user: 'Identifiant SMTP', pass: 'Clé SMTP', sender: true,
    steps: [['Crée un compte gratuit, puis valide ton adresse d’expéditeur.', 'https://www.brevo.com/free-smtp-server'], ['Dans les réglages SMTP, copie l’identifiant et crée une clé SMTP.']] },
  other: { name: 'Autre boîte', host: '', port: 465, user: 'Identifiant (souvent l’adresse e-mail)', pass: 'Mot de passe', sender: true, server: true,
    steps: [['Le serveur d’envoi (SMTP) et le port sont dans l’aide de ton hébergeur d’e-mails.']] }
};

/** @param {{ h: Function, icon: Function, api: Function, flash: Function, field: Function, meta: object, redraw: () => void }} app   redraw redessine la page si elle est encore affichée */
export function createMailPage({ h, icon, api, flash, field, meta, redraw }) {
  let data = null, error = '', kind = 'gmail';
  const take = d => { data = d; error = ''; meta.mail = d.on; redraw(); };
  const load = () => api('/api/mail').then(take, e => { error = e.message; redraw(); });

  function connectForm() {
    const s = SERVICES[kind], err = h('div', { class: 'autherr', role: 'alert' }), go = h('button', { class: 'btn pri' }, 'Connecter et envoyer un essai');
    const [host, fHost] = field('Serveur d’envoi', { placeholder: 'smtp.exemple.fr', autocomplete: 'off', value: s.host }), [port, fPort] = field('Port', { type: 'number', min: 1, max: 65535, value: s.port }, '465 ou 587.');
    const [user, fUser] = field(s.user, { type: s.sender ? 'text' : 'email', autocomplete: 'off' }), [pass, fPass] = field(s.pass, { type: 'password', autocomplete: 'off' }, 'Il reste sur ton serveur et ne s’affiche plus jamais ici.'), [from, fFrom] = field('Adresse d’expéditeur', { type: 'email', autocomplete: 'off' }, 'Celle que tes élèves verront.');
    return h('form', { onsubmit: async e => {
      e.preventDefault(); err.textContent = ''; go.disabled = true; go.textContent = 'Envoi de l’essai…';
      try { take(await api('/api/mail', { method: 'POST', body: { host: host.value, port: +port.value, user: user.value, pass: pass.value, from: s.sender ? from.value : user.value, site: location.origin } })); flash('Boîte connectée. Un e-mail d’essai vient de partir vers ton adresse.'); }
      catch (x) { err.textContent = x.message; go.disabled = false; go.textContent = 'Connecter et envoyer un essai'; }
    } }, h('div', { class: 'row' }, Object.entries(SERVICES).map(([k, x]) => h('button', { type: 'button', class: 'chipbtn' + (k === kind ? ' on' : ''), 'aria-pressed': String(k === kind), onclick: () => { kind = k; redraw(); } }, x.name))),
      h('ol', { class: 'mailsteps' }, s.steps.map(([text, url]) => h('li', {}, text, url ? [' ', h('a', { href: url, target: '_blank', rel: 'noopener' }, 'Ouvrir la page')] : null))),
      h('div', { class: 'grow2' }, s.server ? [fHost, fPort] : null, fUser, fPass, s.sender ? fFrom : null), err, h('div', { class: 'row', style: 'margin-top:14px' }, go));
  }
  function view() {
    if (!data) { if (!error) load(); return [h('div', { class: 'card empty' }, error ? [h('p', {}, error), h('button', { class: 'btn', onclick: () => { error = ''; load(); redraw(); } }, 'Réessayer')] : h('span', { class: 'spin' }))]; }
    return [h('div', { class: 'card' }, h('h2', {}, 'E-mails envoyés à tes élèves'), h('p', { class: 'mute' }, 'Un e-mail part quand tu crées ou valides un compte, quand un élève s’inscrit avec une invitation et quand tu envoies un nouveau mot de passe. Toi, tu en reçois un quand quelqu’un demande un compte.'),
      data.on ? h('div', { class: 'row mailon' }, h('span', { class: 'chip ok' }, icon('check', 13), 'Connectée'), h('b', { class: 'grow' }, data.from), h('span', { class: 'mute small' }, data.host + ' · port ' + data.port),
        h('button', { class: 'btn sm ghost danger', onclick: async () => { if (confirm('Retirer cette boîte et effacer son mot de passe du serveur ?')) try { take(await api('/api/mail', { method: 'DELETE' })); flash('Boîte retirée. Plus aucun e-mail ne part.'); } catch (e) { flash(e.message); } } }, 'Retirer')) : connectForm())];
  }
  return { view, refresh: () => { data = null; error = ''; } };
}
