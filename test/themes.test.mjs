// Tests du livret PDF : couleur de thème donnée à chaque texte, mot arabe de la couverture, titre tiré d'un point clé. Lancement : npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { themeFinder, coverWord } from '../public/themes.js';
import { headline } from '../public/booklet.js';

const themes = [{ name: 'Définition', text: 'Définition se contenter fixer une limite' }, { name: 'Parcours du maître', text: 'Parcours du maître voyage au Maroc vie sous la tente' }];

test('un texte rejoint le thème dont il partage les mots, malgré les accents et les pluriels', () => {
  const find = themeFinder(themes);
  assert.equal(find('Il part jeune au MAROC'), 1);
  assert.equal(find('Des limités que l’on se fixe'), 0);
});

test('un texte sans mot commun reste neutre', () => {
  const find = themeFinder(themes);
  assert.equal(find('La pluie tombe'), -1);
  assert.equal(find(''), -1);
  assert.equal(themeFinder([])('Maroc'), -1);
});

test('une notion fait le pont vers son thème, et le sujet du cours ne compte pas', () => {
  const find = themeFinder(themes, [{ name: 'Bivouac', def: 'Dormir sous la tente pendant le voyage' }], 'La limite');
  assert.equal(find('Le bivouac forge la patience'), 1);
  assert.equal(find('Une limite'), -1);
});

test('la couverture prend le terme arabe du titre, puis celui du module', () => {
  const terms = [{ fr: 'zuhd', ar: 'زهد', ok: true }, { fr: 'al-qanâ’a', ar: 'القناعة', ok: true }];
  assert.equal(coverWord({ title: 'Qana\'a : introduction', terms }), 'القناعة');
  assert.equal(coverWord({ title: 'Le désir', module: 'Le zuhd', terms }), 'زهد');
  assert.equal(coverWord({ title: 'Le tawhîd', text: 'Le **التوحيد (tawhîd)** est' }), 'التوحيد');
});

test('sans mot arabe sûr, la couverture n’en invente pas', () => {
  assert.equal(coverWord({ title: 'Le désir' }), '');
  assert.equal(coverWord({ title: 'Le zuhd', terms: [{ fr: 'zuhd', ar: 'زهد', ok: false }] }), '');
});

test('un point clé avec deux-points donne un titre et un texte, sinon il reste entier', () => {
  assert.deepEqual(headline('Un **seuil** minimal : le cheminement en dépend.'), ['Un seuil minimal', 'Le cheminement en dépend.']);
  assert.deepEqual(headline('Une phrase sans rien.'), ['', 'Une phrase sans rien.']);
  assert.deepEqual(headline('Il dit « la règle : ne jamais céder » à ses élèves.')[0], '');
});
