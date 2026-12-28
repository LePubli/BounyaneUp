'use strict';
// Comptes des élèves, invitations, liens de partage sans compte et liens de nouveau mot de passe.
//   <DATA_DIR>/members.json        comptes (mots de passe hachés), accès aux modules et leur durée, codes d'invitation et de partage, réglages ; jamais dans les sauvegardes
//   <DATA_DIR>/members/<id>.json   ce que l'élève a fait : fiches, quiz, examens, jours cochés
// Un élève entre dans un module avec le code d'invitation de ce module, ou parce que le compte principal le lui donne. Ce qu'il peut voir et faire est fixé dans student.js.
// Trois façons d'avoir un compte : une invitation (accès immédiat), une demande sans invitation (« pending », sans aucun accès jusqu'à la validation), ou une création par le compte principal (sans mot de passe : l'élève le choisit avec un lien).
// Un lien de partage ouvre un module sans compte, en lecture : celui qui l'ouvre est un « guest », dont rien n'est gardé.
// Durée d'accès : { days } à partir du jour où l'élève reçoit l'accès (0 : sans limite), ou { until } pour une date fixe. Sans durée à lui, l'élève suit celle du module.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { sha, same, mailOf, nameOf, badIdentity, badPassword, hashPassword, matches, newEpoch } = require('./password');

const DAY = 864e5, INVITE_DAYS = 30, SHARE_DAYS = 30, RESET_DAYS = 2, FIRST_DAYS = 7, MAX_MEMBERS = 500, MAX_PENDING = 50;
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // sans les signes qui se confondent (0 et O, 1, I et L)
/** Durée reçue du navigateur : undefined si elle est absente (« comme le module »), null si elle n'est pas valable. */
const cleanRule = r => {
  if (r == null) return undefined;
  if (Number.isInteger(r.days) && r.days >= 0 && r.days <= 3650) return { days: r.days };
  return Number.isFinite(r.until) && r.until > Date.now() && r.until < Date.now() + 3650 * DAY ? { until: r.until } : null;
};
/** Fin d'un accès commencé à « since », en millisecondes ; null : sans limite. */
const endOf = (rule, since) => !rule || rule.days === 0 ? null : rule.until || since + rule.days * DAY;
const newCode = n => Array.from({ length: n }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40);
const TAKEN = 'Cette adresse e-mail a déjà un compte : connecte-toi.';

