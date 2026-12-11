import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = path.resolve(process.env.HB_DATA_DIR ?? './data');
export const IMG_DIR = path.join(DATA_DIR, 'images');
fs.mkdirSync(IMG_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'hellobroch.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

db.exec(`
-- Ein Server = ein Haushalt. Konten (users) zum Anmelden, Personen (persons) essen mit.
-- Jedes Konto hat eine Person; Kinder ohne Handy sind Personen ohne Konto.
CREATE TABLE IF NOT EXISTS users (
  id         INTEGER PRIMARY KEY,
  username   TEXT NOT NULL UNIQUE COLLATE NOCASE,
  salt       TEXT NOT NULL,
  hash       TEXT NOT NULL,
  is_admin   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device     TEXT,
  created_at INTEGER NOT NULL,
  seen_at    INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS persons (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL,
  user_id     INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  color       TEXT NOT NULL DEFAULT '#e8833a',
  portion     REAL NOT NULL DEFAULT 1,      -- 1 = Erwachsene Portion, 0.5 = Kind ...
  active      INTEGER NOT NULL DEFAULT 1,   -- isst normalerweise mit
  allergies   TEXT NOT NULL DEFAULT '',
  dislikes    TEXT NOT NULL DEFAULT '',
  diet        TEXT NOT NULL DEFAULT '',     -- z. B. vegetarisch
  birth_year  INTEGER,
  sex         TEXT,
  weight_kg   REAL,
  height_cm   REAL,
  created_at  INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS recipes (
  id          INTEGER PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  servings    REAL NOT NULL DEFAULT 4,
  prep_min    INTEGER,
  total_min   INTEGER,
  kcal        INTEGER,                      -- pro Portion, wenn bekannt
  tags        TEXT NOT NULL DEFAULT '[]',   -- JSON ["vegetarisch", "schnell"]
  ingredients TEXT NOT NULL DEFAULT '[]',   -- JSON [{amount, unit, name, note}]
  steps       TEXT NOT NULL DEFAULT '[]',   -- JSON ["Schritt 1", ...]
  image       TEXT,                         -- Dateiname in data/images
  source_url  TEXT,
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ratings (
  recipe_id  INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  person_id  INTEGER NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  value      INTEGER NOT NULL,              -- 1 mag ich, 0 geht so, -1 mag ich nicht
  comment    TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (recipe_id, person_id)
);
CREATE TABLE IF NOT EXISTS meals (
  id         INTEGER PRIMARY KEY,
  date       TEXT NOT NULL,                 -- YYYY-MM-DD
  slot       TEXT NOT NULL,                 -- frueh | mittag | abend
  recipe_id  INTEGER REFERENCES recipes(id) ON DELETE SET NULL,
  title      TEXT NOT NULL DEFAULT '',      -- ohne Rezept: "Auswärts", "Reste" ...
  eaters     TEXT NOT NULL DEFAULT '[]',    -- JSON [person ids]
  guests     INTEGER NOT NULL DEFAULT 0,
  servings   REAL,                          -- feste Portionenzahl statt Berechnung
  note       TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS meals_date ON meals(date);
CREATE TABLE IF NOT EXISTS pantry (
  key  TEXT PRIMARY KEY,                    -- nameKey der Zutat
  name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shop_checks (
  range_key TEXT NOT NULL,                  -- "2026-12-14_2026-12-20"
  item_key  TEXT NOT NULL,
  PRIMARY KEY (range_key, item_key)
);
CREATE TABLE IF NOT EXISTS shop_extras (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  checked    INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS category_overrides (
  key      TEXT PRIMARY KEY,
  category TEXT NOT NULL
);
`);

// Spätere Ergänzungen (bestehende Datenbanken bekommen die Spalten nachgerüstet)
const addColumn = (table: string, col: string, def: string) => {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
};
addColumn('persons', 'activity', 'TEXT');            // wenig | mittel | viel (ohne Sport-Verbindung)
addColumn('persons', 'goal', 'TEXT');                // abnehmen | halten | zunehmen
addColumn('persons', 'sport_url', 'TEXT');           // Adresse des Sport-Servers
addColumn('persons', 'sport_key', 'TEXT');           // Schlüssel aus Sport (geht nie an die Apps zurück)
addColumn('persons', 'sport_profile', 'TEXT');       // JSON: Körperdaten und Ziel aus Sport
addColumn('persons', 'sport_synced_at', 'INTEGER');
addColumn('persons', 'sport_error', 'TEXT');
addColumn('recipes', 'nutrition', 'TEXT');           // JSON pro Portion {kcal, protein, carbs, fat, fiber}
addColumn('recipes', 'kcal_source', 'TEXT');         // rezept | hand | claude
db.exec(`
CREATE TABLE IF NOT EXISTS sport_days (
  person_id    INTEGER NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  date         TEXT NOT NULL,
  burned       REAL NOT NULL DEFAULT 0,             -- Trainings-kcal (über dem Ruheumsatz), erledigt
  planned      REAL NOT NULL DEFAULT 0,             -- geplante, noch nicht erledigte Trainings
  activities   TEXT NOT NULL DEFAULT '[]',
  planned_list TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY (person_id, date)
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`);

if ((db.prepare('SELECT COUNT(*) n FROM pantry').get() as { n: number }).n === 0) {
  const ins = db.prepare('INSERT OR IGNORE INTO pantry(key, name) VALUES (?, ?)');
  for (const [k, n] of [['salz', 'Salz'], ['pfeffer', 'Pfeffer'], ['salz und pfeffer', 'Salz und Pfeffer'], ['wasser', 'Wasser'], ['zucker', 'Zucker'], ['öl', 'Öl'], ['olivenöl', 'Olivenöl'], ['rapsöl', 'Rapsöl'], ['sonnenblumenöl', 'Sonnenblumenöl']])
    ins.run(k, n);
}

export const all = <T = any>(sql: string, ...p: any[]) => db.prepare(sql).all(...p) as T[];
export const get = <T = any>(sql: string, ...p: any[]) => db.prepare(sql).get(...p) as T | undefined;
export const run = (sql: string, ...p: any[]) => db.prepare(sql).run(...p);
