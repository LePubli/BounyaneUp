// Tests des questions sur les cours (choix des extraits, réponse, sources) et des sauvegardes (copie du jour, archive, restauration), avec un faux Claude. Lancement : npm test
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..'), PORT = 24000 + process.pid % 2000, B = `http://127.0.0.1:${PORT}`;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'questions-')), DATA = path.join(TMP, 'data');
let child, cookie = '', course;
async function start(dir) {
  child = spawn(process.execPath, ['server/server.js'], { cwd: ROOT, env: { ...process.env, PORT, DATA_DIR: dir, HOME: path.join(TMP, 'home'), APP_PASSWORD: 'essai', CLAUDE_BIN: `${process.execPath} ${path.join(ROOT, 'test/fake-claude.js')}` } });
  await new Promise((ok, ko) => { child.stdout.once('data', ok); child.once('exit', () => ko(new Error('Le serveur ne démarre pas'))); });
  cookie = (await req('/api/login', 'POST', { password: 'essai' })).cookie.split(';')[0];
}
const stop = async () => { child.removeAllListeners('exit'); await new Promise(r => { child.once('exit', r); child.kill('SIGKILL'); }); };
const raw = url => fetch(B + url, { headers: { cookie } });
const req = async (url, method = 'GET', body) => { const r = await fetch(B + url, { method, headers: { cookie }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json(), cookie: r.headers.get('set-cookie') }; };
const until = async (read, ok) => { for (let i = 0; i < 100; i++) { const v = await read(); if (ok(v)) return v; await new Promise(r => setTimeout(r, 100)); } throw new Error('délai dépassé'); };
const askIt = async body => { const r = await req('/api/asks', 'POST', body); assert.equal(r.status, 202); return (await until(async () => (await req('/api/asks')).body, l => l.every(a => a.status !== 'busy'))).find(a => a.id === r.body.id); };

before(() => { fs.mkdirSync(DATA, { recursive: true }); return start(DATA); });
after(async () => { await stop(); fs.rmSync(TMP, { recursive: true, force: true }); });

test('question : extraits du son et des notes, sources qui rouvrent le passage', async () => {
  assert.equal((await askIt({ q: 'Que dit le cours ?' })).status, 'error', 'aucun cours à consulter');
  const mo = (await req('/api/meta/modules', 'POST', { name: 'Module' })).body, vide = (await req('/api/meta/modules', 'POST', { name: 'Vide' })).body;
  await req('/api/meta/modules/' + mo.id + '/terms', 'POST', { fr: 'zuhd', ar: 'زهد', heard: ['zoude'] });
  course = (await req('/api/courses', 'POST', { moduleId: mo.id, title: 'Avec son' })).body;
  await req('/api/courses/' + course.id, 'PATCH', { transcript: '[0:05] Le contentement est une richesse du coeur.\n\n[1:10] Le zoude, le détachement, concerne le coeur.\n\n[2:00] Une remarque sur la météo du jour.' });
  const c2 = (await req('/api/courses', 'POST', { moduleId: mo.id, title: 'Notes seules', source: 'notes' })).body;
  await req('/api/courses/' + c2.id + '/notes/text', 'POST', { text: 'Le zuhd ne veut pas dire quitter le monde, mais ne pas y attacher son coeur.' });

  const a = await askIt({ q: 'Que veut dire zuhd ?' });
  assert.equal(a.found, true); assert.equal(a.sources.length, 1, 'doublons et numéros inconnus écartés');
  assert.deepEqual(a.sources[0].spot, { note: '', t: 70, quote: 'Le zoude, le détachement, concerne le coeur.' }, 'forme mal transcrite retrouvée grâce au glossaire');

  const b = await askIt({ q: 'Quitter le monde ?' });
  assert.ok(b.sources.some(s => s.course === c2.id && s.spot.note && s.spot.t === null), 'cours sans audio : renvoi à la note');
  assert.equal((await askIt({ q: 'Introuvable zuhd' })).found, false);
  assert.equal((await askIt({ q: 'zuhd', moduleId: vide.id })).status, 'error', 'module sans cours');
});

test('correction partout : textes, fiches, renvois et cours suivants', async () => {
  const c = (await req('/api/courses/' + course.id)).body, url = '/api/courses/' + c.id;
  assert.deepEqual((await req('/api/fixes?from=ZOUDE')).body, [{ id: c.id, title: 'Avec son', count: 1 }]);
  assert.equal((await req('/api/fixes', 'POST', { from: 'z', to: 'zuhd' })).status, 400);
  assert.equal((await req('/api/fixes', 'POST', { from: 'zuhd', to: 'zuhd' })).status, 400);
  const r = (await req('/api/fixes', 'POST', { from: 'zoude', to: 'zuhd' })).body;
  assert.equal(r.changed, 1); assert.equal(r.fixes.length, 1);
  assert.match((await req(url)).body.transcript, /\[1:10\] Le zuhd, le détachement/);
  const spot = (await req('/api/asks')).body.flatMap(a => a.sources || []).find(s => s.course === c.id && s.spot?.t === 70).spot;
  assert.equal(spot.quote, 'Le zuhd, le détachement, concerne le coeur.', 'le renvoi suit la correction');
  assert.deepEqual((await req('/api/meta')).body.modules[0].terms[0].heard, ['zoude'], 'le glossaire garde la forme entendue');

  const next = (await req('/api/courses', 'POST', { source: 'notes', title: 'Suivant' })).body, nu = '/api/courses/' + next.id;
  await req(nu + '/notes/text', 'POST', { text: 'Zoude et phase claire : plusieurs phrases de notes pour lancer une analyse complète du cours suivant.' });
  await req('/api/fixes', 'POST', { from: 'phase claire', to: 'phase lumineuse' });
  await req(nu + '/analyze', 'POST');
  const done = await until(async () => (await req(nu)).body, x => x.status.stage === 'done');
  assert.match(done.notes[0].text, /^Zuhd et phase lumineuse/); assert.match(done.analysis.summary, /phase lumineuse/); assert.ok(done.cards.some(k => /phase lumineuse/.test(k.q)));
  const all = (await req('/api/fixes', 'POST', { from: 'zuhd', to: 'zouhd' })).body.fixes;
  assert.deepEqual(all.map(x => [x.from, x.to]), [['zoude', 'zouhd'], ['phase claire', 'phase lumineuse'], ['zuhd', 'zouhd']], 'les corrections ne se contredisent pas');
  assert.equal((await req('/api/fixes/' + all[0].id, 'DELETE')).body.length, 2);
});

test('question vide, simultanée, supprimée', async () => {
  assert.equal((await req('/api/asks', 'POST', { q: ' ' })).status, 400);
  const first = (await req('/api/asks', 'POST', { q: 'contentement' })).body;
  assert.equal((await req('/api/asks', 'POST', { q: 'contentement' })).status, 409);
  await until(async () => (await req('/api/asks')).body, l => l.every(a => a.status !== 'busy'));
  await req('/api/asks/' + first.id, 'DELETE');
  assert.ok(!(await req('/api/asks')).body.some(a => a.id === first.id));
});

test('sauvegardes : copie du jour, archive complète sans secret, restauration', async () => {
  const day = await until(async () => (await req('/api/backups')).body, b => b.list.length);
  assert.equal(day.list.length, 1); assert.equal(day.error, '');
  assert.equal((await raw('/api/backups/' + day.list[0].name)).status, 200);
  assert.equal((await raw('/api/backups/..%2Faccount.json')).status, 404);
  assert.equal((await fetch(B + '/api/backups/full')).status, 401, 'connexion obligatoire');

  await req('/api/account', 'POST', { name: 'Moi', email: 'moi@exemple.fr', password: 'motdepasse', current: 'essai' });
  fs.mkdirSync(path.join(DATA, 'audio/x'), { recursive: true }); fs.writeFileSync(path.join(DATA, 'audio/x/y.ogg'), Buffer.alloc(1300, 7));
  const files = async url => { const f = path.join(TMP, 'a.tar.gz'); fs.writeFileSync(f, Buffer.from(await (await fetch(B + url, { headers: { cookie } })).arrayBuffer())); return execFileSync('tar', ['-tzf', f]).toString().trim().split('\n'); };
  cookie = (await req('/api/login', 'POST', { email: 'moi@exemple.fr', password: 'motdepasse' })).cookie.split(';')[0];
  const light = await files('/api/backups/full');
  assert.ok(light.includes('meta.json') && light.includes('asks.json') && light.includes('courses/' + course.id + '.json'));
  assert.ok(!light.some(f => /account|home|backups|audio/.test(f)));
  assert.ok((await files('/api/backups/full?audio=1')).includes('audio/x/y.ogg'));

  const before = (await req('/api/courses/' + course.id)).body, dir = path.join(TMP, 'restauré');
  fs.mkdirSync(dir); execFileSync('tar', ['-xzf', path.join(TMP, 'a.tar.gz'), '-C', dir]);
  assert.deepEqual(fs.readFileSync(path.join(dir, 'audio/x/y.ogg')), Buffer.alloc(1300, 7));
  await stop(); await start(dir);
  assert.deepEqual((await req('/api/courses/' + course.id)).body, before);
  assert.ok((await req('/api/asks')).body.length);
});

test('une seule copie par jour, les 7 plus récentes gardées', async () => {
  const dir = path.join(TMP, 'anciennes'); fs.mkdirSync(path.join(dir, 'backups'), { recursive: true });
  for (let d = 10; d < 20; d++) fs.writeFileSync(path.join(dir, `backups/cours-studio-2020-01-${d}.tar.gz`), 'x');
  await stop(); await start(dir);
  const { list } = await until(async () => (await req('/api/backups')).body, b => b.list.length === 7);
  assert.ok(list[0].name > 'cours-studio-2020-02'); assert.equal(list[6].name, 'cours-studio-2020-01-14.tar.gz');
});
