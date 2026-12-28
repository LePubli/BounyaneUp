// Tests du compte : création, connexion, changement de mot de passe et procédure de secours. Lancement : npm test
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..'), PORT = 20000 + process.pid % 2000, B = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'compte-')), FILE = path.join(DATA, 'account.json');
let child;

async function start(password) {
  child = spawn(process.execPath, ['server/server.js'], { cwd: ROOT, env: { ...process.env, SESSION_SECRET: '', PORT, DATA_DIR: DATA, HOME: path.join(DATA, 'home'), APP_PASSWORD: password, CLAUDE_BIN: `${process.execPath} ${path.join(ROOT, 'test/fake-claude.js')}` } });
  await new Promise((ok, ko) => { child.stdout.once('data', ok); child.once('exit', () => ko(new Error('Le serveur ne démarre pas'))); });
}
const stop = () => new Promise(r => { child.removeAllListeners('exit'); child.once('exit', r); child.kill('SIGKILL'); });
const post = (url, body, cookie = '') => fetch(B + url, { method: 'POST', headers: { cookie }, body: JSON.stringify(body) });
const cookieOf = r => r.headers.get('set-cookie').split(';')[0];
const me = cookie => fetch(B + '/api/me', { headers: { cookie } });
const ME = { name: 'Élève', email: 'Eleve@Exemple.fr', password: 'motdepasse1' };
const code = async (...a) => (await post(...a)).status;

before(() => start('env1'));
after(async () => { await stop(); fs.rmSync(DATA, { recursive: true, force: true }); });

test('compte : inscription, connexion, réglages et mot de passe oublié', async () => {
  const session = async () => (await fetch(B + '/api/session')).json();
  assert.deepEqual(await session(), { account: false, canReset: false, open: true });
  assert.equal(await code('/api/account', ME), 401);
  assert.equal(await code('/api/ai/claude/test', {}), 401);

  // sans compte, rien n'ouvre l'appli : ni le code du serveur, ni un mot de passe vide
  for (const bad of [{ password: 'env1' }, { email: '', password: '' }, {}]) assert.equal(await code('/api/login', bad), 401);

  // inscriptions refusées : rien n'est créé
  assert.equal(await code('/api/signup', { ...ME, code: 'faux' }), 403);
  for (const bad of [{ name: ' ' }, { email: 'pas-un-mail' }, { password: 'court' }, { password: '' }]) assert.equal(await code('/api/signup', { ...ME, code: 'env1', ...bad }), 400);
  assert.equal(fs.existsSync(FILE), false);

  // inscription : une seule, mot de passe jamais en clair, nom repris parmi les élèves
  const made = await Promise.all([1, 2].map(() => post('/api/signup', { ...ME, code: 'env1' })));
  assert.deepEqual(made.map(r => r.status).sort(), [201, 400]);
  const mine = cookieOf(made.find(r => r.ok));
  assert.equal(await code('/api/signup', { ...ME, code: 'env1' }), 403, 'un seul compte principal');
  assert.deepEqual(await (await me(mine)).json(), { name: 'Élève', email: 'eleve@exemple.fr', role: 'owner' });
  assert.ok(!fs.readFileSync(FILE, 'utf8').includes('motdepasse1'));
  const meta = await (await fetch(B + '/api/meta', { headers: { cookie: mine } })).json();
  assert.deepEqual(meta.students.filter(x => x.me).map(x => x.name), ['Élève']);
  assert.deepEqual(await session(), { account: true, canReset: false, open: true });

  // connexion : « rester connecté » change la durée du cookie
  assert.equal(await code('/api/login', { email: ME.email, password: 'env1' }), 401);
  assert.equal(await code('/api/login', { email: 'autre@exemple.fr', password: ME.password }), 401);
  const short = await post('/api/login', { email: 'ELEVE@exemple.fr', password: ME.password }), long = await post('/api/login', { ...ME, keep: true });
  assert.ok(!/Max-Age/.test(short.headers.get('set-cookie')) && /Max-Age=2592000/.test(long.headers.get('set-cookie')));

  // profil : le nom se change seul, l'e-mail demande le mot de passe
  assert.equal(await code('/api/account', { ...ME, name: 'Autre' }, mine), 200);
  assert.equal(await code('/api/account', { name: 'Autre', email: 'neuf@exemple.fr' }, mine), 403);
  assert.equal(await code('/api/account', { name: 'Autre', email: 'neuf@exemple.fr', current: ME.password }, mine), 200);
  assert.deepEqual(await (await me(mine)).json(), { name: 'Autre', email: 'neuf@exemple.fr', role: 'owner' });

  // mot de passe et sessions : l'appareil utilisé reste connecté, les autres non
  assert.equal(await code('/api/account/password', { current: 'faux', password: 'motdepasse2' }, mine), 403);
  assert.equal(await code('/api/account/password', { current: ME.password, password: 'court' }, mine), 400);
  const changed = await post('/api/account/password', { current: ME.password, password: 'motdepasse2' }, cookieOf(long));
  assert.ok(/Max-Age/.test(changed.headers.get('set-cookie')), 'la durée choisie est gardée');
  assert.equal((await me(mine)).status, 401); assert.equal((await me(cookieOf(changed))).status, 200);
  const alone = cookieOf(await post('/api/account/sessions', {}, cookieOf(changed)));
  assert.equal((await me(cookieOf(changed))).status, 401); assert.equal((await me(alone)).status, 200);
  assert.deepEqual(await (await post('/api/ai/claude/test', {}, alone)).json(), { ok: true });

  // mot de passe oublié : seulement avec un nouveau code du serveur, et une seule fois
  assert.equal(await code('/api/reset', { code: 'env1', password: 'motdepasse3' }), 403);
  await stop(); await start('env2');
  assert.equal((await me(alone)).status, 200);
  assert.deepEqual(await session(), { account: true, canReset: true, open: true });
  assert.equal(await code('/api/reset', { code: 'env1', password: 'motdepasse3' }), 403);
  const back = cookieOf(await post('/api/reset', { code: 'env2', password: 'motdepasse3' }));
  assert.deepEqual(await (await me(back)).json(), { name: 'Autre', email: 'neuf@exemple.fr', role: 'owner' });
  assert.equal((await me(alone)).status, 401);
  assert.equal(await code('/api/reset', { code: 'env2', password: 'motdepasse4' }), 403);
});

test('les essais de mot de passe sont limités, même envoyés en même temps', async () => {
  const codes = await Promise.all(Array.from({ length: 30 }, () => code('/api/login', { email: 'neuf@exemple.fr', password: 'faux' })));
  assert.ok(codes.filter(c => c === 401).length <= 20 && codes.includes(429), codes.join());
});
