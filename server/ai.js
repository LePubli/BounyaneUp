'use strict';
// L'IA qui lit et analyse les cours. Claude par défaut, avec l'abonnement (CLI `claude -p`) ; une autre si le compte principal la connecte et la choisit.
//   <DATA_DIR>/ai.json   IA choisie, clés et modèles (droits 600, jamais dans les sauvegardes ni renvoyé au navigateur)
// Toutes les autres IA parlent le même format, celui d'OpenAI : POST <adresse>/chat/completions et GET <adresse>/models.
// Un seul réglage pour tout le serveur : init({ dataDir }) le charge au démarrage. Sans init, c'est Claude.
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

/** Erreur à montrer telle quelle. « fatal » : inutile de continuer l'analyse (clé refusée, limite atteinte). */
class AIError extends Error { constructor(message, fatal = false) { super(message); this.fatal = fatal; } }

/* ------------------------------ Claude, avec l'abonnement ------------------------------ */
// Le CLI vient soit d'une installation globale (Docker), soit de node_modules (Git Deploy / Nixpacks).
const LOCAL_CLAUDE = path.join(__dirname, '..', 'node_modules', '.bin', 'claude');
const [CLAUDE_BIN, ...CLAUDE_PREFIX] = (process.env.CLAUDE_BIN || (fs.existsSync(LOCAL_CLAUDE) ? LOCAL_CLAUDE : 'claude')).split(' '); // CLAUDE_BIN sert aux tests
const CLAUDE_MODEL = (process.env.CLAUDE_MODEL || '').trim();

