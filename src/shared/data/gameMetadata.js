// Centralized route metadata (title, description, instructions) shared by React UI and static prerendering.

export const HUB_METADATA = {
  slug: 'hub',
  path: '/',
  title: 'Minty.red | Bite-Sized Daily Web Games',
  shortTitle: 'Minty.red Arcade',
  description:
    'Fast, free daily browser games built for instant play with no downloads. Play OrbitDrop, RELIC, Flagship, BEARINGS°, and Roots right in your browser.',
  instructions: [
    'Pick any live game from the arcade above. No account or download required.',
    'Play the Daily Challenge to build your streak or jump into Endless/Infinite mode.',
    'Share your results or challenge friends with a direct seed link.',
  ],
  overview:
    'Minty.red is an independent browser-game arcade built for 60-second daily brain warm-ups. Every title runs directly in your mobile or desktop browser with zero downloads, deterministic 00:00 UTC daily seeds, and local streak tracking.',
  strategyTips: [
    'Every daily challenge resets at 00:00 UTC, giving all players worldwide the exact same sequence of rounds.',
    'Use 1v1 Challenge Links after finishing a round to send your exact seed to friends and compare scores.',
    'Read the detailed rules and strategy breakdowns in our Player Guides to improve your daily averages.',
  ],
  image: 'https://minty.red/images/og/hub.png',
};

