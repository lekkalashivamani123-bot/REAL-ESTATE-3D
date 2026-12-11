export type TowerId = 'north' | 'south';
export type LightingPreset = 'day' | 'sunset' | 'night';
export type AvailabilityStatus = 'Available' | 'Reserved' | 'Sold';

export interface RoomBlueprint {
  id: string;
  name: string;
  dimensions: string;
  areaSqm: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'living' | 'kitchen' | 'bedroom' | 'bath' | 'balcony' | 'foyer' | 'study';
}

export interface ApartmentUnit {
  id: string;
  unitCode: string;
  towerId: TowerId;
  towerName: string;
  level: number;
  slotIndex: number; // 0..3 around the floor plate
  type: string;
  bedrooms: number;
  bathrooms: number;
  balconies: number;
  interiorSqm: number;
  balconySqm: number;
  totalSqm: number;
  ceilingHeightM: number;
  orientation: string;
  availability: AvailabilityStatus;
  priceDisplay: string;
  summary: string;
  rooms: RoomBlueprint[];
  // 3D floor-plate quadrant bounds in local tower floor coordinates
  quadrant: {
    x: number;
    z: number;
    w: number;
    d: number;
    balconySide: 'north' | 'south' | 'east' | 'west';
  };
}

export interface FloorData {
  towerId: TowerId;
  towerName: string;
  level: number;
  label: string;
  elevationM: number;
  apartments: ApartmentUnit[];
}

export interface TourRoom {
  id: string;
  label: string;
  subtitle: string;
  imageUrl: string;
  fallbackGradient: [string, string, string];
  initialYaw: number;
  highlights: { label: string; detail: string; yaw: number; pitch: number }[];
}

export const PROJECT_INFO = {
  name: 'Vespera',
  fullName: 'Vespera Residences',
  tagline: 'Sculpted coastal residences suspended between harbour light and private sky gardens.',
  location: 'Port Aurelia Harbourfront · Parcel 04',
  completion: 'Q4 2027',
  architect: 'Atelier Kaelen & Partners',
};

export const TOUR_ROOMS: TourRoom[] = [
  {
    id: 'living-kitchen',
    label: 'Living & Kitchen',
    subtitle: 'Double-aspect harbour salon with honed travertine island and oak herringbone joinery',
    imageUrl: '/src/assets/images/pano_living_kitchen_1796889386090.jpg',
    fallbackGradient: ['#2B2723', '#6E5A47', '#C8A985'],
    initialYaw: 0.15,
    highlights: [
      { label: 'Travertine Island', detail: '3.8m monolithic Roman travertine waterfall bench', yaw: 0.55, pitch: -0.15 },
      { label: 'Low-Iron Glazing', detail: '3.2m acoustic floor-to-ceiling sliding glass wall', yaw: -0.65, pitch: 0.05 },
      { label: 'Cove Illumination', detail: '2700K recessed architectural ceiling perimeter light', yaw: 0.0, pitch: 0.42 },
    ],
  },
  {
    id: 'primary-suite',
    label: 'Primary Suite',
    subtitle: 'Corner bedroom sanctuary with fluted American walnut paneling and twilight ocean views',
    imageUrl: '/src/assets/images/pano_primary_suite_1796889385510.jpg',
    fallbackGradient: ['#141821', '#2B3547', '#8E7358'],
    initialYaw: -0.1,
    highlights: [
      { label: 'Fluted Walnut Wall', detail: 'Acoustic solid walnut slats with integrated reading sconces', yaw: -0.35, pitch: 0.02 },
      { label: 'Corner Horizon Glass', detail: 'Frameless 270° sunset exposure over the outer harbour', yaw: 0.28, pitch: 0.05 },
      { label: 'Ensuite Spa', detail: 'Sculpted soaking tub and book-matched Calacatta marble', yaw: 1.15, pitch: -0.05 },
    ],
  },
  {
    id: 'private-loggia',
    label: 'Private Loggia',
    subtitle: 'Deep recessed limestone sky terrace with linear hearth and coastal olive planters',
    imageUrl: '/src/assets/images/pano_loggia_terrace_1796889386024.jpg',
    fallbackGradient: ['#101B29', '#2C3F57', '#C49A6C'],
    initialYaw: 0.0,
    highlights: [
      { label: 'Linear Stone Hearth', detail: 'Weather-shielded architectural gas fireplace for evening dining', yaw: -0.75, pitch: -0.12 },
      { label: 'Limestone Decking', detail: 'Continuously leveled zero-threshold indoor-outdoor pavers', yaw: 0.0, pitch: -0.35 },
      { label: 'Harbour Overlook', detail: 'Laminated low-iron glass balustrade with bronze cap rail', yaw: 0.85, pitch: 0.02 },
    ],
  },
];

