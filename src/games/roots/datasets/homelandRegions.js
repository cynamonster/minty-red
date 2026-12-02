// Real Natural Earth country & sub-national GeoJSON homeland regions and language-family macro-zones.
// Coordinates are [lng, lat] closed rings in WGS84.
import { ROOTS_COUNTRIES, ROOTS_SUBREGIONS } from './rootsGeo.js';

function collectPolygons(geom) {
  if (!geom) return [];
  if (geom.type === 'Polygon') return [geom.coordinates];
  if (geom.type === 'MultiPolygon') return geom.coordinates;
  return [];
}

function composeRegion(name, { countries = [], subregions = [] } = {}) {
  const polys = [];
  for (const code of countries) {
    polys.push(...collectPolygons(ROOTS_COUNTRIES[code]));
  }
  for (const key of subregions) {
    polys.push(...collectPolygons(ROOTS_SUBREGIONS[key]));
  }
  if (polys.length === 0) return null;
  const geometry =
    polys.length === 1
      ? { type: 'Polygon', coordinates: polys[0] }
      : { type: 'MultiPolygon', coordinates: polys };

  return {
    type: 'Feature',
    properties: { name },
    geometry,
  };
}

export const FAMILY_ZONES = {
  germanic: composeRegion('Germanic Zone', {
    countries: ['DEU', 'AUT', 'CHE', 'NLD', 'BEL', 'LUX', 'DNK', 'SWE', 'NOR', 'ISL', 'GBR'],
  }),
  slavic: composeRegion('Slavic Zone', {
    countries: ['POL', 'CZE', 'SVK', 'UKR', 'BLR', 'RUS', 'SVN', 'HRV', 'BIH', 'SRB', 'MNE', 'BGR', 'MKD'],
  }),
  romance: composeRegion('Romance Zone', {
    countries: ['FRA', 'ESP', 'PRT', 'ITA', 'ROU', 'MDA', 'BEL', 'CHE'],
  }),
  celtic: composeRegion('Celtic Fringe', {
    countries: ['IRL', 'IMN'],
    subregions: ['gb_scotland', 'gb_wales', 'gb_cornwall'],
  }),
  east_asian: composeRegion('East Asian Zone', {
    countries: ['CHN', 'JPN', 'KOR', 'PRK', 'TWN', 'MNG'],
  }),
  south_asian: composeRegion('South Asian Zone', {
    countries: ['IND', 'PAK', 'BGD', 'NPL', 'LKA', 'BTN'],
  }),
  semitic: composeRegion('Semitic & Maghreb Zone', {
    countries: [
      'SAU', 'YEM', 'OMN', 'ARE', 'QAT', 'BHR', 'KWT', 'IRQ', 'SYR', 'LBN', 'JOR',
      'ISR', 'PSX', 'EGY', 'LBY', 'TUN', 'DZA', 'MAR', 'ETH', 'ERI',
    ],
  }),
  african: composeRegion('Sub-Saharan African Zone', {
    countries: [
      'NGA', 'GHA', 'SEN', 'MLI', 'GIN', 'NER', 'CIV', 'BFA', 'TGO', 'BEN', 'CMR',
      'KEN', 'TZA', 'UGA', 'RWA', 'ZAF', 'ZWE', 'SWZ', 'MWI', 'ZMB', 'MOZ', 'AGO',
      'NAM', 'BWA', 'MDG', 'COD', 'COG', 'ETH', 'ERI', 'SOM', 'SDN',
    ],
  }),
  hellenic: composeRegion('Hellenic & Aegean Zone', {
    countries: ['GRC', 'CYP', 'CYN'],
  }),
  turkic_persian: composeRegion('Turkic & Persian Zone', {
    countries: ['TUR', 'IRN', 'AZE', 'KAZ', 'UZB', 'TKM', 'KGZ', 'TJK', 'AFG'],
  }),
  southeast_asian: composeRegion('Southeast Asian Zone', {
    countries: ['VNM', 'THA', 'MMR', 'KHM', 'LAO', 'MYS', 'IDN', 'PHL', 'SGP', 'BRN'],
  }),
  finno_ugric_baltic: composeRegion('Finno-Ugric & Baltic Zone', {
    countries: ['FIN', 'EST', 'LVA', 'LTU', 'HUN'],
  }),
  latin_indigenous: composeRegion('Indigenous Americas Zone', {
    countries: ['MEX', 'GTM', 'PER', 'BOL', 'ECU', 'COL', 'CHL', 'ARG', 'BRA', 'PRY', 'VEN'],
  }),
  caucasian: composeRegion('Caucasian Zone', {
    countries: ['GEO', 'ARM', 'AZE'],
  }),
  pacific: composeRegion('Polynesian & Pacific Zone', {
    countries: ['NZL', 'WSM', 'FJI'],
    subregions: ['us_hawaii'],
  }),
};

