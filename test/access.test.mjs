// Tests des accès élèves : compte créé ou validé par le compte principal, lien de partage sans compte, e-mails (vrai dialogue SMTP chiffré avec un faux serveur). Lancement : npm test
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';

const ROOT = path.join(import.meta.dirname, '..'), PORT = 34000 + process.pid % 2000, B = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'acces-')), CERT = path.join(DATA, 'cert.pem'), KEY = path.join(DATA, 'key.pem');
let child, owner = '', ip = 0, mod, other, course, hidden, smtps, smtp;
const req = async (url, method = 'GET', body, as = owner, from = '10.1.0.' + ++ip) => {
  const r = await fetch(B + url, { method, headers: { cookie: as, 'x-forwarded-for': from }, body: body && JSON.stringify(body) }), text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, body: json, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
};
const until = async (read, ok) => { for (let i = 0; i < 100; i++) { const v = await read(); if (ok(v)) return v; await new Promise(r => setTimeout(r, 100)); } throw new Error('délai dépassé'); };
const DAY = 864e5, near = (t, days) => assert.ok(Math.abs(t - Date.now() - days * DAY) < 60e3, 'fin attendue dans ' + days + ' jours');

/* ---------- faux serveur d'envoi ---------- */
const mails = [], USER = 'prof@exemple.fr', PASS = 'cle-secrete';
/** Suit le dialogue ; plain : connexion en clair qui propose STARTTLS ; login : ne propose qu'AUTH LOGIN. */
function talk(socket, { plain = false, login = false, greet = true } = {}) {
  let buffer = '', data = false, step = 0, user = ''; const say = s => socket.write(s + '\r\n'), mail = {};
  socket.on('error', () => {}); if (greet) say('220 essai');
  const onData = d => {
    buffer += d;
    if (data) { const end = buffer.indexOf('\r\n.\r\n'); if (end < 0) return; mails.push({ ...mail, raw: buffer.slice(0, end) }); buffer = buffer.slice(end + 5); data = false; say('250 ok'); }
    for (let i; (i = buffer.indexOf('\r\n')) >= 0 && !data;) {
      const line = buffer.slice(0, i); buffer = buffer.slice(i + 2);
      if (step) { const v = Buffer.from(line, 'base64').toString(); if (step === 1) { user = v; step = 2; say('334 UGFzc3dvcmQ6'); } else { step = 0; say(user === USER && v === PASS ? '235 ok' : '535 refus'); } }
      else if (line.startsWith('EHLO')) say(plain ? '250-essai\r\n250 STARTTLS' : '250-essai\r\n250 AUTH ' + (login ? 'LOGIN' : 'LOGIN PLAIN'));
      else if (line === 'STARTTLS') { say('220 vas-y'); socket.off('data', onData); return talk(new tls.TLSSocket(socket, { isServer: true, cert: fs.readFileSync(CERT), key: fs.readFileSync(KEY) }), { login: true, greet: false }); }
      else if (plain) say('530 chiffrement obligatoire');
      else if (line.startsWith('AUTH PLAIN ')) say(Buffer.from(line.slice(11), 'base64').toString() === '\0' + USER + '\0' + PASS ? '235 ok' : '535-refus\r\n535 mot de passe');
      else if (line === 'AUTH LOGIN') { step = 1; say('334 VXNlcm5hbWU6'); }
      else if (line.startsWith('MAIL FROM')) { mail.from = line; say('250 ok'); }
      else if (line.startsWith('RCPT TO')) { mail.to = line.match(/<(.*)>/)[1]; say(mail.to.startsWith('refuse') ? '550 inconnu' : '250 ok'); }
      else if (line === 'DATA') { data = true; say('354 va'); }
      else if (line === 'QUIT') socket.end();
    }
  };
  socket.on('data', onData);
}
const textOf = m => Buffer.from(m.raw.split('text/plain')[1].split('\r\n\r\n')[1].split('\r\n--')[0], 'base64').toString();
const subjectOf = m => [...m.raw.split('\r\nDate:')[0].split('Subject:')[1].matchAll(/=\?UTF-8\?B\?(.*?)\?=/g)].map(x => Buffer.from(x[1], 'base64').toString()).join('');
const mailTo = to => until(async () => mails.findLast(m => m.to === to), Boolean);

