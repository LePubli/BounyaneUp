'use strict';
// Comptes des élèves, invitations et liens de nouveau mot de passe.
//   <DATA_DIR>/members.json        comptes (mots de passe hachés), codes d'invitation, réglage du son ; jamais dans les sauvegardes
//   <DATA_DIR>/members/<id>.json   ce que l'élève a fait : fiches, quiz, examens, jours cochés
// Un élève entre dans un module avec le code d'invitation de ce module. Ce qu'il peut voir et faire est fixé dans student.js.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { sha, same, mailOf, nameOf, badIdentity, badPassword, hashPassword, matches, newEpoch } = require('./password');

const DAY = 864e5, INVITE_DAYS = 30, RESET_DAYS = 2, MAX_MEMBERS = 500;
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // sans les signes qui se confondent (0 et O, 1, I et L)
const newCode = n => Array.from({ length: n }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40);
const TAKEN = 'Cette adresse e-mail a déjà un compte : connecte-toi.';

module.exports = function createMembers({ dataDir, sessionSecret, newId, hasModule, isOwnerEmail }) {
  const FILE = path.join(dataDir, 'members.json'), DIR = path.join(dataDir, 'members');
  fs.mkdirSync(DIR, { recursive: true });
  let db = { list: [], invites: [], shareAudio: false };
  if (fs.existsSync(FILE)) db = { ...db, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) };
  const write = (file, data) => { const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 }); fs.renameSync(tmp, file); };
  const save = () => write(FILE, db);
  const find = id => db.list.find(x => x.id === id);
  const taken = (b, except) => isOwnerEmail(b) || db.list.some(x => x !== except && x.email === mailOf(b));
  const today = () => new Date().toISOString().slice(0, 10);

  /** Même forme que le compte principal (account.js) : les pages « Mon compte » marchent pour les deux. */
  const asUser = it => it && {
    id: it.id, role: 'student',
    get modules() { return it.modules.filter(hasModule); },
    info: () => ({ name: it.name, email: it.email, role: 'student' }),
    secret: () => sha('eleve:' + it.id + it.hash + (sessionSecret || '') + it.epoch).toString('hex'),
    isPassword: p => matches(p, it),
    isEmail: b => mailOf(b) === it.email,
    setIdentity(b) { const error = badIdentity(b) || (taken(b, it) ? 'Cette adresse e-mail est déjà utilisée.' : ''); if (!error) { it.name = nameOf(b); it.email = mailOf(b); save(); } return error; },
    async setPassword(p) { const error = badPassword(p); if (!error) { Object.assign(it, await hashPassword(p), { reset: null }); save(); } return error; },
    closeSessions() { it.epoch = newEpoch(); save(); },
    join(moduleId) { if (!it.modules.includes(moduleId)) { it.modules.push(moduleId); save(); } },
    /** Note le jour de la dernière visite, une écriture par jour au plus. */
    touch() { if (it.seen !== today()) { it.seen = today(); save(); } }
  };

  /* ---------- progression ---------- */
  const cache = new Map();
  /** { cards: { cours: { fiche: { box, due, miss } } }, quiz: { cours: […] }, exams: { module: […] }, days: { action: […] }, activity: { jour: n } } */
  function progress(id) {
    if (!cache.has(id)) {
      let p = {}; const file = path.join(DIR, id + '.json');
      if (fs.existsSync(file)) p = JSON.parse(fs.readFileSync(file, 'utf8'));
      cache.set(id, { cards: {}, quiz: {}, exams: {}, days: {}, activity: {}, ...p });
    }
    return cache.get(id);
  }
  const saveProgress = id => { if (find(id)) write(path.join(DIR, id + '.json'), progress(id)); };

  /* ---------- invitations ---------- */
  const invite = code => { const c = cleanCode(code); return db.invites.find(x => x.code === c && x.until > Date.now() && hasModule(x.moduleId)); };
  async function signup(b, inv) {
    const error = badIdentity(b) || badPassword(b.password) || (taken(b) ? TAKEN : ''); if (error) return { error };
    const secret = await hashPassword(b.password);
    if (taken(b)) return { error: TAKEN };   // deux envois en même temps
    if (db.list.length >= MAX_MEMBERS) return { error: 'Cet espace n’accepte plus de nouveaux élèves.' };
    const it = { id: newId(), name: nameOf(b), email: mailOf(b), ...secret, epoch: '', modules: [inv.moduleId], created: Date.now(), seen: today(), reset: null };
    db.list.push(it); save(); return { user: asUser(it) };
  }
  /** Compte visé par un lien de nouveau mot de passe, qui ne sert qu'une fois. */
  function resetUser(token) {
    const mark = sha(cleanCode(token)); let found = null;
    for (const it of db.list) if (it.reset && it.reset.until > Date.now() && same(mark, Buffer.from(it.reset.mark, 'hex'))) found = it;
    return asUser(found);
  }

  /* ---------- gestion, réservée au compte principal ---------- */
  const view = () => ({
    shareAudio: db.shareAudio, invites: db.invites.filter(x => x.until > Date.now() && hasModule(x.moduleId)),
    members: db.list.map(({ id, name, email, modules, created, seen }) => ({ id, name, email, modules: modules.filter(hasModule), created, seen }))
  });
  /** Traite /api/members[/invites[/code] | /<élève>[/reset]]. Renvoie [code HTTP, réponse]. */
  function handle(method, rest, body) {
    const [a, b] = rest;
    if (!a) {
      if (method === 'PATCH') { db.shareAudio = !!body.shareAudio; save(); }
      return ['GET', 'PATCH'].includes(method) ? [200, view()] : [405, { error: 'Méthode non permise' }];
    }
    if (a === 'invites') { // un code par module ; en demander un nouveau annule l'ancien
      if (method === 'POST' && !b) {
        if (!hasModule(body.moduleId)) return [404, { error: 'Module introuvable' }];
        db.invites = db.invites.filter(x => x.moduleId !== body.moduleId && x.until > Date.now());
        db.invites.push({ code: newCode(10), moduleId: body.moduleId, until: Date.now() + INVITE_DAYS * DAY });
      } else if (method === 'DELETE' && b) db.invites = db.invites.filter(x => x.code !== b);
      else return [405, { error: 'Méthode non permise' }];
      save(); return [200, view()];
    }
    const it = find(a); if (!it) return [404, { error: 'Élève introuvable' }];
    if (b === 'reset' && method === 'POST') {
      const token = newCode(24); it.reset = { mark: sha(token).toString('hex'), until: Date.now() + RESET_DAYS * DAY };
      save(); return [201, { token, until: it.reset.until }];
    }
    if (b) return [405, { error: 'Méthode non permise' }];
    if (method === 'PATCH' && Array.isArray(body.modules)) it.modules = [...new Set(body.modules)].filter(hasModule);
    else if (method === 'DELETE') { db.list = db.list.filter(x => x !== it); cache.delete(it.id); fs.rmSync(path.join(DIR, it.id + '.json'), { force: true }); }
    else return [405, { error: 'Méthode non permise' }];
    save(); return [200, view()];
  }

  return {
    user: id => asUser(find(id)), byEmail: b => asUser(db.list.find(x => x.email === mailOf(b))), taken,
    get shareAudio() { return db.shareAudio; },
    invite, signup, resetUser, progress, saveProgress, handle
  };
};
