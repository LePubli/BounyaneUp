/* Pages ouvertes sans être connecté : connexion, inscription et mot de passe oublié. Elles s'affichent dans #login, par-dessus l'appli.
   Le premier compte est celui de la personne qui gère les cours (server/account.js). Les suivants sont des élèves : avec un code d'invitation ils entrent tout de suite, sans code ils font une demande que le compte principal valide (server/members.js).
   Liens envoyés aux élèves : #/inscription/<code d'invitation>, #/mot-de-passe/<jeton> et #/partage/<code>, qui ouvre un module sans compte. */
import { NAME, NAME_AR, LOGO, MARK } from './brand.js';
import { ruleText } from './access.js';

const PAGES = { connexion: 'login', inscription: 'signup', 'mot-de-passe': 'reset', partage: 'share' };
const HASH = { login: '#/connexion', signup: '#/inscription', reset: '#/mot-de-passe', share: '#/partage' };
const place = () => { const [name, code] = location.hash.replace(/^#\/?/, '').split('/'); return { page: Object.hasOwn(PAGES, name) ? PAGES[name] : '', code: code || '' }; };
/** L'adresse mène à une page d'entrée : un visiteur sans compte doit quitter sa session pour l'ouvrir. */
export const isAuthPage = () => ['login', 'signup', 'reset'].includes(place().page);
/** Code d'invitation, tapé seul ou collé avec tout son lien. */
export const inviteCode = s => s.trim().split('/').pop().toUpperCase().replace(/[^A-Z0-9]/g, '');
const POINTS = [['mic', 'Retrouve tes cours', 'Transcrits, résumés et rangés par module.'], ['spark', 'Comprends l’essentiel', 'Résumé, chapitres, glossaire et liens entre les notions.'], ['cards', 'Retiens dans la durée', 'Fiches, quiz et une dose de révision chaque jour.']];

/** @param {{ h: Function, icon: Function, api: Function, onEnter: () => void }} app   onEnter est appelé une fois la session ouverte */
export function createAuth({ h, icon, api, onEnter }) {
  const box = document.getElementById('login');
  let back = '', shareError = '', state = null, invite = null;   // back : page demandée avant la connexion ; invite : { code, module, subject, by } ou { code, error }

  /** Champ avec étiquette ; un mot de passe a un bouton pour l'afficher. */
  function field(label, props, hint) {
    const input = h('input', { required: true, ...props }), eye = props.type !== 'password' ? null
      : h('button', { type: 'button', class: 'eye', 'aria-label': 'Afficher le mot de passe', 'aria-pressed': 'false', onclick: () => { const on = input.type === 'password'; input.type = on ? 'text' : 'password'; eye.setAttribute('aria-pressed', String(on)); eye.replaceChildren(icon(on ? 'eyeoff' : 'eye', 18)); input.focus(); } }, icon('eye', 18));
    return [input, h('label', { class: 'field' }, h('span', {}, label), h('div', { class: 'inwrap' }, input, eye), hint ? h('small', { class: 'mute' }, hint) : null)];
  }
  const link = (page, label) => h('a', { href: HASH[page] }, label);

  /** Formulaire : fields est une liste de [champ, bloc], send renvoie la promesse de l'envoi. Si elle donne un bloc, il remplace le formulaire et la session reste fermée. */
  function page(title, sub, fields, button, send, ...after) {
    const err = h('div', { class: 'autherr', role: 'alert' }), go = h('button', { class: 'btn pri wide' }, button);
    const form = h('form', { class: 'authform', onsubmit: async e => {
      e.preventDefault(); err.textContent = ''; go.disabled = true;
      try { const next = await send(); if (next) form.replaceWith(next); else close(); } catch (x) { err.textContent = x.message; go.disabled = false; }
    } }, h('h1', {}, title), h('p', { class: 'mute' }, sub), fields.map(f => f[1]), err, go, after);
    return form;
  }
  const newPassword = label => field(label, { type: 'password', autocomplete: 'new-password', minlength: 8, maxlength: 200 }, '8 caractères au minimum.');
  const post = (path, body) => api(path, { method: 'POST', body }).then(() => null);
  const notice = (title, text, ...after) => h('div', { class: 'authform' }, h('h1', {}, title), h('p', {}, text), after);

  const VIEWS = {
    login() {
      const mail = field('E-mail', { type: 'email', autocomplete: 'username' }), pw = field('Mot de passe', { type: 'password', autocomplete: 'current-password' }), keep = h('input', { type: 'checkbox', checked: true });
      return page('Content de te revoir', invite?.module ? 'Connecte-toi pour rejoindre « ' + invite.module + ' ».' : 'Connecte-toi pour retrouver tes cours.', [mail, pw, [keep, h('div', { class: 'authrow' }, h('label', {}, keep, 'Rester connecté'), link('reset', 'Mot de passe oublié ?'))]], 'Se connecter',
        () => post('/api/login', { email: mail[0].value, password: pw[0].value, keep: keep.checked }), h('p', { class: 'authalt' }, 'Pas encore de compte ? ', h('a', { href: HASH.signup + (invite?.module ? '/' + invite.code : '') }, 'S’inscrire')));
    },
    signup() {
      const name = field('Nom', { autocomplete: 'name', maxlength: 80 }), mail = field('E-mail', { type: 'email', autocomplete: 'username' }), pw = newPassword('Mot de passe');
      if (state.account) {
        const inv = field(state.open ? 'Code d’invitation (facultatif)' : 'Code d’invitation', { autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', required: !state.open, value: invite?.module ? invite.code : '' }, 'Il est dans le lien que tu as reçu. Tu peux aussi coller le lien entier.' + (state.open ? ' Sans code, ta demande est envoyée à la personne qui gère les cours.' : ''));
        const guest = invite?.module && h('div', { class: 'authinv' }, icon('book', 20), h('div', {}, h('b', { dir: 'auto' }, invite.module), h('span', { dir: 'auto' }, [invite.subject, 'invitation de ' + invite.by, invite.rule?.until ? 'accès ' + ruleText(invite.rule) : invite.rule?.days ? 'accès pendant ' + ruleText(invite.rule) : ''].filter(Boolean).join(' · '))));
        const form = page('Crée ton compte', invite?.module ? 'Tu es invité à rejoindre ce module.' : state.open ? 'Avec une invitation, tu entres tout de suite. Sinon, ton compte sera d’abord validé.' : 'Il faut une invitation : demande le lien à la personne qui gère tes cours.', [...(guest ? [[null, guest]] : []), name, mail, pw, ...(guest ? [] : [inv])], 'M’inscrire',
          async () => {
            const r = await api('/api/signup', { method: 'POST', body: { name: name[0].value, email: mail[0].value, password: pw[0].value, code: guest ? invite.code : inviteCode(inv[0].value) } }); invite = null;
            return r.pending && notice('Demande envoyée', 'La personne qui gère les cours doit valider ton compte. Ensuite, connecte-toi avec ton e-mail et le mot de passe que tu viens de choisir.', h('p', { class: 'authalt' }, link('login', 'Aller à la connexion')));
          }, h('p', { class: 'authalt' }, 'Déjà un compte ? ', link('login', 'Se connecter')));
        if (invite?.error) form.querySelector('.autherr').textContent = invite.error;
        return form;
      }
      const code = field('Code du serveur', { type: 'password', autocomplete: 'off' }, 'La valeur d’APP_PASSWORD dans DockPanel. Elle prouve que ce serveur est à toi.');
      return page('Crée ton compte', 'C’est le compte qui gère les cours. Tes élèves s’inscriront ensuite avec un lien d’invitation.', [name, mail, pw, code], 'Créer mon compte',
        () => post('/api/signup', { name: name[0].value, email: mail[0].value, password: pw[0].value, code: code[0].value }));
    },
    /** Le lien s'ouvre tout seul (voir show) : cette page ne sert que s'il est fermé. */
    share: () => notice('Ce lien ne s’ouvre pas', shareError, h('p', { class: 'authalt' }, 'Tu as un compte ? ', link('login', 'Se connecter'))),
    reset() {
      const token = place().code;
      if (token) { const next = newPassword('Nouveau mot de passe'); return page('Nouveau mot de passe', 'Choisis ton nouveau mot de passe. Ce lien ne sert qu’une fois.', [next], 'Changer le mot de passe', () => post('/api/reset', { token, password: next[0].value }), h('p', { class: 'authalt' }, link('login', 'Revenir à la connexion'))); }
      const code = field('Nouveau code du serveur', { type: 'password', autocomplete: 'off' }), pw = newPassword('Nouveau mot de passe'), home = h('p', { class: 'authalt' }, link('login', 'Revenir à la connexion'));
      if (state.canReset) return page('Nouveau mot de passe', 'Le code du serveur a changé : entre sa nouvelle valeur, puis choisis ton mot de passe. Tes cours ne bougent pas.', [code, pw], 'Changer le mot de passe', () => post('/api/reset', { code: code[0].value, password: pw[0].value }), home);
      return h('div', { class: 'authform' }, h('h1', {}, 'Mot de passe oublié'), h('p', {}, h('b', {}, 'Tu es élève ? '), 'Demande un lien de nouveau mot de passe à la personne qui t’a invité. Ta progression ne bouge pas.'), h('p', { class: 'mute' }, h('b', {}, 'Tu gères ce serveur ? '), 'Suis ces étapes. Tes cours ne bougent pas.'),
        h('ol', {}, h('li', {}, 'Dans DockPanel, donne une nouvelle valeur à la variable ', h('code', {}, 'APP_PASSWORD'), '.'), h('li', {}, 'Redéploie l’application.'), h('li', {}, 'Reviens sur cette page : elle te demandera ce code et ton nouveau mot de passe.')),
        h('button', { class: 'btn wide', onclick: async () => { state = null; await show(); } }, 'C’est fait, vérifier'), home);
    }
  };

  const isOpen = () => !box.hidden;
  function close() {
    box.hidden = true; box.replaceChildren(); state = null;
    // connecté avec un compte existant après avoir ouvert une invitation : l'appli rejoint le module (route #/inscription/<code>)
    history.replaceState(null, '', invite?.module ? HASH.signup + '/' + invite.code : back || '#/'); invite = null; onEnter();
  }
  /** Ouvre la page demandée par l'adresse ; sans compte, c'est toujours l'inscription. */
  async function show() {
    const at = place();
    if (!at.page && !isOpen()) back = location.hash;
    box.hidden = false;
    try { state = state || await fetch('/api/session').then(r => { if (!r.ok) throw new Error(); return r.json(); }); }
    catch { state = null; box.replaceChildren(h('div', { class: 'authcard one' }, h('div', { class: 'authform' }, h('h1', {}, 'Serveur injoignable'), h('p', { class: 'mute' }, 'Vérifie ta connexion Internet, puis réessaie.'), h('button', { class: 'btn pri wide', onclick: show }, 'Réessayer')))); return; }
    if (at.page === 'share' && state.account) {
      try { const { moduleId } = await api('/api/guest', { method: 'POST', body: { code: at.code } }); back = '#/m/' + moduleId; invite = null; return close(); } catch (e) { shareError = e.message; }
    }
    const view = state.account ? at.page || 'login' : 'signup';
    if (at.page !== view) history.replaceState(null, '', HASH[view]);
    if (view === 'signup' && state.account && at.code && at.code !== invite?.code) {
      invite = await api('/api/invites/' + encodeURIComponent(at.code)).then(r => ({ code: at.code, ...r }), e => ({ code: at.code, error: e.message }));
      if (place().code !== at.code) return;   // une autre page a été ouverte entre-temps
    }
    box.replaceChildren(h('div', { class: 'authcard' },
      h('aside', { class: 'authside' }, h('img', { class: 'authmark', src: MARK, alt: '' }), h('b', { class: 'authname' }, NAME, h('span', { lang: 'ar', dir: 'rtl' }, NAME_AR)), h('p', {}, 'Le voyage vers le savoir, un cours après l’autre.'),
        h('ul', {}, POINTS.map(([ic, t, d]) => h('li', {}, icon(ic, 20), h('div', {}, h('b', {}, t), h('span', {}, d)))))),
      h('div', { class: 'authmain' }, h('img', { class: 'authlogo', src: LOGO, alt: NAME, width: 320, height: 250 }), VIEWS[view]())));
    setTimeout(() => box.querySelector('input')?.focus(), 50);
  }
  return { show: () => { if (!isOpen()) show(); }, isOpen, onHash: show, field };
}
