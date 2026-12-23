// Tests de l'accueil : l'action mise en avant selon le jour.
import test from 'node:test';
import assert from 'node:assert/strict';
import { todayActions } from '../public/today.js';

const now = new Date(2026, 11, 22, 10), DAY = 864e5; // un mardi
const mod = (id, ...days) => ({ id, days }), course = (id, moduleId, ago, x = {}) => ({ id, moduleId, created: now - ago * DAY, ...x });
const kinds = (data, at = now) => todayActions({ modules: [], courses: [], pending: () => null, due: 0, practice: false, ...data }, at).map(a => a.kind);

test('le jour du cours, l’enregistrement passe en premier, puis il disparaît une fois le cours enregistré', () => {
  assert.deepEqual(kinds({ modules: [mod('m', 2)], due: 5 }), ['record', 'review']);
  assert.deepEqual(kinds({ modules: [mod('m', 2)], courses: [course('c', 'm', 0)], due: 5 }), ['review', 'continue']);
  assert.equal(kinds({ modules: [mod('m', 2)], courses: [course('c', 'autre', 0)] })[0], 'record');
});
test('la veille du cours, on prépare ; plus tôt, rien', () => {
  assert.deepEqual(kinds({ modules: [mod('m', 3)], due: 5 }), ['prepare', 'review']);
  assert.deepEqual(kinds({ modules: [mod('m', 5)], due: 5 }), ['review']);
  assert.deepEqual(kinds({ modules: [mod('m')] }), ['new']);
  assert.deepEqual(kinds({ modules: [mod('m', 2, 3)] }), ['record']);
  assert.deepEqual(kinds({ modules: [mod('m', 2, 3)], courses: [course('c', 'm', 0)] }), ['prepare', 'continue']);
});
test('un cours récent resté en plan passe avant la révision, un vieux cours non', () => {
  const pending = c => c.todo || null;
  assert.deepEqual(kinds({ courses: [course('a', '', 1, { todo: 'resume' })], pending, due: 3 }), ['resume', 'review']);
  assert.deepEqual(kinds({ courses: [course('a', '', 30, { todo: 'analyze' })], pending, due: 3 }), ['review', 'continue']);
});
test('sans rien de prévu : pratique, puis dernier cours modifié, puis nouveau cours', () => {
  const courses = [course('a', '', 3, { updated: +now }), course('b', '', 1)];
  assert.deepEqual(kinds({ courses, practice: true }), ['practice', 'continue']);
  assert.equal(todayActions({ modules: [], courses, pending: () => null, due: 0, practice: false }, now)[0].course.id, 'a');
  assert.deepEqual(kinds({ proposed: 2, due: 3 }).slice(0, 2), ['validate', 'review'], 'les notes des élèves passent avant les fiches');
  assert.deepEqual(kinds({}), ['new']);
});