async function analysed(moduleId) {
  const { id } = (await req('/api/courses', 'POST', { source: 'notes', moduleId, title: 'Cours' })).body, url = '/api/courses/' + id;
  await req(url, 'PATCH', { transcript: '[00:00] Le contentement est un trésor qui ne s’épuise pas, dit le professeur au début de ce cours.' });
  await req(url + '/notes/text', 'POST', { name: 'perso', text: 'PHRASEPRIVEE dans mes notes personnelles, assez longues.' });
  await req(url + '/analyze', 'POST'); await until(async () => (await req(url)).body, x => x.status.stage === 'done'); return id;
}
before(async () => {
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost', '-keyout', KEY, '-out', CERT], { stdio: 'ignore' });
  smtps = tls.createServer({ cert: fs.readFileSync(CERT), key: fs.readFileSync(KEY) }, s => talk(s)); smtp = net.createServer(s => talk(s, { plain: true }));
  await Promise.all([smtps, smtp].map(s => new Promise(ok => s.listen(0, 'localhost', ok))));
  child = spawn(process.execPath, ['server/server.js'], { cwd: ROOT, env: { ...process.env, NODE_EXTRA_CA_CERTS: CERT, PORT, DATA_DIR: DATA, HOME: path.join(DATA, 'home'), APP_PASSWORD: 'essai', CLAUDE_BIN: `${process.execPath} ${path.join(ROOT, 'test/fake-claude.js')}` } });
  await new Promise((ok, ko) => { child.stdout.once('data', ok); child.once('exit', () => ko(new Error('Le serveur ne démarre pas'))); });
  owner = (await req('/api/signup', 'POST', { name: 'Prof', email: USER, password: 'motdepasse', code: 'essai' }, '')).cookie;
  [mod, other] = await Promise.all(['Qana’a', 'Autre'].map(async name => (await req('/api/meta/modules', 'POST', { name })).body.id));
  course = await analysed(mod); hidden = await analysed(other);
});
after(() => { child.kill('SIGKILL'); smtps.close(); smtp.close(); fs.rmSync(DATA, { recursive: true, force: true }); });

test('une demande sans invitation n’ouvre rien avant la validation', async () => {
  const LINA = { name: 'Lina', email: 'lina@exemple.fr', password: 'motdepasse' }, login = () => req('/api/login', 'POST', LINA, '');
  const asked = await req('/api/signup', 'POST', LINA, ''); assert.deepEqual([asked.status, asked.body, asked.cookie], [202, { pending: true }, '']);
  assert.equal((await req('/api/signup', 'POST', LINA, '')).status, 400);
  const refused = await login(); assert.deepEqual([refused.status, refused.cookie], [403, '']); assert.match(refused.body.error, /validé/);
  assert.equal((await req('/api/login', 'POST', { ...LINA, password: 'faux' }, '')).status, 401);
  assert.equal((await req('/api/meta')).body.asking, 1);
  const { id } = (await req('/api/members')).body.members[0], url = '/api/members/' + id;
  for (const [m, x] of [['POST', '/reset'], ['PATCH', '/modules/' + mod]]) assert.equal((await req(url + x, m, {})).status, 409);
  assert.equal((await req(url + '/accept', 'POST', { moduleId: 'ffffffffff' })).status, 404); assert.equal((await req(url + '/accept', 'POST', { moduleId: mod, rule: { days: -1 } })).status, 400);
  assert.equal((await login()).status, 403, 'une validation ratée ne valide pas');
  const done = await req(url + '/accept', 'POST', { moduleId: mod, rule: { days: 7 } }); assert.deepEqual([done.status, done.body.mail], [200, 'off']); near(done.body.members[0].access[0].until, 7);
  assert.equal((await req(url + '/accept', 'POST', {})).status, 409);
  const lina = (await login()).cookie; assert.deepEqual((await req('/api/courses', 'GET', null, lina)).body.map(c => c.id), [course]);
  for (const [m, x] of [['POST', '/api/members'], ['POST', url + '/accept'], ['POST', '/api/members/shares'], ['GET', '/api/mail'], ['POST', '/api/mail']]) assert.equal((await req(x, m, m === 'POST' ? { moduleId: mod } : null, lina)).status, 403, x);
  await req(url, 'DELETE');
});

