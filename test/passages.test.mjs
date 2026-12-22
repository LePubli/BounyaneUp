// Tests du découpage en passages et des renvois utilisés par les chapitres. Lancement : npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readable, locate, quoteOf } from '../public/passages.js';

const long = Array.from({ length: 60 }, (_, i) => `Phrase ${i + 1} des notes importées.`).join(' ');

test('un texte sans repère de temps est coupé en passages courts, sans rien perdre', () => {
  const list = readable(long);
  assert.ok(list.length > 1 && list.every(p => p.t === null && p.text.split(' ').length <= 100));
  assert.equal(list.map(p => p.text).join(' '), long);
  assert.deepEqual(readable(''), []);
});

test('un passage minuté garde son repère et n’est coupé que s’il est long', () => {
  assert.deepEqual(readable('[0:05] Bonjour.\n\n[1:10] Suite.').map(p => p.t), [5, 70]);
  assert.deepEqual(readable('[2:00] ' + long).map(p => p.t).slice(0, 2), [120, null]);
});

test('retrouver un passage : par son début, sinon par son repère de temps', () => {
  const list = readable('[0:05] Bonjour.\n\n[1:10] Suite.\n\nSans repère.');
  assert.equal(locate(list, { t: 999, quote: quoteOf('Suite.') }), 1);
  assert.equal(locate(list, { t: 80, quote: 'texte corrigé depuis' }), 1);
  assert.equal(locate(list, { t: null, quote: 'disparu' }), -1);
  assert.equal(locate(list, { t: 2 }), -1);
});
