// Tests des autres IA : connexion, choix, analyse, lecture d'une photo et d'un PDF, erreurs, clé jamais montrée. Un faux service remplace le vrai. Lancement : npm test
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync, spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..'), PORT = 34000 + process.pid % 2000, B = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'ia-')), KEY = 'sk-cle-tres-secrete-9876';
let child, cookie = '', service, url, mode = 'ok', seen = [];
const req = async (u, method = 'GET', body) => {
  const r = await fetch(B + u, { method, headers: { cookie }, body: body && (Buffer.isBuffer(body) ? body : JSON.stringify(body)) }), text = await r.text();
  if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
  return { status: r.status, text, body: JSON.parse(text) };
};
const until = async (read, ok) => { for (let i = 0; i < 150; i++) { const v = await read(); if (ok(v)) return v; await new Promise(r => setTimeout(r, 100)); } throw new Error('délai dépassé'); };
/** Le faux service répond comme le faux Claude, par morceaux, au format d'OpenAI. */
function answer(q, res) {
  if (q.headers.authorization !== 'Bearer ' + KEY) return res.writeHead(401).end(JSON.stringify({ error: { message: 'bad key ' + KEY } }));
  if (q.url === '/v1/models') return res.end(JSON.stringify({ data: ['petit-modele', 'models/grand-modele', 'text-embedding-3', 'whisper-1'].map(id => ({ id })) }));
  let raw = ''; q.on('data', d => raw += d).on('end', () => {
    const b = JSON.parse(raw), said = b.messages[0].content, prompt = typeof said === 'string' ? said : said[0].text;
    seen.push({ model: b.model, images: typeof said === 'string' ? 0 : said.filter(x => x.type === 'image_url' && /^data:image\/(png|jpeg);base64,.{20}/.test(x.image_url.url)).length, prompt });
    if (mode === 'busy') { mode = 'ok'; return res.writeHead(429, { 'retry-after': '1' }).end('{}'); }
    if (mode === 'empty') return res.writeHead(402).end(JSON.stringify({ error: { message: 'Insufficient Balance' } }));
    const text = /mot OK/.test(prompt) ? 'OK' : typeof said !== 'string' ? 'Texte lu sur les images : la patience est une lumière, dit le professeur.' : spawnSync(process.execPath, [path.join(ROOT, 'test/fake-claude.js')], { input: prompt }).stdout.toString();
    res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write(': attente\n\n');
    for (let i = 0; i < text.length; i += 200) res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: text.slice(i, i + 200) } }] }) + '\n\n');
    res.end('data: ' + JSON.stringify({ choices: [{ delta: {}, finish_reason: mode === 'cut' ? 'length' : 'stop' }] }) + '\n\ndata: [DONE]\n\n');
  });
}
async function boot() {
  child = spawn(process.execPath, ['server/server.js'], { cwd: ROOT, env: { ...process.env, PORT, DATA_DIR: DATA, HOME: path.join(DATA, 'home'), APP_PASSWORD: 'essai', CLAUDE_BIN: `${process.execPath} ${path.join(ROOT, 'test/fake-claude.js')}` } });
  await new Promise((ok, ko) => { child.stdout.once('data', ok); child.once('exit', () => ko(new Error('Le serveur ne démarre pas'))); });
}
const stop = () => new Promise(r => { child.removeAllListeners('exit'); child.once('exit', r); child.kill('SIGKILL'); });
async function course() {
  const c = (await req('/api/courses', 'POST', { source: 'notes', title: 'Cours' })).body;
  await req('/api/courses/' + c.id, 'PATCH', { transcript: '[00:00] Le contentement est un trésor qui ne s’épuise pas, dit le professeur au début de ce cours, et il le répète.' }); return '/api/courses/' + c.id;
}
const analysed = async c => { await req(c + '/analyze', 'POST'); return until(async () => (await req(c)).body, x => ['done', 'error'].includes(x.status.stage)); };

before(async () => {
  service = http.createServer(answer); await new Promise(r => service.listen(0, '127.0.0.1', r)); url = `http://127.0.0.1:${service.address().port}/v1`;
  await boot(); await req('/api/signup', 'POST', { name: 'Prof', email: 'prof@exemple.fr', password: 'motdepasse', code: 'essai' });
});
after(async () => { await stop(); service.close(); service.closeAllConnections(); fs.rmSync(DATA, { recursive: true, force: true }); });

