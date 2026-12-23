/* Pages ouvertes sans être connecté : connexion, inscription et mot de passe oublié. Elles s'affichent dans #login, par-dessus l'appli.
   Il n'y a qu'un compte (server/account.js) : l'inscription se ferme dès qu'il existe. */
import { NAME, NAME_AR, LOGO, MARK } from './brand.js';

const PAGES = { '#/connexion': 'login', '#/inscription': 'signup', '#/mot-de-passe': 'reset' };
const HASH = { login: '#/connexion', signup: '#/inscription', reset: '#/mot-de-passe' };
const POINTS = [['mic', 'Écoute ton cours', 'Il est transcrit en direct, et le son est gardé sur ton serveur.'], ['spark', 'Comprends l’essentiel', 'Résumé, chapitres, glossaire et liens entre les notions.'], ['cards', 'Retiens dans la durée', 'Fiches, quiz et une dose de révision chaque jour.']];

/** @param {{ h: Function, icon: Function, api: Function, onEnter: () => void }} app   onEnter est appelé une fois la session ouverte */
export function createAuth({ h, icon, api, onEnter }) {
  const box = document.getElementById('login');
  let back = '', state = null;   // back : page demandée avant la connexion

  /** Champ avec étiquette ; un mot de passe a un bouton pour l'afficher. */
  function field(label, props, hint) {
    const input = h('input', { required: true, ...props }), eye = props.type !== 'password' ? null
      : h('button', { type: 'button', class: 'eye', 'aria-label': 'Afficher le mot de passe', 'aria-pressed': 'false', onclick: () => { const on = input.type === 'password'; input.type = on ? 'text' : 'password'; eye.setAttribute('aria-pressed', String(on)); eye.replaceChildren(icon(on ? 'eyeoff' : 'eye', 18)); input.focus(); } }, icon('eye', 18));
    return [input, h('label', { class: 'field' }, h('span', {}, label), h('div', { class: 'inwrap' }, input, eye), hint ? h('small', { class: 'mute' }, hint) : null)];
  }
  const link = (page, label) => h('a', { href: HASH[page] }, label);

  /** Formulaire : fields est une liste de [champ, bloc], send renvoie la promesse de l'envoi. */
  function page(title, sub, fields, button, send, ...after) {
    const err = h('div', { class: 'autherr', role: 'alert' }), go = h('button', { class: 'btn pri wide' }, button);
    const form = h('form', { class: 'authform', onsubmit: async e => {
      e.preventDefault(); err.textContent = ''; go.disabled = true;
      try { await send(); close(); } catch (x) { err.textContent = x.message; go.disabled = false; }
    } }, h('h1', {}, title), h('p', { class: 'mute' }, sub), fields.map(f => f[1]), err, go, after);
    return form;
  }
  const newPassword = label => field(label, { type: 'password', autocomplete: 'new-password', minlength: 8, maxlength: 200 }, '8 caractères au minimum.');
  const post = (path, body) => api(path, { method: 'POST', body });

  const VIEWS = {
    login() {
      const mail = field('E-mail', { type: 'email', autocomplete: 'username' }), pw = field('Mot de passe', { type: 'password', autocomplete: 'current-password' }), keep = h('input', { type: 'checkbox', checked: true });
      return page('Content de te revoir', 'Connecte-toi pour retrouver tes cours.', [mail, pw, [keep, h('div', { class: 'authrow' }, h('label', {}, keep, 'Rester connecté'), link('reset', 'Mot de passe oublié ?'))]], 'Se connecter',
        () => post('/api/login', { email: mail[0].value, password: pw[0].value, keep: keep.checked }));
    },
    signup() {
      if (state.account) return h('div', { class: 'authform' }, h('h1', {}, 'Inscriptions fermées'), h('p', { class: 'mute' }, 'Cet espace a déjà son compte. Connecte-toi pour retrouver tes cours.'), h('a', { class: 'btn pri wide', href: HASH.login }, 'Se connecter'));
      const name = field('Nom', { autocomplete: 'name', maxlength: 80 }), mail = field('E-mail', { type: 'email', autocomplete: 'username' }), pw = newPassword('Mot de passe');
      const code = field('Code du serveur', { type: 'password', autocomplete: 'off' }, 'La valeur d’APP_PASSWORD dans DockPanel. Elle prouve que ce serveur est à toi.');
      return page('Crée ton compte', 'Une seule fois : ensuite, les inscriptions se ferment.', [name, mail, pw, code], 'Créer mon compte',
        () => post('/api/signup', { name: name[0].value, email: mail[0].value, password: pw[0].value, code: code[0].value }));
    },
    reset() {
      const code = field('Nouveau code du serveur', { type: 'password', autocomplete: 'off' }), pw = newPassword('Nouveau mot de passe'), home = h('p', { class: 'authalt' }, link('login', 'Revenir à la connexion'));
      if (state.canReset) return page('Nouveau mot de passe', 'Le code du serveur a changé : entre sa nouvelle valeur, puis choisis ton mot de passe. Tes cours ne bougent pas.', [code, pw], 'Changer le mot de passe', () => post('/api/reset', { code: code[0].value, password: pw[0].value }), home);
      return h('div', { class: 'authform' }, h('h1', {}, 'Mot de passe oublié'), h('p', { class: 'mute' }, 'Prouve que ce serveur est à toi, puis choisis un nouveau mot de passe. Tes cours ne bougent pas.'),
        h('ol', {}, h('li', {}, 'Dans DockPanel, donne une nouvelle valeur à la variable ', h('code', {}, 'APP_PASSWORD'), '.'), h('li', {}, 'Redéploie l’application.'), h('li', {}, 'Reviens sur cette page : elle te demandera ce code et ton nouveau mot de passe.')),
        h('button', { class: 'btn wide', onclick: async () => { state = null; await show(); } }, 'C’est fait, vérifier'), home);
    }
  };

  const isOpen = () => !box.hidden;
  function close() {
    box.hidden = true; box.replaceChildren(); state = null;
    history.replaceState(null, '', back || '#/'); onEnter();
  }
  /** Ouvre la page demandée par l'adresse ; sans compte, c'est toujours l'inscription. */
  async function show() {
    if (!PAGES[location.hash] && !isOpen()) back = location.hash;
    box.hidden = false;
    try { state = state || await fetch('/api/session').then(r => { if (!r.ok) throw new Error(); return r.json(); }); }
    catch { state = null; box.replaceChildren(h('div', { class: 'authcard one' }, h('div', { class: 'authform' }, h('h1', {}, 'Serveur injoignable'), h('p', { class: 'mute' }, 'Vérifie ta connexion Internet, puis réessaie.'), h('button', { class: 'btn pri wide', onclick: show }, 'Réessayer')))); return; }
    const view = state.account ? PAGES[location.hash] || 'login' : 'signup';
    if (location.hash !== HASH[view]) history.replaceState(null, '', HASH[view]);
    box.replaceChildren(h('div', { class: 'authcard' },
      h('aside', { class: 'authside' }, h('img', { class: 'authmark', src: MARK, alt: '' }), h('b', { class: 'authname' }, NAME, h('span', { lang: 'ar', dir: 'rtl' }, NAME_AR)), h('p', {}, 'Le voyage vers le savoir, un cours après l’autre.'),
        h('ul', {}, POINTS.map(([ic, t, d]) => h('li', {}, icon(ic, 20), h('div', {}, h('b', {}, t), h('span', {}, d)))))),
      h('div', { class: 'authmain' }, h('img', { class: 'authlogo', src: LOGO, alt: NAME, width: 320, height: 250 }), VIEWS[view]())));
    setTimeout(() => box.querySelector('input')?.focus(), 50);
  }
  return { show: () => { if (!isOpen()) show(); }, isOpen, onHash: show, field };
}
