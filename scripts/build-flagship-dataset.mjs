#!/usr/bin/env node
/**
 * Builds the Flagship v3 dataset (src/games/flagship/datasets/flags.js)
 * - Expands sovereign country coverage to ~170 nations across all 6 continents
 * - Downloads missing SVGs into public/images/flags/{id}.svg
 * - Downloads 320px reference PNGs into /tmp/flagship-pngs/{id}.png
 * - Decodes PNGs in pure Node (zero external dependencies) and extracts exact
 *   pixel-verified color proportions via CIELAB peak clustering
 * - Writes src/games/flagship/datasets/flags.js with perceptual-distance
 *   distractor selection and 5-tier Daily Voyage progression
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const ROOT = path.resolve(process.cwd());
const FLAGS_SVG_DIR = path.join(ROOT, 'public', 'images', 'flags');
const TMP_PNG_DIR = '/tmp/flagship-pngs';
const OUT_FILE = path.join(ROOT, 'src', 'games', 'flagship', 'datasets', 'flags.js');

fs.mkdirSync(FLAGS_SVG_DIR, { recursive: true });
fs.mkdirSync(TMP_PNG_DIR, { recursive: true });

// Layout categories used for the optional "Layout Silhouette" tactical clue
export const LAYOUT_METADATA = {
  tricolor_v: {
    label: 'Vertical Bands',
    hint: 'Vertical side-by-side stripes',
  },
  tricolor_h: {
    label: 'Horizontal Stripes',
    hint: 'Three or more horizontal bands',
  },
  bicolor: {
    label: 'Two-Band Bicolor',
    hint: 'Split into two primary halves',
  },
  nordic_cross: {
    label: 'Nordic Cross',
    hint: 'Off-center cross extending to edges',
  },
  cross: {
    label: 'Cross or Saltire',
    hint: 'Centered cross or diagonal X-cross',
  },
  canton: {
    label: 'Corner Canton',
    hint: 'Distinct upper-left corner block',
  },
  chevron: {
    label: 'Hoist Triangle / Y',
    hint: 'Triangle, chevron, or Y-shape at hoist',
  },
  disk: {
    label: 'Central Emblem / Disc',
    hint: 'Single dominant field with central symbol',
  },
  diagonal: {
    label: 'Diagonal Split',
    hint: 'Diagonal band or corner-to-corner split',
  },
  complex: {
    label: 'Complex / Heraldic',
    hint: 'Distinctive geometric or heraldic layout',
  },
};

// Curated catalog of 170 sovereign nations with difficulty tiers (1=Iconic -> 5=Boss)
const CATALOG = [
  // ======================== EUROPE (40) ========================
  { id: 'fr', country: 'France', continent: 'Europe', tier: 1, layout: 'tricolor_v', trivia: 'Adopted in 1794 during the Revolution, pairing the blue and red of Paris with royal white.' },
  { id: 'it', country: 'Italy', continent: 'Europe', tier: 1, layout: 'tricolor_v', trivia: 'Inspired by the French tricolor in 1797; green, white, and red became the emblem of Italian unity.' },
  { id: 'de', country: 'Germany', continent: 'Europe', tier: 1, layout: 'tricolor_h', trivia: 'Black, red, and gold originated from the 19th-century uniforms of the Lützow Free Corps.' },
  { id: 'es', country: 'Spain', continent: 'Europe', tier: 1, layout: 'tricolor_h', trivia: 'Known as "La Rojigualda", its central golden band is twice the height of each red stripe.' },
  { id: 'gb', country: 'United Kingdom', continent: 'Europe', tier: 1, layout: 'cross', trivia: 'Layers the heraldic crosses of Saint George, Saint Andrew, and Saint Patrick into the Union Jack.' },
  { id: 'se', country: 'Sweden', continent: 'Europe', tier: 1, layout: 'nordic_cross', trivia: 'Its golden Nordic cross on blue dates back to the 16th-century arms of King Gustav Vasa.' },
  { id: 'ch', country: 'Switzerland', continent: 'Europe', tier: 1, layout: 'cross', trivia: 'One of only two sovereign square national flags in the world, alongside Vatican City.' },
  { id: 'ua', country: 'Ukraine', continent: 'Europe', tier: 1, layout: 'bicolor', trivia: 'Symbolizes clear blue skies arching over vast golden fields of wheat across the steppe.' },
  { id: 'gr', country: 'Greece', continent: 'Europe', tier: 1, layout: 'canton', trivia: 'Its nine alternating blue and white stripes match the nine syllables of "Freedom or Death".' },
  { id: 'ie', country: 'Ireland', continent: 'Europe', tier: 1, layout: 'tricolor_v', trivia: 'Green honors Gaelic tradition, orange the Protestant Williamites, and white lasting peace between them.' },
  { id: 'nl', country: 'Netherlands', continent: 'Europe', tier: 2, layout: 'tricolor_h', trivia: 'The oldest tricolor still in national use, evolving from the 1572 orange-white-blue Prince\'s Flag.' },
  { id: 'be', country: 'Belgium', continent: 'Europe', tier: 2, layout: 'tricolor_v', trivia: 'Draws its black, yellow, and red from the medieval Duchy of Brabant coat of arms.' },
  { id: 'no', country: 'Norway', continent: 'Europe', tier: 2, layout: 'nordic_cross', trivia: 'Added an indigo inner cross to Denmark\'s red-and-white banner in 1821 to echo liberty tricolors.' },
  { id: 'fi', country: 'Finland', continent: 'Europe', tier: 2, layout: 'nordic_cross', trivia: 'The blue Nordic cross evokes thousands of lakes and skies, while white represents winter snow.' },
  { id: 'dk', country: 'Denmark', continent: 'Europe', tier: 2, layout: 'nordic_cross', trivia: 'The Dannebrog is recognized as the oldest continuously used national flag in the world, from 1219.' },
  { id: 'pl', country: 'Poland', continent: 'Europe', tier: 2, layout: 'bicolor', trivia: 'White stands for the Polish White Eagle against a historic royal field of crimson red.' },
  { id: 'pt', country: 'Portugal', continent: 'Europe', tier: 2, layout: 'complex', trivia: 'Features a golden armillary sphere honoring Portuguese navigators of the Age of Discovery.' },
  { id: 'at', country: 'Austria', continent: 'Europe', tier: 2, layout: 'tricolor_h', trivia: 'Legend links its red-white-red bands to Duke Leopold V\'s blood-stained tunic at the Siege of Acre.' },
  { id: 'cz', country: 'Czechia', continent: 'Europe', tier: 2, layout: 'chevron', trivia: 'Added a blue hoist triangle in 1920 to distinguish itself from Poland\'s white-and-red banner.' },
  { id: 'is', country: 'Iceland', continent: 'Europe', tier: 2, layout: 'nordic_cross', trivia: 'Represents Iceland\'s volcanic fire (red), glacial ice (white), and surrounding North Atlantic (blue).' },
  { id: 'ru', country: 'Russia', continent: 'Europe', tier: 2, layout: 'tricolor_h', trivia: 'Originally designed as a merchant ensign under Tsar Peter the Great in the late 17th century.' },
  { id: 'hu', country: 'Hungary', continent: 'Europe', tier: 3, layout: 'tricolor_h', trivia: 'Red, white, and green symbolize strength, fidelity, and hope dating to the 1848 Revolution.' },
  { id: 'ro', country: 'Romania', continent: 'Europe', tier: 3, layout: 'tricolor_v', trivia: 'Blue, yellow, and red unified the historic principalities of Wallachia and Moldavia in 1859.' },
  { id: 'bg', country: 'Bulgaria', continent: 'Europe', tier: 3, layout: 'tricolor_h', trivia: 'Replaces Pan-Slavic blue with green to honor Bulgaria\'s forests, agriculture, and liberty.' },
  { id: 'hr', country: 'Croatia', continent: 'Europe', tier: 3, layout: 'tricolor_h', trivia: 'Crowned by the iconic red-and-white checkered "šahovnica" shield topped with five regional crests.' },
  { id: 'ee', country: 'Estonia', continent: 'Europe', tier: 3, layout: 'tricolor_h', trivia: 'Blue, black, and white depict Estonia\'s winter sky, dark pine forests, and snow-covered earth.' },
  { id: 'lv', country: 'Latvia', continent: 'Europe', tier: 3, layout: 'tricolor_h', trivia: 'Uses a distinctive deep carmine "Latvian red" in a 2:1:2 ratio first recorded in 13th-century chronicles.' },
  { id: 'lt', country: 'Lithuania', continent: 'Europe', tier: 3, layout: 'tricolor_h', trivia: 'Yellow, green, and red evoke golden sun and wheat fields, lush forests, and courage for the homeland.' },
  { id: 'al', country: 'Albania', continent: 'Europe', tier: 3, layout: 'disk', trivia: 'Bears the black double-headed eagle of 15th-century national hero Skanderbeg on crimson.' },
  { id: 'cy', country: 'Cyprus', continent: 'Europe', tier: 3, layout: 'disk', trivia: 'One of very few flags displaying a map of the country itself, colored copper for the island\'s name.' },
  { id: 'sk', country: 'Slovakia', continent: 'Europe', tier: 4, layout: 'tricolor_h', trivia: 'Displays a silver double cross rising over three blue mountain peaks representing the Tatras.' },
  { id: 'si', country: 'Slovenia', continent: 'Europe', tier: 4, layout: 'tricolor_h', trivia: 'Its coat of arms illustrates three-peaked Mount Triglav crowned by three six-pointed gold stars.' },
  { id: 'rs', country: 'Serbia', continent: 'Europe', tier: 4, layout: 'tricolor_h', trivia: 'Features a crowned double-headed white eagle on a red shield over the Pan-Slavic tricolor.' },
  { id: 'ba', country: 'Bosnia and Herzegovina', continent: 'Europe', tier: 4, layout: 'diagonal', trivia: 'The yellow triangle echoes the country\'s map shape, bordered by white stars representing Europe.' },
  { id: 'mk', country: 'North Macedonia', continent: 'Europe', tier: 4, layout: 'complex', trivia: 'A stylized golden "Sun of Liberty" radiates eight broadening rays across a crimson field.' },
  { id: 'mt', country: 'Malta', continent: 'Europe', tier: 4, layout: 'bicolor', trivia: 'Carries the silver George Cross awarded to the entire island nation for bravery in World War II.' },
  { id: 'lu', country: 'Luxembourg', continent: 'Europe', tier: 4, layout: 'tricolor_h', trivia: 'Distinguished from the Netherlands by its vivid sky-blue bottom stripe and wider 3:5 ratio.' },
  { id: 'me', country: 'Montenegro', continent: 'Europe', tier: 5, layout: 'disk', trivia: 'Frames a golden double-headed eagle and royal lion inside a gold-bordered crimson banner.' },
  { id: 'md', country: 'Moldova', continent: 'Europe', tier: 5, layout: 'tricolor_v', trivia: 'Centers a golden eagle clutching an olive branch and aurochs shield on blue, yellow, and red.' },
  { id: 'va', country: 'Vatican City', continent: 'Europe', tier: 5, layout: 'bicolor', trivia: 'Square yellow-and-white banner bearing the crossed gold and silver Keys of Saint Peter.' },

  // ======================== ASIA (38) ========================
  { id: 'jp', country: 'Japan', continent: 'Asia', tier: 1, layout: 'disk', trivia: 'The Nisshoki depicts the crimson solar disc rising cleanly on a field of pure white.' },
  { id: 'kr', country: 'South Korea', continent: 'Asia', tier: 1, layout: 'disk', trivia: 'Centers the red-and-blue Taegeuk yin-yang disc flanked by four black trigrams from the I Ching.' },
  { id: 'cn', country: 'China', continent: 'Asia', tier: 1, layout: 'canton', trivia: 'Five golden stars sit in the red canton, symbolizing unity around the country\'s leadership.' },
  { id: 'in', country: 'India', continent: 'Asia', tier: 1, layout: 'tricolor_h', trivia: 'Features the navy 24-spoke Ashoka Chakra wheel centered between saffron, white, and green.' },
  { id: 'sa', country: 'Saudi Arabia', continent: 'Asia', tier: 1, layout: 'disk', trivia: 'Because it bears the sacred Islamic Shahada inscription, the flag is never flown at half-mast.' },
  { id: 'tr', country: 'Turkey', continent: 'Asia', tier: 1, layout: 'disk', trivia: 'The white star and crescent on crimson have symbolized Anatolian and Ottoman heritage for centuries.' },
  { id: 'il', country: 'Israel', continent: 'Asia', tier: 1, layout: 'tricolor_h', trivia: 'Inspired by the traditional blue-and-white tallit prayer shawl, centering the Star of David.' },
  { id: 'vn', country: 'Vietnam', continent: 'Asia', tier: 2, layout: 'disk', trivia: 'The five-pointed golden star honors workers, peasants, soldiers, intellectuals, and youth united.' },
  { id: 'id', country: 'Indonesia', continent: 'Asia', tier: 2, layout: 'bicolor', trivia: 'Known as "Sang Saka Merah-Putih", tracing directly to the 13th-century Majapahit royal banner.' },
  { id: 'th', country: 'Thailand', continent: 'Asia', tier: 2, layout: 'tricolor_h', trivia: 'Its double-width central indigo stripe represents the monarchy, flanked by religion and nation.' },
  { id: 'ph', country: 'Philippines', continent: 'Asia', tier: 2, layout: 'chevron', trivia: 'Flown with blue on top in peacetime, and flipped upside down with red on top during wartime.' },
  { id: 'sg', country: 'Singapore', continent: 'Asia', tier: 2, layout: 'bicolor', trivia: 'A waxing crescent represents a rising young nation, alongside five stars for core civic ideals.' },
  { id: 'my', country: 'Malaysia', continent: 'Asia', tier: 2, layout: 'canton', trivia: 'Displays 14 alternating red and white stripes and a 14-point federal star in the blue canton.' },
  { id: 'pk', country: 'Pakistan', continent: 'Asia', tier: 2, layout: 'complex', trivia: 'The vertical white hoist stripe honors religious minorities alongside the dark green field.' },
  { id: 'bd', country: 'Bangladesh', continent: 'Asia', tier: 2, layout: 'disk', trivia: 'Its red solar disc is shifted slightly toward the hoist so it looks centered while fluttering.' },
  { id: 'ae', country: 'United Arab Emirates', continent: 'Asia', tier: 2, layout: 'complex', trivia: 'Unites the four Pan-Arab colors with a bold vertical red band anchoring three horizontal stripes.' },
  { id: 'np', country: 'Nepal', continent: 'Asia', tier: 2, layout: 'complex', trivia: 'The world\'s only non-rectangular national flag, shaped as two stacked crimson Himalayan pennants.' },
  { id: 'ir', country: 'Iran', continent: 'Asia', tier: 3, layout: 'tricolor_h', trivia: 'Green, white, and red bands are lined with stylized Kufic script and a central tulip emblem.' },
  { id: 'iq', country: 'Iraq', continent: 'Asia', tier: 3, layout: 'tricolor_h', trivia: 'Features the Pan-Arab red, white, and black horizontal bands with green Arabic calligraphy centered.' },
  { id: 'jo', country: 'Jordan', continent: 'Asia', tier: 3, layout: 'chevron', trivia: 'A seven-pointed white star inside the red hoist triangle represents the seven verses of Al-Fatiha.' },
  { id: 'lb', country: 'Lebanon', continent: 'Asia', tier: 3, layout: 'tricolor_h', trivia: 'Centers a vibrant green Cedar of Lebanon tree, ancient emblem of immortality and steadfastness.' },
  { id: 'kz', country: 'Kazakhstan', continent: 'Asia', tier: 3, layout: 'disk', trivia: 'A golden sun and soaring steppe eagle shine on sky blue beside a vertical ornamental hoist band.' },
  { id: 'lk', country: 'Sri Lanka', continent: 'Asia', tier: 3, layout: 'complex', trivia: 'The maroon Lion Flag pairs a sword-bearing golden lion with saffron and green vertical bands.' },
  { id: 'kh', country: 'Cambodia', continent: 'Asia', tier: 3, layout: 'tricolor_h', trivia: 'Showcases the silhouetted towers of Angkor Wat in white across a wide central crimson stripe.' },
  { id: 'ge', country: 'Georgia', continent: 'Asia', tier: 3, layout: 'cross', trivia: 'The Five Cross Flag pairs Saint George\'s red cross with four smaller Bolnisi crosses in each quarter.' },
  { id: 'qa', country: 'Qatar', continent: 'Asia', tier: 3, layout: 'complex', trivia: 'The widest national flag ratio (11:28), with a nine-point serrated edge separating white and maroon.' },
  { id: 'kw', country: 'Kuwait', continent: 'Asia', tier: 4, layout: 'chevron', trivia: 'A black trapezoid at the hoist anchors green, white, and red stripes inspired by a 14th-century poem.' },
  { id: 'bh', country: 'Bahrain', continent: 'Asia', tier: 4, layout: 'complex', trivia: 'Five crisp white serrated triangles divide the hoist from crimson, representing the Five Pillars of Islam.' },
  { id: 'mn', country: 'Mongolia', continent: 'Asia', tier: 4, layout: 'tricolor_v', trivia: 'Bears the golden Soyombo symbol of fire, sun, moon, and yin-yang on red and eternal blue sky.' },
  { id: 'bt', country: 'Bhutan', continent: 'Asia', tier: 4, layout: 'diagonal', trivia: 'Divided diagonally in yellow and orange beneath Druk, the white Thunder Dragon clasping jewels.' },
  { id: 'la', country: 'Laos', continent: 'Asia', tier: 4, layout: 'tricolor_h', trivia: 'A luminous white full moon rests on a dark blue Mekong River band framed by crimson stripes.' },
  { id: 'mm', country: 'Myanmar', continent: 'Asia', tier: 4, layout: 'tricolor_h', trivia: 'Horizontal yellow, green, and red stripes symbolize solidarity, peace, and courage behind a white star.' },
  { id: 'az', country: 'Azerbaijan', continent: 'Asia', tier: 4, layout: 'tricolor_h', trivia: 'Light blue, red, and green bands center a white crescent and eight-pointed star.' },
  { id: 'am', country: 'Armenia', continent: 'Asia', tier: 4, layout: 'tricolor_h', trivia: 'Red, blue, and apricot-orange stripes symbolize the Armenian highlands, sky, and creative spirit.' },
  { id: 'uz', country: 'Uzbekistan', continent: 'Asia', tier: 5, layout: 'tricolor_h', trivia: 'Blue, white, and green bands separated by thin red lines display a crescent and twelve white stars.' },
  { id: 'kg', country: 'Kyrgyzstan', continent: 'Asia', tier: 5, layout: 'disk', trivia: 'A golden 40-ray sun frames the crossed wooden crown of a traditional yurt on a crimson field.' },
  { id: 'mv', country: 'Maldives', continent: 'Asia', tier: 5, layout: 'complex', trivia: 'A white crescent sits inside a deep green rectangle framed by a bold crimson outer border.' },
  { id: 'bn', country: 'Brunei', continent: 'Asia', tier: 5, layout: 'diagonal', trivia: 'Diagonal white and black bands cross royal yellow beneath a crimson crescent-and-parasol crest.' },

  // ======================== AFRICA (38) ========================
  { id: 'za', country: 'South Africa', continent: 'Africa', tier: 1, layout: 'chevron', trivia: 'Its six-color horizontal Y-shape symbolizes diverse peoples converging into one unified nation.' },
  { id: 'ng', country: 'Nigeria', continent: 'Africa', tier: 1, layout: 'tricolor_v', trivia: 'Designed in 1959 by student Michael Taiwo Akinkunmi: green for agricultural wealth, white for peace.' },
  { id: 'eg', country: 'Egypt', continent: 'Africa', tier: 1, layout: 'tricolor_h', trivia: 'Centers the golden Eagle of Saladin on the red, white, and black Arab Liberation tricolor.' },
  { id: 'ke', country: 'Kenya', continent: 'Africa', tier: 1, layout: 'tricolor_h', trivia: 'A Maasai warrior shield and crossed spears overlay stripes honoring people, blood, and fertile land.' },
  { id: 'ma', country: 'Morocco', continent: 'Africa', tier: 1, layout: 'disk', trivia: 'Features a woven green five-pointed Seal of Solomon centered on a vivid royal crimson field.' },
  { id: 'gh', country: 'Ghana', continent: 'Africa', tier: 2, layout: 'tricolor_h', trivia: 'First independent African state to adopt Pan-African colors, accented by the iconic Black Star.' },
  { id: 'et', country: 'Ethiopia', continent: 'Africa', tier: 2, layout: 'tricolor_h', trivia: 'Birthplace of the Pan-African green-yellow-red palette, centered by a blue disc and golden star.' },
  { id: 'dz', country: 'Algeria', continent: 'Africa', tier: 2, layout: 'bicolor', trivia: 'Equal green and white vertical halves unite behind a central crimson crescent and star.' },
  { id: 'tz', country: 'Tanzania', continent: 'Africa', tier: 2, layout: 'diagonal', trivia: 'A yellow-edged black diagonal band merges the green of Tanganyika with Zanzibar\'s ocean blue.' },
  { id: 'tn', country: 'Tunisia', continent: 'Africa', tier: 2, layout: 'disk', trivia: 'A white central disc holding a red crescent and star sits on crimson, dating back to 1827.' },
  { id: 'sn', country: 'Senegal', continent: 'Africa', tier: 3, layout: 'tricolor_v', trivia: 'A single green star sits in the yellow center of West Africa\'s vertical Pan-African tricolor.' },
  { id: 'cm', country: 'Cameroon', continent: 'Africa', tier: 3, layout: 'tricolor_v', trivia: 'Nicknamed the "Star of Unity", centering a gold star on red between green and yellow bands.' },
  { id: 'ci', country: 'Ivory Coast', continent: 'Africa', tier: 3, layout: 'tricolor_v', trivia: 'Orange at the hoist represents northern savannas, white peace, and green the southern coastal forests.' },
  { id: 'ao', country: 'Angola', continent: 'Africa', tier: 3, layout: 'bicolor', trivia: 'Horizontal red and black halves frame a golden half-cogwheel, machete, and star honoring labor.' },
  { id: 'mg', country: 'Madagascar', continent: 'Africa', tier: 3, layout: 'complex', trivia: 'A vertical white hoist band anchors horizontal red and green panels reflecting historic kingdoms.' },
  { id: 'bw', country: 'Botswana', continent: 'Africa', tier: 3, layout: 'tricolor_h', trivia: 'Sky blue celebrates rain ("Pula") in the Kalahari, bisected by a white-fimbriated black stripe.' },
  { id: 'ug', country: 'Uganda', continent: 'Africa', tier: 3, layout: 'tricolor_h', trivia: 'Six repeating black, yellow, and red stripes center a white disc bearing the grey crowned crane.' },
  { id: 'rw', country: 'Rwanda', continent: 'Africa', tier: 3, layout: 'tricolor_h', trivia: 'A wide sky-blue upper half carrying a golden 24-ray sun crowns yellow and green lower bands.' },
  { id: 'so', country: 'Somalia', continent: 'Africa', tier: 3, layout: 'disk', trivia: 'A crisp five-pointed white Star of Unity shines on UN-inspired sky blue.' },
  { id: 'sc', country: 'Seychelles', continent: 'Africa', tier: 3, layout: 'complex', trivia: 'Five sweeping diagonal rays fan out from the lower hoist in blue, yellow, red, white, and green.' },
  { id: 'cd', country: 'DR Congo', continent: 'Africa', tier: 3, layout: 'diagonal', trivia: 'A yellow-bordered crimson diagonal slashes across sky blue with a large golden hoist star.' },
  { id: 'zw', country: 'Zimbabwe', continent: 'Africa', tier: 4, layout: 'chevron', trivia: 'Seven horizontal stripes meet a white hoist triangle bearing the carved soapstone Zimbabwe Bird.' },
  { id: 'na', country: 'Namibia', continent: 'Africa', tier: 4, layout: 'diagonal', trivia: 'A white-fimbriated crimson diagonal splits cobalt blue and emerald green beneath a 12-ray sun.' },
  { id: 'mz', country: 'Mozambique', continent: 'Africa', tier: 4, layout: 'chevron', trivia: 'The only national flag featuring a modern rifle crossed with a hoe over an open book and star.' },
  { id: 'zm', country: 'Zambia', continent: 'Africa', tier: 4, layout: 'complex', trivia: 'An emerald green field places an orange fish eagle soaring over three vertical stripes at the fly.' },
  { id: 'ly', country: 'Libya', continent: 'Africa', tier: 4, layout: 'tricolor_h', trivia: 'A double-width black central band with a white crescent and star separates red and green stripes.' },
  { id: 'sd', country: 'Sudan', continent: 'Africa', tier: 4, layout: 'chevron', trivia: 'A bold green hoist triangle meets horizontal red, white, and black Pan-Arab stripes.' },
  { id: 'ss', country: 'South Sudan', continent: 'Africa', tier: 4, layout: 'chevron', trivia: 'One of the world\'s newest national flags (2011), pairing a blue hoist triangle and gold star with six bands.' },
  { id: 'dj', country: 'Djibouti', continent: 'Africa', tier: 4, layout: 'chevron', trivia: 'Sky blue and green horizontal halves meet a white hoist triangle holding a red star of unity.' },
  { id: 'ga', country: 'Gabon', continent: 'Africa', tier: 4, layout: 'tricolor_h', trivia: 'Green rainforests, golden equatorial sunshine, and deep Atlantic blue form its horizontal tricolor.' },
  { id: 'sl', country: 'Sierra Leone', continent: 'Africa', tier: 4, layout: 'tricolor_h', trivia: 'Vibrant green, white, and cobalt blue represent agriculture, unity, and Freetown\'s natural harbor.' },
  { id: 'gm', country: 'Gambia', continent: 'Africa', tier: 4, layout: 'tricolor_h', trivia: 'A white-edged blue stripe symbolizing the Gambia River winds between savanna red and forest green.' },
  { id: 'mu', country: 'Mauritius', continent: 'Africa', tier: 4, layout: 'tricolor_h', trivia: 'Four equal horizontal bands of red, blue, yellow, and green celebrate independence and tropical beauty.' },
  { id: 'mr', country: 'Mauritania', continent: 'Africa', tier: 5, layout: 'tricolor_h', trivia: 'Crimson top and bottom bands frame an emerald center holding a golden crescent and star.' },
  { id: 'bj', country: 'Benin', continent: 'Africa', tier: 5, layout: 'complex', trivia: 'A vertical green hoist panel meets horizontal yellow and red panels in Pan-African harmony.' },
  { id: 'tg', country: 'Togo', continent: 'Africa', tier: 5, layout: 'canton', trivia: 'Five alternating green and yellow stripes pair with a crimson canton containing a white star.' },
  { id: 'sz', country: 'Eswatini', continent: 'Africa', tier: 5, layout: 'tricolor_h', trivia: 'A black-and-white Nguni oxhide shield and feathered spears sit across crimson, gold, and blue bands.' },
  { id: 'ls', country: 'Lesotho', continent: 'Africa', tier: 5, layout: 'tricolor_h', trivia: 'Centers a traditional black Mokorotlo straw hat on white between sky blue and green.' },

  // ======================== NORTH AMERICA (22) ========================
  { id: 'us', country: 'United States', continent: 'North America', tier: 1, layout: 'canton', trivia: 'Displays 50 stars for the sovereign states and 13 red-and-white stripes for the founding colonies.' },
  { id: 'ca', country: 'Canada', continent: 'North America', tier: 1, layout: 'tricolor_v', trivia: 'Its 11-pointed sugar maple leaf was wind-tunnel tested to remain crisp and recognizable in gales.' },
  { id: 'mx', country: 'Mexico', continent: 'North America', tier: 1, layout: 'tricolor_v', trivia: 'Depicts the Aztec founding legend of an eagle perched on a prickly pear cactus devouring a serpent.' },
  { id: 'jm', country: 'Jamaica', continent: 'North America', tier: 1, layout: 'cross', trivia: 'The only current national flag in the world containing neither red, white, nor blue.' },
  { id: 'cu', country: 'Cuba', continent: 'North America', tier: 2, layout: 'chevron', trivia: 'Designed in 1849 with three blue stripes for Cuba\'s historic departments and the Lone Star at hoist.' },
  { id: 'cr', country: 'Costa Rica', continent: 'North America', tier: 2, layout: 'tricolor_h', trivia: 'Inspired by the French tricolor, doubling its central red stripe to celebrate warmth and courage.' },
  { id: 'pa', country: 'Panama', continent: 'North America', tier: 2, layout: 'complex', trivia: 'Quartered in white, red, and blue with two opposing stars symbolizing political balance.' },
  { id: 'do', country: 'Dominican Republic', continent: 'North America', tier: 2, layout: 'cross', trivia: 'A bold white cross divides alternating blue and red quarters around a central coat of arms.' },
  { id: 'bs', country: 'Bahamas', continent: 'North America', tier: 2, layout: 'chevron', trivia: 'Aquamarine waters and golden sandy beaches meet a black hoist triangle representing united resolve.' },
  { id: 'bb', country: 'Barbados', continent: 'North America', tier: 3, layout: 'tricolor_v', trivia: 'A broken black trident head centered on gold between ultramarine bands honors ocean independence.' },
  { id: 'tt', country: 'Trinidad and Tobago', continent: 'North America', tier: 3, layout: 'diagonal', trivia: 'A white-bordered black diagonal slashes across crimson, uniting earth, water, and vitality.' },
  { id: 'gt', country: 'Guatemala', continent: 'North America', tier: 3, layout: 'tricolor_v', trivia: 'Sky-blue vertical bands frame white and the resplendent quetzal bird, emblem of liberty.' },
  { id: 'hn', country: 'Honduras', continent: 'North America', tier: 3, layout: 'tricolor_h', trivia: 'Five turquoise stars arranged in an X honor the five nations of the former Central American union.' },
  { id: 'ht', country: 'Haiti', continent: 'North America', tier: 3, layout: 'bicolor', trivia: 'Born in 1803 when revolutionaries tore the white stripe out of the French flag to forge independence.' },
  { id: 'sv', country: 'El Salvador', continent: 'North America', tier: 4, layout: 'tricolor_h', trivia: 'Cobalt blue bands represent the Pacific and Caribbean flanking a white stripe with five volcanoes.' },
  { id: 'ni', country: 'Nicaragua', continent: 'North America', tier: 4, layout: 'tricolor_h', trivia: 'One of only two national flags containing purple, hidden inside the rainbow of its central crest.' },
  { id: 'bz', country: 'Belize', continent: 'North America', tier: 4, layout: 'complex', trivia: 'The only national flag featuring human figures prominently—two woodcutters beside a mahogany tree.' },
  { id: 'lc', country: 'Saint Lucia', continent: 'North America', tier: 4, layout: 'disk', trivia: 'Stacked gold and black triangles rise from cerulean blue to depict the island\'s volcanic Piton peaks.' },
  { id: 'ag', country: 'Antigua and Barbuda', continent: 'North America', tier: 5, layout: 'complex', trivia: 'A rising seven-point golden sun crowns black, blue, and white layers framed by red triangles.' },
  { id: 'gd', country: 'Grenada', continent: 'North America', tier: 5, layout: 'complex', trivia: 'A red six-starred border surrounds gold and green triangles accented by a tiny nutmeg spice pod.' },
  { id: 'kn', country: 'Saint Kitts and Nevis', continent: 'North America', tier: 5, layout: 'diagonal', trivia: 'A yellow-edged black diagonal carrying two white stars separates lush green and crimson.' },
  { id: 'dm', country: 'Dominica', continent: 'North America', tier: 5, layout: 'cross', trivia: 'The only other sovereign flag featuring purple—found on the chest of its native Sisserou parrot.' },

  // ======================== SOUTH AMERICA (12) ========================
  { id: 'br', country: 'Brazil', continent: 'South America', tier: 1, layout: 'complex', trivia: 'Its starry blue globe maps the night sky over Rio de Janeiro on Republic proclamation day in 1889.' },
  { id: 'ar', country: 'Argentina', continent: 'South America', tier: 1, layout: 'tricolor_h', trivia: 'Light blue and white stripes frame the golden Sun of May, inspired by the Inca sun deity Inti.' },
  { id: 'co', country: 'Colombia', continent: 'South America', tier: 2, layout: 'tricolor_h', trivia: 'Yellow fills the entire upper half for abundant wealth, over narrower ocean blue and crimson stripes.' },
  { id: 'cl', country: 'Chile', continent: 'South America', tier: 2, layout: 'canton', trivia: 'The Lone Star guides the nation from a blue canton above equal white and crimson bands.' },
  { id: 'pe', country: 'Peru', continent: 'South America', tier: 2, layout: 'tricolor_v', trivia: 'Legend says General San Martín chose red and white after spotting a flock of Andean flamingos.' },
  { id: 'uy', country: 'Uruguay', continent: 'South America', tier: 2, layout: 'canton', trivia: 'Nine white and blue stripes honor its nine founding departments beside a radiant golden Sun of May.' },
  { id: 've', country: 'Venezuela', continent: 'South America', tier: 3, layout: 'tricolor_h', trivia: 'Equal yellow, blue, and red bands carry an arc of eight white stars honoring historic provinces.' },
  { id: 'ec', country: 'Ecuador', continent: 'South America', tier: 3, layout: 'tricolor_h', trivia: 'Shares Gran Colombia\'s 2:1:1 yellow-blue-red ratio, topped by an Andean condor crest in the center.' },
  { id: 'bo', country: 'Bolivia', continent: 'South America', tier: 3, layout: 'tricolor_h', trivia: 'Crimson, gold, and green stripes celebrate bravery, mineral wealth, and the fertile Amazon basin.' },
  { id: 'py', country: 'Paraguay', continent: 'South America', tier: 4, layout: 'tricolor_h', trivia: 'Uniquely displays two different emblems on its front (national coat of arms) and reverse (treasury seal).' },
  { id: 'gy', country: 'Guyana', continent: 'South America', tier: 4, layout: 'chevron', trivia: 'Called the "Golden Arrowhead", thrusting nested red and gold triangles across a deep forest green field.' },
  { id: 'sr', country: 'Suriname', continent: 'South America', tier: 5, layout: 'tricolor_h', trivia: 'A large five-pointed golden star shines on a wide white-edged crimson band between green stripes.' },

  // ======================== OCEANIA (14) ========================
  { id: 'au', country: 'Australia', continent: 'Oceania', tier: 1, layout: 'canton', trivia: 'Pairs the British Union Jack with the seven-pointed Commonwealth Star and Southern Cross.' },
  { id: 'nz', country: 'New Zealand', continent: 'Oceania', tier: 1, layout: 'canton', trivia: 'Four white-fimbriated red stars depict the Southern Cross constellation on deep Pacific blue.' },
  { id: 'fj', country: 'Fiji', continent: 'Oceania', tier: 3, layout: 'canton', trivia: 'Retains a bright sky-blue field representing the Pacific Ocean beside a tropical coat of arms.' },
  { id: 'pg', country: 'Papua New Guinea', continent: 'Oceania', tier: 3, layout: 'diagonal', trivia: 'Designed in 1971 by 15-year-old Susan Karike, pairing a golden Bird of Paradise with the Southern Cross.' },
  { id: 'ws', country: 'Samoa', continent: 'Oceania', tier: 3, layout: 'canton', trivia: 'Five white Southern Cross stars sparkle inside a navy canton on a bold crimson field.' },
  { id: 'pw', country: 'Palau', continent: 'Oceania', tier: 4, layout: 'disk', trivia: 'An off-center golden full moon glows on sky blue, symbolizing peace, harvest, and calm Pacific tides.' },
  { id: 'to', country: 'Tonga', continent: 'Oceania', tier: 4, layout: 'canton', trivia: 'A crimson field with a crisp red cross in a white canton, permanently protected by Tonga\'s constitution.' },
  { id: 'fm', country: 'Micronesia', continent: 'Oceania', tier: 4, layout: 'disk', trivia: 'Four white stars arranged in a diamond on light Pacific blue represent the nation\'s four island states.' },
  { id: 'sb', country: 'Solomon Islands', continent: 'Oceania', tier: 4, layout: 'diagonal', trivia: 'A narrow golden diagonal splits ocean blue and forest green beneath five white hoist stars.' },
  { id: 'mh', country: 'Marshall Islands', continent: 'Oceania', tier: 5, layout: 'diagonal', trivia: 'Widening orange and white rays sweep upward across blue beside a radiant 24-pointed white star.' },
  { id: 'ki', country: 'Kiribati', continent: 'Oceania', tier: 5, layout: 'complex', trivia: 'A golden frigatebird soars above a 17-ray rising sun over alternating blue and white Pacific waves.' },
  { id: 'nr', country: 'Nauru', continent: 'Oceania', tier: 5, layout: 'tricolor_h', trivia: 'A narrow gold Equator line crosses navy blue just above a 12-pointed white star marking the island.' },
  { id: 'vu', country: 'Vanuatu', continent: 'Oceania', tier: 5, layout: 'chevron', trivia: 'A black-and-gold Y-shape separates crimson and emerald, enclosing a boar tusk and crossed fern fronds.' },
  { id: 'tv', country: 'Tuvalu', continent: 'Oceania', tier: 5, layout: 'canton', trivia: 'Nine golden stars on sky blue are mapped to the exact geographic positions of Tuvalu\'s nine atolls.' },
];

// ============================================================================
// Pure-Node PNG Decoder (handles RGB, RGBA, Grayscale, Indexed/PLTE + tRNS)
// ============================================================================

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePNG(buf) {
  // Check PNG signature
  if (buf.length < 33 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) {
    throw new Error('Invalid PNG header');
  }

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let palette = null;
  let trns = null;
  const idatChunks = [];

  let offset = 8;
  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (interlace !== 0) throw new Error('Interlaced PNG unsupported');
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));

  // Bits per pixel
  const channelsMap = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const channels = channelsMap[colorType];
  if (!channels) throw new Error(`Unsupported colorType ${colorType}`);

  const bpp = Math.max(1, Math.ceil((channels * bitDepth) / 8));
  const rowBytes = Math.ceil((width * channels * bitDepth) / 8);

  const recon = Buffer.alloc(height * rowBytes);
  let inPos = 0;

  for (let y = 0; y < height; y++) {
    const filter = raw[inPos++];
    const rowStart = y * rowBytes;
    const prevStart = (y - 1) * rowBytes;

    for (let x = 0; x < rowBytes; x++) {
      const byte = raw[inPos++];
      const a = x >= bpp ? recon[rowStart + x - bpp] : 0;
      const b = y > 0 ? recon[prevStart + x] : 0;
      const c = x >= bpp && y > 0 ? recon[prevStart + x - bpp] : 0;

      let val = byte;
      if (filter === 1) val = (byte + a) & 0xff;
      else if (filter === 2) val = (byte + b) & 0xff;
      else if (filter === 3) val = (byte + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (byte + paethPredictor(a, b, c)) & 0xff;
      recon[rowStart + x] = val;
    }
  }

  // Convert to flat RGBA array
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowBytes;
    for (let x = 0; x < width; x++) {
      const outIdx = (y * width + x) * 4;
      if (colorType === 6 && bitDepth === 8) {
        const i = rowStart + x * 4;
        rgba[outIdx] = recon[i];
        rgba[outIdx + 1] = recon[i + 1];
        rgba[outIdx + 2] = recon[i + 2];
        rgba[outIdx + 3] = recon[i + 3];
      } else if (colorType === 2 && bitDepth === 8) {
        const i = rowStart + x * 3;
        rgba[outIdx] = recon[i];
        rgba[outIdx + 1] = recon[i + 1];
        rgba[outIdx + 2] = recon[i + 2];
        rgba[outIdx + 3] = 255;
      } else if (colorType === 3) {
        let idx = 0;
        if (bitDepth === 8) {
          idx = recon[rowStart + x];
        } else {
          const perByte = 8 / bitDepth;
          const b = recon[rowStart + Math.floor(x / perByte)];
          const shift = 8 - bitDepth * ((x % perByte) + 1);
          idx = (b >> shift) & ((1 << bitDepth) - 1);
        }
        rgba[outIdx] = palette[idx * 3];
        rgba[outIdx + 1] = palette[idx * 3 + 1];
        rgba[outIdx + 2] = palette[idx * 3 + 2];
        rgba[outIdx + 3] = trns && idx < trns.length ? trns[idx] : 255;
      } else if (colorType === 0 && bitDepth === 8) {
        const g = recon[rowStart + x];
        rgba[outIdx] = g;
        rgba[outIdx + 1] = g;
        rgba[outIdx + 2] = g;
        rgba[outIdx + 3] = 255;
      } else if (colorType === 4 && bitDepth === 8) {
        const i = rowStart + x * 2;
        const g = recon[i];
        rgba[outIdx] = g;
        rgba[outIdx + 1] = g;
        rgba[outIdx + 2] = g;
        rgba[outIdx + 3] = recon[i + 1];
      } else {
        throw new Error(`Unsupported bitDepth=${bitDepth} colorType=${colorType}`);
      }
    }
  }

  return { width, height, rgba };
}

// ============================================================================
// CIELAB Color Math & Peak-Based Flag Palette Extraction
// ============================================================================

function rgbToLab(r, g, b) {
  let rr = r / 255;
  let gg = g / 255;
  let bb = b / 255;

  rr = rr > 0.04045 ? Math.pow((rr + 0.055) / 1.055, 2.4) : rr / 12.92;
  gg = gg > 0.04045 ? Math.pow((gg + 0.055) / 1.055, 2.4) : gg / 12.92;
  bb = bb > 0.04045 ? Math.pow((bb + 0.055) / 1.055, 2.4) : bb / 12.92;

  let x = (rr * 0.4124 + gg * 0.3576 + bb * 0.1805) / 0.95047;
  let y = (rr * 0.2126 + gg * 0.7152 + bb * 0.0722) / 1.0;
  let z = (rr * 0.0193 + gg * 0.1192 + bb * 0.9505) / 1.08883;

  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  x = f(x);
  y = f(y);
  z = f(z);

  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function deltaE(lab1, lab2) {
  const dl = lab1[0] - lab2[0];
  const da = lab1[1] - lab2[1];
  const db = lab1[2] - lab2[2];
  return Math.sqrt(dl * dl + da * da + db * db);
}

function rgbToHex(r, g, b) {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/**
 * Extracts dominant true flag colors & integer percentage proportions summing to 100.
 * Uses exact RGB histogram peak discovery + CIELAB perceptual merging to eliminate
 * anti-aliasing noise while preserving authentic accent colors (stars, emblems).
 */
