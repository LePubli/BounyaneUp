'use strict';
// Compte de l'unique utilisateur : <DATA_DIR>/account.json (nom, e-mail, mot de passe haché avec scrypt).
// Sans compte, on entre avec APP_PASSWORD. Avec un compte, APP_PASSWORD ne sert plus, sauf s'il a changé depuis :
// c'est la procédure de secours en cas de mot de passe oublié.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);

const sha = s => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

module.exports = function createAccount({ dataDir, password, sessionSecret }) {
  const FILE = path.join(dataDir, 'account.json');
  let acc = { name: '', email: '', salt: '', hash: '', env: '' };
  if (fs.existsSync(FILE)) acc = { ...acc, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) };
  const envMark = sha('env:' + password).toString('hex');
  const save = next => { const tmp = FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(next), { mode: 0o600 }); fs.renameSync(tmp, FILE); acc = next; };
  const isEnv = p => same(sha(p), sha(password));
  const isOwn = async p => same(await scrypt(String(p), acc.salt, 64), Buffer.from(acc.hash, 'hex'));

  return {
    get exists() { return !!acc.hash; },
    info: () => ({ name: acc.name, email: acc.email, account: !!acc.hash }),
    /** Clé de signature des sessions : changer le mot de passe déconnecte les autres appareils. */
    secret: () => sha('cours-studio:' + (acc.hash || password) + (sessionSecret || '')).toString('hex'),

    async login({ email, password: p }) {
      if (!acc.hash) return isEnv(p || '');
      if (acc.env !== envMark && isEnv(p || '')) { save({ ...acc, salt: '', hash: '', env: '' }); return true; }
      const ok = await isOwn(p || '');
      return ok && String(email || '').trim().toLowerCase() === acc.email;
    },

    /** Crée ou modifie le compte. Renvoie un message d'erreur, ou '' si tout est enregistré. */
    async update(b) {
      const name = String(b.name || '').trim().slice(0, 80), email = String(b.email || '').trim().toLowerCase().slice(0, 200), next = String(b.password || '');
      if (!name) return 'Le nom est obligatoire.';
      if (!EMAIL.test(email)) return 'Cette adresse e-mail n’est pas valide.';
      if (next ? next.length < 8 || next.length > 200 : !acc.hash) return 'Choisis un mot de passe d’au moins 8 caractères.';
      if (!next) { save({ ...acc, name, email }); return ''; }
      const salt = crypto.randomBytes(16).toString('hex');
      save({ name, email, salt, hash: (await scrypt(next, salt, 64)).toString('hex'), env: envMark });
      return '';
    },
    /** Vérifie le mot de passe actuel avant une modification. */
    check: async p => acc.hash ? isOwn(p || '') : isEnv(p || '')
  };
};
