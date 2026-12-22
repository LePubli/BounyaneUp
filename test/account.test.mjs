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
const ME = { name: 'Élève', email: 'Eleve@Exemple.fr', password: 'motdepasse1', current: 'env1' };

before(() => start('env1'));
after(async () => { await stop(); fs.rmSync(DATA, { recursive: true, force: true }); });

test('compte : de la création à la récupération', async () => {
  assert.equal((await post('/api/account', ME)).status, 401);
  assert.equal((await post('/api/claude/test', {})).status, 401);
  const first = cookieOf(await post('/api/login', { password: 'env1' }));

  // saisies refusées : rien n'est créé
  assert.equal((await post('/api/account', { ...ME, current: 'faux' }, first)).status, 403);
  for (const bad of [{ name: ' ' }, { email: 'pas-un-mail' }, { password: 'court' }, { password: '' }]) assert.equal((await post('/api/account', { ...ME, ...bad }, first)).status, 400);
  assert.equal(fs.existsSync(FILE), false);

  // création : la session courante continue, les anciennes sont coupées, le mot de passe n'est pas en clair
  const mine = cookieOf(await post('/api/account', ME, first));
  assert.equal((await me(first)).status, 401);
  assert.deepEqual(await (await me(mine)).json(), { ok: true, name: 'Élève', email: 'eleve@exemple.fr', account: true });
  assert.ok(!fs.readFileSync(FILE, 'utf8').includes('motdepasse1'));
  const meta = await (await fetch(B + '/api/meta', { headers: { cookie: mine } })).json();
  assert.deepEqual(meta.students.filter(x => x.me).map(x => x.name), ['Élève']);

  // APP_PASSWORD ne marche plus, l'e-mail est exigé
  assert.deepEqual(await (await fetch(B + '/api/login')).json(), { account: true });
  assert.equal((await post('/api/login', { password: 'env1' })).status, 401);
  assert.equal((await post('/api/login', { email: 'autre@exemple.fr', password: 'motdepasse1' })).status, 401);
  assert.equal((await post('/api/login', { email: 'ELEVE@exemple.fr', password: 'motdepasse1' })).status, 200);

  // changer le nom seul garde le mot de passe et la session
  assert.equal((await post('/api/account', { ...ME, name: 'Autre', password: '', current: 'motdepasse1' }, mine)).status, 200);
  assert.equal((await me(mine)).status, 200);
  assert.deepEqual(await (await post('/api/claude/test', {}, mine)).json(), { ok: true });

  // secours : un nouvel APP_PASSWORD redonne accès et demande de choisir un nouveau mot de passe
  await stop(); await start('env2');
  assert.equal((await me(mine)).status, 200);
  const back = cookieOf(await post('/api/login', { password: 'env2' }));
  const info = await (await me(back)).json();
  assert.equal(info.account, false); assert.equal(info.email, 'eleve@exemple.fr');
  assert.equal((await post('/api/login', { email: ME.email, password: 'motdepasse1' })).status, 401);
});

test('les essais de mot de passe sont limités, même envoyés en même temps', async () => {
  const codes = await Promise.all(Array.from({ length: 14 }, () => post('/api/login', { password: 'faux' }).then(r => r.status)));
  assert.ok(codes.filter(c => c === 401).length <= 8 && codes.includes(429), codes.join());
});
