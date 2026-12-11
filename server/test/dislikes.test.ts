import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchWord, findFoods, splitList, dietGroups, groupFor } from '../../app/src/shared/dislikes.ts';

test('Käse findet Käsesorten', () => {
  const ing = ['Feta', 'Parmesan', 'Bergkäse', 'Zucchini', 'Frischkäse', 'Olivenöl'];
  assert.deepEqual(matchWord('Käse', ing), ['Feta', 'Parmesan', 'Bergkäse', 'Frischkäse']);
  assert.deepEqual(matchWord('kaese', ing).length, 0 + matchWord('käse', ing).length);
});
test('Mehrzahl und Gruppen', () => {
  assert.equal(groupFor('Pilze')?.name, 'Pilze');
  assert.deepEqual(matchWord('Pilze', ['braune Champignons', 'Reis']), ['braune Champignons']);
  assert.deepEqual(matchWord('Zwiebeln', ['rote Zwiebel', 'Frühlingszwiebeln', 'Knoblauch']), ['rote Zwiebel', 'Frühlingszwiebeln']);
  assert.deepEqual(matchWord('Nüsse', ['Haselnüsse', 'Muskatnuss', 'Cashewkerne']), ['Haselnüsse', 'Cashewkerne']);
  assert.deepEqual(matchWord('Oliven', ['Olivenöl', 'schwarze Oliven']), ['schwarze Oliven']);
});
test('kurze Wörter nur als ganzes Wort', () => {
  assert.deepEqual(matchWord('Ei', ['Eier', 'Eisbergsalat', 'Brei', 'Eigelb']), ['Eier', 'Eigelb']);
});
test('freie Wörter ohne Gruppe', () => {
  assert.deepEqual(matchWord('Rosenkohl', ['Rosenkohl', 'Kohlrabi']), ['Rosenkohl']);
  assert.deepEqual(matchWord('Aubergine', ['Auberginen']), ['Auberginen']);
});
test('Titel zählt mit, Listen und Ernährung', () => {
  assert.deepEqual(findFoods(['Käse', 'Pilze'], ['Spätzle'], 'Käsespätzle'), [{ word: 'Käse', hits: ['Käsespätzle'] }]);
  assert.deepEqual(splitList('Käse, Pilze; Koriander\nKäse'), ['Käse', 'Pilze', 'Koriander']);
  assert.deepEqual(dietGroups('Vegetarisch'), ['Fleisch', 'Fisch', 'Meeresfrüchte']);
  assert.deepEqual(matchWord('Milch', ['Kokosmilch', 'Sahne']), ['Sahne']);
});