export const TOWER_CONFIG: Record<
  TowerId,
  {
    id: TowerId;
    name: string;
    minLevel: number;
    maxLevel: number;
    subtitle: string;
  }
> = {
  north: {
    id: 'north',
    name: 'North Tower',
    minLevel: 2,
    maxLevel: 24,
    subtitle: '24 Levels · Harbour & Horizon Crown',
  },
  south: {
    id: 'south',
    name: 'South Tower',
    minLevel: 2,
    maxLevel: 18,
    subtitle: '18 Levels · Promenade & Garden Terraces',
  },
};

interface UnitTemplate {
  slotIndex: number;
  suffix: string;
  type: string;
  bedrooms: number;
  bathrooms: number;
  balconies: number;
  interiorSqm: number;
  balconySqm: number;
  orientation: string;
  basePriceEur: number;
  summary: string;
  quadrant: ApartmentUnit['quadrant'];
  rooms: RoomBlueprint[];
}

const STANDARD_TEMPLATES: UnitTemplate[] = [
  {
    slotIndex: 0,
    suffix: 'A',
    type: '3 Bed Corner',
    bedrooms: 3,
    bathrooms: 3,
    balconies: 2,
    interiorSqm: 168,
    balconySqm: 34,
    orientation: 'South-West Harbour',
    basePriceEur: 2450000,
    summary:
      'Dual-aspect corner residence anchored by a 7.4m harbourfront salon, waterfall travertine kitchen, and wraparound sunset loggia.',
    quadrant: { x: -4.2, z: 3.1, w: 7.4, d: 5.2, balconySide: 'south' },
    rooms: [
      { id: 'foyer', name: 'Gallery Foyer', dimensions: '3.2 × 2.4 m', areaSqm: 8, x: 30, y: 210, w: 90, h: 65, kind: 'foyer' },
      { id: 'living', name: 'Living & Dining', dimensions: '7.4 × 5.2 m', areaSqm: 44, x: 120, y: 170, w: 230, h: 145, kind: 'living' },
      { id: 'kitchen', name: 'Open Kitchen', dimensions: '4.6 × 3.4 m', areaSqm: 18, x: 350, y: 170, w: 120, h: 110, kind: 'kitchen' },
      { id: 'primary', name: 'Primary Suite', dimensions: '5.2 × 4.4 m', areaSqm: 26, x: 30, y: 40, w: 170, h: 130, kind: 'bedroom' },
      { id: 'ensuite', name: 'Primary Bath', dimensions: '3.6 × 2.6 m', areaSqm: 11, x: 200, y: 40, w: 100, h: 90, kind: 'bath' },
      { id: 'bed2', name: 'Bedroom 2', dimensions: '4.2 × 3.6 m', areaSqm: 16, x: 300, y: 40, w: 135, h: 130, kind: 'bedroom' },
      { id: 'bed3', name: 'Bedroom 3 / Study', dimensions: '3.8 × 3.4 m', areaSqm: 14, x: 435, y: 40, w: 115, h: 130, kind: 'study' },
      { id: 'bath2', name: 'Guest Bath', dimensions: '2.8 × 2.4 m', areaSqm: 8, x: 470, y: 170, w: 80, h: 110, kind: 'bath' },
      { id: 'balcony1', name: 'Harbour Loggia', dimensions: '9.8 × 2.8 m', areaSqm: 24, x: 120, y: 315, w: 350, h: 65, kind: 'balcony' },
      { id: 'balcony2', name: 'West Terrace', dimensions: '3.6 × 2.4 m', areaSqm: 10, x: 30, y: 275, w: 90, h: 105, kind: 'balcony' },
    ],
  },
  {
    slotIndex: 1,
    suffix: 'B',
    type: '2 Bed Harbour',
    bedrooms: 2,
    bathrooms: 2,
    balconies: 1,
    interiorSqm: 124,
    balconySqm: 22,
    orientation: 'South-East Marina',
    basePriceEur: 1790000,
    summary:
      'Sun-drenched lateral apartment framing morning light over the yacht basin with split bedroom wings for complete privacy.',
    quadrant: { x: 4.2, z: 3.1, w: 7.4, d: 5.2, balconySide: 'east' },
    rooms: [
      { id: 'foyer', name: 'Entry Vestibule', dimensions: '2.8 × 2.2 m', areaSqm: 7, x: 40, y: 185, w: 85, h: 75, kind: 'foyer' },
      { id: 'living', name: 'Harbour Salon', dimensions: '6.6 × 4.8 m', areaSqm: 34, x: 125, y: 155, w: 220, h: 150, kind: 'living' },
      { id: 'kitchen', name: 'Chef Kitchen', dimensions: '4.2 × 3.0 m', areaSqm: 15, x: 345, y: 155, w: 125, h: 115, kind: 'kitchen' },
      { id: 'primary', name: 'Primary Suite', dimensions: '4.8 × 4.1 m', areaSqm: 22, x: 40, y: 45, w: 175, h: 110, kind: 'bedroom' },
      { id: 'ensuite', name: 'Ensuite Bath', dimensions: '3.2 × 2.4 m', areaSqm: 9, x: 215, y: 45, w: 105, h: 110, kind: 'bath' },
      { id: 'bed2', name: 'Bedroom 2', dimensions: '4.1 × 3.5 m', areaSqm: 16, x: 320, y: 45, w: 150, h: 110, kind: 'bedroom' },
      { id: 'bath2', name: 'Bath 2', dimensions: '2.8 × 2.2 m', areaSqm: 7, x: 470, y: 45, w: 80, h: 110, kind: 'bath' },
      { id: 'balcony', name: 'Marina Balcony', dimensions: '8.4 × 2.6 m', areaSqm: 22, x: 125, y: 305, w: 345, h: 65, kind: 'balcony' },
    ],
  },
  {
    slotIndex: 2,
    suffix: 'C',
    type: '2 Bed Garden',
    bedrooms: 2,
    bathrooms: 2,
    balconies: 2,
    interiorSqm: 118,
    balconySqm: 19,
    orientation: 'North-West Courtyard',
    basePriceEur: 1620000,
    summary:
      'Quiet botanical residence overlooking the cypress podium gardens with an expansive dining loggia and bespoke oak joinery.',
    quadrant: { x: -4.2, z: -3.1, w: 7.4, d: 5.2, balconySide: 'west' },
    rooms: [
      { id: 'foyer', name: 'Foyer', dimensions: '2.6 × 2.2 m', areaSqm: 6, x: 40, y: 170, w: 80, h: 80, kind: 'foyer' },
      { id: 'living', name: 'Garden Living', dimensions: '6.2 × 4.6 m', areaSqm: 31, x: 120, y: 160, w: 220, h: 145, kind: 'living' },
      { id: 'kitchen', name: 'Kitchen & Bar', dimensions: '3.9 × 2.9 m', areaSqm: 14, x: 340, y: 160, w: 120, h: 115, kind: 'kitchen' },
      { id: 'primary', name: 'Primary Suite', dimensions: '4.6 × 3.9 m', areaSqm: 20, x: 40, y: 45, w: 170, h: 115, kind: 'bedroom' },
      { id: 'ensuite', name: 'Primary Bath', dimensions: '3.0 × 2.4 m', areaSqm: 8, x: 210, y: 45, w: 95, h: 115, kind: 'bath' },
      { id: 'bed2', name: 'Bedroom 2', dimensions: '3.9 × 3.4 m', areaSqm: 15, x: 305, y: 45, w: 155, h: 115, kind: 'bedroom' },
      { id: 'bath2', name: 'Shower Room', dimensions: '2.5 × 2.2 m', areaSqm: 6, x: 460, y: 45, w: 85, h: 115, kind: 'bath' },
      { id: 'balcony1', name: 'Cypress Loggia', dimensions: '6.4 × 2.2 m', areaSqm: 13, x: 120, y: 305, w: 280, h: 60, kind: 'balcony' },
      { id: 'balcony2', name: 'Morning Juliet', dimensions: '2.8 × 2.1 m', areaSqm: 6, x: 400, y: 305, w: 145, h: 60, kind: 'balcony' },
    ],
  },
  {
    slotIndex: 3,
    suffix: 'D',
    type: '1 Bed Atelier',
    bedrooms: 1,
    bathrooms: 1,
    balconies: 1,
    interiorSqm: 82,
    balconySqm: 14,
    orientation: 'North-East Skyline',
    basePriceEur: 1120000,
    summary:
      'Architectural pied-à-terre crafted with continuous oak flooring, concealed pantry wall, and skyline loggia.',
    quadrant: { x: 4.2, z: -3.1, w: 7.4, d: 5.2, balconySide: 'north' },
    rooms: [
      { id: 'foyer', name: 'Entry Gallery', dimensions: '2.4 × 2.0 m', areaSqm: 5, x: 60, y: 170, w: 80, h: 80, kind: 'foyer' },
      { id: 'living', name: 'Atelier Living', dimensions: '5.8 × 4.4 m', areaSqm: 28, x: 140, y: 160, w: 225, h: 145, kind: 'living' },
      { id: 'kitchen', name: 'Linear Kitchen', dimensions: '3.8 × 2.6 m', areaSqm: 12, x: 365, y: 160, w: 140, h: 115, kind: 'kitchen' },
      { id: 'primary', name: 'Bedroom Suite', dimensions: '4.5 × 3.8 m', areaSqm: 19, x: 60, y: 45, w: 215, h: 115, kind: 'bedroom' },
      { id: 'ensuite', name: 'Marble Bath', dimensions: '3.4 × 2.6 m', areaSqm: 10, x: 275, y: 45, w: 125, h: 115, kind: 'bath' },
      { id: 'study', name: 'Dressing / Study', dimensions: '3.0 × 2.4 m', areaSqm: 8, x: 400, y: 45, w: 105, h: 115, kind: 'study' },
      { id: 'balcony', name: 'Skyline Terrace', dimensions: '6.2 × 2.3 m', areaSqm: 14, x: 140, y: 305, w: 365, h: 65, kind: 'balcony' },
    ],
  },
];