test('Claude est l’IA de départ, et une clé refusée n’est pas gardée', async () => {
  const { body } = await req('/api/ai'); assert.equal(body.active, 'claude'); assert.equal(body.list[0].id, 'deepseek'); assert.ok(body.list.every(x => !x.connected));
  for (const bad of [{ url, key: 'mauvaise-cle' }, { url: 'ftp://exemple.fr', key: KEY }, { url: 'http://127.0.0.1:9', key: KEY }, { url, key: 'clé accentuée' }]) assert.equal((await req('/api/ai/other', 'POST', bad)).status, 400);
  assert.equal((await req('/api/ai/deepseek', 'POST', { key: '' })).status, 400); assert.equal((await req('/api/ai/inconnue', 'POST', {})).status, 404);
  assert.equal((await req('/api/ai/other', 'PATCH', { active: true })).status, 409); assert.ok(!fs.existsSync(path.join(DATA, 'ai.json')));
});

test('connecter une IA, la choisir, et analyser un cours avec elle', async () => {
  const made = await req('/api/ai/other', 'POST', { url: url + '/', key: KEY }), it = made.body.list.find(x => x.id === 'other');
  assert.deepEqual([it.connected, it.hint, it.models], [true, '…9876', ['petit-modele', 'grand-modele']]); assert.equal(made.body.active, 'claude', 'la connecter ne la choisit pas');
  assert.equal((await req('/api/ai/other', 'PATCH', { model: 'inconnu', active: true })).status, 400);
  assert.equal((await req('/api/ai/other', 'PATCH', { model: 'grand-modele', active: true })).body.active, 'other');
  assert.equal((await req('/api/meta')).body.ai, 'Autre IA');
  seen = []; mode = 'busy'; const c = await analysed(await course());
  assert.equal(c.status.stage, 'done', c.status.msg); assert.equal(c.cards.length, 3); assert.ok(c.analysis.concepts.length); assert.ok(seen.length >= 4 && seen.every(x => x.model === 'grand-modele'));
  for (const u of ['/api/ai', '/api/meta', '/api/courses']) assert.ok(!(await req(u)).text.includes(KEY));
  assert.equal(fs.statSync(path.join(DATA, 'ai.json')).mode & 0o777, 0o600);
});

test('une photo et un PDF scanné sont envoyés en images', async () => {
  const c = await course(), png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
  await req(c + '/notes?name=photo.png', 'POST', png); seen = []; const d = await analysed(c);
  assert.equal(d.status.stage, 'done', d.status.msg); assert.match(d.notes[0].text, /lumière/); assert.equal(seen.find(x => x.images).images, 1);
  try { execFileSync('pdftoppm', ['-v'], { stdio: 'ignore' }); } catch { return; }   // poppler est dans l'image Docker, pas forcément ici
  const page = n => `${n} 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n`;
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R 4 0 R]/Count 2>>endobj\n' + page(3) + page(4) + 'trailer<</Root 1 0 R/Size 5>>\n%%EOF');
  const e = await course(); await req(e + '/notes?name=scan.pdf', 'POST', pdf); seen = []; await analysed(e); assert.equal(seen.find(x => x.images).images, 2);
});

test('crédit épuisé, réponse coupée, redémarrage et retour à Claude', async () => {
  const c = await course();
  mode = 'empty'; assert.match((await analysed(c)).status.msg, /Ton crédit Autre IA est épuisé/);
  mode = 'cut'; assert.match((await analysed(c)).status.msg, /coupée/); mode = 'ok';
  await stop(); await boot(); assert.equal((await req('/api/ai')).body.active, 'other', 'le choix survit à un redémarrage');
  const list = (await req('/api/backups')).body; assert.ok(!JSON.stringify(list).includes(KEY));
  assert.deepEqual((await req('/api/ai/other/test', 'POST')).body, { ok: true });
  const off = (await req('/api/ai/other', 'DELETE')).body; assert.equal(off.active, 'claude'); assert.ok(!off.list.some(x => x.connected)); assert.ok(!fs.readFileSync(path.join(DATA, 'ai.json'), 'utf8').includes(KEY));
  seen = []; assert.equal((await analysed(c)).status.stage, 'done'); assert.equal(seen.length, 0);
});