test('demandes : refus, invitation reçue entre-temps, fermeture et limite', async () => {
  const OMAR = { name: 'Omar', email: 'omar@exemple.fr', password: 'motdepasse' };
  await req('/api/signup', 'POST', OMAR, ''); await req('/api/members/' + (await req('/api/members')).body.members[0].id, 'DELETE');
  assert.equal((await req('/api/login', 'POST', OMAR, '')).status, 401);
  await req('/api/signup', 'POST', OMAR, '');
  const [{ code }] = (await req('/api/members/invites', 'POST', { moduleId: mod })).body.invites;
  assert.equal((await req('/api/signup', 'POST', { ...OMAR, code }, '')).status, 201);
  const { members } = (await req('/api/members')).body; assert.deepEqual(members.map(x => [x.name, x.pending]), [['Omar', false]]); await req('/api/members/' + members[0].id, 'DELETE');

  await req('/api/members', 'PATCH', { open: false });
  assert.equal((await req('/api/session', 'GET', null, '')).body.open, false); assert.equal((await req('/api/signup', 'POST', OMAR, '')).status, 403);
  assert.equal((await req('/api/members', 'PATCH', { shareAudio: true })).body.open, false, 'un réglage ne change pas l’autre'); await req('/api/members', 'PATCH', { open: true });

  const tries = []; for (let i = 0; i < 6; i++) tries.push((await req('/api/signup', 'POST', { ...OMAR, email: 'court', password: 'x' }, '', '10.8.8.8')).status);
  assert.deepEqual(tries, [400, 400, 400, 400, 400, 429]);
});

test('le compte principal crée un compte, l’élève choisit son mot de passe', async () => {
  for (const [bad, status] of [[{ name: '' }, 400], [{ email: 'nul' }, 400], [{ email: 'a<b@exemple.fr' }, 400], [{ email: USER }, 409], [{ moduleId: 'ffffffffff' }, 404]]) assert.equal((await req('/api/members', 'POST', { name: 'Sara', email: 'sara@exemple.fr', ...bad })).status, status);
  assert.equal((await req('/api/members')).body.members.length, 0, 'une création refusée ne laisse rien');
  const made = await req('/api/members', 'POST', { name: 'Sara', email: 'Sara@exemple.fr', moduleId: mod, rule: { days: 30 } }), [sara] = made.body.members;
  assert.deepEqual([made.status, made.body.mail, sara.ready, sara.seen, sara.pending], [201, 'off', false, '', false]); near(sara.access[0].until, 30); near(made.body.link.until, 7);
  for (const password of ['', 'motdepasse']) assert.equal((await req('/api/login', 'POST', { email: 'sara@exemple.fr', password }, '')).status, 401);
  const me = await req('/api/reset', 'POST', { token: made.body.link.token, password: 'motdepasse' }, ''); assert.equal(me.status, 200);
  assert.deepEqual((await req('/api/courses', 'GET', null, me.cookie)).body.map(c => c.id), [course]);
  assert.equal((await req('/api/members')).body.members[0].ready, true); await req('/api/members/' + sara.id, 'DELETE');
});

