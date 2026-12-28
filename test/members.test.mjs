// Tests des comptes élèves : invitation, inscription, ce qu'un élève voit, ce qui lui est refusé, sa progression. Lancement : npm test
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..'), PORT = 30000 + process.pid % 2000, B = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'eleves-'));
let child, owner = '', ip = 0;
// « as » : cookie du compte qui parle ; chaque appel vient d'une autre adresse, sauf si « from » est donné
const req = async (url, method = 'GET', body, as = owner, from = '10.0.0.' + ++ip) => {
  const r = await fetch(B + url, { method, headers: { cookie: as, 'x-forwarded-for': from }, body: body && (Buffer.isBuffer(body) ? body : JSON.stringify(body)) }), text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, text, body: json, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
};
const until = async (read, ok) => { for (let i = 0; i < 100; i++) { const v = await read(); if (ok(v)) return v; await new Promise(r => setTimeout(r, 100)); } throw new Error('délai dépassé'); };
const SECRET = 'PHRASEPRIVEE';
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
const SARA = { name: 'Sara', email: 'Sara@exemple.fr', password: 'motdepasse' };
let mod, other, shared, hidden, draft, support, note, sara, code;

async function boot() {
  child = spawn(process.execPath, ['server/server.js'], { cwd: ROOT, env: { ...process.env, PORT, DATA_DIR: DATA, HOME: path.join(DATA, 'home'), APP_PASSWORD: 'essai', CLAUDE_BIN: `${process.execPath} ${path.join(ROOT, 'test/fake-claude.js')}` } });
  await new Promise((ok, ko) => { child.stdout.once('data', ok); child.once('exit', () => ko(new Error('Le serveur ne démarre pas'))); });
}
const stop = () => new Promise(r => { child.removeAllListeners('exit'); child.once('exit', r); child.kill('SIGKILL'); });
async function course(moduleId, analysed = true) {
  const c = (await req('/api/courses', 'POST', { source: 'notes', moduleId, title: 'Cours' })).body, url = '/api/courses/' + c.id;
  support = (await req(url + '/notes?name=support.png&role=support', 'POST', PNG)).body;
  note = (await req(url + '/notes/text', 'POST', { name: SECRET + '.txt', text: SECRET + ' dans mes notes personnelles, assez longues pour être gardées.' })).body;
  await req(url, 'PATCH', { transcript: '[00:00] Le contentement est un trésor qui ne s’épuise pas, dit le professeur au début de ce cours.' });
  await req(url + '/marks', 'POST', { id: 'abcdef0123', t: 3, kind: 'doubt' });
  if (analysed) { await req(url + '/analyze', 'POST'); await until(async () => (await req(url)).body, x => x.status.stage === 'done'); }
  return c.id;
}

before(async () => {
  await boot();
  owner = (await req('/api/signup', 'POST', { name: 'Prof', email: 'prof@exemple.fr', password: 'motdepasse', code: 'essai' }, '')).cookie;
  [mod, other] = await Promise.all(['Qana’a', 'Autre'].map(async name => (await req('/api/meta/modules', 'POST', { name })).body.id));
  hidden = await course(other); draft = await course(mod, false); shared = await course(mod);
  await req(`/api/courses/${shared}/quiz`, 'POST', { score: 1 });
  await req(`/api/meta/modules/${mod}/exam`, 'POST');
  await until(async () => (await req('/api/meta')).body.modules.find(m => m.id === mod), m => m.examStatus?.stage === 'done');
});
after(async () => { await stop(); fs.rmSync(DATA, { recursive: true, force: true }); });

