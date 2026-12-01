// Historical Geography Gazetteer, Macro-Region Taxonomy & Zero-Spoiler Lab Spec Scrubber
// Used by scripts/build-relic-dataset.mjs and scripts/test-relic.mjs

export const MACRO_REGIONS = [
  'mediterranean_europe',
  'north_africa_near_east',
  'sub_saharan_africa',
  'east_asia',
  'south_southeast_asia',
  'mesoamerica_north_america',
  'andean_south_america',
  'oceania_central_asia',
];

export const MACRO_REGION_LABELS = {
  mediterranean_europe: 'Mediterranean & Europe',
  north_africa_near_east: 'North Africa & Near East',
  sub_saharan_africa: 'Sub-Saharan Africa',
  east_asia: 'East Asia',
  south_southeast_asia: 'South & Southeast Asia',
  mesoamerica_north_america: 'Mesoamerica & N. America',
  andean_south_america: 'Andean & South America',
  oceania_central_asia: 'Oceania & Central Asia',
};

// Target quotas across the 365-artifact master collection (sums to exactly 365)
export const REGION_TARGET_QUOTAS = {
  mediterranean_europe: 60,
  north_africa_near_east: 55,
  sub_saharan_africa: 35,
  east_asia: 55,
  south_southeast_asia: 45,
  mesoamerica_north_america: 45,
  andean_south_america: 35,
  oceania_central_asia: 35,
};

/**
 * Historical place/culture -> { lat, lng, regionLabel, macroRegion }
 * Ordered from most specific (cities/sites/sub-cultures) to broader countries/cultures.
 */
