'use strict';
// Compte de l'unique utilisateur : <DATA_DIR>/account.json (nom, e-mail, mot de passe haché avec scrypt).
// APP_PASSWORD est le code du serveur. Il sert deux fois : pour s'inscrire, et pour choisir un nouveau mot de passe
// en cas d'oubli, à condition d'avoir changé depuis le dernier choix de mot de passe. Il ne permet pas d'entrer.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);

const sha = s => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const mailOf = b => String(b.email || '').trim().toLowerCase().slice(0, 200);
const nameOf = b => String(b.name || '').trim().slice(0, 80);
const badIdentity = b => !nameOf(b) ? 'Le nom est obligatoire.' : !EMAIL.test(mailOf(b)) ? 'Cette adresse e-mail n’est pas valide.' : '';
const badPassword = p => typeof p !== 'string' || p.length < 8 || p.length > 200 ? 'Choisis un mot de passe d’au moins 8 caractères.' : '';

module.exports = function createAccount({ dataDir, password: code, sessionSecret }) {
  const FILE = path.join(dataDir, 'account.json');
  let acc = { name: '', email: '', salt: '', hash: '', env: '', epoch: '' };
  if (fs.existsSync(FILE)) acc = { ...acc, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) };
  const codeMark = sha('env:' + code).toString('hex');
  const save = next => { const tmp = FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(next), { mode: 0o600 }); fs.renameSync(tmp, FILE); acc = next; };
  const withPassword = async p => { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: (await scrypt(p, salt, 64)).toString('hex'), env: codeMark }; };

  return {
    get exists() { return !!acc.hash; },
    /** Le code du serveur a changé depuis le dernier mot de passe : on peut en choisir un nouveau. */
    get canReset() { return !!acc.hash && acc.env !== codeMark; },
    info: () => ({ name: acc.name, email: acc.email }),
    /** Clé de signature des sessions : changer le mot de passe ou « epoch » déconnecte les autres appareils. */
    secret: () => sha('cours-studio:' + acc.hash + (sessionSecret || '') + acc.epoch).toString('hex'),

    // Vérifications, à limiter en nombre d'essais par l'appelant.
    isCode: c => same(sha(c || ''), sha(code)),
    isPassword: async p => !!acc.hash && same(await scrypt(String(p || ''), acc.salt, 64), Buffer.from(acc.hash, 'hex')),
    isEmail: b => mailOf(b) === acc.email,

    // Modifications : renvoient un message d'erreur, ou '' si tout est enregistré.
    async signup(b) {
      const error = badIdentity(b) || badPassword(b.password); if (error) return error;
      const secret = await withPassword(b.password);
      if (acc.hash) return 'Les inscriptions sont fermées : le compte existe déjà.';
      save({ ...acc, name: nameOf(b), email: mailOf(b), ...secret }); return '';
    },
    setIdentity(b) { const error = badIdentity(b); if (!error) save({ ...acc, name: nameOf(b), email: mailOf(b) }); return error; },
    async setPassword(p) { const error = badPassword(p); if (!error) save({ ...acc, ...await withPassword(p) }); return error; },
    closeSessions() { save({ ...acc, epoch: crypto.randomBytes(8).toString('hex') }); }
  };
};
