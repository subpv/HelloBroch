import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRecipeHtml } from '../src/importer.ts';

const page = (ld: unknown) => `<html><head><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body></body></html>`;

test('liest schema.org-Rezept aus @graph', () => {
  const d = parseRecipeHtml(page({ '@context': 'https://schema.org', '@graph': [{ '@type': 'WebPage' }, {
    '@type': ['Recipe'], name: 'Käsespätzle &amp; Röstzwiebeln', recipeYield: ['4', '4 Portionen'], prepTime: 'PT20M', totalTime: 'PT1H5M',
    recipeIngredient: ['400 g Mehl', '4 Eier', '200 g Bergkäse, gerieben', '2 Zwiebeln'],
    recipeInstructions: [{ '@type': 'HowToSection', name: 'Teig', itemListElement: [{ '@type': 'HowToStep', text: 'Mehl und Eier verrühren.' }] }, { '@type': 'HowToStep', text: 'Käse schmelzen.' }],
    image: [{ '@type': 'ImageObject', url: '/bild.jpg' }], nutrition: { calories: '780 kcal' }, keywords: 'Hauptspeise, Vegetarisch',
  }] }), 'https://example.org/rezept/1');
  assert.equal(d.title, 'Käsespätzle & Röstzwiebeln');
  assert.equal(d.servings, 4);
  assert.equal(d.prep_min, 20);
  assert.equal(d.total_min, 65);
  assert.equal(d.kcal, 780);
  assert.deepEqual(d.steps, ['Mehl und Eier verrühren.', 'Käse schmelzen.']);
  assert.equal(d.imageUrl, 'https://example.org/bild.jpg');
  assert.deepEqual(d.ingredients[2], { amount: 200, unit: 'g', name: 'Bergkäse', note: 'gerieben' });
  assert.deepEqual(d.tags, ['Hauptspeise', 'Vegetarisch']);
});

test('meldet Seiten ohne Rezept', () => {
  assert.throws(() => parseRecipeHtml('<html></html>', 'https://example.org'), /kein Rezept/);
});