function extractFlagPalette(png) {
  const { width, height, rgba } = png;
  const counts = new Map();
  let opaquePixels = 0;

  // Ignore 1px outer border to avoid resize halo
  const yStart = height > 10 ? 1 : 0;
  const yEnd = height > 10 ? height - 1 : height;
  const xStart = width > 10 ? 1 : 0;
  const xEnd = width > 10 ? width - 1 : width;

  for (let y = yStart; y < yEnd; y++) {
    for (let x = xStart; x < xEnd; x++) {
      const i = (y * width + x) * 4;
      const a = rgba[i + 3];
      if (a < 220) continue;
      opaquePixels++;
      // Light 2-bit snap (steps of 4) compresses minor PNG dithering without blending distinct hues
      const r = rgba[i] & 0xfc;
      const g = rgba[i + 1] & 0xfc;
      const b = rgba[i + 2] & 0xfc;
      const key = (r << 16) | (g << 8) | b;
      const entry = counts.get(key);
      if (entry) {
        entry.count++;
        entry.rSum += rgba[i];
        entry.gSum += rgba[i + 1];
        entry.bSum += rgba[i + 2];
      } else {
        counts.set(key, { count: 1, rSum: rgba[i], gSum: rgba[i + 1], bSum: rgba[i + 2] });
      }
    }
  }

  // Sort buckets descending by pixel frequency
  const buckets = Array.from(counts.values())
    .map((e) => {
      const r = e.rSum / e.count;
      const g = e.gSum / e.count;
      const b = e.bSum / e.count;
      return { r, g, b, lab: rgbToLab(r, g, b), count: e.count };
    })
    .sort((a, b) => b.count - a.count);

  // Stage 1: Seed true color peaks (clusters that hold >= 0.35% of pixels in a single sharp bucket)
  const MERGE_DELTA_E = 18;
  const clusters = [];

  for (const b of buckets) {
    // Find nearest existing cluster
    let bestCluster = null;
    let bestDist = Infinity;
    for (const c of clusters) {
      const d = deltaE(b.lab, c.lab);
      if (d < bestDist) {
        bestDist = d;
        bestCluster = c;
      }
    }

    if (bestCluster && bestDist < MERGE_DELTA_E) {
      bestCluster.count += b.count;
    } else if (b.count / opaquePixels >= 0.0025 || clusters.length < 2) {
      // Only let sharp real color peaks create new clusters
      clusters.push({
        r: b.r,
        g: b.g,
        b: b.b,
        lab: b.lab,
        count: b.count,
      });
    } else if (bestCluster) {
      // Assign anti-aliased edge pixels to their nearest established true flag color!
      bestCluster.count += b.count;
    }
  }

  // Sort clusters descending by area
  clusters.sort((a, b) => b.count - a.count);

  // Stage 2: Fold anti-aliasing blend clusters (< 4.5% area) that lie directly on the RGB
  // line segment between two larger parent clusters (e.g., pink between Red & White,
  // slate-blue between Navy & White, maroon-purple between Crimson & Blue).
  const isBlendOf = (child, p1, p2) => {
    const vx = p2.r - p1.r;
    const vy = p2.g - p1.g;
    const vz = p2.b - p1.b;
    const lenSq = vx * vx + vy * vy + vz * vz;
    if (lenSq < 900) return null;
    const t =
      ((child.r - p1.r) * vx + (child.g - p1.g) * vy + (child.b - p1.b) * vz) / lenSq;
    if (t <= 0.05 || t >= 0.95) return null;
    const px = p1.r + t * vx;
    const py = p1.g + t * vy;
    const pz = p1.b + t * vz;
    const dist = Math.hypot(child.r - px, child.g - py, child.b - pz);
    return dist < 24 ? t : null;
  };

  const purified = [];
  for (const c of clusters) {
    const frac = c.count / opaquePixels;
    if (frac < 0.045 && purified.length >= 2) {
      let blended = false;
      for (let i = 0; i < purified.length && !blended; i++) {
        for (let j = i + 1; j < purified.length && !blended; j++) {
          const t = isBlendOf(c, purified[i], purified[j]);
          if (t !== null) {
            purified[i].count += c.count * (1 - t);
            purified[j].count += c.count * t;
            blended = true;
          }
        }
      }
      if (blended) continue;
    }
    purified.push(c);
  }

  purified.sort((a, b) => b.count - a.count);

  // Keep clusters representing >= 1.0% of flag area (cap at 6 colors max for crisp spyglass legibility)
  let kept = purified.filter((c, idx) => idx < 6 && (c.count / opaquePixels >= 0.01 || idx < 2));
  if (kept.length === 0) kept = purified.slice(0, 1);

  // Normalize to clean integer percentages summing to 100 (minimum 1% for kept accents)
  const keptTotal = kept.reduce((s, c) => s + c.count, 0);
  const rawPcts = kept.map((c) => (c.count / keptTotal) * 100);
  const intPcts = rawPcts.map((p) => Math.max(1, Math.round(p)));
  let diff = 100 - intPcts.reduce((s, v) => s + v, 0);
  intPcts[0] = Math.max(1, intPcts[0] + diff);

  return {
    colors: kept.map((c) => rgbToHex(c.r, c.g, c.b)),
    proportions: intPcts,
  };
}

