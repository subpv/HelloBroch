// Was jemand nicht mag oder nicht verträgt: findet passende Zutaten in einem Rezept.
// „Käse“ findet auch Feta, Parmesan, Mozzarella …, „Pilze“ auch Champignons usw.

/** Kleinbuchstaben, ohne Akzente/Umlaute-Punkte (ä → a, ñ → n), ß → ss */
export function norm(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/([aou])e/g, '$1').trim();
}

interface Group { name: string; terms: string[]; not?: string[] }

/** Lebensmittelgruppen. `terms` werden in den Zutaten gesucht, `not` sind Ausnahmen (Olivenöl ist keine Olive). */
export const GROUPS: Group[] = [
  { name: 'Käse', terms: ['käse', 'kase', 'feta', 'parmesan', 'gouda', 'mozzarella', 'emmentaler', 'cheddar', 'ricotta', 'halloumi', 'pecorino', 'grana padano', 'camembert', 'brie', 'raclette', 'gorgonzola', 'burrata', 'mascarpone', 'manchego', 'appenzeller', 'gruyère', 'edamer', 'tilsiter', 'cheese', 'hüttenkäse'] },
  { name: 'Pilze', terms: ['pilz', 'champignon', 'pfifferling', 'shiitake', 'kräuterseitling', 'morchel', 'trüffel', 'portobello', 'egerling', 'steinpilz'] },
  { name: 'Fisch', terms: ['fisch', 'lachs', 'thunfisch', 'forelle', 'kabeljau', 'dorsch', 'hering', 'makrele', 'sardine', 'sardelle', 'anchovi', 'scholle', 'zander', 'pangasius', 'tilapia', 'rotbarsch', 'matjes', 'seehecht', 'heilbutt', 'dorade', 'wolfsbarsch'] },
  { name: 'Meeresfrüchte', terms: ['garnele', 'shrimp', 'krabbe', 'muschel', 'tintenfisch', 'calamar', 'hummer', 'scampi', 'gambas', 'oktopus', 'meeresfrüchte', 'krebs'] },
  { name: 'Fleisch', terms: ['fleisch', 'hack', 'rind', 'rinder', 'schwein', 'kalb', 'lamm', 'hähnchen', 'huhn', 'hühner', 'chicken', 'pute', 'puten', 'ente', 'gans', 'speck', 'schinken', 'salami', 'wurst', 'würstchen', 'bacon', 'chorizo', 'steak', 'schnitzel', 'gulasch', 'kassler', 'leberkäse', 'frikadelle', 'mett', 'wild', 'reh', 'hirsch', 'pancetta', 'prosciutto', 'gelatine'] },
  { name: 'Schwein', terms: ['schwein', 'speck', 'schinken', 'salami', 'bacon', 'chorizo', 'kassler', 'pancetta', 'prosciutto', 'mett', 'gemischtes hack'] },
  { name: 'Nüsse', terms: ['nuss', 'nüsse', 'mandel', 'cashew', 'pistazie', 'pinienkern', 'macadamia', 'nougat', 'nutella', 'marzipan', 'krokant'], not: ['muskatnuss', 'kokosnuss'] },
  { name: 'Erdnüsse', terms: ['erdnuss', 'erdnüsse'] },
  { name: 'Ei', terms: ['ei', 'eier', 'eigelb', 'eiweiß', 'eiklar', 'mayonnaise', 'mayo'] },
  { name: 'Milch', terms: ['milch', 'sahne', 'butter', 'joghurt', 'quark', 'schmand', 'crème fraîche', 'creme fraiche', 'saure sahne', 'kefir', 'ghee', 'molke', ...['käse', 'feta', 'parmesan', 'gouda', 'mozzarella', 'emmentaler', 'ricotta', 'halloumi', 'mascarpone', 'burrata', 'cheddar']], not: ['kokosmilch', 'hafermilch', 'sojamilch', 'mandelmilch', 'reismilch', 'erdnussbutter'] },
  { name: 'Gluten', terms: ['mehl', 'weizen', 'dinkel', 'roggen', 'gerste', 'nudel', 'spaghetti', 'pasta', 'penne', 'lasagne', 'tagliatelle', 'brot', 'brötchen', 'toast', 'paniermehl', 'semmelbrösel', 'couscous', 'bulgur', 'grieß', 'blätterteig', 'pizzateig', 'tortilla', 'wrap', 'sojasauce', 'bier'], not: ['reismehl', 'maismehl', 'mandelmehl', 'kichererbsenmehl', 'buchweizenmehl', 'reisnudel', 'glasnudel'] },
  { name: 'scharf', terms: ['chili', 'cayenne', 'sambal', 'sriracha', 'jalapeño', 'peperoni', 'pfefferoni', 'harissa', 'tabasco', 'wasabi', 'gochujang', 'currypaste', 'piri piri', 'scharf'] },
  { name: 'Zwiebeln', terms: ['zwiebel', 'schalotte'] },
  { name: 'Knoblauch', terms: ['knoblauch', 'knofi'] },
  { name: 'Tomaten', terms: ['tomate', 'passata', 'ketchup', 'pizzatomaten'] },
  { name: 'Oliven', terms: ['olive'], not: ['olivenöl', 'olivenol'] },
  { name: 'Koriander', terms: ['koriander'] },
  { name: 'Sellerie', terms: ['sellerie'] },
  { name: 'Paprika', terms: ['paprika'], not: ['paprikapulver', 'paprika edelsüß', 'paprika rosenscharf', 'geräuchertes paprikapulver'] },
  { name: 'Kokos', terms: ['kokos'] },
  { name: 'Rosinen', terms: ['rosine', 'sultanine'] },
  { name: 'Hülsenfrüchte', terms: ['linse', 'bohne', 'kichererbse', 'erbse', 'edamame'] },
  { name: 'Alkohol', terms: ['wein', 'bier', 'rum', 'likör', 'schnaps', 'cognac', 'brandy', 'sherry', 'portwein', 'marsala', 'amaretto', 'wodka', 'grappa', 'kirschwasser', 'prosecco', 'sekt'], not: ['weinessig', 'weinstein'] },
];

