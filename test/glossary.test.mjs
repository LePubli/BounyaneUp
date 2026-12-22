// Tests du glossaire : fusion des termes trouvés par Claude, modifications à la main, correction du texte. Lancement : npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import glossary from '../server/glossary.js';
import { findFixes, applyFixes, dirOf } from '../public/terms.js';

let n = 0; const newId = () => 'id' + ++n;
const found = [{ fr: 'qanâ’a', ar: 'قناعة', def: 'Contentement', heard: ['canaa', 'la cana', 'le'], sure: true }, { fr: 'zuhd', ar: 'زهد', heard: ['zoude'], sure: false }, { fr: '' }, null];

test('une nouvelle analyse complète le glossaire sans écraser les corrections', () => {
  const mo = {}; glossary.merge(mo, found, 'c1', newId);
  assert.deepEqual(mo.terms.map(t => [t.fr, t.ok]), [['qanâ’a', true], ['zuhd', false]]);
  assert.deepEqual(mo.terms[0].heard, ['canaa', 'la cana'], 'une forme trop courte est écartée');
  glossary.edit(mo, mo.terms[0].id, 'PATCH', { def: 'Mon sens' }, newId);
  // même terme écrit autrement, ou reconnu par son écriture arabe avec voyelles
  glossary.merge(mo, [{ fr: "Qana'a", def: 'Autre', heard: ['kanaha'] }, { fr: 'zouhd', ar: 'زُهْد' }], 'c2', newId);
  assert.equal(mo.terms.length, 2);
  assert.equal(mo.terms[0].def, 'Mon sens'); assert.deepEqual(mo.terms[0].heard, ['canaa', 'la cana', 'kanaha']);
});

test('modifier, valider, supprimer', () => {
  const mo = {}; glossary.merge(mo, found, 'c1', newId); const [a, b] = mo.terms;
  assert.ok(!glossary.toText(mo).includes('zuhd'), 'un terme non vérifié n’est pas envoyé à Claude');
  assert.equal(glossary.edit(mo, b.id, 'PATCH', {}, newId)[1].ok, true);
  assert.match(glossary.toText(mo), /zuhd \(زهد\)/);
  assert.equal(glossary.edit(mo, b.id, 'PATCH', { fr: 'qanaa' }, newId)[0], 409);
  assert.equal(glossary.edit(mo, b.id, 'PATCH', { fr: ' ' }, newId)[0], 400);
  assert.equal(glossary.edit(mo, 'absent', 'PATCH', {}, newId)[0], 404);
  assert.equal(glossary.edit(mo, a.id, 'DELETE', {}, newId)[0], 200);
  glossary.merge(mo, found, 'c3', newId);
  assert.deepEqual(mo.terms.map(t => t.fr), ['zuhd'], 'un terme retiré n’est pas reproposé');
  assert.equal(glossary.edit(mo, undefined, 'POST', { fr: 'qanâ’a' }, newId)[0], 201);
});

test('correction du texte : mots entiers, termes validés, une seule passe', () => {
  const terms = [{ fr: 'qanâ’a', heard: ['canaa', 'la cana'], ok: true }, { fr: 'canaa', heard: ['zoude'], ok: true }, { fr: 'sabr', heard: ['sabre'], ok: false }];
  const text = '[0:05] Canaa et la  cana, canaan. Zoude, sabre.', fixes = findFixes(text, terms);
  assert.deepEqual(fixes.map(f => [f.from, f.count]).sort(), [['canaa', 1], ['la cana', 1], ['zoude', 1]]);
  assert.equal(applyFixes(text, fixes), '[0:05] qanâ’a et qanâ’a, canaan. canaa, sabre.');
  assert.equal(applyFixes(text, []), text); assert.deepEqual(findFixes(text, undefined), []);
});
test('sens de lecture : la langue dominante compte, pas la première lettre', () => {
  assert.equal(dirOf('كتاب veut dire « livre », كلمة veut dire « mot ».'), 'ltr');
  assert.equal(dirOf('الْحَمْدُ لِلَّهِ (louange à Allah) رَبِّ الْعَالَمِينَ الرَّحْمَٰنِ الرَّحِيمِ'), 'rtl');
  assert.equal(dirOf('قناعة'), 'rtl'); assert.equal(dirOf('12 : …'), 'ltr'); assert.equal(dirOf(''), 'ltr');
});