export const HOMELAND_REGIONS = {
  // Multi-country & cultural merges
  alpine_germanic: composeRegion('Alpine & Southern Germany (DE / AT / CH)', {
    countries: ['DEU', 'AUT', 'CHE'],
  }),
  lowlands: composeRegion('Low Countries (Netherlands & Belgium)', {
    countries: ['NLD', 'BEL'],
  }),
  iberia_shared: composeRegion('Iberian Peninsula (Spain & Portugal)', {
    countries: ['ESP', 'PRT'],
  }),
  cyprus: composeRegion('Cyprus', {
    countries: ['CYP', 'CYN'],
  }),
  south_slavic_west: composeRegion('Western Balkans (Slovenia, Croatia & Bosnia)', {
    countries: ['SVN', 'HRV', 'BIH'],
  }),
  pan_bengal: composeRegion('Bengal (West Bengal & Bangladesh)', {
    countries: ['BGD'],
    subregions: ['in_bengal'],
  }),
  levant_core: composeRegion('Levant (Lebanon, Syria & Palestine)', {
    countries: ['LBN', 'SYR', 'PSX'],
  }),
  swahili_coast: composeRegion('Swahili Coast (Tanzania & Kenya)', {
    countries: ['TZA', 'KEN'],
  }),
  maghreb: composeRegion('Maghreb (Morocco & Algeria)', {
    countries: ['MAR', 'DZA'],
  }),

  // Sub-national regions for huge countries + Great Britain
  ru_muscovy: composeRegion('Muscovy & Upper Volga (Russia)', { subregions: ['ru_muscovy'] }),
  ru_novgorod: composeRegion('Novgorod & Northwestern Russia', { subregions: ['ru_novgorod'] }),
  ru_volga: composeRegion('Volga Basin (Russia)', { subregions: ['ru_volga'] }),

  cn_central_plains: composeRegion('Central Plains (Henan / Shaanxi / Shanxi)', { subregions: ['cn_central_plains'] }),
  cn_north: composeRegion('North China Plain (Shandong / Hebei)', { subregions: ['cn_north'] }),
  cn_jiangnan: composeRegion('Jiangnan (Zhejiang / Jiangxi / Jiangsu)', { subregions: ['cn_jiangnan'] }),
  cn_lingnan: composeRegion('Lingnan (Guangdong / Fujian / Guangxi)', { subregions: ['cn_lingnan'] }),

  in_punjab: composeRegion('Punjab & Haryana (India)', { subregions: ['in_punjab'] }),
  in_gujarat: composeRegion('Gujarat (India)', { subregions: ['in_gujarat'] }),
  in_maharashtra: composeRegion('Maharashtra (India)', { subregions: ['in_maharashtra'] }),
  in_bengal: composeRegion('West Bengal & Assam (India)', { subregions: ['in_bengal'] }),
  in_tamil: composeRegion('Tamil Nadu (India)', { subregions: ['in_tamil'] }),
  in_kerala: composeRegion('Kerala (India)', { subregions: ['in_kerala'] }),
  in_deccan: composeRegion('Deccan / Telangana & Andhra (India)', { subregions: ['in_deccan'] }),
  in_rajasthan: composeRegion('Rajasthan (India)', { subregions: ['in_rajasthan'] }),
  in_gangetic: composeRegion('Indo-Gangetic Plain (UP / Bihar / Uttarakhand)', { subregions: ['in_gangetic'] }),

  br_bahia: composeRegion('Bahia & Northeast Coast (Brazil)', { subregions: ['br_bahia'] }),
  us_hawaii: composeRegion('Hawaiian Islands', { subregions: ['us_hawaii'] }),

  gb_england: composeRegion('England', { subregions: ['gb_england'] }),
  gb_scotland: composeRegion('Scotland', { subregions: ['gb_scotland'] }),
  gb_wales: composeRegion('Wales', { subregions: ['gb_wales'] }),
  gb_cornwall: composeRegion('Cornwall', { subregions: ['gb_cornwall'] }),
};