test('invitation et inscription', async () => {
  assert.equal((await req('/api/members/invites', 'POST', { moduleId: 'ffffffffff' })).status, 404);
  const old = (await req('/api/members/invites', 'POST', { moduleId: mod })).body.invites[0].code;
  ({ code } = (await req('/api/members/invites', 'POST', { moduleId: mod })).body.invites[0]);
  assert.equal((await req('/api/invites/' + old, 'GET', null, '')).status, 404, 'un nouveau lien annule l’ancien');
  assert.deepEqual((await req('/api/invites/' + code.toLowerCase(), 'GET', null, '')).body, { moduleId: mod, module: 'Qana’a', subject: '', by: 'Prof', rule: null });

  // le code du serveur n'ouvre plus d'inscription, et une adresse ne sert qu'une fois
  for (const bad of ['essai', 'FAUX', old]) assert.equal((await req('/api/signup', 'POST', { ...SARA, code: bad }, '')).status, 403);
  for (const bad of [{ email: 'PROF@exemple.fr' }, { password: 'court' }, { name: '' }]) assert.equal((await req('/api/signup', 'POST', { ...SARA, code, ...bad }, '')).status, 400);
  const made = await Promise.all([1, 2].map(() => req('/api/signup', 'POST', { ...SARA, code }, '')));
  assert.deepEqual(made.map(r => r.status).sort(), [201, 400]);
  sara = made.find(r => r.status === 201).cookie;
  assert.deepEqual((await req('/api/me', 'GET', null, sara)).body, { name: 'Sara', email: 'sara@exemple.fr', role: 'student' });
  assert.ok(!fs.readFileSync(path.join(DATA, 'members.json'), 'utf8').includes('motdepasse'));
  assert.equal((await req('/api/account', 'POST', { name: 'Prof', email: 'sara@exemple.fr', current: 'motdepasse' })).status, 400, 'pas deux comptes avec la même adresse');
});

test('un élève voit les cours analysés de son module, sans rien de personnel', async () => {
  const list = (await req('/api/courses', 'GET', null, sara)).body, meta = (await req('/api/meta', 'GET', null, sara)).body, full = (await req('/api/courses/' + shared, 'GET', null, sara)).body;
  assert.deepEqual(list.map(c => c.id), [shared]); assert.deepEqual(meta.modules.map(m => m.id), [mod]);
  assert.match(full.transcript, /trésor/); assert.deepEqual(full.notes.map(n => n.id), [support.id]);
  assert.deepEqual([full.quizScores, full.recordings, full.marks], [[], [], undefined]);
  const search = (await req('/api/search?q=' + SECRET, 'GET', null, sara)).body; assert.equal(search.total, 0);
  assert.ok((await req('/api/search?q=' + SECRET)).body.total > 0);
  assert.ok((await req('/api/search?q=contentement', 'GET', null, sara)).body.results.every(r => [shared, mod].includes(r.id)));
  for (const x of [list, meta, full, search.results]) assert.ok(!JSON.stringify(x).includes(SECRET));
  for (const id of [hidden, draft]) assert.equal((await req('/api/courses/' + id, 'GET', null, sara)).status, 404);
  assert.equal((await req(`/api/courses/${shared}/notes/${support.id}/file`, 'GET', null, sara)).status, 200);
  for (const part of ['file', 'text']) assert.equal((await req(`/api/courses/${shared}/notes/${note.id}/${part}`, 'GET', null, sara)).status, 404);
  // le livre du module reste fermé aux élèves tant que la case n'est pas cochée ; ses annexes le restent toujours
  const book = async () => (await req('/api/meta', 'GET', null, sara)).body.modules[0].book;
  assert.equal(await book(), false);
  assert.equal((await req('/api/meta/modules/' + mod, 'PATCH', { book: true }, sara)).status, 403);
  await req('/api/meta/modules/' + mod, 'PATCH', { book: true }); assert.equal(await book(), true);
  await req('/api/meta/modules/' + mod, 'PATCH', { book: false }); assert.equal(await book(), false);
  assert.equal((await req(`/api/courses/${shared}/notes/${support.id}/pages`, 'GET', null, sara)).status, 403);
});

