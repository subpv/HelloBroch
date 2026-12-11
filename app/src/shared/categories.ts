// Supermarkt-Abteilungen, in der Reihenfolge eines typischen Rundgangs.
// Zuordnung über Stichwörter; das längste passende Stichwort gewinnt ("Kokosmilch" schlägt "Milch").
// In der Einkaufsliste kann man die Abteilung ändern; der Server merkt sich das pro Zutat.

export const CATEGORIES = [
  'Obst & Gemüse',
  'Brot & Backwaren',
  'Kühlregal',
  'Fleisch & Fisch',
  'Nudeln, Reis & Trockenwaren',
  'Konserven & Gläser',
  'Gewürze, Öl & Saucen',
  'Backen & Süßes',
  'Tiefkühl',
  'Getränke',
  'Haushalt',
  'Sonstiges',
] as const;
export type Category = (typeof CATEGORIES)[number];

const WORDS: Record<Category, string[]> = {
  'Obst & Gemüse': ['apfel', 'äpfel', 'banane', 'birne', 'zitrone', 'limette', 'orange', 'mandarine', 'beere', 'erdbeere', 'himbeere', 'heidelbeere', 'traube', 'kiwi', 'mango', 'ananas', 'avocado', 'tomate', 'kirschtomate', 'gurke', 'paprika', 'zucchini', 'aubergine', 'karotte', 'möhre', 'mohrrübe', 'kartoffel', 'süßkartoffel', 'zwiebel', 'frühlingszwiebel', 'lauchzwiebel', 'schalotte', 'knoblauch', 'ingwer', 'lauch', 'porree', 'sellerie', 'staudensellerie', 'brokkoli', 'blumenkohl', 'kohlrabi', 'weißkohl', 'rotkohl', 'spitzkohl', 'wirsing', 'rosenkohl', 'grünkohl', 'spinat', 'blattspinat', 'salat', 'rucola', 'feldsalat', 'eisberg', 'champignon', 'pilz', 'kräuterseitling', 'petersilie', 'schnittlauch', 'basilikum', 'koriander', 'dill', 'minze', 'thymian', 'rosmarin', 'salbei', 'kürbis', 'hokkaido', 'pastinake', 'rote bete', 'radieschen', 'fenchel', 'spargel', 'bohne', 'grüne bohne', 'zuckerschote', 'mais', 'chili', 'peperoni', 'rhabarber', 'pflaume', 'pfirsich', 'nektarine', 'melone', 'granatapfel', 'kräuter'],
  'Brot & Backwaren': ['brot', 'brötchen', 'toast', 'baguette', 'ciabatta', 'fladenbrot', 'tortilla', 'wrap', 'brezel', 'laugen', 'pita', 'burger bun', 'burgerbrötchen', 'semmelbrösel', 'paniermehl'],
  'Kühlregal': ['milch', 'vollmilch', 'sahne', 'schlagsahne', 'schmand', 'saure sahne', 'crème fraîche', 'creme fraiche', 'crème fraiche', 'quark', 'joghurt', 'skyr', 'butter', 'margarine', 'käse', 'gouda', 'emmentaler', 'parmesan', 'mozzarella', 'feta', 'hirtenkäse', 'halloumi', 'frischkäse', 'ricotta', 'mascarpone', 'hüttenkäse', 'ei', 'eier', 'tofu', 'tempeh', 'hefe', 'frische hefe', 'blätterteig', 'pizzateig', 'gnocchi', 'frische nudeln', 'tortellini', 'maultaschen', 'hummus', 'pesto', 'buttermilch', 'kefir', 'reibekäse', 'schafskäse', 'burrata', 'grana padano', 'pecorino', 'bergkäse', 'cheddar'],
  'Fleisch & Fisch': ['hähnchen', 'hühnchen', 'huhn', 'hähnchenbrust', 'hähnchenschenkel', 'pute', 'putenbrust', 'rind', 'rindfleisch', 'hackfleisch', 'hack', 'gehacktes', 'schwein', 'schweinefleisch', 'schnitzel', 'kotelett', 'steak', 'gulasch', 'speck', 'bacon', 'schinken', 'salami', 'wurst', 'bratwurst', 'würstchen', 'chorizo', 'lachs', 'thunfisch', 'kabeljau', 'seelachs', 'forelle', 'garnele', 'shrimps', 'fisch', 'lamm', 'kassler', 'leberkäse', 'frikadelle', 'filet', 'geschnetzeltes', 'pancetta', 'lardons', 'schinkenwürfel'],
  'Nudeln, Reis & Trockenwaren': ['nudel', 'spaghetti', 'penne', 'fusilli', 'farfalle', 'tagliatelle', 'lasagne', 'lasagneplatten', 'makkaroni', 'spätzle', 'reis', 'basmati', 'risotto', 'risottoreis', 'jasminreis', 'couscous', 'bulgur', 'quinoa', 'linse', 'rote linse', 'kichererbse', 'haferflocken', 'müsli', 'mehl', 'weizenmehl', 'grieß', 'polenta', 'glasnudel', 'reisnudel', 'mie nudel', 'udon', 'nüsse', 'walnuss', 'haselnuss', 'mandel', 'cashew', 'erdnuss', 'pinienkerne', 'sonnenblumenkerne', 'kürbiskerne', 'sesam', 'rosinen', 'chiasamen', 'leinsamen', 'gemüsebrühe', 'hühnerbrühe', 'rinderbrühe', 'brühe', 'fond', 'instant'],
  'Konserven & Gläser': ['dose', 'tomatenmark', 'passierte tomaten', 'gehackte tomaten', 'stückige tomaten', 'tomaten aus der dose', 'kokosmilch', 'kidneybohnen', 'weiße bohnen', 'mais aus der dose', 'gewürzgurke', 'essiggurke', 'oliven', 'kapern', 'sauerkraut', 'rotkraut', 'apfelmus', 'kichererbsen aus der dose', 'getrocknete tomaten', 'ajvar', 'senf', 'marmelade', 'konfitüre', 'honig', 'nutella', 'erdnussbutter', 'tahin', 'currypaste'],
  'Gewürze, Öl & Saucen': ['salz', 'pfeffer', 'paprikapulver', 'paprika edelsüß', 'paprika rosenscharf', 'curry', 'currypulver', 'kreuzkümmel', 'kümmel', 'zimt', 'muskat', 'muskatnuss', 'oregano', 'majoran', 'kurkuma', 'chiliflocken', 'cayenne', 'lorbeer', 'lorbeerblatt', 'nelke', 'piment', 'kardamom', 'garam masala', 'italienische kräuter', 'kräuter der provence', 'getrockneter', 'öl', 'olivenöl', 'rapsöl', 'sonnenblumenöl', 'sesamöl', 'kokosöl', 'essig', 'balsamico', 'weißweinessig', 'apfelessig', 'sojasauce', 'sojasoße', 'ketchup', 'mayonnaise', 'mayo', 'worcestersauce', 'tabasco', 'sriracha', 'fischsauce', 'austernsauce', 'teriyaki', 'bbq', 'gewürz', 'zucker', 'brauner zucker', 'speisestärke', 'stärke', 'maisstärke'],
  'Backen & Süßes': ['backpulver', 'natron', 'vanillezucker', 'vanille', 'puderzucker', 'kakao', 'schokolade', 'kuvertüre', 'schokotropfen', 'gelatine', 'agar', 'kekse', 'löffelbiskuit', 'zartbitter', 'streusel', 'mohn', 'kokosraspel', 'marzipan', 'süßigkeiten', 'gummibärchen', 'chips'],
  'Tiefkühl': ['tiefkühl', 'tk-', 'tk ', 'erbsen', 'rahmspinat', 'pommes', 'kroketten', 'eis', 'eiswürfel', 'fischstäbchen', 'kaisergemüse', 'buttergemüse', 'beerenmischung'],
  'Getränke': ['wasser', 'mineralwasser', 'saft', 'apfelsaft', 'orangensaft', 'limo', 'cola', 'bier', 'wein', 'weißwein', 'rotwein', 'sekt', 'kaffee', 'tee', 'hafermilch', 'sojamilch', 'mandelmilch'],
  'Haushalt': ['backpapier', 'alufolie', 'frischhaltefolie', 'küchenrolle', 'spülmittel', 'müllbeutel', 'gefrierbeutel', 'servietten', 'zahnpasta', 'toilettenpapier'],
  'Sonstiges': [],
};

const INDEX: [string, Category][] = Object.entries(WORDS)
  .flatMap(([c, ws]) => ws.map((w) => [w, c as Category] as [string, Category]))
  .sort((a, b) => b[0].length - a[0].length);

/** Abteilung für einen Zutatennamen raten */
export function guessCategory(name: string): Category {
  const s = ' ' + name.toLowerCase().replace(/[^a-zäöüß\- ]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  for (const [w, c] of INDEX) {
    // kurze Wörter (ei, eis, öl, tee, reis) nur als ganzes Wort oder als Wortende ("Olivenöl", "Basmatireis")
    if (w.length <= 4) {
      if (new RegExp(`(^|[ -])${esc(w)}( |$)|${esc(w)} $`).test(s) && !(w === 'ei' && /ei(s|weiß)/.test(s))) return c;
      if (s.includes(w + ' ') && w.length >= 3) return c;
    } else if (s.includes(w)) return c;
  }
  return 'Sonstiges';
}
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
