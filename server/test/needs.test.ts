import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { baseNeed, dayNeed, portionFor, type PersonBody } from '../../app/src/shared/needs.ts';

const adult: PersonBody = { name: 'Jonas', birthYear: 1990, sex: 'm', weightKg: 80, heightCm: 180, activity: 'mittel', goal: null, portion: 1, sport: null };
const Y = 2026;

test('Grundbedarf Erwachsene (Mifflin-St Jeor × Aktivität)', () => {
  const b = baseNeed(adult, Y)!;
  // 10*80 + 6.25*180 - 5*36 + 5 = 1750 → × 1,6 = 2800
  assert.equal(b.bmr, 1750);
  assert.equal(b.kcal, 2800);
  assert.equal(b.source, 'profil');
  assert.equal(baseNeed({ ...adult, weightKg: null }, Y), null, 'ohne Gewicht keine Rechnung');
});

test('Kinder nach Alter, ohne Ziel-Abzug', () => {
  const kid: PersonBody = { ...adult, name: 'Mia', birthYear: 2018, sex: 'w', weightKg: null, heightCm: null, goal: 'abnehmen' };
  const n = dayNeed(kid, '2026-12-10', '2026-12-10', undefined, Y)!;
  assert.equal(n.source, 'alter');
  assert.equal(n.kcal, 1600);
  assert.equal(n.proteinG, null);
});

test('Sport: Training zählt dazu – vergangen echt, künftig geplant', () => {
  const linked: PersonBody = { ...adult, sport: { name: 'Jonas', sex: 'm', age: 36, heightCm: 180, weightKg: 80, bmrKcal: 1800, fatPct: null, goal: 'abnehmen', goalsText: '', sports: ['run'] } };
  const day = { date: '', burned: 500, planned: 300, activities: [], plannedList: [] };
  const past = dayNeed(linked, '2026-12-09', '2026-12-10', day, Y)!;
  const today = dayNeed(linked, '2026-12-10', '2026-12-10', day, Y)!;
  const future = dayNeed(linked, '2026-12-11', '2026-12-10', day, Y)!;
  // gemessener Grundumsatz 1800 × 1,4 = 2520, Ziel abnehmen −400
  assert.equal(past.kcal, 2520 + 500 - 400);
  assert.equal(today.kcal, 2520 + 800 - 400);
  assert.equal(future.kcal, 2520 + 300 - 400);
  assert.equal(past.source, 'sport');
  assert.match(future.why, /geplant/);
  assert.equal(past.proteinG, 112); // 80 kg × 1,4 g (sportlich)
});

test('Portion nach Bedarf und kcal des Rezepts', () => {
  const need = dayNeed(adult, '2026-12-10', '2026-12-10', undefined, Y)!; // 2800
  assert.equal(portionFor(need, 'abend', 700, 1), 1.5);  // 2800 × 0,35 = 980 → 1,4 → 1,5
  assert.equal(portionFor(need, 'abend', 1000, 1), 1);
  assert.equal(portionFor(need, 'abend', 300, 1), 1.75, 'leichte Suppe: mehr, aber höchstens gut ein Drittel über dem üblichen Hunger');
  assert.equal(portionFor(need, 'abend', null, 1), 1.25); // ohne kcal: 2800/2200
  assert.equal(portionFor(null, 'abend', 700, 0.75), 0.75, 'ohne Bedarf: feste Portionsgröße');
  const kid = dayNeed({ ...adult, birthYear: 2022, sex: 'w', weightKg: null }, '2026-12-10', '2026-12-10', undefined, Y)!;
  assert.equal(portionFor(kid, 'abend', 700, 0.5), 0.75); // 4 Jahre: 1400 × 0,35 ÷ 700
});

test('Antwort von Sport wird geprüft und übersetzt', async () => {
  process.env.HB_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hb-'));
  const { parseSportReply } = await import('../src/sport.ts');
  assert.throws(() => parseSportReply({ days: [] }), /Version 1/);
  const r = parseSportReply({
    version: 1,
    athlete: { name: 'Jonas', sex: 'male', age: 36, height_cm: 180, weight_kg: '80.4', bmr_kcal: 99999, goal: 'lose', sports: ['run', 5] },
    days: [{ date: '2026-12-10', burned_kcal: 512.4, planned_kcal: 0, activities: [{ sport: 'run', title: 'Lauf', minutes: 45, kcal: 512 }], planned: [] }, { date: 'kaputt' }],
  });
  assert.equal(r.profile.sex, 'm');
  assert.equal(r.profile.goal, 'abnehmen');
  assert.equal(r.profile.weightKg, 80.4);
  assert.equal(r.profile.bmrKcal, null, 'unplausibler Wert fällt weg');
  assert.deepEqual(r.profile.sports, ['run']);
  assert.equal(r.days.length, 1);
  assert.equal(r.days[0].burned, 512.4);
});
