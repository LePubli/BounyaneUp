'use strict';
// Compte principal, celui de la personne qui gère les cours : <DATA_DIR>/account.json (nom, e-mail, mot de passe haché avec scrypt).
// Les élèves ont leurs propres comptes : members.js.
// APP_PASSWORD est le code du serveur. Il sert deux fois : pour créer ce compte, et pour choisir un nouveau mot de passe
// en cas d'oubli, à condition d'avoir changé depuis le dernier choix de mot de passe. Il ne permet pas d'entrer.
const fs = require('fs');
const path = require('path');
const { sha, same, mailOf, nameOf, badIdentity, badPassword, hashPassword, matches, newEpoch } = require('./password');

module.exports = function createAccount({ dataDir, password: code, sessionSecret }) {
  const FILE = path.join(dataDir, 'account.json');
  let acc = { name: '', email: '', salt: '', hash: '', env: '', epoch: '' };
  if (fs.existsSync(FILE)) acc = { ...acc, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) };
  const codeMark = sha('env:' + code).toString('hex');
  const save = next => { const tmp = FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(next), { mode: 0o600 }); fs.renameSync(tmp, FILE); acc = next; };
  const withPassword = async p => ({ ...await hashPassword(p), env: codeMark });

  return {
    id: '', role: 'owner',
    get exists() { return !!acc.hash; },
    /** Le code du serveur a changé depuis le dernier mot de passe : on peut en choisir un nouveau. */
    get canReset() { return !!acc.hash && acc.env !== codeMark; },
    info: () => ({ name: acc.name, email: acc.email, role: 'owner' }),
    /** Clé de signature des sessions : changer le mot de passe ou « epoch » déconnecte les autres appareils. */
    secret: () => sha('cours-studio:' + acc.hash + (sessionSecret || '') + acc.epoch).toString('hex'),

    // Vérifications, à limiter en nombre d'essais par l'appelant.
    isCode: c => same(sha(c || ''), sha(code)),
    isPassword: p => matches(p, acc),
    isEmail: b => mailOf(b) === acc.email,

    // Modifications : renvoient un message d'erreur, ou '' si tout est enregistré.
    async signup(b) {
      const error = badIdentity(b) || badPassword(b.password); if (error) return error;
      const secret = await withPassword(b.password);
      if (acc.hash) return 'Le compte principal existe déjà.';
      save({ ...acc, name: nameOf(b), email: mailOf(b), ...secret }); return '';
    },
    setIdentity(b) { const error = badIdentity(b); if (!error) save({ ...acc, name: nameOf(b), email: mailOf(b) }); return error; },
    async setPassword(p) { const error = badPassword(p); if (!error) save({ ...acc, ...await withPassword(p) }); return error; },
    closeSessions() { save({ ...acc, epoch: newEpoch() }); }
  };
};