function computeAvailability(towerId: TowerId, level: number, slotIndex: number): AvailabilityStatus {
  const hash = (towerId === 'north' ? 17 : 31) + level * 7 + slotIndex * 13;
  // Make most mid/high showcase levels available so visitors can freely book, while keeping realistic market mix
  if (level === 10 || level === 12 || level === 18 || level === 24) {
    if (slotIndex === 3 && level === 10) return 'Reserved';
    return 'Available';
  }
  const mod = hash % 10;
  if (mod <= 5) return 'Available';
  if (mod <= 7) return 'Reserved';
  return 'Sold';
}

function formatEur(value: number): string {
  return new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function getFloorElevationM(level: number): number {
  // Podium height = 6.5m, residential levels each 3.6m tall
  return 6.5 + (level - 2) * 3.6;
}

export function buildFloorData(towerId: TowerId, level: number): FloorData {
  const cfg = TOWER_CONFIG[towerId];
  const isPenthouse = level >= cfg.maxLevel - 1;
  const elevationM = getFloorElevationM(level);

  const apartments: ApartmentUnit[] = STANDARD_TEMPLATES.map((tpl) => {
    const levelPremium = 1 + (level - 2) * 0.022;
    const towerFactor = towerId === 'north' ? 1.08 : 1.0;
    const penthouseAreaBoost = isPenthouse ? 1.22 : 1.0;
    const interiorSqm = Math.round(tpl.interiorSqm * penthouseAreaBoost);
    const balconySqm = Math.round(tpl.balconySqm * (isPenthouse ? 1.35 : 1.0));
    const totalSqm = interiorSqm + balconySqm;
    const price = Math.round((tpl.basePriceEur * levelPremium * towerFactor) / 10000) * 10000;
    const type = isPenthouse
      ? tpl.bedrooms >= 3
        ? 'Penthouse Sky Villa'
        : tpl.bedrooms === 2
          ? 'Penthouse Residence'
          : 'Crown Atelier'
      : tpl.type;

    return {
      id: `${towerId}-${level}-${tpl.suffix}`,
      unitCode: `${towerId === 'north' ? 'N' : 'S'}-${String(level).padStart(2, '0')}${tpl.suffix}`,
      towerId,
      towerName: cfg.name,
      level,
      slotIndex: tpl.slotIndex,
      type,
      bedrooms: tpl.bedrooms,
      bathrooms: tpl.bathrooms,
      balconies: tpl.balconies,
      interiorSqm,
      balconySqm,
      totalSqm,
      ceilingHeightM: isPenthouse ? 3.8 : 3.2,
      orientation: tpl.orientation,
      availability: computeAvailability(towerId, level, tpl.slotIndex),
      priceDisplay: formatEur(price),
      summary: tpl.summary,
      rooms: tpl.rooms,
      quadrant: tpl.quadrant,
    };
  });

  return {
    towerId,
    towerName: cfg.name,
    level,
    label: `Level ${level}`,
    elevationM,
    apartments,
  };
}

export function getAllFloorsForTower(towerId: TowerId): FloorData[] {
  const cfg = TOWER_CONFIG[towerId];
  const floors: FloorData[] = [];
  for (let level = cfg.maxLevel; level >= cfg.minLevel; level--) {
    floors.push(buildFloorData(towerId, level));
  }
  return floors;
}
