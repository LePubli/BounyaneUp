// Tests des supports du professeur : envoi, lecture, analyse et changement d'auteur. Lancement : npm test
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..'), PORT = 28000 + process.pid % 2000, B = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'supports-')), LOG = path.join(DATA, 'claude.log');
let child, cookie = '';
const req = async (url, method = 'GET', body) => { const r = await fetch(B + url, { method, headers: { cookie }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) }); return { status: r.status, cookie: r.headers.get('set-cookie'), body: await r.json().catch(() => null) }; };
const analyzed = async id => {
  assert.ok((await req(`/api/courses/${id}/analyze`, 'POST')).status < 300);
  for (let i = 0; i < 100; i++) { const c = (await req('/api/courses/' + id)).body; if (['done', 'error'].includes(c.status.stage)) return c; await new Promise(r => setTimeout(r, 100)); }
  throw new Error('analyse trop longue');
};
/** PDF minimal : une ligne de texte par élément, sur autant de pages que demandé. */
function pdf(pages, line) {
  const objs = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Count ${pages}/Kids[${Array.from({ length: pages }, (_, i) => 4 + 2 * i + ' 0 R').join(' ')}]>>`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  for (let i = 1; i <= pages; i++) {
    const text = 'BT /F1 9 Tf 40 780 Td 12 TL ' + Array.from({ length: 6 }, (_, k) => `(${line(i, k)}) Tj T*`).join(' ') + ' ET';
    objs.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${4 + 2 * i - 1} 0 R>>`, `<</Length ${text.length}>>stream\n${text}\nendstream`);
  }
  let out = '%PDF-1.4\n'; const at = objs.map((o, i) => { const p = out.length; out += `${i + 1} 0 obj${o}endobj\n`; return p; }), x = out.length;
  return Buffer.from(out + `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
}
const line = (page, k) => `Page ${page} phrase ${k} du support sur le contentement avec quelques mots en plus.`;

before(async () => {
  child = spawn(process.execPath, ['server/server.js'], { cwd: ROOT, env: { ...process.env, PORT, DATA_DIR: DATA, FAKE_LOG: LOG, HOME: path.join(DATA, 'home'), APP_PASSWORD: 'essai', CLAUDE_BIN: `${process.execPath} ${path.join(ROOT, 'test/fake-claude.js')}` } });
  await new Promise((ok, ko) => { child.stdout.once('data', ok); child.once('exit', () => ko(new Error('Le serveur ne démarre pas'))); });
  cookie = (await req('/api/signup', 'POST', { name: 'Moi', email: 'moi@exemple.fr', password: 'motdepasse', code: 'essai' })).cookie.split(';')[0];
});
after(async () => { child.removeAllListeners('exit'); await new Promise(r => { child.once('exit', r); child.kill('SIGKILL'); }); fs.rmSync(DATA, { recursive: true, force: true }); });

test('support court : lu par Claude, intégré comme référence, puis reclassé en notes', async () => {
  const c = (await req('/api/courses', 'POST', { source: 'notes' })).body, url = `/api/courses/${c.id}/notes`;
  assert.equal((await req(url + '?name=x.pdf&role=support', 'POST', Buffer.from('pas un document du tout'))).status, 400);
  await req(url + '/text', 'POST', { text: 'Mes notes personnelles, assez longues pour être gardées.' });
  const n = (await req(url + '?name=Chapitre%201.pdf&role=support', 'POST', pdf(2, line))).body;
  assert.equal(n.role, 'support'); assert.equal(n.studentId, '');
  const done = await analyzed(c.id), log = fs.readFileSync(LOG, 'utf8');
  assert.equal(done.status.stage, 'done'); assert.equal(done.analysis.notesUsed.length, 2);
  assert.match(log, /contient un support de cours donné par le professeur/);
  assert.equal(done.chapters[0].note, n.id, 'sans transcription, les chapitres commencent par le support');
  const file = await fetch(`${B}${url}/${n.id}/file`, { headers: { cookie } });
  assert.equal(file.headers.get('content-type'), 'application/pdf');

  const me = (await req('/api/meta')).body.students.find(s => s.me), moved = (await req(`${url}/${n.id}`, 'PATCH', { role: '', studentId: me.id })).body;
  assert.equal(moved.role, ''); assert.equal(moved.studentId, me.id);
  assert.ok(!(await req('/api/courses/' + c.id)).body.analysis.notesUsed.includes(n.id), 'à intégrer de nouveau');
});

test('support long et tapé : texte repris en entier, sans passer par Claude', { skip: spawnSync('pdftotext', ['-v']).error && 'pdftotext absent' }, async () => {
  const c = (await req('/api/courses', 'POST', { source: 'notes' })).body;
  const n = (await req(`/api/courses/${c.id}/notes?name=Livre.pdf&role=support`, 'POST', pdf(20, line))).body;
  fs.writeFileSync(LOG, '');
  assert.equal((await analyzed(c.id)).status.stage, 'done');
  const { text } = (await req(`/api/courses/${c.id}/notes/${n.id}/text`)).body;
  assert.ok(text.includes(line(1, 0)) && text.includes(line(20, 5)));
  assert.ok(!text.includes('\n' + 'Page 1 phrase 1'), 'les lignes d’un paragraphe sont réunies');
  assert.doesNotMatch(fs.readFileSync(LOG, 'utf8'), /Retranscris tout le contenu/);

  // long et scanné (ici, presque sans texte) : Claude le lit par tranches
  await req(`/api/courses/${c.id}/notes?name=Scan.pdf&role=support`, 'POST', pdf(20, () => 'x'));
  assert.equal((await analyzed(c.id)).analysis.notesUsed.length, 2);
  const log = fs.readFileSync(LOG, 'utf8');
  assert.match(log, /pages 1 à 15/); assert.match(log, /pages 16 à 20/);
});

test('livre du module : les pages d’un PDF sortent en images', { skip: spawnSync('pdftoppm', ['-v']).error && 'pdftoppm absent' }, async () => {
  const c = (await req('/api/courses', 'POST', { source: 'notes' })).body, url = `/api/courses/${c.id}/notes`;
  const n = (await req(url + '?name=Trois.pdf&role=support', 'POST', pdf(3, line))).body, page = i => fetch(`${B}${url}/${n.id}/pages/${i}`, { headers: { cookie } });
  assert.deepEqual((await req(`${url}/${n.id}/pages`)).body, { pages: 3, total: 3 });
  const r = await page(3); assert.equal(r.headers.get('content-type'), 'image/jpeg'); assert.equal(Buffer.from(await r.arrayBuffer()).readUInt16BE(0), 0xffd8);
  for (const i of [0, 4]) assert.equal((await page(i)).status, 404, 'page ' + i);
  const t = (await req(url + '/text', 'POST', { text: 'Une note en texte, assez longue pour être gardée.' })).body;
  assert.equal((await req(`${url}/${t.id}/pages`)).status, 400);
  const bad = (await req(url + '?name=abime.pdf&role=support', 'POST', Buffer.from('%PDF-1.4 fichier abîmé'))).body;
  assert.equal((await req(`${url}/${bad.id}/pages`)).body.pages, 0); assert.equal((await fetch(`${B}${url}/${bad.id}/pages/1`, { headers: { cookie } })).status, 404);
});