function runOnce(args, prompt, cwd, timeoutMs) {
  return new Promise((resolve, reject) => {
    let child;
    try { child = spawn(CLAUDE_BIN, [...CLAUDE_PREFIX, ...args], { cwd, env: process.env }); }
    catch { return reject(new AIError("Claude Code n'est pas installé dans le conteneur.", true)); }
    let out = '', err = '', done = false;
    const timer = setTimeout(() => { if (!done) { done = true; child.kill('SIGKILL'); reject(new AIError('Claude a mis trop de temps à répondre.')); } }, timeoutMs);
    child.stdout.on('data', d => out += d);
    child.stderr.on('data', d => err += d);
    child.on('error', e => { if (done) return; done = true; clearTimeout(timer); reject(new AIError(e.code === 'ENOENT' ? "Claude Code n'est pas installé dans le conteneur." : 'Impossible de lancer Claude : ' + e.message, true)); });
    child.on('close', code => { if (done) return; done = true; clearTimeout(timer); resolve({ code, out, err }); });
    child.stdin.on('error', () => {});
    child.stdin.end(prompt);
  });
}
async function runClaude(prompt, timeoutMs, doc) {
  const base = ['-p', '--output-format', 'text'];
  if (CLAUDE_MODEL) base.push('--model', CLAUDE_MODEL);
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-'));
  if (doc) {
    const file = 'note.' + doc.ext; fs.writeFileSync(path.join(cwd, file), doc.buf);
    prompt = `Le document est le fichier ${file}, dans le dossier courant. ` + (doc.from ? `Lis seulement les pages ${doc.from} à ${doc.to} avec l'outil Read (paramètre pages : "${doc.from}-${doc.to}").`
      : `Lis-le en entier avec l'outil Read${doc.ext === 'pdf' ? ' (si le PDF dépasse 15 pages, lis-le par tranches de 15 pages avec le paramètre pages)' : ''}.`) + '\n' + prompt;
  }
  try {
    let last = '';
    const variants = doc ? [[...base, '--allowedTools', 'Read'], [...base, '--allowed-tools', 'Read']] : [[...base, '--tools', ''], base];
    for (const args of variants) { // 2e essai si la version ne connaît pas --tools
      const r = await runOnce(args, prompt, cwd, timeoutMs);
      if (r.code === 0 && r.out.trim()) return r.out;
      last = (r.err || r.out || '').trim();
      if (!/unknown (option|argument)/i.test(last)) break;
    }
    const low = last.toLowerCase();
    if (/(log ?in|not logged|authenticat|oauth|token|credential|401)/.test(low)) throw new AIError("Claude n'est pas connecté sur le serveur (voir README : CLAUDE_CODE_OAUTH_TOKEN).", true);
    if (/(rate limit|usage limit|quota|429|limit reached)/.test(low)) throw new AIError("Limite d'usage de ton abonnement Claude atteinte. Réessaie plus tard : la transcription est gardée.", true);
    throw new AIError('Erreur Claude : ' + (last.slice(0, 300) || 'réponse vide'));
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
}

/* ------------------------------ les autres IA ------------------------------ */
// pick : modèle proposé d'office dans la liste reçue (le plus récent qui correspond) ; extra : réglages propres au service
const PROVIDERS = {
  deepseek: { name: 'DeepSeek', url: 'https://api.deepseek.com', pick: /^deepseek-(flash|chat)$/, extra: { max_tokens: 64000 } },   // sans max_tokens, une longue réponse est coupée à 8 000 jetons
  gemini: { name: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', pick: /^gemini-[\d.]+-flash$/ },
  mistral: { name: 'Mistral', url: 'https://api.mistral.ai/v1', pick: /^mistral-(medium|large)-latest$/ },
  openai: { name: 'ChatGPT', url: 'https://api.openai.com/v1', pick: /^gpt-[\d.]+(-mini)?$/ },
  openrouter: { name: 'OpenRouter', url: 'https://openrouter.ai/api/v1', pick: /^openrouter\/free$/, first: /(:free|\/free)$/ },
  other: { name: 'Autre IA', url: '' }
};
const NOT_CHAT = /embed|whisper|tts|audio|moderation|dall-?e|image|realtime|transcri|ocr|rerank|imagen|veo|lyria|aqa|guard|sora|babbage|davinci|voxtral|robotics|live|asr/i;

let FILE = null, conf = { active: 'claude', keys: {} };   // keys : { <IA>: { key, model, url } }
function init({ dataDir }) { FILE = path.join(dataDir, 'ai.json'); if (fs.existsSync(FILE)) conf = { ...conf, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; }
function save() { const tmp = FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(conf), { mode: 0o600 }); fs.renameSync(tmp, FILE); }
const nameOf = id => id === 'claude' ? 'Claude' : PROVIDERS[id].name;
const active = () => conf.active !== 'claude' && conf.keys[conf.active]?.model ? conf.active : 'claude';

// une réponse en liste vient d'un modèle qui réfléchit : seul le texte de la réponse compte
const textOf = said => Array.isArray(said) ? said.filter(x => x.type === 'text').map(x => x.text).join('') : String(said || '');
/** Recolle une réponse reçue par morceaux : { text, finish, error }. */
function joinStream(raw) {
  const out = { text: '', finish: '', error: '' };
  for (const line of raw.split('\n')) {
    if (!line.startsWith('data:') || line.includes('[DONE]')) continue;
    let x; try { x = JSON.parse(line.slice(5)); } catch { continue; }
    const c = x.choices?.[0]; if (x.error) out.error = String(x.error.message || 'réponse interrompue');
    if (c) { out.text += textOf(c.delta?.content); if (c.finish_reason) out.finish = c.finish_reason; }
  }
  return out;
}
/** Appelle le service. Une attente courte et deux nouveaux essais s'il est débordé. */
async function call(id, cfg, route, body, timeoutMs) {
  const name = nameOf(id), end = Date.now() + timeoutMs, base = cfg.url || PROVIDERS[id].url;
  for (let left = 2; ; left--) {
    let r, text;
    try {
      r = await fetch(base + route, { method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(Math.max(1000, end - Date.now())), headers: { 'Content-Type': 'application/json', ...(cfg.key ? { Authorization: 'Bearer ' + cfg.key } : {}) }, body: body && JSON.stringify(body) });
      text = await r.text();
    } catch (e) { throw new AIError(e.name === 'TimeoutError' ? name + ' a mis trop de temps à répondre.' : name + ' est injoignable. Vérifie l’adresse et la connexion du serveur.'); }
    if (r.ok && body?.stream && /^data:/m.test(text)) return joinStream(text);
    let json = null; try { json = JSON.parse(text); } catch {}
    if (Array.isArray(json)) json = json[0];   // Gemini met ses erreurs dans une liste
    if (r.ok && json) return json;
    const detail = String(json?.error?.message || json?.message || json?.detail || '').replaceAll(cfg.key || '\0', '…').slice(0, 200);
    if ([429, 500, 502, 503].includes(r.status) && left && !/quota|balance|credit|billing/i.test(detail)) {
      const wait = Math.min(60, Math.max(1, +r.headers.get('retry-after') || 15)) * 1000;
      if (Date.now() + wait < end) { await new Promise(ok => setTimeout(ok, wait)); continue; }
    }
    if ([401, 403].includes(r.status) || (r.status === 400 && /api.?key/i.test(detail))) throw new AIError(name + ' refuse la clé. Vérifie-la dans « Mon compte », onglet IA.', true);
    if (r.status === 402) throw new AIError('Ton crédit ' + name + ' est épuisé. Recharge-le, ou reviens à Claude dans « Mon compte », onglet IA.', true);
    if (r.status === 429) throw new AIError('Limite d’usage de ' + name + ' atteinte. Réessaie plus tard, ou reviens à Claude dans « Mon compte », onglet IA. ' + detail, true);
    throw new AIError('Erreur ' + name + ' (' + r.status + ')' + (detail ? ' : ' + detail : '. Réessaie dans un moment.'));
  }
}
/** Images à joindre pour un document : la photo elle-même, ou chaque page du PDF. */
async function imagesOf({ buf, ext, from, to }) {
  if (ext !== 'pdf') return ['data:image/' + (ext === 'jpg' ? 'jpeg' : ext) + ';base64,' + buf.toString('base64')];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-'));
  try {
    fs.writeFileSync(path.join(dir, 'doc.pdf'), buf);
    await new Promise((ok, ko) => execFile('pdftoppm', ['-jpeg', '-scale-to', '1600', '-f', String(from || 1), '-l', String(to || 15), path.join(dir, 'doc.pdf'), path.join(dir, 'p')], { timeout: 120000 }, e => e ? ko(new AIError('Ce PDF ne se lit pas.')) : ok()));
    return fs.readdirSync(dir).filter(f => f.endsWith('.jpg')).sort().map(f => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(dir, f)).toString('base64'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
async function runOther(id, cfg, prompt, timeoutMs, doc) {
  const content = doc ? [{ type: 'text', text: 'Le document est joint en images, dans l’ordre des pages.\n' + prompt }, ...(await imagesOf(doc)).map(url => ({ type: 'image_url', image_url: { url } }))] : prompt;
  // par morceaux : sans cela, une longue réponse dépasse les 5 minutes que fetch accorde avant le premier signe
  const r = await call(id, cfg, '/chat/completions', { model: cfg.model, messages: [{ role: 'user', content }], stream: true, ...PROVIDERS[id].extra }, timeoutMs), c = r.choices?.[0];
  const { text: raw, finish, error } = c ? { text: textOf(c.message?.content), finish: c.finish_reason } : r, text = (raw || '').replace(/^\s*<think>[\s\S]*?<\/think>/, '');
  if (error) throw new AIError('Erreur ' + nameOf(id) + ' : ' + error.slice(0, 200));
  if (finish === 'length') throw new AIError('La réponse de ' + nameOf(id) + ' a été coupée. Choisis un modèle qui accepte des textes plus longs.');
  if (!text.trim()) throw new AIError(nameOf(id) + ' a renvoyé une réponse vide, réessaie.');
  return text;
}

/**
 * Pose une demande à l'IA choisie et renvoie son texte.
 * @param {{ ext: string, buf: Buffer, from?: number, to?: number }} [doc]   document à lire : photo ou PDF, avec les pages voulues
 */
const run = (prompt, timeoutMs = 15 * 60 * 1000, doc = null) => { const id = active(); return id === 'claude' ? runClaude(prompt, timeoutMs, doc) : runOther(id, conf.keys[id], prompt, timeoutMs, doc); };

/** Lit l'objet JSON d'une réponse, même entouré de texte. */
function parseJSON(text) {
  let s = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}'), name = nameOf(active());
  if (a < 0 || b < a) throw new AIError('Réponse de ' + name + ' sans JSON, réessaie.');
  s = s.slice(a, b + 1);
  try { return JSON.parse(s); } catch {}
  try { return JSON.parse(s.replace(/,\s*([}\]])/g, '$1')); } catch { throw new AIError('Réponse de ' + name + ' illisible, réessaie.'); }
}

/* ------------------------------ réglages, réservés au compte principal ------------------------------ */
/** Modèles qui savent discuter, ceux à proposer d'abord en tête. */
async function modelsOf(id, cfg) {
  const p = PROVIDERS[id], r = await call(id, cfg, '/models', null, 30000);
  const ids = [...new Set((Array.isArray(r.data) ? r.data : []).filter(m => m && typeof m.id === 'string' && m.capabilities?.completion_chat !== false).map(m => m.id.replace(/^models\//, '')))].filter(x => !NOT_CHAT.test(x));
  const byName = (a, b) => b.localeCompare(a, 'en', { numeric: true }), good = ids.filter(x => p.pick?.test(x)).sort(byName), first = ids.filter(x => p.first?.test(x) && !good.includes(x)).sort(byName);
  return [...good, ...first, ...ids.filter(x => !good.includes(x) && !first.includes(x)).sort(byName)].slice(0, 400);
}
/** Ce que voit le navigateur : jamais les clés, seulement leurs 4 derniers signes. */
const view = () => ({ active: active(), name: nameOf(active()), list: Object.keys(PROVIDERS).map(id => { const c = conf.keys[id]; return { id, name: nameOf(id), connected: !!c, hint: c?.key ? '…' + c.key.slice(-4) : '', model: c?.model || '', models: c?.models || [], url: id === 'other' ? c?.url || '' : '' }; }) });
const test = async (id, cfg) => { const say = 'Réponds uniquement par le mot OK.'; return id === 'claude' ? runClaude(say, 90000) : runOther(id, cfg, say, 90000); };

/** Traite /api/ai[/<IA>[/test]]. Renvoie [code HTTP, réponse]. */
async function handle(method, id, act, body) {
  if (!id) return method === 'GET' ? [200, view()] : [405, { error: 'Méthode non permise' }];
  if (id !== 'claude' && !Object.hasOwn(PROVIDERS, id)) return [404, { error: 'IA inconnue' }];
  try {
    if (act === 'test' && method === 'POST') { await test(id, conf.keys[id] || {}); return [200, { ok: true }]; }
    if (act) return [405, { error: 'Méthode non permise' }];
    if (method === 'POST') { // connecter : la liste des modèles sert de preuve que la clé est bonne
      if (id === 'claude') return [405, { error: 'Méthode non permise' }];
      const cfg = { key: String(body.key || '').trim() };
      if (/[^\x21-\x7e]/.test(cfg.key) || cfg.key.length > 400 || (id !== 'other' && cfg.key.length < 8)) return [400, { error: 'Cette clé n’a pas la bonne forme : copie-la en entier, sans espace.' }];
      if (id === 'other') {
        cfg.url = String(body.url || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
        if (!/^https?:\/\/[^\s/]+/.test(cfg.url) || !URL.canParse(cfg.url)) return [400, { error: 'Adresse invalide : elle commence par https:// et finit souvent par /v1.' }];
      }
      cfg.models = await modelsOf(id, cfg); if (!cfg.models.length) return [400, { error: 'Ce service ne propose aucun modèle de discussion.' }];
      cfg.model = cfg.models.includes(conf.keys[id]?.model) ? conf.keys[id].model : cfg.models[0];
      conf.keys[id] = cfg; save(); return [200, view()];
    }
    if (method === 'PATCH') { // choisir cette IA, ou son modèle ; elle doit répondre avant de servir aux cours
      const c = conf.keys[id]; if (id !== 'claude' && !c) return [409, { error: 'Connecte d’abord ' + nameOf(id) + '.' }];
      const next = c && body.model !== undefined ? { ...c, model: String(body.model) } : c;
      if (c && !c.models.includes(next.model)) return [400, { error: 'Modèle inconnu.' }];
      if (id !== 'claude') await test(id, next);
      if (next) conf.keys[id] = next;
      if (body.active) conf.active = id;
      save(); return [200, view()];
    }
    if (method === 'DELETE' && id !== 'claude') { delete conf.keys[id]; if (conf.active === id) conf.active = 'claude'; save(); return [200, view()]; }
    return [405, { error: 'Méthode non permise' }];
  } catch (e) { if (!(e instanceof AIError)) throw e; return [act === 'test' ? 200 : 400, act === 'test' ? { ok: false, error: e.message } : { error: e.message }]; }
}

module.exports = { init, run, parseJSON, handle, name: () => nameOf(active()), AIError };