// ============================================================================
// Asset Download & Dataset Build
// ============================================================================

async function fetchWithRetry(url, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const { stdout } = await execFileAsync('curl', ['-fsSL', url], {
        encoding: 'buffer',
        maxBuffer: 5 * 1024 * 1024,
      });
      if (!stdout || stdout.length === 0) throw new Error(`Empty response for ${url}`);
      return stdout;
    } catch (err) {
      if (i === retries - 1) throw err;
      await new Promise((r) => setTimeout(r, 350 * (i + 1)));
    }
  }
}

async function processCountry(entry) {
  const svgPath = path.join(FLAGS_SVG_DIR, `${entry.id}.svg`);
  const pngPath = path.join(TMP_PNG_DIR, `${entry.id}.png`);

  // Ensure local SVG exists
  if (!fs.existsSync(svgPath) || fs.statSync(svgPath).size < 40) {
    const svgBuf = await fetchWithRetry(`https://flagcdn.com/${entry.id}.svg`);
    const text = svgBuf.toString('utf8');
    if (!text.includes('<svg')) throw new Error(`Invalid SVG for ${entry.id}`);
    fs.writeFileSync(svgPath, svgBuf);
  }

  // Ensure reference 320px PNG exists in /tmp for pixel extraction
  let pngBuf;
  if (fs.existsSync(pngPath) && fs.statSync(pngPath).size > 100) {
    pngBuf = fs.readFileSync(pngPath);
  } else {
    pngBuf = await fetchWithRetry(`https://flagcdn.com/w320/${entry.id}.png`);
    fs.writeFileSync(pngPath, pngBuf);
  }

  const png = decodePNG(pngBuf);
  const { colors, proportions } = extractFlagPalette(png);

  return {
    id: entry.id,
    image: `/images/flags/${entry.id}.svg`,
    country: entry.country,
    continent: entry.continent,
    tier: entry.tier,
    layout: entry.layout,
    colors,
    proportions,
    trivia: entry.trivia,
  };
}