// Register single-country regions for every country in ROOTS_COUNTRIES
const COUNTRY_LABELS = {
  DEU: 'Germany', AUT: 'Austria', CHE: 'Switzerland', NLD: 'Netherlands', BEL: 'Belgium',
  DNK: 'Denmark', SWE: 'Sweden', NOR: 'Norway', ISL: 'Iceland',
  POL: 'Poland', CZE: 'Czechia', SVK: 'Slovakia', UKR: 'Ukraine', BLR: 'Belarus',
  SVN: 'Slovenia', HRV: 'Croatia', BIH: 'Bosnia & Herzegovina', SRB: 'Serbia', MNE: 'Montenegro', BGR: 'Bulgaria',
  FRA: 'France', ESP: 'Spain', PRT: 'Portugal', ITA: 'Italy', ROU: 'Romania',
  IRL: 'Ireland', IMN: 'Isle of Man',
  JPN: 'Japan', KOR: 'Korea', MNG: 'Mongolia',
  PAK: 'Pakistan', NPL: 'Nepal', BGD: 'Bangladesh', LKA: 'Sri Lanka',
  SAU: 'Arabian Peninsula (Saudi Arabia)', IRQ: 'Iraq', SYR: 'Syria', LBN: 'Lebanon',
  PSX: 'Palestine', ISR: 'Israel', EGY: 'Egypt', MAR: 'Morocco', DZA: 'Algeria',
  QAT: 'Qatar', ARE: 'United Arab Emirates', OMN: 'Oman', ETH: 'Ethiopia', ERI: 'Eritrea',
  NGA: 'Nigeria', GHA: 'Ghana', KEN: 'Kenya', TZA: 'Tanzania', SEN: 'Senegal',
  ZAF: 'South Africa', ZWE: 'Zimbabwe', GIN: 'Guinea', SWZ: 'Eswatini', MLI: 'Mali',
  MDG: 'Madagascar', MWI: 'Malawi', NER: 'Niger',
  GRC: 'Greece', TUR: 'Turkey', IRN: 'Iran', KAZ: 'Kazakhstan', UZB: 'Uzbekistan',
  AZE: 'Azerbaijan', GEO: 'Georgia', ARM: 'Armenia', ALB: 'Albania',
  VNM: 'Vietnam', THA: 'Thailand', MYS: 'Malaysia', MMR: 'Myanmar', KHM: 'Cambodia',
  IDN: 'Indonesia', PHL: 'Philippines',
  FIN: 'Finland', HUN: 'Hungary', EST: 'Estonia', LVA: 'Latvia', LTU: 'Lithuania',
  PER: 'Peru', MEX: 'Mexico', BOL: 'Bolivia', CHL: 'Chile',
  NZL: 'Aotearoa / New Zealand', WSM: 'Samoa', FJI: 'Fiji',
  BHR: 'Bahrain', KWT: 'Kuwait', LBY: 'Libya', SDN: 'Sudan', YEM: 'Yemen', JOR: 'Jordan', TUN: 'Tunisia',
  AFG: 'Afghanistan', TKM: 'Turkmenistan', KGZ: 'Kyrgyzstan', TJK: 'Tajikistan',
  BTN: 'Bhutan', TWN: 'Taiwan', LAO: 'Laos',
  ZMB: 'Zambia', BWA: 'Botswana', NAM: 'Namibia', MOZ: 'Mozambique', AGO: 'Angola', COD: 'DR Congo',
  CIV: 'Côte d\'Ivoire', BFA: 'Burkina Faso', RWA: 'Rwanda', UGA: 'Uganda', CMR: 'Cameroon', SOM: 'Somalia',
  ARG: 'Argentina', COL: 'Colombia', ECU: 'Ecuador', HTI: 'Haiti', JAM: 'Jamaica', GTM: 'Guatemala', PRY: 'Paraguay',
  MDA: 'Moldova', LUX: 'Luxembourg', MLT: 'Malta', MKD: 'North Macedonia',
};

