// Tests du regroupement des notions en familles. Lancement : npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { families } from '../public/graph.js';

const clique = p => [0, 1, 2, 3].flatMap(i => [0, 1, 2, 3].filter(j => j > i).map(j => [p + i, p + j]));
const names = p => [0, 1, 2, 3].map(i => p + i);

test('deux groupes reliés par un seul lien donnent deux familles', () => {
  const f = families([...names('a'), ...names('b'), 'seul'], [...clique('a'), ...clique('b'), ['a0', 'b0']]);
  assert.deepEqual(f.map(l => l.sort()).sort(), [names('a'), names('b')]);
});

test('jamais plus de familles que de couleurs ; liens inconnus ou vides ignorés', () => {
  const g = [...'abcdefghijkl'], links = g.flatMap(clique);
  assert.equal(families(g.flatMap(names), links, 5).length, 5);
  assert.deepEqual(families([], [], 8), []);
  assert.deepEqual(families(['x', 'y'], [['x', 'x'], ['x', 'absent']], 8), []);
});