test('tout le reste est refusé à un élève', async () => {
  const c = '/api/courses/' + shared, mo = '/api/meta/modules/' + mod;
  const before = JSON.stringify((await req(c)).body);
  for (const [method, url, body] of [
    ['POST', '/api/courses', {}], ['PATCH', c, { title: 'x', transcript: '' }], ['DELETE', c], ['POST', c + '/analyze'], ['POST', c + '/chapters'], ['POST', c + '/notes/text', { text: 'un texte assez long pour passer' }], ['POST', c + '/notes?name=a.png', PNG],
    ['PATCH', `${c}/notes/${support.id}`, { name: 'x' }], ['DELETE', `${c}/notes/${support.id}`], ['POST', c + '/marks', { id: 'abcdef0124', t: 1, kind: 'key' }], ['DELETE', c + '/marks/abcdef0123'], ['POST', c + '/actions', { text: 'x' }], ['POST', c + '/audio', { kind: 'mic' }],
    ['POST', '/api/meta/modules', { name: 'x' }], ['PATCH', mo, { name: 'x' }], ['DELETE', mo], ...['synthesize', 'close', 'reopen', 'exam', 'prep', 'terms'].map(a => ['POST', mo + '/' + a, { fr: 'x' }]), ['POST', '/api/meta/subjects', { name: 'x' }],
    ['GET', '/api/asks'], ['POST', '/api/asks', { q: 'une question' }], ['GET', '/api/fixes?from=le'], ['POST', '/api/fixes', { from: 'le', to: 'la' }], ['GET', '/api/backups'], ['GET', '/api/backups/full'], ['GET', '/api/ai'], ['POST', '/api/ai/deepseek', { key: 'x' }], ['PATCH', '/api/ai/claude', { active: true }], ['POST', '/api/ai/claude/test'],
    ['GET', '/api/members'], ['PATCH', '/api/members', { shareAudio: true }], ['POST', '/api/members/invites', { moduleId: other }], ['PATCH', '/api/members/modules/' + mod, { rule: { days: 0 } }]
  ]) assert.equal((await req(url, method, body, sara)).status, 403, method + ' ' + url);
  assert.equal(JSON.stringify((await req(c)).body), before);
  assert.equal((await req('/api/courses', 'GET', null, '')).status, 401);
});

test('la progression de chacun est séparée, et survit à une nouvelle analyse et à un redémarrage', async () => {
  const c = '/api/courses/' + shared, get = async as => (await req(c, 'GET', null, as)).body;
  assert.equal((await req(c + '/cards/0/review', 'POST', { ok: true }, sara)).body.card.box, 1);
  assert.equal((await req(c + '/cards/1/review', 'POST', { ok: false }, sara)).body.card.miss, 1);
  assert.equal((await req(c + '/cards/999/review', 'POST', { ok: true }, sara)).status, 404);
  assert.equal((await req(c + '/quiz', 'POST', { score: 99 }, sara)).status, 400);
  assert.equal((await req(c + '/quiz', 'POST', { score: 0 }, sara)).body.length, 1);
  const [act] = (await get(sara)).actions;
  assert.equal((await req(`${c}/actions/${act.id}`, 'PATCH', { day: 'hier', on: true }, sara)).status, 400);
  assert.deepEqual((await req(`${c}/actions/${act.id}`, 'PATCH', { day: '2026-12-22', on: true }, sara)).body[0].days, ['2026-12-22']);
  const { exam } = (await req('/api/meta', 'GET', null, sara)).body.modules[0], url = `/api/meta/modules/${mod}/score`;
  assert.equal((await req(url, 'POST', { at: 1, answers: [] }, sara)).status, 409);
  assert.equal((await req(url, 'POST', { at: exam.at, answers: exam.questions.map(q => q.answer) }, sara)).body.score, exam.questions.length);

  const mine = await get(owner);
  assert.ok(mine.cards.every(k => !k.box && !k.miss)); assert.deepEqual(mine.actions[0].days, []); assert.equal(mine.quizScores[0].score, 1);
  assert.ok(!(await req('/api/meta')).body.modules.find(m => m.id === mod).scores);

  await req(c + '/analyze', 'POST'); await until(() => get(owner), x => x.status.stage === 'done');
  await stop(); await boot();
  const again = await get(sara);
  assert.deepEqual([again.cards[0].box, again.cards[1].miss, again.quizScores.length], [1, 1, 1]);
  assert.equal(Object.values((await req('/api/meta', 'GET', null, sara)).body.activity)[0], 2);
});