test('lien de partage : un seul module, en lecture, sans rien garder', async () => {
  const make = async () => (await req('/api/members/shares', 'POST', { moduleId: mod })).body.shares[0], open = (code, as = '', leave) => req('/api/guest', 'POST', { code, leave }, as);
  assert.equal((await req('/api/members/shares', 'POST', { moduleId: 'ffffffffff' })).status, 404);
  const old = await make(), stale = (await open(old.code)).cookie, share = await make(); near(share.until, 30); assert.equal(share.key, undefined);
  assert.equal((await open(old.code)).status, 404, 'un nouveau lien annule l’ancien'); assert.equal((await req('/api/me', 'GET', null, stale)).status, 401);
  const entered = await open(share.code), guest = entered.cookie, get = url => req(url, 'GET', null, guest); assert.deepEqual(entered.body, { moduleId: mod });

  assert.equal((await get('/api/me')).body.role, 'guest'); assert.deepEqual((await get('/api/meta')).body.modules.map(m => m.id), [mod]); assert.deepEqual((await get('/api/courses')).body.map(c => c.id), [course]);
  const full = (await get('/api/courses/' + course)).body; assert.match(full.transcript, /trésor/); assert.ok(!JSON.stringify(full).includes('PHRASEPRIVEE')); assert.equal((await get('/api/courses/' + hidden)).status, 404);
  // le son reste fermé, même quand il est ouvert aux élèves (test précédent)
  const a = `/api/courses/${course}/audio`, rec = (await req(a, 'POST', { kind: 'mic' })).body.id; await req(`${a}/${rec}`, 'PATCH', {});
  assert.equal((await get(`${a}/${rec}`)).status, 403); assert.deepEqual((await get('/api/courses/' + course)).body.recordings, []);
  for (const [m, x] of [['POST', '/api/account'], ['POST', '/api/account/password'], ['POST', '/api/join'], ['GET', '/api/members'], ['GET', '/api/mail'], ['POST', '/api/asks'], ['PATCH', '/api/courses/' + course], ['POST', `/api/courses/${course}/proposals/text`]]) assert.equal((await req(x, m, m === 'GET' ? null : { text: 'un texte assez long pour passer' }, guest)).status, 403, x);

  // une fiche se retourne, mais rien n'est écrit
  assert.equal((await req(`/api/courses/${course}/cards/0/review`, 'POST', { ok: true }, guest)).body.card.box, 1); assert.equal((await get('/api/courses/' + course)).body.cards[0].box, undefined);
  assert.deepEqual(fs.readdirSync(path.join(DATA, 'members')), []);

  // une session déjà ouverte ne se perd pas sans accord
  assert.deepEqual([(await open(share.code, owner)).cookie, (await open(share.code, owner)).body.moduleId], ['', mod]);
  const made = (await req('/api/members', 'POST', { name: 'Ali', email: 'ali@exemple.fr', moduleId: other })).body, ali = (await req('/api/reset', 'POST', { token: made.link.token, password: 'motdepasse' }, '')).cookie;
  assert.equal((await open(share.code, ali)).status, 409); assert.ok((await open(share.code, ali, true)).cookie);
  await req(`/api/members/${made.link && made.members[0].id}/modules/${mod}`, 'PATCH', {}); assert.deepEqual([(await open(share.code, ali)).status, (await open(share.code, ali)).cookie], [200, '']);

  // durée, puis arrêt : la session ouverte se ferme avec le lien
  assert.equal((await req('/api/members/shares/' + share.code, 'PATCH', { rule: { days: -1 } })).status, 400);
  near((await req('/api/members/shares/' + share.code, 'PATCH', { rule: { days: 7 } })).body.shares[0].until, 7);
  assert.equal((await req('/api/members/shares/' + share.code, 'PATCH', { rule: { days: 0 } })).body.shares[0].until, null); assert.equal((await get('/api/me')).status, 200);
  assert.equal((await req('/api/me', 'GET', null, guest.replace(share.code, made.members[0].id))).status, 401, 'le jeton d’un visiteur ne devient pas celui d’un élève');
  assert.deepEqual((await req('/api/members/shares/' + share.code, 'DELETE')).body.shares, []); assert.equal((await get('/api/courses')).status, 401); assert.equal((await open(share.code)).status, 404);
  await req('/api/members/' + made.members[0].id, 'DELETE');
});

