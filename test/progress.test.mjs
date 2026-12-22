// Tests du suivi des notions et de la semaine de pratique. Lancement : npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { conceptState, mentions, weekOf } from '../public/progress.js';

const card = (q, k = {}) => ({ q, a: '', ...k }), state = (cards, wrong) => conceptState('Contentement', cards, wrong).state;
test('une fiche parle d’une notion si elle en contient tous les mots importants', () => {
  assert.ok(mentions('Que sont les contentements du cœur ?', 'Contentement')); assert.ok(mentions('le CŒUR de la Phase claire', 'phase claire'));
  assert.ok(!mentions('la phase sombre', 'phase claire')); assert.ok(!mentions('mécontentement', 'contentement')); assert.ok(mentions('معنى الزهد', 'الزُّهد')); assert.ok(!mentions('x', ''));
});
test('état d’une notion', () => {
  assert.deepEqual(conceptState('Contentement', [card('Autre chose', { due: 1, box: 0 })]), { state: 'new', cards: 0 }, 'une fiche ratée sur un autre sujet ne compte pas');
  assert.equal(state([card('le contentement')]), 'new');
  assert.equal(state([card('le contentement', { due: 1, box: 3 })]), 'solid');
  assert.equal(state([card('le contentement', { due: 1, box: 3 }), card('contentement ?')]), 'going', 'une fiche pas encore vue');
  assert.equal(state([card('le contentement', { due: 1, box: 3 }), card('contentement ?', { due: 1, box: 0, miss: 1 })]), 'weak');
  assert.equal(state([card('le contentement', { due: 1, box: 4 })], ['Que veut dire contentement ?']), 'weak', 'question d’examen ratée');
});
test('semaine du lundi au dimanche', () => {
  for (const d of [21, 24, 27]) { const w = weekOf(new Date(2026, 11, d, 23)); assert.equal(w[0].getDate(), 21); assert.equal(w[6].getDate(), 27); }
});