test('remettre à zéro : chacun ses fiches et ses quiz, par cours ou par module, sans toucher au reste', async () => {
  const c = '/api/courses/' + shared, get = async as => (await req(c, 'GET', null, as)).body, reset = (body, as) => req('/api/progress/reset', 'POST', body, as);
  await req(c + '/cards/0/review', 'POST', { ok: true }); await req(c + '/cards/1/review', 'POST', { ok: false });
  for (const as of [owner, sara]) {
    for (const bad of [{}, { course: shared }, { cards: true }]) assert.equal((await reset(bad, as)).status, 400);
    assert.equal((await reset({ course: 'ffffffffffff', cards: true }, as)).status, 404);
  }
  assert.equal((await reset({ course: hidden, cards: true }, sara)).status, 404); assert.equal((await reset({ module: other, quiz: true }, sara)).status, 404);

  // l'élève : les fiches d'abord, le quiz reste ; le compte principal garde sa progression
  const before = await get(sara);
  assert.equal((await reset({ course: shared, cards: true }, sara)).status, 200);
  let mine = await get(sara);
  assert.ok(mine.cards.every(k => !k.box && !k.due && !k.miss)); assert.deepEqual(mine.cards.map(k => k.q), before.cards.map(k => k.q));
  assert.equal(mine.quizScores.length, 1); assert.deepEqual(mine.actions, before.actions);
  let prof = await get(owner); assert.deepEqual([prof.cards[0].box, prof.cards[1].miss, prof.quizScores.length], [1, 1, 1]);

  // le compte principal : tout le module, sans toucher à l'élève ni à l'autre module
  await req(`/api/courses/${hidden}/quiz`, 'POST', { score: 1 });
  assert.equal((await reset({ module: mod, cards: true, quiz: true })).status, 200);
  prof = await get(owner);
  assert.ok(prof.cards.length && prof.cards.every(k => !k.box && !k.due && !k.miss)); assert.deepEqual([prof.quizScores, prof.status.stage], [[], 'done']); assert.ok(prof.analysis.quiz.length);
  assert.equal((await req('/api/courses/' + hidden)).body.quizScores.length, 1); assert.equal((await get(sara)).quizScores.length, 1);
  assert.equal((await reset({ course: shared, quiz: true }, sara)).status, 200); assert.deepEqual((await get(sara)).quizScores, []);
  assert.equal((await req('/api/meta', 'GET', null, sara)).body.modules[0].scores.length, 1, 'les scores d’examen restent');
});

test('accès aux modules, son, nouveau mot de passe et suppression', async () => {
  const [me] = (await req('/api/members')).body.members, url = '/api/members/' + me.id;
  // un second module, par invitation puis retiré
  const inv = (await req('/api/members/invites', 'POST', { moduleId: other })).body.invites.find(x => x.moduleId === other).code;
  assert.equal((await req('/api/join', 'POST', { code: 'FAUX' }, sara)).status, 404);
  assert.equal((await req('/api/join', 'POST', { code: inv }, sara)).body.moduleId, other);
  assert.equal((await req('/api/courses/' + hidden, 'GET', null, sara)).status, 200);
  assert.equal((await req(url + '/modules/' + other, 'DELETE')).status, 200);
  assert.equal((await req('/api/courses/' + hidden, 'GET', null, sara)).status, 404);
  assert.deepEqual((await req('/api/members')).body.members[0].access.map(a => a.id), [mod]);
  assert.equal((await req('/api/join', 'POST', { code: inv }, sara)).status, 403, 'le lien de la classe ne rouvre pas un accès retiré');

  // le son reste fermé tant que le compte principal ne l'ouvre pas
  const a = `/api/courses/${shared}/audio`, rec = (await req(a, 'POST', { kind: 'mic' })).body.id;
  await req(`${a}/${rec}?offset=0&from=0&to=5`, 'POST', Buffer.from('OggS et la suite')); await req(`${a}/${rec}`, 'PATCH', {});
  assert.equal((await req(`${a}/${rec}`, 'GET', null, sara)).status, 403);
  await req('/api/members', 'PATCH', { shareAudio: true });
  assert.equal((await req(`${a}/${rec}`, 'GET', null, sara)).status, 200);
  assert.equal((await req('/api/courses/' + shared, 'GET', null, sara)).body.recordings.length, 1);
  assert.equal((await req(`${a}/${rec}`, 'DELETE', null, sara)).status, 403);

  // lien de nouveau mot de passe : une seule fois, et les anciennes sessions se ferment
  const { token } = (await req(url + '/reset', 'POST')).body;
  assert.equal((await req('/api/reset', 'POST', { token: 'FAUX', password: 'nouveaumot' }, '')).status, 403);
  assert.equal((await req('/api/reset', 'POST', { token, password: 'court' }, '')).status, 400);
  const fresh = (await req('/api/reset', 'POST', { token, password: 'nouveaumot' }, '')).cookie;
  assert.equal((await req('/api/reset', 'POST', { token, password: 'encoreunautre' }, '')).status, 403);
  assert.equal((await req('/api/me', 'GET', null, sara)).status, 401); assert.equal((await req('/api/me', 'GET', null, fresh)).body.name, 'Sara');
  assert.equal((await req('/api/login', 'POST', { email: 'sara@exemple.fr', password: 'nouveaumot' }, '')).status, 200);

  // une session d'élève ne devient pas celle du compte principal en changeant le jeton
  assert.equal((await req('/api/me', 'GET', null, fresh.replace('-' + me.id, ''))).status, 401);

  assert.equal((await req(url, 'DELETE')).body.members.length, 0);
  assert.equal((await req('/api/me', 'GET', null, fresh)).status, 401);
  assert.equal(fs.existsSync(path.join(DATA, 'members', me.id + '.json')), false);
});

