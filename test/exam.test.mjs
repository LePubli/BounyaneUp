// Tests de l'examen d'un module et des chapitres, de l'analyse à la note, pour un cours sans audio. Lancement : npm test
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
  cookie = (await req('/api/login', 'POST', { password: 'essai' })).cookie.split(';')[0];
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