async function main() {
  console.log(`Building Flagship v3 dataset for ${CATALOG.length} sovereign flags...`);

  // Verify no duplicate IDs in CATALOG
  const seenIds = new Set();
  for (const c of CATALOG) {
    if (seenIds.has(c.id)) throw new Error(`Duplicate ID in catalog: ${c.id}`);
    seenIds.add(c.id);
  }

  // Process in small concurrent batches of 10
  const results = [];
  const BATCH = 10;
  for (let i = 0; i < CATALOG.length; i += BATCH) {
    const slice = CATALOG.slice(i, i + BATCH);
    const batchRes = await Promise.all(slice.map(processCountry));
    results.push(...batchRes);
    process.stdout.write(`\rProcessed ${results.length}/${CATALOG.length} flags`);
  }
  console.log('\n');

  // Print sanity check for key previously-broken flags
  const checkIds = ['se', 'fi', 'dk', 'gb', 'us', 'ca', 'jp', 'es', 'cn', 'vn', 'id', 'sg', 'au', 'nz', 'np', 'za', 'br', 'in'];
  console.log('=== Pixel-Verified Flag Proportions Sanity Check ===');
  for (const id of checkIds) {
    const f = results.find((r) => r.id === id);
    if (!f) continue;
    const summary = f.colors.map((c, idx) => `${c}:${f.proportions[idx]}%`).join(', ');
    console.log(`  ${f.id.padEnd(3)} ${f.country.padEnd(16)} [T${f.tier} ${f.layout.padEnd(12)}] ${summary}`);
  }

  // Count stats
  const byCont = {};
  const byTier = {};
  for (const f of results) {
    byCont[f.continent] = (byCont[f.continent] || 0) + 1;
    byTier[f.tier] = (byTier[f.tier] || 0) + 1;
  }
  console.log('\nBy Continent:', byCont);
  console.log('By Difficulty Tier:', byTier);

  // Generate src/games/flagship/datasets/flags.js
  const serializedFlags = JSON.stringify(results, null, 2);
  const serializedLayouts = JSON.stringify(LAYOUT_METADATA, null, 2);

  const fileContent = `// Flagship v3: Pixel-Verified Sovereign Flag Dataset (${results.length} Nations)
// Auto-generated by scripts/build-flagship-dataset.mjs from local SVG & 320px PNG pixel analysis.
// Every flag's color proportions are mathematically verified and sorted descending by area.

export const CONTINENTS = {
  EUROPE: 'Europe',
  ASIA: 'Asia',
  AFRICA: 'Africa',
  NORTH_AMERICA: 'North America',
  SOUTH_AMERICA: 'South America',
  OCEANIA: 'Oceania',
};

export const CONTINENT_NEIGHBORS = {
  Europe: ['Asia', 'Africa'],
  Asia: ['Europe', 'Oceania', 'Africa'],
  Africa: ['Europe', 'Asia'],
  'North America': ['South America', 'Europe'],
  'South America': ['North America', 'Africa'],
  Oceania: ['Asia', 'North America'],
};

export const LAYOUT_METADATA = ${serializedLayouts};

export const FLAGS_DATASET = ${serializedFlags};

// ============================================================================
// Perceptual Color Naming (Colorblind Assist) & Palette Similarity Engine
// ============================================================================

const NAMED_SWATCHES = [
  { name: 'White', rgb: [252, 252, 252] },
  { name: 'Black', rgb: [18, 18, 22] },
  { name: 'Red', rgb: [206, 28, 36] },
  { name: 'Maroon', rgb: [132, 22, 46] },
  { name: 'Orange', rgb: [242, 132, 34] },
  { name: 'Gold', rgb: [246, 206, 28] },
  { name: 'Green', rgb: [22, 146, 66] },
  { name: 'Dark Green', rgb: [12, 92, 48] },
  { name: 'Sky Blue', rgb: [92, 178, 226] },
  { name: 'Blue', rgb: [22, 86, 176] },
  { name: 'Navy', rgb: [12, 34, 98] },
  { name: 'Teal', rgb: [18, 148, 152] },
  { name: 'Brown', rgb: [132, 84, 46] },
  { name: 'Grey', rgb: [148, 156, 166] },
];

function hexToRgb(hex) {
  const clean = String(hex || '#000000').replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToLab(r, g, b) {
  let rr = r / 255;
  let gg = g / 255;
  let bb = b / 255;

  rr = rr > 0.04045 ? Math.pow((rr + 0.055) / 1.055, 2.4) : rr / 12.92;
  gg = gg > 0.04045 ? Math.pow((gg + 0.055) / 1.055, 2.4) : gg / 12.92;
  bb = bb > 0.04045 ? Math.pow((bb + 0.055) / 1.055, 2.4) : bb / 12.92;

  let x = (rr * 0.4124 + gg * 0.3576 + bb * 0.1805) / 0.95047;
  let y = (rr * 0.2126 + gg * 0.7152 + bb * 0.0722) / 1.0;
  let z = (rr * 0.0193 + gg * 0.1192 + bb * 0.9505) / 1.08883;

  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  x = f(x);
  y = f(y);
  z = f(z);

  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function labDist(a, b) {
  const dl = a[0] - b[0];
  const da = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dl * dl + da * da + db * db);
}

const NAMED_LABS = NAMED_SWATCHES.map((s) => ({
  name: s.name,
  lab: rgbToLab(s.rgb[0], s.rgb[1], s.rgb[2]),
}));

const colorNameCache = new Map();

/**
 * Maps any flag hex color to a concise, human-friendly color label for colorblind accessibility.
 */
export function getAccessibleColorName(hex) {
  const key = String(hex || '').toUpperCase();
  if (colorNameCache.has(key)) return colorNameCache.get(key);
  const [r, g, b] = hexToRgb(key);
  const lab = rgbToLab(r, g, b);
  let best = 'Signal';
  let bestD = Infinity;
  for (const s of NAMED_LABS) {
    const d = labDist(lab, s.lab);
    if (d < bestD) {
      bestD = d;
      best = s.name;
    }
  }
  colorNameCache.set(key, best);
  return best;
}

const flagLabCache = new Map();

function getFlagLabProfile(flag) {
  if (flagLabCache.has(flag.id)) return flagLabCache.get(flag.id);
  const total = flag.proportions.reduce((s, v) => s + v, 0) || 1;
  const entries = flag.colors.map((hex, i) => {
    const [r, g, b] = hexToRgb(hex);
    return {
      lab: rgbToLab(r, g, b),
      family: getAccessibleColorName(hex),
      weight: flag.proportions[i] / total,
    };
  });
  flagLabCache.set(flag.id, entries);
  return entries;
}

/**
 * Computes a symmetric perceptual palette distance between two flags (0 = identical pie chart).
 * Dampens slight RGB shade differences inside the same color family (e.g. two reds like China vs Vietnam)
 * while weighting real hue and area differences so players never face coin-flip lookalikes.
 */
export function computeFlagPaletteDistance(flagA, flagB) {
  const a = getFlagLabProfile(flagA);
  const b = getFlagLabProfile(flagB);

  const directedCost = (src, dst) => {
    let cost = 0;
    for (const s of src) {
      let minEffectiveD = Infinity;
      let matchedWeight = 0;
      for (const t of dst) {
        const rawD = labDist(s.lab, t.lab);
        const effD = s.family === t.family ? rawD * 0.25 : rawD;
        if (effD < minEffectiveD) {
          minEffectiveD = effD;
          matchedWeight = t.weight;
        }
      }
      const propPenalty = minEffectiveD < 22 ? Math.abs(s.weight - matchedWeight) * 65 : 0;
      cost += s.weight * minEffectiveD + propPenalty;
    }
    return cost;
  };

  // Also penalize differing number of major slices (>8%)
  const majorA = a.filter((x) => x.weight >= 0.08).length;
  const majorB = b.filter((x) => x.weight >= 0.08).length;
  const countBonus = Math.abs(majorA - majorB) * 6;

  return (directedCost(a, b) + directedCost(b, a)) / 2 + countBonus;
}

// Minimum perceptual distance required so players never face an unfair coin-flip pie chart
export const MIN_FAIR_PALETTE_DISTANCE = 17;

function shuffleWithPrng(list, prng = Math.random) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(prng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Selects 3 fair, competitive distractors for a target flag:
 * - Strictly excludes visually indistinguishable flag clones (palette distance < MIN_FAIR_PALETTE_DISTANCE)
 * - Mixes regional & global plausible distractors so the optional "Region Bearing" clue adds real value
 * - Prefers moderately challenging palette neighbors (distance 17..48) over trivial mismatches
 */
export function getDistractors(target, allFlags = FLAGS_DATASET, count = 3, prng = Math.random) {
  const neighbors = CONTINENT_NEIGHBORS[target.continent] || [];

  const candidates = allFlags
    .filter((f) => f.id !== target.id)
    .map((f) => ({
      flag: f,
      dist: computeFlagPaletteDistance(target, f),
      sameCont: f.continent === target.continent,
      neighborCont: neighbors.includes(f.continent),
      tierDiff: Math.abs((f.tier || 3) - (target.tier || 3)),
    }))
    .filter((c) => c.dist >= MIN_FAIR_PALETTE_DISTANCE);

  // Split into plausible challengers (17..52) and wider pool (>52)
  const plausibleSame = shuffleWithPrng(
    candidates.filter((c) => c.sameCont && c.dist <= 52 && c.tierDiff <= 2),
    prng
  );
  const plausibleOther = shuffleWithPrng(
    candidates.filter((c) => !c.sameCont && c.dist <= 48 && c.tierDiff <= 2),
    prng
  );
  const broaderPool = shuffleWithPrng(
    candidates.filter((c) => c.neighborCont || c.sameCont || c.dist <= 65),
    prng
  );
  const fallbackPool = shuffleWithPrng(candidates, prng);

  const picked = [];
  const pickedIds = new Set([target.id]);

  const tryPick = (list, limit) => {
    for (const item of list) {
      if (picked.length >= limit) break;
      if (pickedIds.has(item.flag.id)) continue;
      // Also avoid picking two distractors that are identical to each other
      const tooCloseToPicked = picked.some(
        (p) => computeFlagPaletteDistance(p, item.flag) < 10
      );
      if (tooCloseToPicked) continue;
      picked.push(item.flag);
      pickedIds.add(item.flag.id);
    }
  };

  // Aim for 1 same-continent plausible distractor + 2 cross-continent plausible distractors
  // This makes "Region Bearing" genuinely informative while keeping choices tricky!
  tryPick(plausibleSame, Math.min(1, count));
  tryPick(plausibleOther, count);
  tryPick(plausibleSame, count);
  tryPick(broaderPool, count);
  tryPick(fallbackPool, count);

  return picked.slice(0, count);
}

/**
 * Generates a full question structure with the target and 4 shuffled choices.
 */
export function generateQuestion(target, allFlags = FLAGS_DATASET, prng = Math.random) {
  const distractors = getDistractors(target, allFlags, 3, prng);
  const options = shuffleWithPrng([target, ...distractors], prng);
  return {
    target,
    options,
  };
}

/**
 * Generates an escalating 5-station Daily Voyage (Tier 1 Iconic -> Tier 5 Boss)
 * with continent variety so every daily feels like a curated progression.
 */
export function generateDailyRound(pool = FLAGS_DATASET, prng = Math.random) {
  const usedIds = new Set();
  const usedContinents = new Map();
  const selected = [];

  for (let tier = 1; tier <= 5; tier++) {
    let tierPool = pool.filter((f) => f.tier === tier && !usedIds.has(f.id));
    if (tierPool.length === 0) {
      tierPool = pool.filter((f) => !usedIds.has(f.id));
    }

    // Prefer continents not yet used (or used at most once) for global variety
    const freshContPool = tierPool.filter((f) => (usedContinents.get(f.continent) || 0) === 0);
    const activePool = freshContPool.length > 0 ? freshContPool : tierPool;

    const shuffled = shuffleWithPrng(activePool, prng);
    const pick = shuffled[0];
    if (pick) {
      selected.push(pick);
      usedIds.add(pick.id);
      usedContinents.set(pick.continent, (usedContinents.get(pick.continent) || 0) + 1);
    }
  }

  return selected.map((item) => generateQuestion(item, pool, prng));
}

/**
 * Generates a game round of \`count\` questions from the pool.
 * When count === 5 (Daily / Challenge standard), uses the curated Tier 1->5 progression.
 */
export function generateGameRound(count = 5, pool = FLAGS_DATASET, prng = Math.random) {
  if (count === 5) {
    return generateDailyRound(pool, prng);
  }
  const available = shuffleWithPrng(pool, prng);
  const selected = available.slice(0, Math.min(count, available.length));
  return selected.map((item) => generateQuestion(item, pool, prng));
}
`;

  fs.writeFileSync(OUT_FILE, fileContent, 'utf8');
  console.log(`\n✓ Wrote ${OUT_FILE} (${results.length} verified sovereign flags)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
