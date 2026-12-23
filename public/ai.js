/* Onglet « IA » de « Mon compte » : l'IA qui analyse les cours. Claude par défaut ; les autres se connectent avec leur clé. Serveur : server/ai.js. */

// Prix et conditions relevés dans la documentation de chaque service le 23/12/2026. À relire de temps en temps : ils changent.
const INFO = {
  deepseek: { tag: 'Payant, peu cher', keys: 'https://platform.deepseek.com/api_keys', text: 'Tu achètes un crédit d’avance, puis chaque analyse en consomme un peu : de 1 à 10 centimes par cours d’une heure environ (estimation). DeepSeek est une société chinoise : sa politique indique que les données sont traitées et gardées en Chine.' },
  gemini: { tag: 'Gratuit limité', keys: 'https://aistudio.google.com/apikey', text: 'Les modèles Flash sont gratuits, avec des limites. En gratuit, Google se sert de tes cours pour améliorer ses produits. Ses conditions demandent la formule payante pour une appli ouverte à des utilisateurs en Europe, et l’interdisent pour un public de moins de 18 ans.' },
  mistral: { tag: 'Gratuit limité', keys: 'https://console.mistral.ai/api-keys', text: 'La formule gratuite « Experiment » a des limites et demande un numéro de téléphone, sans carte bancaire. En gratuit, tes cours peuvent servir à entraîner ses modèles.' },
  openai: { tag: 'Payant', keys: 'https://platform.openai.com/api-keys', text: 'Chaque analyse est facturée à l’usage. Un abonnement ChatGPT ne suffit pas : l’accès par clé est facturé à part.' },
  openrouter: { tag: 'Gratuit limité', keys: 'https://openrouter.ai/settings/keys', text: 'Un seul compte pour beaucoup de modèles. Ceux marqués « gratuit » acceptent 50 demandes par jour, et une analyse en utilise 4 ou 5. Les autres sont payants.' },
  other: { tag: 'Selon le service', text: 'Toute IA qui accepte le format d’OpenAI, par exemple Ollama installé sur ton propre serveur. La clé est facultative.' }
};

