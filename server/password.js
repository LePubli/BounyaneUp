'use strict';
// Ce que le compte principal (account.js) et les comptes des élèves (members.js) ont en commun : vérifier une identité et hacher un mot de passe.
const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const sha = s => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b);
const mailOf = b => String(b.email || '').trim().toLowerCase().slice(0, 200);
const nameOf = b => String(b.name || '').trim().slice(0, 80);

module.exports = {
  sha, same, mailOf, nameOf,
  // messages d'erreur, ou '' si tout va bien
  badIdentity: b => !nameOf(b) ? 'Le nom est obligatoire.' : !EMAIL.test(mailOf(b)) ? 'Cette adresse e-mail n’est pas valide.' : '',
  badPassword: p => typeof p !== 'string' || p.length < 8 || p.length > 200 ? 'Choisis un mot de passe d’au moins 8 caractères.' : '',
  async hashPassword(p) { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: (await scrypt(p, salt, 64)).toString('hex') }; },
  matches: async (p, { salt, hash }) => !!hash && same(await scrypt(String(p || ''), salt, 64), Buffer.from(hash, 'hex')),
  newEpoch: () => crypto.randomBytes(8).toString('hex')
};
