// Ein paar einfache Alltagsrezepte zum Ausprobieren (eigene Texte), über "Beispielrezepte laden" in den Einstellungen.
export interface Example { title: string; description: string; servings: number; prep_min: number; total_min: number; kcal: number; tags: string[]; ingredients: string[]; steps: string[] }

export const EXAMPLES: Example[] = [
  {
    title: 'Spaghetti Bolognese',
    description: 'Der Klassiker für die ganze Familie. Die Soße schmeckt am besten, wenn sie eine Weile köchelt.',
    servings: 4, prep_min: 15, total_min: 45, kcal: 690, tags: ['Pasta', 'Familie'],
    ingredients: ['500 g Spaghetti', '400 g Hackfleisch (gemischt)', '1 Zwiebel', '1 Karotte', '2 Zehen Knoblauch', '2 EL Tomatenmark', '1 Dose Tomaten (stückig)', '200 ml Gemüsebrühe', '2 EL Olivenöl', '1 TL Oregano', 'Salz', 'Pfeffer', '50 g Parmesan'],
    steps: ['Zwiebel, Karotte und Knoblauch fein würfeln.', 'Öl in einem Topf erhitzen, Hackfleisch darin krümelig braten. Gemüse dazugeben und 3 Minuten mitbraten.', 'Tomatenmark kurz mitrösten, dann Tomaten und Brühe dazugeben. Mit Oregano, Salz und Pfeffer würzen und 25 Minuten leise köcheln lassen.', 'Spaghetti nach Packungsangabe in Salzwasser kochen.', 'Nudeln mit der Soße anrichten und mit geriebenem Parmesan bestreuen.'],
  },
  {
    title: 'Hähnchen-Curry mit Kokosmilch',
    description: 'Mildes Curry mit Gemüse und Reis. Wer es scharf mag, gibt am Tisch Chili dazu.',
    servings: 4, prep_min: 15, total_min: 35, kcal: 640, tags: ['Reis', 'Schnell'],
    ingredients: ['500 g Hähnchenbrustfilet', '250 g Basmatireis', '1 Dose Kokosmilch', '1 rote Paprika', '1 Zucchini', '1 Zwiebel', '1 Stück Ingwer (ca. 2 cm)', '2 EL Currypulver', '1 EL Sojasauce', '1 EL Rapsöl', '½ Bund Koriander', 'Salz'],
    steps: ['Reis nach Packungsangabe kochen.', 'Hähnchen in mundgerechte Stücke schneiden. Zwiebel und Ingwer fein hacken, Paprika und Zucchini würfeln.', 'Öl in einer Pfanne erhitzen und das Hähnchen rundherum anbraten. Zwiebel und Ingwer dazugeben, mit Currypulver bestäuben und kurz mitbraten.', 'Gemüse dazugeben, mit Kokosmilch und Sojasauce ablöschen und 10 Minuten köcheln lassen. Mit Salz abschmecken.', 'Mit Reis servieren und mit Koriander bestreuen.'],
  },
  {
    title: 'Ofengemüse mit Feta',
    description: 'Ein Blech, wenig Arbeit. Vegetarisch und gut vorzubereiten.',
    servings: 4, prep_min: 15, total_min: 45, kcal: 480, tags: ['Vegetarisch', 'Ofen'],
    ingredients: ['800 g Kartoffeln (festkochend)', '2 Paprika', '1 Zucchini', '2 rote Zwiebeln', '200 g Feta', '4 EL Olivenöl', '1 TL Paprikapulver (edelsüß)', '1 TL Kräuter der Provence', 'Salz', 'Pfeffer', '150 g Joghurt'],
    steps: ['Ofen auf 200 °C Umluft vorheizen.', 'Kartoffeln waschen und in Spalten schneiden. Paprika, Zucchini und Zwiebeln in grobe Stücke schneiden.', 'Alles mit Öl, Paprikapulver, Kräutern, Salz und Pfeffer mischen und auf einem Blech verteilen. 25 Minuten backen.', 'Feta darüberbröckeln und weitere 10 Minuten backen.', 'Mit Joghurt als Dip servieren.'],
  },
  {
    title: 'Rote-Linsen-Dal',
    description: 'Sättigend, günstig und vegan. Passt zu Reis oder Fladenbrot.',
    servings: 4, prep_min: 10, total_min: 30, kcal: 420, tags: ['Vegan', 'Günstig'],
    ingredients: ['250 g rote Linsen', '1 Dose Tomaten (gehackt)', '400 ml Kokosmilch', '1 Zwiebel', '2 Zehen Knoblauch', '1 Stück Ingwer (ca. 2 cm)', '1 TL Kurkuma', '1 TL Kreuzkümmel', '1 TL Garam Masala', '1 EL Rapsöl', '500 ml Gemüsebrühe', '1 Limette', 'Salz', '2 Fladenbrot'],
    steps: ['Zwiebel, Knoblauch und Ingwer fein hacken und in Öl glasig dünsten.', 'Gewürze dazugeben und eine Minute mitrösten.', 'Linsen abspülen und mit Tomaten, Kokosmilch und Brühe in den Topf geben. 15 bis 20 Minuten köcheln, bis die Linsen weich sind.', 'Mit Limettensaft und Salz abschmecken und mit Fladenbrot servieren.'],
  },
  {
    title: 'Pfannkuchen',
    description: 'Süß mit Apfelmus oder herzhaft mit Käse und Schinken. Kinder lieben sie.',
    servings: 4, prep_min: 10, total_min: 30, kcal: 380, tags: ['Vegetarisch', 'Kinder', 'Süß'],
    ingredients: ['250 g Mehl', '500 ml Milch', '3 Eier', '1 Prise Salz', '1 EL Zucker', '2 EL Butter', '1 Glas Apfelmus'],
    steps: ['Mehl, Milch, Eier, Salz und Zucker zu einem glatten Teig verrühren und 10 Minuten quellen lassen.', 'Etwas Butter in einer Pfanne erhitzen, eine Kelle Teig hineingeben und durch Schwenken verteilen.', 'Von beiden Seiten goldbraun backen. So weitermachen, bis der Teig aufgebraucht ist.', 'Mit Apfelmus servieren.'],
  },
  {
    title: 'Kartoffel-Lauch-Suppe',
    description: 'Cremige Suppe für kalte Tage. Mit Würstchen für die, die Fleisch möchten.',
    servings: 4, prep_min: 15, total_min: 40, kcal: 350, tags: ['Suppe', 'Vegetarisch'],
    ingredients: ['800 g Kartoffeln (mehligkochend)', '2 Stangen Lauch', '1 Zwiebel', '1 l Gemüsebrühe', '200 ml Sahne', '1 EL Butter', '1 Prise Muskat', 'Salz', 'Pfeffer', '½ Bund Schnittlauch'],
    steps: ['Kartoffeln schälen und würfeln. Lauch in Ringe schneiden, Zwiebel würfeln.', 'Butter in einem Topf schmelzen, Zwiebel und Lauch darin 5 Minuten dünsten.', 'Kartoffeln und Brühe dazugeben und 20 Minuten köcheln lassen.', 'Die Hälfte der Suppe pürieren, Sahne einrühren und mit Muskat, Salz und Pfeffer abschmecken.', 'Mit Schnittlauch bestreut servieren.'],
  },
];