test('durée d’accès : celle du module, celle d’un élève, fermeture à la fin', async () => {
  const DAY = 864e5, file = path.join(DATA, 'members.json'), near = (t, days) => assert.ok(Math.abs(t - Date.now() - days * DAY) < 60e3, 'fin attendue dans ' + days + ' jours');
  const made = await req('/api/signup', 'POST', { name: 'Ali', email: 'ali@exemple.fr', password: 'motdepasse', code }, ''), ali = made.cookie, get = url => req(url, 'GET', null, ali);
  const me = async () => (await req('/api/members')).body.members[0], { id } = await me(), url = '/api/members/' + id + '/modules/';
  assert.deepEqual((await me()).access.map(a => [a.id, a.until, a.active]), [[mod, null, true]], 'sans limite au départ');

  // la durée du module vaut aussi pour les élèves déjà inscrits, et s'affiche sur l'invitation
  for (const rule of [undefined, { days: -1 }, { days: 1.5 }, { until: Date.now() - 1 }, { until: 'demain' }]) assert.equal((await req('/api/members/modules/' + mod, 'PATCH', { rule })).status, 400);
  assert.equal((await req('/api/members/modules/ffffffffff', 'PATCH', { rule: { days: 7 } })).status, 404);
  await req('/api/members/modules/' + mod, 'PATCH', { rule: { days: 90 } });
  near((await me()).access[0].until, 90); near((await get('/api/meta')).body.modules[0].until, 90);
  assert.deepEqual((await req('/api/invites/' + code, 'GET', null, '')).body.rule, { days: 90 });

  // un autre module donné à cet élève, avec sa propre durée
  assert.equal((await get('/api/courses/' + hidden)).status, 404);
  assert.equal((await req(url + other, 'PATCH', { rule: { days: 7 } })).status, 200);
  assert.equal((await get('/api/courses/' + hidden)).status, 200);
  near((await me()).access.find(a => a.id === other).until, 7);
  assert.equal((await req(url + 'ffffffffff', 'PATCH', {})).status, 404); assert.equal((await req(url + other, 'PATCH', { rule: { days: -3 } })).status, 400);
  await req(url + mod, 'PATCH', { rule: { days: 0 } });
  assert.equal((await me()).access.find(a => a.id === mod).until, null, 'sans limite pour lui, malgré la durée du module');
  await req(url + mod, 'PATCH', { rule: null }); near((await me()).access.find(a => a.id === mod).until, 90);
  await req(`/api/courses/${shared}/quiz`, 'POST', { score: 1 }, ali);

  // le temps passe : l'accès se ferme, le lien ne le rouvre pas, la progression reste
  await stop();
  const db = JSON.parse(fs.readFileSync(file, 'utf8')); db.list[0].modules[mod].since -= 91 * DAY; fs.writeFileSync(file, JSON.stringify(db));
  await boot();
  assert.deepEqual((await get('/api/courses')).body.map(c => c.id), [hidden]); assert.equal((await get('/api/courses/' + shared)).status, 404);
  assert.equal((await req(`/api/meta/modules/${mod}/score`, 'POST', { at: 1, answers: [] }, ali)).status, 404);
  assert.deepEqual((await get('/api/meta')).body.ended.map(m => m.name), ['Qana’a']);
  assert.equal((await req('/api/join', 'POST', { code }, ali)).status, 403);
  await req(url + mod, 'PATCH', { rule: { until: Date.now() + 2 * DAY } });
  assert.equal((await get('/api/courses/' + shared)).body.quizScores.length, 1);

  // une date de fin passée ferme aussi l'invitation du module ; un compte d'avant les durées garde ses modules
  await stop();
  const old = JSON.parse(fs.readFileSync(file, 'utf8')); old.rules[mod] = { until: Date.now() - DAY }; old.list[0].modules = [mod, other]; fs.writeFileSync(file, JSON.stringify(old));
  await boot();
  assert.deepEqual((await me()).access.map(a => [a.id, a.active]), [[mod, false], [other, true]]);
  assert.equal((await req('/api/invites/' + code, 'GET', null, '')).status, 404); assert.equal((await req('/api/members/invites', 'POST', { moduleId: mod })).status, 409);
  assert.equal((await req(url + mod, 'PATCH', { rule: null })).status, 409);
  await req('/api/members/modules/' + mod, 'PATCH', { rule: { days: 0 } });
  assert.equal((await req('/api/invites/' + code, 'GET', null, '')).status, 200);
});