test('e-mails : connexion vérifiée, puis un message à chaque étape', async () => {
  const box = { host: 'localhost', port: smtp.address().port, user: USER, pass: PASS, site: 'https://rihla.exemple.fr/x' }, set = b => req('/api/mail', 'POST', { ...box, ...b });
  for (const bad of [{ host: 'a b' }, { port: 0 }, { pass: '' }, { from: 'nul' }, { site: 'javascript:1' }]) assert.equal((await set(bad)).status, 400);
  const wrong = await set({ pass: 'faux' }); assert.equal(wrong.status, 400); assert.match(wrong.body.error, /Identifiant ou mot de passe refusé/);
  assert.match((await set({ port: 1 })).body.error, /ne répond pas/); assert.deepEqual((await req('/api/mail')).body, { on: false }); assert.equal(mails.length, 0);

  const ok = await set(); assert.deepEqual(ok.body, { on: true, host: 'localhost', port: box.port, user: USER, from: USER }); assert.equal(mails[0].to, USER);
  assert.equal(fs.statSync(path.join(DATA, 'mail.json')).mode & 0o777, 0o600); assert.equal((await req('/api/meta')).body.mail, true);

  // demande puis validation
  await req('/api/signup', 'POST', { name: 'Zoé\r\nBcc: x@y.fr', email: 'zoe@exemple.fr', password: 'motdepasse' }, '');
  const alert = await until(async () => mails.findLast(m => textOf(m).includes('zoe@')), Boolean); assert.equal(alert.to, USER); assert.ok(!/^Bcc/m.test(alert.raw)); assert.match(textOf(alert), /https:\/\/rihla\.exemple\.fr\/#\/members/);
  const { id } = (await req('/api/members')).body.members[0]; assert.equal((await req(`/api/members/${id}/accept`, 'POST', { moduleId: mod })).body.mail, 'sent');
  const valid = await mailTo('zoe@exemple.fr'); assert.equal(subjectOf(valid), 'Ton compte Rihla est validé'); assert.match(textOf(valid), /Qana’a/); assert.ok(valid.raw.split('\r\n').every(l => l.length < 200));

  // création, nouveau mot de passe, inscription par invitation
  const made = (await req('/api/members', 'POST', { name: 'Sara', email: 'sara@exemple.fr', moduleId: mod })).body; assert.equal(made.mail, 'sent');
  assert.ok(textOf(await mailTo('sara@exemple.fr')).includes('https://rihla.exemple.fr/#/mot-de-passe/' + made.link.token));
  const reset = (await req(`/api/members/${id}/reset`, 'POST', {})).body; assert.equal(reset.mail, 'sent'); assert.ok(textOf(mails.at(-1)).includes(reset.token)); assert.equal(subjectOf(mails.at(-1)), 'Ton nouveau mot de passe Rihla');
  const [{ code }] = (await req('/api/members/invites', 'POST', { moduleId: mod })).body.invites; await req('/api/signup', 'POST', { name: 'Ali', email: 'ali@exemple.fr', password: 'motdepasse', code }, '');
  assert.equal(subjectOf(await mailTo('ali@exemple.fr')), 'Bienvenue sur Rihla');

  // un envoi refusé n'empêche pas la création, et la raison est donnée
  const failed = await req('/api/members', 'POST', { name: 'Non', email: 'refuse@exemple.fr' }); assert.equal(failed.status, 201); assert.match(failed.body.mail, /destinataire/); assert.ok(failed.body.link.token);
  assert.deepEqual((await req('/api/mail', 'DELETE')).body, { on: false }); assert.ok(!fs.existsSync(path.join(DATA, 'mail.json')));
});

test('le port 465 est chiffré dès le début', async () => {
  // le port 465 est réservé : le vrai module est appelé avec une connexion TLS redirigée vers le faux serveur
  const code = `const tls=require('tls'),real=tls.connect;tls.connect=o=>real({...o,port:${smtps.address().port}});
    require(${JSON.stringify(path.join(ROOT, 'server/mail.js'))})({dataDir:${JSON.stringify(DATA)}}).handle('POST',{host:'localhost',port:465,user:'${USER}',pass:'${PASS}',site:'https://a.fr'},'moi@exemple.fr').then(r=>console.log(JSON.stringify(r)))`;
  const out = await new Promise((ok, ko) => { const c = spawn(process.execPath, ['-e', code], { env: { ...process.env, NODE_EXTRA_CA_CERTS: CERT } }); let s = ''; c.stdout.on('data', d => { s += d; }); c.stderr.on('data', d => { s += d; }); c.on('close', () => ok(s)); c.on('error', ko); });
  assert.equal(JSON.parse(out)[0], 200, out); assert.equal(mails.at(-1).to, 'moi@exemple.fr');
});
