// Tests du choix des fiches du jour, du prochain cours et du texte autour d'un marqueur. Lancement : npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickCards, nextClass } from '../public/review.js';
import { readable, around } from '../public/passages.js';

const now = 1e12, c = { moduleId: 'm1' }, s = { moduleId: 'm2' };
const list = [
  { id: 'nouvelle', c, card: {} }, { id: 'retard', c, card: { box: 2, due: now - 5 } }, { id: 'plus tard', c, card: { box: 2, due: now + 5 } },
  { id: 'ratée', c, card: { box: 0, due: now - 1, miss: 1 } }, { id: 'souvent ratée', c, card: { box: 0, due: now - 1, miss: 4 } }, { id: 'cours proche', c: s, card: {} }];
const ids = opt => pickCards(list, { now, ...opt }).map(x => x.id);

test('fiches ratées d’abord, puis en retard, puis nouvelles', () => {
  assert.deepEqual(ids({}), ['souvent ratée', 'ratée', 'retard', 'nouvelle', 'cours proche']);
});
test('le module dont le cours approche passe devant ; la dose limite la liste', () => {
  assert.deepEqual(ids({ soon: new Set(['m2']), left: 2 }), ['cours proche', 'souvent ratée']);
  assert.deepEqual(ids({ left: 0 }), []);
});
test('prochain cours : aujourd’hui compte, la semaine suivante aussi', () => {
  const tuesday = new Date(2026, 11, 22, 23, 30);
  assert.equal(nextClass([2], tuesday).wait, 0); assert.equal(nextClass([4, 1], tuesday).wait, 2); assert.equal(nextClass([1], tuesday).wait, 6);
  assert.equal(nextClass([], tuesday), null); assert.equal(nextClass(undefined, tuesday), null);
});
test('texte autour d’un marqueur', () => {
  const l = readable('[0:05] Un.\n\n[0:30] Deux.');
  assert.equal(around(l, 12), 'Un.'); assert.equal(around(l, 33), 'Un. Deux.'); assert.equal(around(l, 50), 'Deux.'); assert.equal(around(l, 1), '');
});