/** @param {{ h: Function, icon: Function, api: Function, flash: Function, field: Function, meta: object, redraw: () => void }} app   redraw redessine la page si elle est encore affichée */
export function createAI({ h, icon, api, flash, field, meta, redraw }) {
  let data = null, error = '', busy = '', opened = '', picked = {};   // busy : IA en cours d'essai ; opened : formulaire ouvert ; picked : modèles choisis, pas encore enregistrés
  const load = () => api('/api/ai').then(d => { data = d; error = ''; redraw(); }, e => { error = e.message; redraw(); });
  const call = async (id, method, body, done) => {
    busy = id; redraw();
    try { data = await api('/api/ai/' + id, { method, body }); meta.ai = data.name; opened = ''; delete picked[id]; flash(done(data)); } catch (e) { flash(e.message); }
    busy = ''; redraw();
  };
  const use = (it, name) => call(it.id, 'PATCH', { active: true, ...(it.models ? { model: picked[it.id] || it.model } : {}) }, () => name + ' analysera tes prochains cours.');

  function connectForm(it) {
    const [url, fUrl] = field('Adresse', { type: 'url', required: it.id === 'other', placeholder: 'https://exemple.fr/v1', value: it.url || '' }), [key, fKey] = field('Clé', { type: 'password', autocomplete: 'off', required: it.id !== 'other' }, 'Elle reste sur ton serveur et ne s’affiche plus jamais ici.');
    const err = h('div', { class: 'autherr', role: 'alert' }), go = h('button', { class: 'btn pri sm' }, 'Connecter');
    // une erreur laisse le formulaire en place, avec ce qui est déjà tapé
    return h('form', { class: 'aiform', onsubmit: async e => {
      e.preventDefault(); err.textContent = ''; go.disabled = true; go.textContent = 'Vérification…';
      try { data = await api('/api/ai/' + it.id, { method: 'POST', body: { key: key.value, url: url.value } }); opened = ''; flash(it.name + ' est connectée. Choisis un modèle, puis « Utiliser ».'); redraw(); }
      catch (x) { err.textContent = x.message; go.disabled = false; go.textContent = 'Connecter'; }
    } },
      INFO[it.id].keys ? h('p', { class: 'mute small' }, 'Crée une clé sur le ', h('a', { href: INFO[it.id].keys, target: '_blank', rel: 'noopener' }, 'site de ' + it.name), ', puis colle-la ici.') : null,
      it.id === 'other' ? fUrl : null, fKey, err, h('div', { class: 'row' }, go, h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { opened = ''; redraw(); } }, 'Annuler')));
  }
  function row(it) {
    const on = data.active === it.id, claude = it.id === 'claude', model = picked[it.id] || it.model, free = m => /(:free|\/free)$/.test(m) ? m + ' (gratuit)' : m;
    const test = async () => { busy = it.id; redraw(); try { const r = await api('/api/ai/' + it.id + '/test', { method: 'POST' }); flash(r.ok ? it.name + ' répond.' : r.error); } catch (e) { flash(e.message); } busy = ''; redraw(); };
    return h('div', { class: 'mrow airow' + (on ? ' on' : '') },
      h('div', { class: 'row' }, h('b', {}, it.name), h('span', { class: 'chip' }, claude ? 'Compris dans ton abonnement' : INFO[it.id].tag), h('span', { class: 'grow' }), on ? h('span', { class: 'chip ok' }, icon('check', 13), 'Utilisée') : null),
      h('p', { class: 'mute small' }, claude ? 'Tes analyses passent par ton abonnement Claude, avec le jeton enregistré sur ton serveur. Rien de plus à payer.' : INFO[it.id].text),
      it.connected && !claude ? h('label', { class: 'field' }, h('span', {}, 'Modèle'), h('select', { class: 'sel', disabled: !!busy, onchange: e => { picked[it.id] = e.target.value; redraw(); } }, it.models.map(m => h('option', { value: m, selected: m === model }, free(m))))) : null,
      opened === it.id ? connectForm(it) : h('div', { class: 'row airowb' },
        !it.connected ? h('button', { class: 'btn sm', disabled: !!busy, onclick: () => { opened = it.id; redraw(); } }, icon('plus', 15), 'Connecter')
          : on && model === it.model ? h('button', { class: 'btn sm', disabled: !!busy, onclick: test }, icon('spark', 15), busy === it.id ? 'Test en cours…' : 'Tester la connexion')
          : h('button', { class: 'btn sm pri', disabled: !!busy, onclick: () => use(it, it.name) }, busy === it.id ? 'Essai en cours…' : on ? 'Utiliser ce modèle' : 'Utiliser ' + it.name),
        it.connected && !claude ? [h('button', { class: 'btn sm ghost', disabled: !!busy, onclick: () => { opened = it.id; redraw(); } }, 'Changer la clé' + (it.hint ? ' ' + it.hint : '')),
          h('button', { class: 'btn sm ghost danger', disabled: !!busy, onclick: () => { if (confirm('Retirer ' + it.name + ' et effacer sa clé du serveur ?')) call(it.id, 'DELETE', undefined, d => it.name + ' est retirée. ' + d.name + ' analyse tes cours.'); } }, 'Retirer')] : null),
      claude ? h('details', { class: 'how2' }, h('summary', {}, 'Ajouter ou changer le jeton'), h('ol', {}, h('li', {}, 'Sur ton PC, lance ', h('code', {}, 'claude setup-token'), ' et connecte-toi à Claude.'), h('li', {}, 'Dans DockPanel, colle le jeton dans la variable ', h('code', {}, 'CLAUDE_CODE_OAUTH_TOKEN'), '.'), h('li', {}, 'Redéploie, puis reviens tester ici.'))) : null);
  }
  function view() {
    if (!data) { if (!error) load(); return [h('div', { class: 'card empty' }, error ? [h('p', {}, error), h('button', { class: 'btn', onclick: () => { error = ''; load(); redraw(); } }, 'Réessayer')] : h('span', { class: 'spin' }))]; }
    return [h('div', { class: 'card' }, h('h2', {}, 'L’IA qui analyse tes cours'), h('p', { class: 'mute' }, 'Une seule est utilisée à la fois. Elle reçoit la transcription, tes notes et les supports du cours, jamais les comptes ni la progression de tes élèves. Tes élèves ne peuvent pas la lancer.'),
      h('div', { class: 'mlist' }, [{ id: 'claude', name: 'Claude', connected: true }, ...data.list].map(row)), h('p', { class: 'mute small', style: 'margin:14px 0 0' }, 'Prix et conditions relevés le 23 décembre 2026. Vérifie-les sur le site du service avant de payer.'))];
  }
  return { view, refresh: () => { data = null; error = ''; opened = ''; picked = {}; } };
}