export const GAME_METADATA = {
  orbitdrop: {
    slug: 'orbitdrop',
    path: '/orbitdrop',
    title: 'OrbitDrop | 2D Keplerian Gravity Slingshot',
    shortTitle: 'OrbitDrop',
    tagline: 'Micro-Gravity Slingshot',
    description:
      'Slingshot micro-probes around multi-body gravity wells and steer them into orbital portal beacons across 5 daily rounds or infinite mode.',
    instructions: [
      'Drag anywhere on the launch pad to aim your probe and set launch velocity.',
      'Use planetary gravity wells to bend your trajectory around obstacles and toward the portal.',
      'Complete all 5 daily rounds in as few launches as possible to maximize your score and streak.',
    ],
    overview:
      'OrbitDrop is a 2D Keplerian orbital mechanics puzzle. Instead of flying in a straight line, your micro-probe accelerates through multi-body gravitational fields, letting you curve around planetary obstacles and slingshot into the target beacon.',
    strategyTips: [
      'Skimming close to a massive planet produces a sharper gravity assist and higher exit velocity.',
      'Watch the preview arc carefully before releasing; small angle adjustments near the launch pad create big downstream shifts.',
    ],
    image: 'https://minty.red/images/og/orbitdrop.png',
    isPublic: true,
  },
  bearings: {
    slug: 'bearings',
    path: '/bearings',
    title: 'BEARINGS° | Daily Global Compass Puzzle',
    shortTitle: 'BEARINGS°',
    tagline: 'Test your mental map of the world',
    description:
      'Lock into true spherical great-circle bearings between world cities and landmarks on an interactive 360° Swiss precision compass dial.',
    instructions: [
      'Read the origin and destination cities for the current leg.',
      'Rotate the 360° compass dial to aim along the true spherical (great-circle) bearing from origin to target.',
      'Lock your bearing before time runs out. Closer angular accuracy earns higher points across 5 daily legs.',
    ],
    overview:
      'BEARINGS° challenges your mental map of the globe using real spherical geodesy. On a curved Earth, the shortest path between two distant cities follows a great-circle arc—meaning routes across the Northern Hemisphere often start much farther north than a flat Mercator map suggests.',
    strategyTips: [
      'Anchor your cardinal directions first: 0° is North, 90° is East, 180° is South, and 270° is West.',
      'For high-latitude transoceanic legs (such as North America to Europe or East Asia), aim noticeably poleward of your flat-map intuition.',
    ],
    image: 'https://minty.red/images/og/bearings.png',
    isPublic: true,
  },
  flagship: {
    slug: 'flagship',
    path: '/flagship',
    title: 'Flagship | Flag Recognition',
    shortTitle: 'Flagship',
    tagline: 'Flag Identification',
    description:
      'Decode 164 sovereign national flags from pixel-verified optical color proportions and layout clues before boiler steam pressure vents.',
    instructions: [
      'Inspect the abstract color proportions and optional region or layout clues.',
      'Select or type the matching sovereign country before the steam pressure gauge fills.',
      'Advance through the 5-tier Daily Voyage or challenge friends with an exact-seed 1v1 voyage.',
    ],
    overview:
      'Flagship turns vexillology into a high-speed visual decoding puzzle. Each round distills one of 164 sovereign national flags into its pixel-verified color proportions so you learn to recognize countries by palette balance and structural ratios.',
    strategyTips: [
      'Pay attention to dominant vs. accent color percentages rather than just checking which colors are present.',
      'Use a region or layout hint early on tough tiers to preserve your voyage streak before steam pressure peaks.',
    ],
    image: 'https://minty.red/images/og/flagship.png',
    isPublic: true,
  },
  relic: {
    slug: 'relic',
    path: '/relic',
    title: 'RELIC | Daily Archaeology Puzzle',
    shortTitle: 'RELIC',
    tagline: 'Daily Archaeology Puzzle',
    description:
      'Examine 5 curated museum artifacts each day from 3000 BCE to 1900 CE. Inspect forensic lab notes, pinpoint origins on the Obsidian Atlas, and dial in the creation era.',
    instructions: [
      'Review the artifact photograph, material notes, and archival clues.',
      'Pinpoint the artifact’s geographic origin on the world map.',
      'Adjust the timeline scrubber to estimate its creation era and submit your recovery.',
    ],
    overview:
      'RELIC is a daily museum archaeology puzzle spanning 3000 BCE to 1900 CE. Each day brings five curated historical objects paired with forensic material notes so you can deduce both where an artifact was crafted and when in human history it originated.',
    strategyTips: [
      'Materials such as bronze, terracotta, celadon porcelain, obsidian, or gilded silver are strong clues to both region and century.',
      'Combine visual motifs and script clues with the archival lab summary before locking in your map pin and era.',
    ],
    image: 'https://minty.red/images/og/relic.png',
    isPublic: true,
  },
  roots: {
    slug: 'roots',
    path: '/roots',
    title: 'Roots | Surnames & Language Origins',
    shortTitle: 'Roots',
    tagline: 'Name where last names come from',
    description:
      'Trace 500+ global surnames back to their historic homelands, root languages, and meanings in Daily 6 Surnames or Endless Migration Streak.',
    instructions: [
      'Examine the featured surname and its linguistic or historical clues.',
      'Select the region or country of origin on the map.',
      'Build your Daily 6 score or test your knowledge in Endless Migration Streak.',
    ],
    overview:
      'Roots explores human geography and linguistics through 500+ global surnames. From patronymics and occupational names to topographic markers, each round traces how family names reflect historic languages and migration corridors.',
    strategyTips: [
      'Look for common suffixes and prefixes—such as -sen, -owski, -ez, -escu, Mac-, or Al-—to narrow the language family.',
      'When two neighboring countries share a linguistic root, use the historical clue to pinpoint the primary homeland.',
    ],
    image: 'https://minty.red/images/og/roots.png',
    isPublic: true,
  },
  ethnos: {
    slug: 'ethnos',
    path: '/ethnos',
    title: 'Ethnos | Micro Ethnoguesser & World Faces',
    shortTitle: 'Ethnos',
    tagline: 'Micro Ethnoguesser',
    description:
      'Examine regional composite portraits and pinpoint their ancestral home regions on the world map.',
    instructions: [
      'Study the composite portrait and regional cues.',
      'Drop your pin on the world map where the population originates.',
      'Score points based on geographic proximity across each round.',
    ],
    image: 'https://minty.red/images/og/ethnos.png',
    isPublic: false,
  },
  metro: {
    slug: 'metro',
    path: '/metro',
    title: 'Metro | Subway Map Reflex',
    shortTitle: 'METRO',
    tagline: 'Spot cities by their subway maps',
    description:
      'Identify world cities from stripped-down neon rapid transit network topologies under a 25-second countdown with speed bonuses.',
    instructions: [
      'Inspect the minimalist neon subway line topology.',
      'Choose the matching city before the 25-second timer expires.',
      'Answer quickly to stack speed bonuses and extend your streak.',
    ],
    image: 'https://minty.red/images/og/metro.png',
    isPublic: false,
  },
};

export function getRouteMetadata(slug) {
  if (!slug || slug === 'hub') return HUB_METADATA;
  if (slug === 'bearinglock' || slug === 'bearing_lock') return GAME_METADATA.bearings;
  if (slug === 'flaghex') return GAME_METADATA.flagship;
  return GAME_METADATA[slug] || HUB_METADATA;
}