module.exports = function createMembers({ dataDir, sessionSecret, newId, hasModule, isOwnerEmail }) {
  const FILE = path.join(dataDir, 'members.json'), DIR = path.join(dataDir, 'members');
  fs.mkdirSync(DIR, { recursive: true });
  let db = { list: [], invites: [], shares: [], rules: {}, shareAudio: false, open: true };
  if (fs.existsSync(FILE)) db = { ...db, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) };
  // avant les durées d'accès, « modules » était une simple liste
  for (const it of db.list) if (Array.isArray(it.modules)) it.modules = Object.fromEntries(it.modules.map(id => [id, { since: it.created }]));
  const write = (file, data) => { const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 }); fs.renameSync(tmp, file); };
  const save = () => write(FILE, db);
  const find = id => db.list.find(x => x.id === id);
  const asking = () => db.list.filter(x => x.pending);
  const taken = (b, except) => isOwnerEmail(b) || db.list.some(x => x !== except && x.email === mailOf(b));
  const today = () => new Date().toISOString().slice(0, 10);

  /** Accès d'un élève, un par module : { id, since, rule, until, active }. Un accès retiré garde sa trace (off) : le lien de la classe ne le rouvre pas. */
  const accessOf = it => Object.entries(it.modules).filter(([id, a]) => hasModule(id) && !a.off).map(([id, { since, rule }]) => {
    const until = endOf(rule || db.rules[id], since);
    return { id, since, rule: rule || null, until, active: until === null || until > Date.now() };
  });

  /** Même forme que le compte principal (account.js) : les pages « Mon compte » marchent pour les deux. */
  const asUser = it => it && {
    id: it.id, role: 'student', pending: !!it.pending,
    get access() { return accessOf(it); },
    get modules() { return accessOf(it).filter(a => a.active).map(a => a.id); },
    info: () => ({ name: it.name, email: it.email, role: 'student' }),
    secret: () => sha('eleve:' + it.id + it.hash + (sessionSecret || '') + it.epoch).toString('hex'),
    isPassword: p => matches(p, it),
    isEmail: b => mailOf(b) === it.email,
    setIdentity(b) { const error = badIdentity(b) || (taken(b, it) ? 'Cette adresse e-mail est déjà utilisée.' : ''); if (!error) { it.name = nameOf(b); it.email = mailOf(b); save(); } return error; },
    async setPassword(p) { const error = badPassword(p); if (!error) { Object.assign(it, await hashPassword(p), { reset: null }); save(); } return error; },
    remove() { remove(it); },
    closeSessions() { it.epoch = newEpoch(); save(); },
    /** Entre dans un module avec une invitation. Un accès terminé ou retiré ne se rouvre pas ainsi. */
    join(moduleId) {
      if (!it.modules[moduleId]) { it.modules[moduleId] = { since: Date.now() }; save(); }
      return this.modules.includes(moduleId) ? '' : 'Ton accès à ce module est terminé. Demande à la personne qui gère tes cours de le rouvrir.';
    },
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
  /** Efface le compte et tout ce que l'élève a fait. */
  function remove(it) { db.list = db.list.filter(x => x !== it); cache.delete(it.id); fs.rmSync(path.join(DIR, it.id + '.json'), { force: true }); save(); }
  const saveProgress = id => { if (find(id)) write(path.join(DIR, id + '.json'), progress(id)); };

  /* ---------- invitations ---------- */
  const isOver = moduleId => { const end = endOf(db.rules[moduleId], Date.now()); return end !== null && end <= Date.now(); };
  const live = x => x.until > Date.now() && hasModule(x.moduleId) && !isOver(x.moduleId);
  const share = code => db.shares.find(x => x.code === code && hasModule(x.moduleId) && (x.until === null || x.until > Date.now()));
  /** Visiteur entré par un lien de partage : un seul module, et la session s'arrête avec le lien. */
  const guest = code => { const x = share(code); return x ? {
    id: x.code, role: 'guest', modules: [x.moduleId], access: [{ id: x.moduleId, until: x.until, active: true }],
    info: () => ({ name: 'Invité', email: '', role: 'guest', moduleId: x.moduleId }), secret: () => sha('partage:' + x.code + x.key + (sessionSecret || '')).toString('hex')
  } : null; };
  const invite = code => { const c = cleanCode(code); return db.invites.find(x => x.code === c && live(x)); };
  const FULL = 'Cet espace n’accepte plus de nouveaux élèves.';
  /** Ajoute un compte et renvoie son enregistrement. */
  function add(b, extra) {
    const it = { id: newId(), name: nameOf(b), email: mailOf(b), salt: '', hash: '', epoch: '', modules: {}, created: Date.now(), seen: '', reset: null, ...extra };
    db.list.push(it); save(); return it;
  }
  /** Inscription : avec une invitation, l'accès est immédiat ; sans (inv absent), le compte attend la validation. */
  async function signup(b, inv) {
    // une invitation reçue après une demande la remplace
    const known = () => { const it = db.list.find(x => x.email === mailOf(b)); return inv && it?.pending ? it : undefined; };
    const refusal = () => taken(b, known()) ? TAKEN : db.list.length >= MAX_MEMBERS ? FULL : !inv && asking().length >= MAX_PENDING ? 'Trop de demandes attendent déjà une réponse. Réessaie plus tard.' : '';
    const error = badIdentity(b) || badPassword(b.password) || refusal(); if (error) return { error };
    const secret = await hashPassword(b.password);
    if (refusal()) return { error: refusal() };   // deux envois en même temps
    if (known()) remove(known());
    return { user: asUser(add(b, { ...secret, ...(inv ? { modules: { [inv.moduleId]: { since: Date.now() } }, seen: today() } : { pending: true }) })) };
  }
  /** Compte visé par un lien de nouveau mot de passe, qui ne sert qu'une fois. */
  function resetUser(token) {
    const mark = sha(cleanCode(token)); let found = null;
    for (const it of db.list) if (it.reset && it.reset.until > Date.now() && same(mark, Buffer.from(it.reset.mark, 'hex'))) found = it;
    return asUser(found);
  }

  /* ---------- gestion, réservée au compte principal ---------- */
  const view = () => ({
    shareAudio: db.shareAudio, open: db.open, rules: db.rules, invites: db.invites.filter(live), shares: db.shares.filter(x => share(x.code)).map(({ code, moduleId, until }) => ({ code, moduleId, until })),
    members: db.list.map(it => ({ id: it.id, name: it.name, email: it.email, access: accessOf(it), created: it.created, seen: it.seen, pending: !!it.pending, ready: !!it.hash }))
  });
  const BAD_RULE = [400, { error: 'Durée invalide : choisis une date à venir.' }];
  /** Lien pour choisir son mot de passe, plus long pour un premier choix. */
  const newReset = it => { const token = newCode(24); it.reset = { mark: sha(token).toString('hex'), until: Date.now() + (it.hash ? RESET_DAYS : FIRST_DAYS) * DAY }; save(); return { token, until: it.reset.until }; };
  /** Donne un module ; renvoie une réponse d'erreur, ou null si c'est fait. */
  function give(it, moduleId, asked) {
    if (!hasModule(moduleId)) return [404, { error: 'Module introuvable' }];
    const rule = cleanRule(asked); if (rule === null) return BAD_RULE;
    if (!rule && isOver(moduleId)) return [409, { error: 'La date de fin de ce module est passée : choisis une durée pour cet élève.' }];
    it.modules[moduleId] = { since: Date.now(), rule }; return null;
  }
  /**
   * Traite /api/members[/invites[/code] | /shares[/code] | /modules/<module> | /<élève>[/accept | /reset | /modules/<module>]].
   * Renvoie [code HTTP, réponse, e-mail à envoyer à l'élève s'il y en a un : { kind, name, email, moduleId, token, until }].
   */
  function handle(method, rest, body) {
    const [a, b, c] = rest;
    if (!a) {
      if (method === 'POST') { // le compte principal crée le compte ; l'élève choisit son mot de passe avec le lien
        const error = badIdentity(body); if (error) return [400, { error }];
        if (taken(body)) return [409, { error: 'Cette adresse e-mail a déjà un compte ou une demande en attente.' }];
        if (db.list.length >= MAX_MEMBERS) return [409, { error: FULL }];
        const draft = { modules: {} }, no = body.moduleId && give(draft, body.moduleId, body.rule); if (no) return no;
        const it = add(body, draft), link = newReset(it);
        return [201, { ...view(), link }, { kind: 'created', name: it.name, email: it.email, moduleId: body.moduleId, ...link }];
      }
      if (method === 'PATCH') { for (const k of ['shareAudio', 'open']) if (typeof body[k] === 'boolean') db[k] = body[k]; save(); }
      return ['GET', 'PATCH'].includes(method) ? [200, view()] : [405, { error: 'Méthode non permise' }];
    }
    if (a === 'invites') { // un code par module ; en demander un nouveau annule l'ancien
      if (method === 'POST' && !b) {
        if (!hasModule(body.moduleId)) return [404, { error: 'Module introuvable' }];
        if (isOver(body.moduleId)) return [409, { error: 'La date de fin de ce module est passée : choisis d’abord une autre durée.' }];
        db.invites = db.invites.filter(x => x.moduleId !== body.moduleId && x.until > Date.now());
        db.invites.push({ code: newCode(10), moduleId: body.moduleId, until: Date.now() + INVITE_DAYS * DAY });
      } else if (method === 'DELETE' && b) db.invites = db.invites.filter(x => x.code !== b);
      else return [405, { error: 'Méthode non permise' }];
      save(); return [200, view()];
    }
    if (a === 'shares') { // un lien par module ; en demander un nouveau annule l'ancien et ferme les sessions ouvertes avec lui
      const x = b && db.shares.find(s => s.code === b);
      if (b && !x) return [404, { error: 'Lien introuvable' }];
      if (method === 'POST' && !b) {
        if (!hasModule(body.moduleId)) return [404, { error: 'Module introuvable' }];
        db.shares = [...db.shares.filter(s => s.moduleId !== body.moduleId), { code: newCode(16), key: newCode(24), moduleId: body.moduleId, until: Date.now() + SHARE_DAYS * DAY }];
      } else if (method === 'PATCH' && b) { const rule = cleanRule(body.rule); if (!rule) return BAD_RULE; x.until = endOf(rule, Date.now()); }
      else if (method === 'DELETE' && b) db.shares = db.shares.filter(s => s !== x);
      else return [405, { error: 'Méthode non permise' }];
      save(); return [200, view()];
    }
    if (a === 'modules' && b && method === 'PATCH') { // durée du module : elle vaut pour tous les élèves qui n'ont pas la leur
      if (!hasModule(b)) return [404, { error: 'Module introuvable' }];
      const rule = cleanRule(body.rule); if (!rule) return BAD_RULE;
      db.rules[b] = rule; save(); return [200, view()];
    }
    const it = find(a); if (!it) return [404, { error: 'Élève introuvable' }];
    if (b === 'accept' && method === 'POST') {
      if (!it.pending) return [409, { error: 'Ce compte est déjà validé.' }];
      const no = body.moduleId && give(it, body.moduleId, body.rule); if (no) return no;
      delete it.pending; save(); return [200, view(), { kind: 'accepted', name: it.name, email: it.email, moduleId: body.moduleId }];
    }
    if (it.pending && b) return [409, { error: 'Valide d’abord ce compte.' }];
    if (b === 'reset' && method === 'POST') { const link = newReset(it); return [201, { ...link }, { kind: it.hash ? 'reset' : 'created', name: it.name, email: it.email, ...link }]; }
    if (b === 'modules' && c) {
      if (!hasModule(c)) return [404, { error: 'Module introuvable' }];
      if (method === 'PATCH') { const no = give(it, c, body.rule); if (no) return no; }   // donne l'accès ou change sa durée, qui repart d'aujourd'hui
      else if (method === 'DELETE') it.modules[c] = { off: true };
      else return [405, { error: 'Méthode non permise' }];
      save(); return [200, view()];
    }
    if (b || method !== 'DELETE') return [405, { error: 'Méthode non permise' }];
    remove(it); return [200, view()];
  }

  return {
    user: id => { const it = find(id); return it ? it.pending ? null : asUser(it) : guest(id); }, guest: code => guest(cleanCode(code)), byEmail: b => asUser(db.list.find(x => x.email === mailOf(b))), taken,
    get shareAudio() { return db.shareAudio; }, get open() { return db.open; }, get asking() { return asking().length; },
    rule: moduleId => db.rules[moduleId] || null, invite, signup, resetUser, progress, saveProgress, handle
  };
};
