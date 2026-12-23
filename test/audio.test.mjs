// Tests du stockage audio, du format Ogg et des repères de temps. Lancement : npm test
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OggOpus, concat } from '../public/ogg.js';
import { stamp, parsePassages, addPassage, plain } from '../public/passages.js';

const ROOT = path.join(import.meta.dirname, '..'), PORT = 18000 + process.pid % 2000, B = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'cours-'));
let child, cookie = '';

async function start() {
  child = spawn(process.execPath, ['server/server.js'], { cwd: ROOT, env: { ...process.env, PORT, DATA_DIR: DATA, HOME: path.join(DATA, 'home'), APP_PASSWORD: 'essai', CLAUDE_BIN: `${process.execPath} ${path.join(ROOT, 'test/fake-claude.js')}` } });
  await new Promise((ok, ko) => { child.stdout.once('data', ok); child.once('exit', () => ko(new Error('Le serveur ne démarre pas'))); });
}
const stop = () => new Promise(r => { child.removeAllListeners('exit'); child.once('exit', r); child.kill('SIGKILL'); });
const req = (url, opt = {}) => fetch(B + url, { ...opt, headers: { cookie, ...opt.headers } });
const post = (url, body, method = 'POST') => req(url, { method, body: JSON.stringify(body) });
const newCourse = async () => (await (await post('/api/courses', {})).json()).id;

before(async () => {
  await start();
  cookie = (await post('/api/signup', { name: 'Moi', email: 'moi@exemple.fr', password: 'motdepasse', code: 'essai' })).headers.get('set-cookie').split(';')[0];
});
after(async () => { await stop(); fs.rmSync(DATA, { recursive: true, force: true }); });

// Enregistrement fictif : en-têtes puis n morceaux de 5 s (paquets de 20 ms).
function chunks(n) {
  const ogg = new OggOpus(), out = [{ bytes: ogg.head(), from: 0, to: 0 }];
  for (let i = 0; i < n; i++) {
    const from = ogg.time, pages = [];
    for (let s = 0; s < 5; s++) { for (let k = 0; k < 50; k++) ogg.add(new Uint8Array([i, s, k]), 20000); pages.push(ogg.flush(i === n - 1 && s === 4)); }
    out.push({ bytes: concat(pages), from, to: ogg.time });
  }
  return out;
}
async function record(id, list) {
  const rec = await (await post(`/api/courses/${id}/audio`, { kind: 'mic' })).json(), url = `/api/courses/${id}/audio/${rec.id}`;
  let offset = 0;
  for (const c of list) { const r = await send(url, offset, c); assert.equal(r.status, 200); offset += c.bytes.length; }
  return { ...rec, url, size: offset };
}
const send = (url, offset, c) => req(`${url}?offset=${offset}&from=${c.from}&to=${c.to}`, { method: 'POST', body: c.bytes });

test('sans connexion, le son est inaccessible', async () => {
  const id = await newCourse(), r = await record(id, chunks(1));
  for (const u of [r.url, r.url + '/slice?from=0&to=2']) assert.equal((await fetch(B + u)).status, 401);
});

test('envoi par morceaux, relecture complète et par plage', async () => {
  const list = chunks(4), id = await newCourse(), r = await record(id, list), all = Buffer.from(concat(list.map(c => c.bytes)));
  assert.deepEqual(Buffer.from(await (await req(r.url)).arrayBuffer()), all);
  const part = await req(r.url, { headers: { range: 'bytes=10-19' } });
  assert.equal(part.status, 206); assert.equal(part.headers.get('content-range'), `bytes 10-19/${all.length}`);
  assert.deepEqual(Buffer.from(await part.arrayBuffer()), all.subarray(10, 20));
  assert.equal((await req(r.url, { headers: { range: `bytes=${all.length}-` } })).status, 416);
  assert.match((await req(r.url + '?dl=1')).headers.get('content-disposition'), /^attachment/);
});

test('un morceau renvoyé deux fois est ignoré, un trou ou un format inconnu est refusé', async () => {
  const list = chunks(2), id = await newCourse(), r = await record(id, list);
  assert.equal((await send(r.url, list[0].bytes.length, list[1])).status, 200);
  assert.equal((await (await req(`/api/courses/${id}`)).json()).recordings[0].size, r.size);
  assert.equal((await send(r.url, r.size + 5, list[1])).status, 409);
  const other = await (await post(`/api/courses/${id}/audio`, {})).json();
  assert.equal((await send(`/api/courses/${id}/audio/${other.id}`, 0, { bytes: new Uint8Array(40), from: 0, to: 0 })).status, 400);
  assert.equal((await req(`/api/courses/${id}/audio/0000000000`)).status, 404);
});

