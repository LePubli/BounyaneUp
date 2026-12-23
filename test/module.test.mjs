// Tests des travaux d’un module : chapitres, examen, marqueurs et préparation, avec un faux Claude. Lancement : npm test
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..'), PORT = 22000 + process.pid % 2000, B = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'examen-'));
let child, cookie = '';
const req = async (url, method = 'GET', body) => { const r = await fetch(B + url, { method, headers: { cookie }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json(), cookie: r.headers.get('set-cookie') }; };
const until = async (read, ok) => { for (let i = 0; i < 100; i++) { const v = await read(); if (ok(v)) return v; await new Promise(r => setTimeout(r, 100)); } throw new Error('délai dépassé'); };

before(async () => {
  child = spawn(process.execPath, ['server/server.js'], { cwd: ROOT, env: { ...process.env, PORT, DATA_DIR: DATA, HOME: path.join(DATA, 'home'), APP_PASSWORD: 'essai', CLAUDE_BIN: `${process.execPath} ${path.join(ROOT, 'test/fake-claude.js')}` } });
  await new Promise((ok, ko) => { child.stdout.once('data', ok); child.once('exit', () => ko(new Error('Le serveur ne démarre pas'))); });
  cookie = (await req('/api/signup', 'POST', { name: 'Moi', email: 'moi@exemple.fr', password: 'motdepasse', code: 'essai' })).cookie.split(';')[0];
});
after(async () => { child.removeAllListeners('exit'); await new Promise(r => { child.once('exit', r); child.kill('SIGKILL'); }); fs.rmSync(DATA, { recursive: true, force: true }); });

test('chapitres depuis des notes, puis examen noté', async () => {
  const mo = (await req('/api/meta/modules', 'POST', { name: 'Module' })).body, url = '/api/meta/modules/' + mo.id;
  const module = async () => (await req('/api/meta')).body.modules[0];
  const c = (await req('/api/courses', 'POST', { moduleId: mo.id, source: 'notes' })).body;
  assert.equal((await req(url + '/exam', 'POST')).status, 400, 'aucun cours analysé');
  assert.equal((await req('/api/courses/' + c.id + '/chapters', 'POST')).status, 400);

  const text = Array.from({ length: 40 }, (_, i) => `Phrase ${i + 1} des notes importées.`).join(' ');
  const note = (await req('/api/courses/' + c.id + '/notes/text', 'POST', { text })).body;
  await req('/api/courses/' + c.id + '/analyze', 'POST');
  const done = await until(async () => (await req('/api/courses/' + c.id)).body, x => x.status.stage === 'done');
  assert.deepEqual(done.chapters.map(k => [k.title, k.note, k.t]), [['Introduction', note.id, null], ['Conclusion', note.id, null]], 'un numéro de passage inconnu est écarté');
  assert.equal((await req(`/api/courses/${c.id}/notes/${note.id}/text`)).body.text, text);

  await req(url + '/exam', 'POST');
  const { exam } = await until(module, x => x.examStatus.stage === 'done');
  assert.equal(exam.questions.length, 4, 'une question sans bonne réponse valide est écartée');
  assert.deepEqual([exam.questions[0].course, exam.questions[0].chapter], [c.id, 'Conclusion']);

  assert.equal((await req(url + '/score', 'POST', { at: exam.at, answers: [1] })).status, 409);
  assert.equal((await req(url + '/score', 'POST', { at: 1, answers: [1, 1, 1, 1] })).status, 409);
  const r = (await req(url + '/score', 'POST', { at: exam.at, answers: [1, 0, null, 1] })).body;
  assert.deepEqual([r.score, r.total, r.wrong.length], [2, 4, 2]);
  assert.equal((await module()).scores.length, 1);

  assert.equal((await req('/api/courses/' + c.id + '/quiz', 'POST', { score: 99 })).status, 400);
  assert.equal((await req('/api/courses/' + c.id + '/quiz', 'POST', { score: 1 })).body.length, 1);
});

test('marqueurs, fiches ratées et préparation du prochain cours', async () => {
  const mo = (await req('/api/meta/modules', 'POST', { name: 'Suite' })).body, url = '/api/meta/modules/' + mo.id;
  const module = async () => (await req('/api/meta')).body.modules.find(x => x.id === mo.id);
  assert.deepEqual((await req(url, 'PATCH', { days: [4, 1, 4, 9, 'x'] })).body.days, [1, 4]);
  const c = (await req('/api/courses', 'POST', { moduleId: mo.id })).body, cu = '/api/courses/' + c.id;
  await req(cu, 'PATCH', { transcript: '[0:05] Le cheikh pose le sujet et donne plusieurs exemples très utiles.\n\n[0:40] Ce passage difficile parle du détachement.' });

  const mark = { id: 'abcdef0123', t: 55.4, kind: 'doubt' };
  for (let i = 0; i < 2; i++) assert.equal((await req(cu + '/marks', 'POST', mark)).status, 201);
  for (const bad of [{ id: 'x' }, { t: -1 }, { t: null }, { kind: 'autre' }]) assert.equal((await req(cu + '/marks', 'POST', { ...mark, ...bad })).status, 400);
  assert.deepEqual((await req(cu)).body.marks, [{ ...mark, t: 55 }], 'un envoi répété ne crée pas de doublon');

  const analyse = async () => { await req(cu + '/analyze', 'POST'); return until(async () => (await req(cu)).body, x => x.status.stage === 'done'); };
  await analyse();
  assert.equal((await req(cu + '/cards/0/review', 'POST', { ok: false })).body.card.miss, 1);
  assert.equal((await analyse()).cards[0].miss, 1, 'une nouvelle analyse garde la progression des fiches inchangées');

  await req(url + '/prep', 'POST');
  const { prep } = await until(module, x => x.prepStatus?.stage === 'done');
  assert.equal(prep.course, c.id); assert.equal(prep.weak.length, 1, 'la fiche ratée est transmise');
  assert.ok(prep.questions.some(q => q.includes('passage difficile')), 'le passage pas compris est transmis');

  await req(cu + '/marks/' + mark.id, 'DELETE');
  assert.deepEqual((await req(cu)).body.marks, []);
});

test('actions à mettre en pratique : deux au plus, jours cochés gardés', async () => {
  const c = (await req('/api/courses', 'POST', { source: 'notes' })).body, url = '/api/courses/' + c.id;
  await req(url + '/notes/text', 'POST', { text: 'Des notes assez longues pour lancer une analyse complète de ce cours sans aucun son.' });
  const run = async () => { await req(url + '/analyze', 'POST'); return (await until(async () => (await req(url)).body, x => x.status.stage === 'done')).actions; };
  const [first, second, ...rest] = await run(); assert.equal(rest.length, 0); assert.deepEqual(first.days, []);
  assert.equal((await req(url + '/actions/' + first.id, 'PATCH', { day: 'hier', on: true })).status, 400);
  for (const on of [true, true, false, true]) await req(url + '/actions/' + first.id, 'PATCH', { day: '2026-12-22', on });
  assert.equal((await req(url + '/actions', 'POST', { text: '  ' })).status, 400);
  await req(url + '/actions', 'POST', { text: 'La mienne' });
  const again = await run();
  assert.deepEqual(again.map(a => [a.text, a.days.length]), [[first.text, 1], ['La mienne', 0], [second.text, 0]]);
  assert.equal((await req(url + '/actions/' + first.id, 'DELETE')).body.length, 2);
  assert.equal((await req(url + '/actions/' + first.id, 'DELETE')).status, 404);
});
