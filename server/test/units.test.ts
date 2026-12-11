import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseIngredient as p, fmtIngredient, mergeIngredients, fmtAmount } from '../../app/src/shared/units.ts';
import { guessCategory as c } from '../../app/src/shared/categories.ts';

test('parst deutsche Zutatenzeilen', () => {
  assert.deepEqual(p('200 g Mehl'), { amount: 200, unit: 'g', name: 'Mehl', note: '' });
  assert.deepEqual(p('200g Mehl'), { amount: 200, unit: 'g', name: 'Mehl', note: '' });
  assert.deepEqual(p('1 ½ EL Olivenöl, kaltgepresst'), { amount: 1.5, unit: 'EL', name: 'Olivenöl', note: 'kaltgepresst' });
  assert.deepEqual(p('1 1/2 TL Salz'), { amount: 1.5, unit: 'TL', name: 'Salz', note: '' });
  assert.deepEqual(p('2-3 Zehe(n) Knoblauch'), { amount: 3, unit: 'Zehe', name: 'Knoblauch', note: '' });
  assert.deepEqual(p('1 Dose Tomaten (stückig)'), { amount: 1, unit: 'Dose', name: 'Tomaten', note: 'stückig' });
  assert.deepEqual(p('3 Eier'), { amount: 3, unit: '', name: 'Eier', note: '' });
  assert.deepEqual(p('Salz und Pfeffer'), { amount: null, unit: '', name: 'Salz und Pfeffer', note: '' });
  assert.deepEqual(p('etwas Petersilie'), { amount: null, unit: '', name: 'Petersilie', note: 'etwas' });
  assert.deepEqual(p('1 Prise Zucker'), { amount: 1, unit: 'Prise', name: 'Zucker', note: '' });
  assert.deepEqual(p('0,5 l Milch'), { amount: 0.5, unit: 'l', name: 'Milch', note: '' });
  assert.deepEqual(p('½ Bund Schnittlauch'), { amount: 0.5, unit: 'Bund', name: 'Schnittlauch', note: '' });
  assert.deepEqual(p('1 Pck. Backpulver'), { amount: 1, unit: 'Packung', name: 'Backpulver', note: '' });
  assert.deepEqual(p('Lorbeerblatt'), { amount: null, unit: '', name: 'Lorbeerblatt', note: '' });
});

test('schreibt Mengen deutsch', () => {
  assert.equal(fmtAmount(1.5, 'EL'), '1½');
  assert.equal(fmtAmount(0.25, 'TL'), '¼');
  assert.equal(fmtAmount(2, ''), '2');
  assert.equal(fmtAmount(0.9, 'TL'), '1');
  assert.equal(fmtAmount(1.45, 'EL'), '1½');
  assert.equal(fmtAmount(0.05, 'TL'), '¼');
  assert.equal(fmtAmount(412, 'g'), '410');
  assert.equal(fmtAmount(1.25, 'kg'), '1,25');
  assert.equal(fmtIngredient(p('2 EL Öl'), 1.5), '3 EL Öl');
  assert.equal(fmtIngredient(p('1 Zehe Knoblauch'), 2), '2 Zehen Knoblauch');
});

test('fasst Einkaufsliste zusammen', () => {
  const m = mergeIngredients([
    { ing: p('200 g Mehl'), scale: 1, source: 'A' },
    { ing: p('0,3 kg Mehl'), scale: 1, source: 'B' },
    { ing: p('2 EL Olivenöl'), scale: 1, source: 'A' },
    { ing: p('1 EL Olivenöl'), scale: 2, source: 'B' },
    { ing: p('2 Zwiebeln'), scale: 1.5, source: 'A' },
    { ing: p('1 Zwiebel'), scale: 1, source: 'B' },
    { ing: p('200 ml Milch'), scale: 1, source: 'A' },
    { ing: p('2 EL Milch'), scale: 1, source: 'B' },
    { ing: p('Salz'), scale: 1, source: 'A' },
  ]);
  const t = Object.fromEntries(m.map((l) => [l.key, l.text]));
  assert.equal(t['mehl'], '500 g');
  assert.equal(t['olivenöl'], '4 EL');
  assert.equal(t['zwiebel'], '4');
  assert.equal(t['milch'], '230 ml');
  assert.equal(t['salz'], '');
});

test('rät Supermarkt-Abteilungen', () => {
  assert.equal(c('Kokosmilch'), 'Konserven & Gläser');
  assert.equal(c('Milch'), 'Kühlregal');
  assert.equal(c('Olivenöl'), 'Gewürze, Öl & Saucen');
  assert.equal(c('Basmatireis'), 'Nudeln, Reis & Trockenwaren');
  assert.equal(c('Eier'), 'Kühlregal');
  assert.equal(c('Zwiebeln'), 'Obst & Gemüse');
  assert.equal(c('Hähnchenbrustfilet'), 'Fleisch & Fisch');
  assert.equal(c('Paprikapulver'), 'Gewürze, Öl & Saucen');
  assert.equal(c('Tomatenmark'), 'Konserven & Gläser');
  assert.equal(c('Spaghetti'), 'Nudeln, Reis & Trockenwaren');
  assert.equal(c('Gemüsebrühe'), 'Nudeln, Reis & Trockenwaren');
});

test('rundet Stückzahlen für den Einkauf auf', () => {
  const m = mergeIngredients([
    { ing: p('1 Dose Tomaten'), scale: 1.25, source: 'A' },
    { ing: p('1 Zehe Knoblauch'), scale: 2.5, source: 'A' },
    { ing: p('1 Prise Salz'), scale: 0.5, source: 'A' },
  ]);
  const t = Object.fromEntries(m.map((l) => [l.key, l.text]));
  assert.equal(t['tomate'], '2 Dosen');
  assert.equal(t['knoblauch'], '3 Zehen');
  assert.equal(t['salz'], '½ Prise');
});