test('un extrait contient les en-têtes et seulement les morceaux utiles', async () => {
  const list = chunks(4), id = await newCourse(), r = await record(id, list);
  const s = await req(r.url + '/slice?from=6&to=9');
  assert.equal(Number(s.headers.get('x-slice-start')), list[2].from);
  assert.deepEqual(Buffer.from(await s.arrayBuffer()), Buffer.from(concat([list[0].bytes, list[2].bytes])));
  assert.equal((await req(r.url + '/slice?from=9&to=6')).status, 400);
  assert.equal((await req(r.url + '/slice?from=900&to=910')).status, 404);
});

test('après un arrêt brutal, le son et l’avancement sont gardés et l’envoi continue', async () => {
  const list = chunks(3), id = await newCourse(), r = await record(id, list.slice(0, 3));
  await post(`/api/courses/${id}`, { transcript: '[0:00] Bonjour', progress: { [r.id]: 4 } }, 'PATCH');
  const file = path.join(DATA, 'audio', id, r.id + '.ogg');
  await stop(); fs.appendFileSync(file, 'reste incomplet'); await start();
  const c = await (await req(`/api/courses/${id}`)).json();
  assert.equal(c.recordings[0].tr, 4);
  assert.equal((await send(r.url, r.size, list[3])).status, 200);
  assert.deepEqual(Buffer.from(await (await req(r.url)).arrayBuffer()), Buffer.from(concat(list.map(x => x.bytes))));
});

test('l’avancement ne recule pas ; un second enregistrement suit le premier dans le temps', async () => {
  const id = await newCourse(), r = await record(id, chunks(2));
  await post(`/api/courses/${id}`, { transcript: 'a', progress: { [r.id]: 8 } }, 'PATCH');
  await post(`/api/courses/${id}`, { transcript: 'b', progress: { [r.id]: 3 } }, 'PATCH');
  const r2 = await (await post(`/api/courses/${id}/audio`, {})).json();
  assert.equal(r2.base, 10);
  assert.equal((await (await req(`/api/courses/${id}`)).json()).recordings[0].tr, 8);
});

test('supprimer le son garde le texte ; supprimer le cours efface tout', async () => {
  const id = await newCourse(), r = await record(id, chunks(1)), dir = path.join(DATA, 'audio', id);
  await post(`/api/courses/${id}`, { transcript: '[0:00] Bonjour' }, 'PATCH');
  assert.equal((await req(r.url, { method: 'DELETE' })).status, 200);
  assert.deepEqual(fs.readdirSync(dir), []);
  assert.equal((await req(r.url)).status, 404);
  assert.equal((await (await req(`/api/courses/${id}`)).json()).transcript, '[0:00] Bonjour');
  await req(`/api/courses/${id}`, { method: 'DELETE' });
  assert.equal(fs.existsSync(dir), false);
});

test('repères de temps : lecture, ordre, répétition, retrait', () => {
  assert.equal(stamp(3725), '1:02:05');
  let t = addPassage('', 0, 'Un.'); t = addPassage(t, 50, 'Trois.'); t = addPassage(t, 25, 'Deux.');
  assert.equal(t, '[0:00] Un.\n\n[0:25] Deux.\n\n[0:50] Trois.');
  assert.equal(addPassage(t, 75, 'Trois.'), t);
  assert.deepEqual(parsePassages(t).map(p => p.t), [0, 25, 50]);
  assert.deepEqual(parsePassages('Texte collé'), [{ t: null, text: 'Texte collé' }]);
  assert.equal(addPassage('Texte collé', null, 'Suite.'), 'Texte collé\n\nSuite.');
  assert.equal(plain(t), 'Un.\n\nDeux.\n\nTrois.');
});

test('Ogg : pages chaînées, paquets de plus de 255 octets, fin de flux', () => {
  const o = new OggOpus(); o.head(); o.add(new Uint8Array(300), 20000);
  const p = o.flush(true);
  assert.equal(String.fromCharCode(...p.slice(0, 4)), 'OggS');
  assert.equal(p[5], 4); assert.equal(p[18], 2); assert.deepEqual([...p.slice(26, 29)], [2, 255, 45]);
  assert.equal(p.length, 29 + 300);
});