test('un élève efface son compte, pas celui qui gère les cours', async () => {
  const zed = (await req('/api/signup', 'POST', { name: 'Zed', email: 'zed@exemple.fr', password: 'motdepasse', code }, '')).cookie, id = (await req('/api/members')).body.members.find(x => x.name === 'Zed').id;
  assert.equal((await req('/api/account/delete', 'POST', { current: 'motdepasse' })).status, 403);
  assert.equal((await req('/api/account/delete', 'POST', { current: 'faux' }, zed)).status, 403); assert.equal((await req('/api/me', 'GET', null, zed)).status, 200);
  assert.equal((await req('/api/account/delete', 'POST', { current: 'motdepasse' }, zed)).status, 200);
  assert.equal((await req('/api/me', 'GET', null, zed)).status, 401); assert.ok(!(await req('/api/members')).body.members.some(x => x.id === id));
});

test('un élève propose des notes, le compte principal accepte ou refuse', async () => {
  const join = async name => (await req('/api/signup', 'POST', { name, email: name + '@exemple.fr', password: 'motdepasse', code }, '')).cookie, [lina, omar] = [await join('Lina'), await join('Omar')];
  const c = '/api/courses/' + shared, url = c + '/proposals', TEXT = 'NOTEDELINA : le contentement se travaille chaque jour, dit le professeur.', get = async (as, x = c) => (await req(x, 'GET', null, as)).body, find = async () => (await get(owner, '/api/courses')).find(x => x.id === shared);
  const count = (await get(owner)).notes.length;
  assert.equal((await req(url + '/text', 'POST', { text: 'court' }, lina)).status, 400); assert.equal((await req(url, 'POST', Buffer.from('ceci n’est pas une image'), lina)).status, 400);
  assert.equal((await req(`/api/courses/${draft}/proposals/text`, 'POST', { text: TEXT }, lina)).status, 404, 'un cours invisible ne reçoit rien');
  const text = (await req(url + '/text', 'POST', { name: 'Mes notes', text: TEXT }, lina)).body, photo = (await req(url + '?name=photo.png', 'POST', PNG, lina)).body;
  assert.deepEqual([text.state, text.author, photo.kind], ['wait', 'Lina', 'image']);

  // en attente : visible de son auteur et du compte principal seulement, absente du cours et de la recherche
  assert.deepEqual((await get(lina)).proposals.map(x => x.id), [text.id, photo.id]); assert.deepEqual((await get(omar)).proposals, []);
  assert.deepEqual((await find()).proposals.map(x => x.name), ['Mes notes', 'photo.png']); assert.ok(!JSON.stringify(await find()).includes('NOTEDELINA'));
  assert.equal((await get(owner)).notes.length, count); assert.equal((await get(owner, '/api/search?q=NOTEDELINA')).total, 0);
  assert.equal((await req(`${url}/${text.id}/file`)).text, TEXT); assert.equal((await req(`${url}/${text.id}/file`, 'GET', null, lina)).status, 200);
  for (const [m, x, b] of [['GET', '/file'], ['DELETE', '']]) assert.equal((await req(`${url}/${text.id}${x}`, m, b, omar)).status, 404);
  assert.equal((await req(`${url}/${text.id}`, 'POST', { accept: true }, lina)).status, 405, 'un élève n’accepte pas ses propres notes');

  // acceptée : elle rejoint les notes du cours, au nom de l'élève ; refusée : le fichier disparaît
  assert.equal((await req(`${url}/${text.id}`, 'POST', { accept: 'oui' })).status, 400);
  assert.equal((await req(`${url}/${text.id}`, 'POST', { accept: true })).status, 200); assert.equal((await req(`${url}/${text.id}`, 'POST', { accept: true })).status, 404);
  const author = (await get(owner, '/api/meta')).students.find(s => s.name === 'Lina'), added = (await get(owner)).notes.at(-1);
  assert.deepEqual([added.id, added.studentId, added.text, added.by], [text.id, author.id, TEXT, undefined]);
  const file = path.join(DATA, 'notes', shared, photo.id + '.png'); assert.ok(fs.existsSync(file));
  await req(`${url}/${photo.id}`, 'POST', { accept: false }); assert.ok(!fs.existsSync(file));
  assert.deepEqual((await get(lina)).proposals.map(x => x.state), ['ok', 'no']); assert.deepEqual((await find()).proposals, []);
  assert.ok(!JSON.stringify(await get(omar)).includes('NOTEDELINA'));
  await req(`${url}/${text.id}`, 'DELETE', null, lina); assert.equal((await get(owner)).notes.length, count + 1, 'une note acceptée reste dans le cours');

  // cinq en attente par cours, même envoyées ensemble ; un compte effacé emporte les siennes
  const many = await Promise.all(Array.from({ length: 7 }, () => req(url, 'POST', PNG, omar))); assert.deepEqual(many.map(r => r.status).sort(), [201, 201, 201, 201, 201, 409, 409]);
  assert.equal((await find()).proposals.length, 5); await req('/api/account/delete', 'POST', { current: 'motdepasse' }, omar);
  assert.equal((await find()).proposals.length, 0); assert.ok(!fs.existsSync(path.join(DATA, 'notes', shared, many.find(r => r.status === 201).body.id + '.png')));
});

test('les échecs sont comptés par adresse e-mail, et une réussite ne les efface pas', async () => {
  const tries = await Promise.all(Array.from({ length: 34 }, () => req('/api/login', 'POST', { email: 'prof@exemple.fr', password: 'faux' }, '')));
  assert.ok(tries.some(r => r.status === 429), 'même depuis des adresses IP différentes');
  for (let i = 0; i < 19; i++) await req('/api/login', 'POST', { email: 'x@exemple.fr', password: 'faux' }, '', '10.9.9.9');
  assert.equal((await req('/api/invites/' + code, 'GET', null, '', '10.9.9.9')).status, 200);
  assert.equal((await req('/api/login', 'POST', { email: 'x@exemple.fr', password: 'faux' }, '', '10.9.9.9')).status, 401);
  assert.equal((await req('/api/login', 'POST', { email: 'x@exemple.fr', password: 'faux' }, '', '10.9.9.9')).status, 429);
});