/** Ernährungsweisen → Gruppen, die nicht passen */
export const DIETS: Record<string, string[]> = {
  vegetarisch: ['Fleisch', 'Fisch', 'Meeresfrüchte'],
  vegan: ['Fleisch', 'Fisch', 'Meeresfrüchte', 'Milch', 'Ei', 'Honig'],
  pescetarisch: ['Fleisch'],
  'ohne schwein': ['Schwein'],
  glutenfrei: ['Gluten'],
  laktosefrei: ['Milch'],
};
GROUPS.push({ name: 'Honig', terms: ['honig'] });

/** Häufige Vorschläge für die Auswahl */
export const COMMON_DISLIKES = ['Käse', 'Pilze', 'Fisch', 'Meeresfrüchte', 'Zwiebeln', 'Koriander', 'Oliven', 'Tomaten', 'Paprika', 'scharf', 'Kokos', 'Rosinen', 'Sellerie', 'Hülsenfrüchte'];
export const COMMON_ALLERGIES = ['Nüsse', 'Erdnüsse', 'Milch', 'Gluten', 'Ei', 'Fisch', 'Meeresfrüchte', 'Sellerie'];

/** „Käse, Pilze; Koriander“ → ['Käse', 'Pilze', 'Koriander'] */
export function splitList(text: string | null | undefined): string[] {
  return [...new Set((text ?? '').split(/[,;\n]+/).map((w) => w.trim()).filter(Boolean))];
}
export const joinList = (words: string[]) => words.join(', ');

const stems = (w: string) => [w, w.replace(/(en|n|e|s)$/, ''), w.replace(/e?n$/, '')];

/** Die Gruppe zu einem Wort, das jemand eingetragen hat („pilze“ → Pilze, „Feta“ → keine Gruppe) */
export function groupFor(word: string): Group | undefined {
  const w = norm(word);
  const cands = new Set(stems(w));
  return GROUPS.find((g) => cands.has(norm(g.name)) || stems(norm(g.name)).some((s) => cands.has(s)));
}

/** Passt der Suchbegriff t auf diesen Zutatennamen? Kurze Begriffe nur als ganzes Wort (sonst fände „Ei“ den „Eisbergsalat“). */
function hit(name: string, t: string) {
  if (t.length >= 5 || t.includes(' ')) return name.includes(t);
  const words = name.split(/[^a-z0-9]+/).filter(Boolean);
  if (t.length >= 3) return words.some((w) => w === t || w.startsWith(t) || w.endsWith(t));
  return words.some((w) => w === t || ['er', 'n', 'en', 's', 'e'].some((s) => w === t + s));
}

/** Welche Zutaten passen auf dieses Wort? Gibt die Original-Zutatennamen zurück. */
export function matchWord(word: string, names: string[]): string[] {
  const g = groupFor(word);
  const terms = (g ? g.terms : [...new Set(stems(norm(word)))].filter((s) => s.length >= 2)).map(norm);
  const not = (g?.not ?? []).map(norm);
  return names.filter((n) => {
    const x = norm(n);
    if (not.some((e) => x.includes(e))) return false;
    return terms.some((t) => hit(x, t));
  });
}

export interface FoodHit { word: string; hits: string[] }

/** Alle Wörter einer Liste gegen die Zutaten (und den Titel) prüfen */
export function findFoods(words: string[], names: string[], title = ''): FoodHit[] {
  const out: FoodHit[] = [];
  for (const word of words) {
    let hits = matchWord(word, names);
    if (!hits.length && title && matchWord(word, [title]).length) hits = [title];
    if (hits.length) out.push({ word, hits: [...new Set(hits)] });
  }
  return out;
}

/** Ernährungsweise („vegetarisch“) → Gruppennamen, die nicht ins Rezept dürfen */
export function dietGroups(diet: string | null | undefined): string[] {
  const d = norm(diet ?? '');
  return Object.entries(DIETS).filter(([k]) => d.includes(norm(k))).flatMap(([, v]) => v);
}