for (const code of Object.keys(ROOTS_COUNTRIES)) {
  const key = `country_${code}`;
  if (!HOMELAND_REGIONS[key]) {
    HOMELAND_REGIONS[key] = composeRegion(COUNTRY_LABELS[code] || code, { countries: [code] });
  }
}

function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInGeometry(lng, lat, geom) {
  if (!geom) return false;
  if (geom.type === 'Polygon') return pointInRing(lng, lat, geom.coordinates[0]);
  if (geom.type === 'MultiPolygon') {
    return geom.coordinates.some((poly) => pointInRing(lng, lat, poly[0]));
  }
  return false;
}

function getFamilyZoneKey(origin = '') {
  const o = origin.toLowerCase();
  if (o.includes('celtic')) return 'celtic';
  if (o.includes('germanic')) return 'germanic';
  if (o.includes('slavic')) return 'slavic';
  if (o.includes('romance')) return 'romance';
  if (o.includes('east asian') || o.includes('mongolic')) return 'east_asian';
  if (o.includes('south asian')) return 'south_asian';
  if (o.includes('semitic')) return 'semitic';
  if (o.includes('african')) return 'african';
  if (o.includes('hellenic')) return 'hellenic';
  if (o.includes('turkic') || o.includes('persian') || o.includes('balkan')) return 'turkic_persian';
  if (o.includes('southeast asian')) return 'southeast_asian';
  if (o.includes('finno') || o.includes('baltic')) return 'finno_ugric_baltic';
  if (o.includes('indigenous') || o.includes('latin')) return 'latin_indigenous';
  if (o.includes('caucasian')) return 'caucasian';
  if (o.includes('pacific') || o.includes('polynesian')) return 'pacific';
  return 'germanic';
}

/**
 * Resolves the GeoJSON homeland region and broader language-family zone for a surname.
 */
export function getRegionGeoJsonForSurname(surname) {
  if (!surname) {
    return { homelandGeoJson: null, familyGeoJson: null, regionName: '' };
  }

  const familyKey = getFamilyZoneKey(surname.origin);
  const familyGeoJson = FAMILY_ZONES[familyKey] || null;

  if (surname.regionId && HOMELAND_REGIONS[surname.regionId]) {
    const feat = HOMELAND_REGIONS[surname.regionId];
    return {
      homelandGeoJson: feat,
      familyGeoJson,
      regionName: feat.properties.name,
    };
  }

  // Fallback: match sub-national region first, then country polygon containing [lng, lat]
  for (const key of Object.keys(ROOTS_SUBREGIONS)) {
    if (HOMELAND_REGIONS[key] && pointInGeometry(surname.lng, surname.lat, HOMELAND_REGIONS[key].geometry)) {
      return {
        homelandGeoJson: HOMELAND_REGIONS[key],
        familyGeoJson,
        regionName: HOMELAND_REGIONS[key].properties.name,
      };
    }
  }

  for (const [code, geom] of Object.entries(ROOTS_COUNTRIES)) {
    if (pointInGeometry(surname.lng, surname.lat, geom)) {
      const feat = HOMELAND_REGIONS[`country_${code}`];
      if (feat) {
        return {
          homelandGeoJson: feat,
          familyGeoJson,
          regionName: feat.properties.name,
        };
      }
    }
  }

  return {
    homelandGeoJson: null,
    familyGeoJson,
    regionName: surname.homeland,
  };
}
