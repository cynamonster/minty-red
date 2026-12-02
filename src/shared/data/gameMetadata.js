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