export const GAZETTEER_RULES = [
  // --- North Africa & Ancient Near East ---
  { match: /\b(thebes|luxor|karnak|deir el-bahri|valley of the kings)\b/i, lat: 25.72, lng: 32.64, region: 'Thebes (Luxor), Egypt', macroRegion: 'north_africa_near_east' },
  { match: /\b(giza|saqqara|memphis|dahshur|cairo|fustat)\b/i, lat: 29.87, lng: 31.22, region: 'Memphis / Lower Egypt', macroRegion: 'north_africa_near_east' },
  { match: /\b(amarna|el-amarna|akhetaten)\b/i, lat: 27.64, lng: 30.90, region: 'Amarna, Middle Egypt', macroRegion: 'north_africa_near_east' },
  { match: /\b(alexandria|rosetta|rashid|fayum|faiyum)\b/i, lat: 31.20, lng: 29.92, region: 'Nile Delta, Egypt', macroRegion: 'north_africa_near_east' },
  { match: /\b(nubia|kush|mero[eë]|kerma|sudan)\b/i, lat: 16.94, lng: 33.75, region: 'Nubia (Sudan)', macroRegion: 'north_africa_near_east' },
  { match: /\b(egypt|egyptian|ptolemaic|pharaonic|coptic)\b/i, lat: 26.82, lng: 30.80, region: 'Nile Valley, Egypt', macroRegion: 'north_africa_near_east' },
  { match: /\b(babylon|babylonian|ur\b|uruk|sumer|sumerian|lagash|nippur)\b/i, lat: 32.54, lng: 44.42, region: 'Southern Mesopotamia (Iraq)', macroRegion: 'north_africa_near_east' },
  { match: /\b(nimrud|nineveh|ashur|assyria|assyrian|khorsabad|mosul)\b/i, lat: 36.10, lng: 43.33, region: 'Northern Mesopotamia (Iraq)', macroRegion: 'north_africa_near_east' },
  { match: /\b(baghdad|samarra|iraq|mesopotamia|akkadian)\b/i, lat: 33.31, lng: 44.36, region: 'Mesopotamia (Iraq)', macroRegion: 'north_africa_near_east' },
  { match: /\b(persepolis|susa|elam|elamite|pasargadae|shiraz)\b/i, lat: 29.93, lng: 52.89, region: 'Fars / Susiana, Iran', macroRegion: 'north_africa_near_east' },
  { match: /\b(nishapur|kashan|rayy|isfahan|tehran|luristan|amlash|ziwiye|tabriz)\b/i, lat: 34.00, lng: 51.44, region: 'Iranian Plateau, Iran', macroRegion: 'north_africa_near_east' },
  { match: /\b(iran|persia|persian|achaemenid|sasanian|sassanian|parthian|safavid|seljuk)\b/i, lat: 32.65, lng: 51.67, region: 'Iran (Persia)', macroRegion: 'north_africa_near_east' },
  { match: /\b(palmyra|damascus|aleppo|raqqa|mari|ugarit|syria|syrian)\b/i, lat: 34.55, lng: 38.27, region: 'Syria, Levant', macroRegion: 'north_africa_near_east' },
  { match: /\b(phoenicia|phoenician|byblos|sidon|tyre|lebanon|canaan|jerusalem|judea|palestine|israel|petra|nabataean|jordan)\b/i, lat: 33.12, lng: 35.51, region: 'Levant, Eastern Mediterranean', macroRegion: 'north_africa_near_east' },
  { match: /\b(iznik|istanbul|constantinople|anatolia|hittite|urartu|phrygia|lydia|ephesus|pergamon|turkey|ottoman)\b/i, lat: 39.92, lng: 32.85, region: 'Anatolia (Turkey)', macroRegion: 'north_africa_near_east' },
  { match: /\b(carthage|tunisia|morocco|algeria|fez|marrakesh|maghreb|yemen|saba|arabia|arabian|oman)\b/i, lat: 36.85, lng: 10.32, region: 'North Africa / Arabia', macroRegion: 'north_africa_near_east' },

  // --- Mediterranean & Europe ---
  { match: /\b(knossos|crete|minoan|phaistos)\b/i, lat: 35.30, lng: 25.16, region: 'Crete, Greece', macroRegion: 'mediterranean_europe' },
  { match: /\b(mycenae|mycenaean|tiryn|pylos|peloponnese|olympia|sparta|corinth|corinthian|argos)\b/i, lat: 37.73, lng: 22.75, region: 'Peloponnese, Greece', macroRegion: 'mediterranean_europe' },
  { match: /\b(cyclades|cycladic|santorini|thera|delos|rhodes|samos|aegean)\b/i, lat: 37.09, lng: 25.38, region: 'Aegean Islands, Greece', macroRegion: 'mediterranean_europe' },
  { match: /\b(athens|attica|attic|delphi|thessaly|macedon|greece|greek|hellenistic)\b/i, lat: 37.98, lng: 23.72, region: 'Athens / Mainland Greece', macroRegion: 'mediterranean_europe' },
  { match: /\b(cyprus|cypriot)\b/i, lat: 35.12, lng: 33.43, region: 'Cyprus', macroRegion: 'mediterranean_europe' },
  { match: /\b(pompeii|herculaneum|campania|naples|apulia|sicily|syracuse|paestum|tarentum|south italy)\b/i, lat: 40.75, lng: 14.49, region: 'Southern Italy', macroRegion: 'mediterranean_europe' },
  { match: /\b(etruria|etruscan|vulci|cerveteri|tarquinia|chiusi|florence|tuscany|siena|urbino)\b/i, lat: 43.01, lng: 11.95, region: 'Central Italy (Etruria / Tuscany)', macroRegion: 'mediterranean_europe' },
  { match: /\b(venice|venetian|ravenna|milan|lombardy|verona|bologna|padua)\b/i, lat: 45.44, lng: 12.32, region: 'Northern Italy', macroRegion: 'mediterranean_europe' },
  { match: /\b(rome|roman|italy|italian)\b/i, lat: 41.90, lng: 12.50, region: 'Rome, Italy', macroRegion: 'mediterranean_europe' },
  { match: /\b(byzantium|byzantine)\b/i, lat: 41.01, lng: 28.98, region: 'Byzantine Empire (Constantinople)', macroRegion: 'mediterranean_europe' },
  { match: /\b(paris|limoges|burgundy|normandy|champagne|gaul|france|french|merovingian|carolingian)\b/i, lat: 48.86, lng: 2.35, region: 'France', macroRegion: 'mediterranean_europe' },
  { match: /\b(london|suffolk|york|canterbury|england|english|britain|british|anglo-saxon|celtic|scotland|ireland|irish|wales)\b/i, lat: 51.51, lng: -0.13, region: 'British Isles', macroRegion: 'mediterranean_europe' },
  { match: /\b(nuremberg|augsburg|cologne|mainz|rhineland|bavaria|saxony|meissen|germany|german|germanic|hallstatt)\b/i, lat: 50.11, lng: 8.68, region: 'Germany / Rhineland', macroRegion: 'mediterranean_europe' },
  { match: /\b(spain|spanish|iberian|andalusia|cordoba|granada|toledo|valencia|portugal|portuguese)\b/i, lat: 40.42, lng: -3.70, region: 'Iberian Peninsula (Spain)', macroRegion: 'mediterranean_europe' },
  { match: /\b(flanders|flemish|belgium|netherlands|dutch|delft|amsterdam|antwerp|mosan|switzerland|austria|vienna|prague|bohemia|hungary|poland)\b/i, lat: 50.85, lng: 4.35, region: 'Low Countries & Central Europe', macroRegion: 'mediterranean_europe' },
  { match: /\b(viking|norway|norwegian|sweden|swedish|denmark|danish|scandinavia|scandinavian|gotland|iceland)\b/i, lat: 59.33, lng: 18.07, region: 'Scandinavia', macroRegion: 'mediterranean_europe' },
  { match: /\b(russia|russian|novgorod|moscow|kiev|kyiv|ukraine|bulgaria|thrace|thracian|romania|serbia|balkans)\b/i, lat: 50.45, lng: 30.52, region: 'Eastern Europe', macroRegion: 'mediterranean_europe' },

  // --- Sub-Saharan Africa ---
  { match: /\b(benin|edo\b|ife|yoruba|nok|igbo|igbo-ukwu|nigeria|nigerian|nupe|urhobo|ijaw|cross river)\b/i, lat: 6.34, lng: 5.62, region: 'Nigeria, West Africa', macroRegion: 'sub_saharan_africa' },
  { match: /\b(djenne|jenn[eé]|dogon|bamana|bambara|mali|malian|songhai|senufo)\b/i, lat: 13.91, lng: -4.55, region: 'Inland Niger Delta, Mali', macroRegion: 'sub_saharan_africa' },
  { match: /\b(asante|ashanti|akan|ghana|ghanaian|baule|baoul[eé]|dan\b|guro|ivory coast|c[oô]te d'ivoire|sierra leone|mende|bini-portuguese|guinea|bissagos|bobo|mossi|burkina)\b/i, lat: 6.69, lng: -1.62, region: 'Ghana / Côte d’Ivoire, West Africa', macroRegion: 'sub_saharan_africa' },
  { match: /\b(cameroon|bamileke|bamum|fang|kota|gabon|kongo|kuba|luba|songye|yaka|pende|chokwe|hemba|lega|mangbetu|congo|drc|zaire|angola)\b/i, lat: -4.32, lng: 15.31, region: 'Congo Basin / Central Africa', macroRegion: 'sub_saharan_africa' },
  { match: /\b(ethiopia|ethiopian|aksum|axum|lalibela|gondar|kenya|swahili|tanzania|makonde|uganda)\b/i, lat: 11.59, lng: 37.39, region: 'Horn & East Africa', macroRegion: 'sub_saharan_africa' },
  { match: /\b(zimbabwe|mapungubwe|zulu|shona|ndebele|south africa|southern africa|madagascar|merina)\b/i, lat: -20.27, lng: 30.93, region: 'Southern Africa', macroRegion: 'sub_saharan_africa' },

  // --- East Asia ---
  { match: /\b(xi'an|xian|chang'an|shaanxi|anyang|henan|luoyang|kaifeng|shandong)\b/i, lat: 34.27, lng: 108.95, region: 'Central Plains, China', macroRegion: 'east_asia' },
  { match: /\b(jingdezhen|hangzhou|suzhou|nanjing|jiangsu|zhejiang|fujian|guangdong|sichuan|sanxingdui)\b/i, lat: 29.29, lng: 117.20, region: 'Southern China', macroRegion: 'east_asia' },
  { match: /\b(beijing|peking|shanxi|hebei|dunhuang|gansu|china|chinese|shang|zhou|qin\b|han dynasty|tang dynasty|song dynasty|yuan dynasty|ming dynasty|qing dynasty|wei dynasty|sui dynasty|liao dynasty)\b/i, lat: 35.86, lng: 114.30, region: 'China', macroRegion: 'east_asia' },
  { match: /\b(kyoto|nara|osaka|kamakura|edo|tokyo|hokkaido|kyushu|arita|imari|bizen|shigaraki|japan|japanese|jomon|yayoi|kofun|asuka|heian|muromachi|momoyama|meiji)\b/i, lat: 35.01, lng: 135.77, region: 'Japan', macroRegion: 'east_asia' },
  { match: /\b(gyeongju|seoul|kaesong|korea|korean|silla|goryeo|koryo|joseon|choson|baekje|goguryeo)\b/i, lat: 36.50, lng: 127.80, region: 'Korean Peninsula', macroRegion: 'east_asia' },

  // --- South & Southeast Asia ---
  { match: /\b(gandhara|taxila|swat|peshawar|pakistan|indus|harappa|mohenjo)\b/i, lat: 33.75, lng: 72.79, region: 'Gandhara / Indus Valley (Pakistan)', macroRegion: 'south_southeast_asia' },
  { match: /\b(mathura|sarnath|varanasi|bihar|nalanda|bengal|pala|gujarat|rajasthan|jaipur|delhi|agra|mughal|kashmir|himachal|madhya pradesh|khajuraho|orissa|odisha)\b/i, lat: 26.85, lng: 80.95, region: 'Northern India', macroRegion: 'south_southeast_asia' },
  { match: /\b(tamil|chola|pallava|vijayanagara|karnataka|kerala|andhra|amaravati|deccan|maharashtra|ellora|ajanta|south india)\b/i, lat: 11.13, lng: 78.66, region: 'Southern India', macroRegion: 'south_southeast_asia' },
  { match: /\b(india|indian|gupta|kushan|maurya|sri lanka|ceylon|nepal|nepalese|kathmandu|tibet|tibetan)\b/i, lat: 22.97, lng: 78.65, region: 'Indian Subcontinent / Himalayas', macroRegion: 'south_southeast_asia' },
  { match: /\b(angkor|khmer|cambodia|cambodian|champa|cham|vietnam|vietnamese|dong son)\b/i, lat: 13.41, lng: 103.87, region: 'Cambodia / Vietnam (Mainland SE Asia)', macroRegion: 'south_southeast_asia' },
  { match: /\b(thailand|thai|siam|sukhothai|ayutthaya|dvaravati|ban chiang|burma|myanmar|pagan|bagan|laos)\b/i, lat: 14.36, lng: 100.57, region: 'Thailand / Myanmar (SE Asia)', macroRegion: 'south_southeast_asia' },
  { match: /\b(java|javanese|borobudur|majapahit|bali|balinese|sumatra|sulawesi|borneo|indonesia|indonesian|philippines|malaysia)\b/i, lat: -7.61, lng: 110.20, region: 'Indonesia (Maritime SE Asia)', macroRegion: 'south_southeast_asia' },

  // --- Mesoamerica & North America ---
  { match: /\b(tenochtitlan|teotihuacan|aztec|mexica|toltec|tula|mexico city|valley of mexico|xochicalco)\b/i, lat: 19.43, lng: -99.13, region: 'Central Highlands, Mexico', macroRegion: 'mesoamerica_north_america' },
  { match: /\b(palenque|tikal|copan|calakmul|chichen|uxmal|bonampak|yucatan|chiapas|guatemala|belize|honduras|maya|mayan)\b/i, lat: 17.22, lng: -89.62, region: 'Maya Lowlands (Mexico / Guatemala)', macroRegion: 'mesoamerica_north_america' },
  { match: /\b(olmec|veracruz|remojadas|tajin|huastec|oaxaca|monte alban|zapotec|mixtec|colima|jalisco|nayarit|west mexico|guerrero|mezcala|mexico|mexican)\b/i, lat: 17.07, lng: -96.73, region: 'Mesoamerica (Mexico)', macroRegion: 'mesoamerica_north_america' },
  { match: /\b(costa rica|nicoya|panama|cocl[eé]|chiriqui|veraguas|diquis|nicaragua|el salvador|caribbean|ta[ií]no|puerto rico|dominican|jamaica|cuba)\b/i, lat: 9.75, lng: -83.75, region: 'Lower Central America / Caribbean', macroRegion: 'mesoamerica_north_america' },
  { match: /\b(mimbres|anasazi|ancestral pueblo|pueblo|hopi|zuni|navajo|hohokam|chaco|new mexico|arizona|southwest|mississippian|cahokia|hopewell|adena|spiro|cherokee|iroquois|lakota|sioux|plains)\b/i, lat: 35.69, lng: -105.94, region: 'American Southwest / Heartland', macroRegion: 'mesoamerica_north_america' },
  { match: /\b(haida|tlingit|kwakiutl|kwakwaka|tsimshian|salish|northwest coast|british columbia|alaska|inuit|yup'ik|yupik|thule|arctic|canada|united states|native american)\b/i, lat: 54.31, lng: -130.32, region: 'Pacific Northwest / Arctic N. America', macroRegion: 'mesoamerica_north_america' },

  // --- Andean & South America ---
  { match: /\b(cusco|cuzco|machu picchu|sacred valley|inca|inka|tawantinsuyu)\b/i, lat: -13.53, lng: -71.97, region: 'Cusco, Andean Highlands, Peru', macroRegion: 'andean_south_america' },
  { match: /\b(moche|mochica|chim[uú]|chan chan|lambayeque|sic[aá]n|cupisnique|vic[uú]s|recuay|chav[ií]n|north coast.*peru)\b/i, lat: -8.11, lng: -79.03, region: 'Northern Peru', macroRegion: 'andean_south_america' },
  { match: /\b(nazca|nasca|paracas|wari|huari|chancay|chincha|ica|south coast.*peru|peru|peruvian)\b/i, lat: -14.83, lng: -74.94, region: 'Southern Coast & Highlands, Peru', macroRegion: 'andean_south_america' },
  { match: /\b(tiwanaku|tiahuanaco|bolivia|bolivian|lake titicaca|atacama|chile|chilean|mapuche|argentina|aguada|santa mar[ií]a)\b/i, lat: -16.55, lng: -68.67, region: 'Altiplano / Southern Andes', macroRegion: 'andean_south_america' },
  { match: /\b(muisca|tairona|quimbaya|calima|tolima|sin[uú]|zen[uú]|san agust[ií]n|narino|tumaco|colombia|colombian|valdivia|charrera|jamacoaque|mante[nñ]o|ecuador|ecuadorian|maraj[oó]|marajoara|brazil|venezuela)\b/i, lat: 4.71, lng: -74.07, region: 'Northern Andes (Colombia / Ecuador)', macroRegion: 'andean_south_america' },

  // --- Oceania & Central Asia / Steppe ---
  { match: /\b(maori|m[aā]ori|new zealand|aotearoa|rotorua)\b/i, lat: -38.68, lng: 176.07, region: 'Aotearoa (New Zealand)', macroRegion: 'oceania_central_asia' },
  { match: /\b(rapa nui|easter island|marquesas|tahiti|society islands|hawai|cook islands|tonga|samoa|fiji|polynesia|polynesian)\b/i, lat: -17.65, lng: -149.43, region: 'Polynesia, Pacific Islands', macroRegion: 'oceania_central_asia' },
  { match: /\b(sepik|papua|new guinea|asmat|new ireland|new britain|malagan|solomon islands|vanuatu|new caledonia|melanesia|melanesian|micronesia|palau|australia|aboriginal)\b/i, lat: -4.25, lng: 143.50, region: 'Melanesia / Papua New Guinea', macroRegion: 'oceania_central_asia' },
  { match: /\b(scythia|scythian|sarmatian|pazyryk|altai|steppe|mongolia|mongolian|xiongnu|ordos|saka|bactria|bactrian|sogdia|sogdian|samarkand|bukhara|uzbekistan|afghanistan|kabul|bamiyan|khotan|turfan|xinjiang|kazakhstan|turkmenistan|central asia|silk road)\b/i, lat: 39.65, lng: 66.96, region: 'Central Asia / Eurasian Steppe', macroRegion: 'oceania_central_asia' },
];

/**
 * Resolve culture + geographic origin strings to { lat, lng, region, macroRegion }
 */
export function resolveGeography(text) {
  if (!text) return null;
  for (const rule of GAZETTEER_RULES) {
    if (rule.match.test(text)) {
      return {
        lat: rule.lat,
        lng: rule.lng,
        region: rule.region,
        macroRegion: rule.macroRegion,
      };
    }
  }
  return null;
}

/**
 * Forbidden tokens that must NEVER appear in pre-reveal fields (objectType, labMaterial, dimensions)
 */
export const FORBIDDEN_SPOILER_TOKENS = [
  // Regional/cultural material loanwords
  'pounamu', 'pāua', 'paua', 'gogok', 'akkadian', 'nanban', 'spondylus', 'toromiro', 'smalti', 'champlevé', 'champleve',
  'majolica', 'maiolica', 'delftware', 'imari', 'kakiemon', 'celadon', 'raku', 'urushi', 'kente', 'tapa', 'kava', 'faience',
  // Countries & modern territories
  'new zealand', 'egypt', 'china', 'mexico', 'peru', 'greece', 'japan', 'nigeria', 'korea', 'italy', 'iraq', 'iran',
  'germany', 'ukraine', 'pakistan', 'south africa', 'england', 'france', 'spain', 'turkey', 'syria', 'india', 'cambodia',
  'thailand', 'vietnam', 'indonesia', 'colombia', 'ecuador', 'bolivia', 'chile', 'guatemala', 'costa rica', 'panama',
  'mali', 'ghana', 'congo', 'cameroon', 'ethiopia', 'zimbabwe', 'afghanistan', 'uzbekistan', 'mongolia', 'russia',
  'britain', 'scotland', 'ireland', 'norway', 'sweden', 'denmark', 'cyprus', 'crete', 'sicily', 'tibet', 'nepal',
  'papua', 'new guinea', 'fiji', 'samoa', 'tonga', 'hawaii', 'tahiti', 'marquesas', 'australia', 'canada', 'alaska',
  // Famous cities/sites
  'london', 'thames', 'benin', 'babylon', 'thebes', 'luxor', 'athens', 'rome', 'pompeii', 'knossos', 'mycenae',
  'tenochtitlan', 'palenque', 'cusco', 'angkor', 'kyoto', 'edo', 'tokyo', 'gyeongju', 'samarkand', 'sutton hoo',
  'rosetta', 'ishtar', 'mapungubwe', 'gandhara', 'rapa nui', 'easter island', 'persepolis', 'nimrud', 'nineveh',
  // Civilizations, dynasties & named rulers
  'egyptian', 'chinese', 'japanese', 'korean', 'greek', 'roman', 'etruscan', 'byzantine', 'persian', 'assyrian',
  'babylonian', 'sumerian', 'hittite', 'phoenician', 'celtic', 'viking', 'anglo-saxon', 'ottoman', 'islamic',
  'indian', 'khmer', 'javanese', 'thai', 'tibetan', 'nepalese', 'african', 'european', 'asian', 'american', 'mesoamerican',
  'aztec', 'inca', 'maya', 'mayan', 'olmec', 'zapotec', 'mixtec', 'moche', 'nazca', 'nasca', 'paracas', 'chimu', 'wari',
  'minoan', 'mycenaean', 'cycladic', 'scythian', 'maori', 'māori', 'polynesian', 'melanesian', 'inuit', 'navajo', 'hopi',
  'yoruba', 'asante', 'ashanti', 'dogon', 'bamana', 'kuba', 'luba', 'kongo', 'fang', 'baule', 'akan', 'senufo', 'nok',
  'shang', 'zhou', 'qin', 'han', 'tang', 'song', 'yuan', 'ming', 'qing', 'silla', 'goryeo', 'joseon', 'chola', 'gupta', 'mughal',
  'tutankhamun', 'pakal', 'tiberius', 'agamemnon', 'justinian', 'cyrus', 'nefertiti', 'buddha', 'shiva', 'vishnu', 'ganesha',
  'chavín', 'chavin', 'tairona', 'muisca', 'quimbaya', 'mimbres', 'pueblo', 'haida', 'tlingit',
  'samurai', 'gladius', 'tumi', 'rhyton', 'kavakava', 'hei-tiki', 'moai', 'katana', 'tsuba', 'netsuke', 'ushabti', 'shabti', 'canopic', 'scarab', 'amphora', 'krater', 'kylix', 'lekythos', 'pelike', 'hydria', 'oinochoe', 'fibula', 'torc', 'kris', 'keris',
];

// Deterministic replacement map to scrub cultural/loanword vocabulary into neutral archaeological lab terms
const SCRUB_REPLACEMENTS = [
  [/\bfaience\b/gi, 'glazed quartz ceramic'],
  [/\bceladon\b/gi, 'pale-green glazed stoneware'],
  [/\bmajolica\b|\bmaiolica\b|\bdelftware\b/gi, 'tin-glazed earthenware'],
  [/\bimari\b|\bkakiemon\b|\braku\b/gi, 'polychrome glazed ceramic'],
  [/\burushi\b/gi, 'tree-sap lacquer'],
  [/\bchamplev[eé]\b/gi, 'inlaid'],
  [/\bsmalti\b/gi, 'colored glass'],
  [/\bspondylus\b/gi, 'spiny marine'],
  [/\bpounamu\b/gi, 'nephrite greenstone'],
  [/\bp[aā]ua\b/gi, 'iridescent marine'],
  [/\btoromiro\b/gi, 'dense'],
  [/\bgogok\b/gi, 'comma-shaped'],
  [/\bakkadian\b/gi, 'wedge-shaped'],
  [/\bnanban\b/gi, 'hybrid'],
  [/\bkente\b/gi, 'woven strip'],
  [/\btapa\b/gi, 'beaten barkcloth'],
  [/\bterracotta\b/gi, 'fired clay'],
  [/\bporcelain\b/gi, 'fine white glazed ceramic'],
  [/\bstoneware\b/gi, 'high-fired stoneware'],
  [/\bearthenware\b/gi, 'low-fired earthenware'],
  [/\bcloisonn[eé]\b/gi, 'wire-cell enamel'],
  // Generic object type normalizations
  [/\bamphora\b|\bkrater\b|\bhydria\b|\bpelike\b|\boinochoe\b|\blekythos\b|\bkylix\b|\brhyton\b/gi, 'Ceremonial Vessel'],
  [/\bushabti\b|\bshabti\b/gi, 'Funerary Figurine'],
  [/\bcanopic\b/gi, 'Funerary'],
  [/\bscarab\b/gi, 'Carved Beetle Amulet'],
  [/\bfibula\b/gi, 'Metal Clasp Brooch'],
  [/\btorc\b/gi, 'Metal Neck Ring'],
  [/\bgladius\b|\bkatana\b|\bkris\b|\bkeris\b/gi, 'Bladed Weapon'],
  [/\btsuba\b/gi, 'Sword Handguard'],
  [/\bnetsuke\b/gi, 'Miniature Carved Toggle'],
  [/\bsamurai\b/gi, 'Warrior'],
  [/\btumi\b/gi, 'Crescent Ceremonial Blade'],
  [/\bmoai\b|\bkavakava\b/gi, 'Ancestral Figure'],
  [/\bhei-tiki\b/gi, 'Carved Pendant'],
  [/\bbuddha\b|\bbodhisattva\b|\bshiva\b|\bvishnu\b|\bganesha\b/gi, 'Devotional Deity'],
];

/**
 * Scrub a raw museum material or object type string of all geographic/cultural spoilers.
 */
export function scrubLabText(raw, fallback = 'Carved & Worked Material') {
  if (!raw || typeof raw !== 'string') return fallback;
  let cleaned = raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [pattern, replacement] of SCRUB_REPLACEMENTS) {
    cleaned = cleaned.replace(pattern, replacement);
  }

  // Strip any remaining forbidden spoiler tokens cleanly
  for (const token of FORBIDDEN_SPOILER_TOKENS) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'gi');
    cleaned = cleaned.replace(re, '');
  }

  cleaned = cleaned
    .replace(/\b(style|type|period|dynasty|ware|school|tradition|from|of|in)\b\s*$/gi, '')
    .replace(/\s*[,;:]\s*[,;:]+/g, ', ')
    .replace(/^[,;:\-–—\s]+|[,;:\-–—\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < 4) return fallback;

  // Capitalize first letter & cap length cleanly
  cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  if (cleaned.length > 92) {
    const cut = cleaned.slice(0, 90);
    const lastSep = Math.max(cut.lastIndexOf(','), cut.lastIndexOf(' '));
    cleaned = (lastSep > 45 ? cut.slice(0, lastSep) : cut).replace(/[,;:\s]+$/, '');
  }
  return cleaned;
}

/**
 * Clean museum measurement strings into concise readable lab dimensions (e.g. "28.4 cm H × 17.1 cm W")
 */
export function cleanDimensions(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let text = raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/\([^)]*\)/g, ' ') // drop inch parentheticals for crisp metric readability
    .replace(/Overall:?\s*/gi, '')
    .replace(/Framed:.*$/i, '')
    .replace(/Mounted:.*$/i, '')
    .replace(/Base:.*$/i, '')
    .replace(/;.*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Scrub any accidental location words
  for (const token of FORBIDDEN_SPOILER_TOKENS) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), '');
  }

  text = text.replace(/\s+/g, ' ').replace(/^[,;:\-–\s]+|[,;:\-–\s]+$/g, '').trim();
  if (text.length < 4 || !/\d/.test(text)) return null;
  if (text.length > 52) {
    const cut = text.slice(0, 50);
    const lastSpace = cut.lastIndexOf(' ');
    text = (lastSpace > 20 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\s]+$/, '');
  }
  return text;
}

/**
 * Check whether any forbidden spoiler token remains in pre-reveal lab fields.
 */
export function findSpoilerToken(artifact) {
  const haystack = `${artifact.objectType || ''} ${artifact.labMaterial || ''} ${artifact.dimensions || ''}`.toLowerCase();
  for (const token of FORBIDDEN_SPOILER_TOKENS) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(haystack)) {
      return token;
    }
  }
  return null;
}
