import { MONTHS_METADATA, MonthMetadata, SupportedLocale } from '@folio12/almanac-core';

export interface BookArtPair {
  coverUri: string;
  spineUri: string;
  coverSvgInner: string;
}

export interface MonthPalette {
  bg: string;
  border: string;
  foil: string;
  accent: string;
  tagBg: string;
  tagText: string;
}

export const MONTH_PALETTES: MonthPalette[] = [
  // 0: Jan - Deep Oxford Slate
  { bg: '#1C2833', border: '#2E4053', foil: '#F2F4F4', accent: '#5DADE2', tagBg: '#0E171E', tagText: '#5DADE2' },
  // 1: Feb - Royal Amethyst Plum
  { bg: '#341539', border: '#51235A', foil: '#F5EEF8', accent: '#C39BD3', tagBg: '#1D0A21', tagText: '#D7BDE2' },
  // 2: Mar - Archival Forest Emerald
  { bg: '#143823', border: '#1E5638', foil: '#EAFaf1', accent: '#58D68D', tagBg: '#0B2215', tagText: '#58D68D' },
  // 3: Apr - Mediterranean Peacock Teal
  { bg: '#113F48', border: '#1B5E6B', foil: '#E8F8F5', accent: '#48C9B0', tagBg: '#09262C', tagText: '#76D7C4' },
  // 4: May - Imperial Crimson Ruby
  { bg: '#4A1521', border: '#6E1F31', foil: '#FDEDEC', accent: '#EC7063', tagBg: '#2D0B13', tagText: '#F1948A' },
  // 5: Jun - Rich Cognac Amber
  { bg: '#5E380E', border: '#7D4D18', foil: '#FEF9E7', accent: '#F4D03F', tagBg: '#382006', tagText: '#F7DC6F' },
  // 6: Jul - Royal Ultramarine Blue
  { bg: '#152C5B', border: '#1F3E7C', foil: '#EBF5FB', accent: '#5DADE2', tagBg: '#0B1936', tagText: '#85C1E9' },
  // 7: Aug - Tuscan Terracotta Ochre
  { bg: '#5D2B15', border: '#7B3B1F', foil: '#FBEEE6', accent: '#E59866', tagBg: '#36180B', tagText: '#EDBB99' },
  // 8: Sep - Antique Olive Moss
  { bg: '#333D18', border: '#4C5B26', foil: '#F9FBE7', accent: '#C0CA33', tagBg: '#1D240C', tagText: '#DCE775' },
  // 9: Oct - Burnt Russet Crimson
  { bg: '#542217', border: '#743224', foil: '#FBEEE6', accent: '#F08080', tagBg: '#2F110B', tagText: '#F5B7B1' },
  // 10: Nov - Nordic Storm Steel
  { bg: '#253238', border: '#37474F', foil: '#ECEFF1', accent: '#90A4AE', tagBg: '#151C20', tagText: '#B0BEC5' },
  // 11: Dec - Archival Obsidian Onyx & Pure Gold
  { bg: '#181716', border: '#2C2B29', foil: '#FFFDF9', accent: '#D4AF37', tagBg: '#0D0C0B', tagText: '#E5C158' },
];

const artCache = new Map<string, BookArtPair>();

function escXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Minimalist, elegant geometric centerpiece emblems (clean, calm, uncluttered).
 * Center is at (0, 0) inside a 180x180 circle frame.
 */
function buildMinimalEmblem(monthIndex: number, foil: string, accent: string): string {
  switch (monthIndex) {
    case 0: // Jan: 8-Pointed Star & Glacial Horizon
      return `
        <circle r="72" fill="none" stroke="${foil}" stroke-opacity="0.25" stroke-width="1.2"/>
        <circle r="60" fill="none" stroke="${accent}" stroke-width="1.5" stroke-dasharray="4 4"/>
        <polygon points="0,-48 10,-12 48,0 10,12 0,48 -10,12 -48,0 -10,-12" fill="${accent}"/>
        <polygon points="0,-28 6,-7 28,0 6,7 0,28 -6,7 -28,0 -6,-7" fill="${foil}"/>
        <circle r="4" fill="${foil}"/>
      `;
    case 1: // Feb: Crescent Moon & Diamond Crystal
      return `
        <circle r="72" fill="none" stroke="${foil}" stroke-opacity="0.25" stroke-width="1.2"/>
        <path d="M 0,-44 A 44,44 0 1,0 0,44 A 32,32 0 1,1 0,-44 Z" fill="${accent}"/>
        <polygon points="18,-18 30,0 18,18 6,0" fill="${foil}"/>
        <circle cx="18" cy="0" r="3" fill="${accent}"/>
      `;
    case 2: // Mar: Concentric Equinox Rings
      return `
        <circle r="72" fill="none" stroke="${foil}" stroke-opacity="0.25" stroke-width="1.2"/>
        <circle r="52" fill="none" stroke="${accent}" stroke-width="2"/>
        <circle r="32" fill="none" stroke="${foil}" stroke-width="1.5" stroke-dasharray="3 3"/>
        <line x1="-72" y1="0" x2="72" y2="0" stroke="${foil}" stroke-opacity="0.5" stroke-width="1.2"/>
        <line x1="0" y1="-72" x2="0" y2="72" stroke="${foil}" stroke-opacity="0.5" stroke-width="1.2"/>
        <circle r="12" fill="${accent}"/>
        <circle r="5" fill="${foil}"/>
      `;
    case 3: // Apr: Geometric Seedling & Arc
      return `
        <circle r="72" fill="none" stroke="${foil}" stroke-opacity="0.25" stroke-width="1.2"/>
        <path d="M-44,38 A44,44 0 0,1 44,38" fill="none" stroke="${accent}" stroke-width="2"/>
        <line x1="0" y1="38" x2="0" y2="-32" stroke="${foil}" stroke-width="2"/>
        <path d="M0,8 C-24,2 -32,-20 -10,-32 C-2,-18 -1,-2 0,8 Z" fill="${accent}"/>
        <path d="M0,-4 C24,-10 32,-32 10,-44 C2,-30 1,-14 0,-4 Z" fill="${foil}"/>
      `;
    case 4: // May: Radiant Sunburst Medallion
      return `
        <circle r="72" fill="none" stroke="${foil}" stroke-opacity="0.25" stroke-width="1.2"/>
        <rect x="-44" y="-44" width="88" height="88" rx="4" fill="none" stroke="${accent}" stroke-width="1.5"/>
        <g stroke="${foil}" stroke-width="1.5">
          <line x1="0" y1="-56" x2="0" y2="-44"/>
          <line x1="0" y1="44" x2="0" y2="56"/>
          <line x1="-56" y1="0" x2="-44" y2="0"/>
          <line x1="44" y1="0" x2="56" y2="0"/>
        </g>
        <circle r="26" fill="${accent}"/>
        <circle r="9" fill="${foil}"/>
      `;
    case 5: // Jun: Solstice Meridian Arc
      return `
        <circle r="72" fill="none" stroke="${foil}" stroke-opacity="0.25" stroke-width="1.2"/>
        <path d="M-52,24 A52,52 0 0,1 52,24" fill="none" stroke="${accent}" stroke-width="2.5"/>
        <circle cx="0" cy="-24" r="24" fill="${accent}"/>
        <circle cx="0" cy="-24" r="10" fill="${foil}"/>
        <line x1="-60" y1="24" x2="60" y2="24" stroke="${foil}" stroke-width="1.5"/>
      `;
    case 6: // Jul: Solar Horizon
      return `
        <circle r="72" fill="none" stroke="${foil}" stroke-opacity="0.25" stroke-width="1.2"/>
        <circle cx="0" cy="-14" r="32" fill="${accent}"/>
        <path d="M-56,18 Q-28,6 0,18 T56,18" fill="none" stroke="${foil}" stroke-width="2"/>
        <path d="M-56,32 Q-28,20 0,32 T56,32" fill="none" stroke="${accent}" stroke-width="1.8"/>
      `;
    case 7: // Aug: Harvest Sheaf Diamond
      return `
        <circle r="72" fill="none" stroke="${foil}" stroke-opacity="0.25" stroke-width="1.2"/>
        <polygon points="0,-52 42,0 0,52 -42,0" fill="none" stroke="${foil}" stroke-width="1.5"/>
        <line x1="0" y1="-44" x2="0" y2="44" stroke="${accent}" stroke-width="2"/>
        <line x1="-24" y1="-14" x2="24" y2="14" stroke="${accent}" stroke-width="1.5"/>
        <line x1="-24" y1="14" x2="24" y2="-14" stroke="${accent}" stroke-width="1.5"/>
        <circle r="8" fill="${foil}"/>
      `;
    case 8: // Sep: Equinox Scales
      return `
        <circle r="72" fill="none" stroke="${foil}" stroke-opacity="0.25" stroke-width="1.2"/>
        <line x1="0" y1="-46" x2="0" y2="44" stroke="${foil}" stroke-width="2"/>
        <line x1="-48" y1="-20" x2="48" y2="-20" stroke="${foil}" stroke-width="2"/>
        <path d="M-58,10 A16,16 0 0,0 -26,10 Z" fill="${accent}"/>
        <line x1="-48" y1="-20" x2="-42" y2="10" stroke="${accent}" stroke-width="1.2"/>
        <path d="M26,10 A16,16 0 0,0 58,10 Z" fill="${accent}"/>
        <line x1="48" y1="-20" x2="42" y2="10" stroke="${accent}" stroke-width="1.2"/>
        <circle cx="0" cy="-20" r="5" fill="${foil}"/>
      `;
    case 9: // Oct: Autumn Leaf Silhouette
      return `
        <circle r="72" fill="none" stroke="${foil}" stroke-opacity="0.25" stroke-width="1.2"/>
        <path d="M-36,-36 C36,-24 48,24 0,52 C-32,32 -48,0 -36,-36 Z" fill="${accent}"/>
        <line x1="-36" y1="-36" x2="0" y2="52" stroke="${foil}" stroke-width="1.6"/>
        <circle cx="28" cy="-28" r="12" fill="${foil}" fill-opacity="0.85"/>
      `;
    case 10: // Nov: Lighthouse Beacon Arc
      return `
        <circle r="72" fill="none" stroke="${foil}" stroke-opacity="0.25" stroke-width="1.2"/>
        <polygon points="0,-20 54,-48 54,8 0,-20" fill="${accent}" fill-opacity="0.45"/>
        <polygon points="0,-20 -54,-48 -54,8 0,-20" fill="${accent}" fill-opacity="0.45"/>
        <rect x="-10" y="-20" width="20" height="58" fill="${foil}" rx="2"/>
        <rect x="-10" y="-4" width="20" height="12" fill="${accent}"/>
        <circle cx="0" cy="-26" r="8" fill="${accent}"/>
      `;
    case 11: // Dec: Celestial Astrolabe Rings
    default:
      return `
        <circle r="72" fill="none" stroke="${foil}" stroke-opacity="0.25" stroke-width="1.2"/>
        <circle r="52" fill="none" stroke="${foil}" stroke-width="1.6"/>
        <ellipse rx="52" ry="22" fill="none" stroke="${accent}" stroke-width="1.8"/>
        <ellipse rx="22" ry="52" fill="none" stroke="${accent}" stroke-width="1.8"/>
        <circle r="10" fill="${accent}"/>
        <circle r="4" fill="${foil}"/>
      `;
  }
}

function buildSpineEmblem(monthIndex: number, accent: string, foil: string): string {
  switch (monthIndex) {
    case 0:
      return `<polygon points="71,60 76,74 90,79 76,84 71,98 66,84 52,79 66,74" fill="${accent}"/>`;
    case 1:
      return `<path d="M 62,64 A 18,18 0 1,0 62,94 A 13,13 0 1,1 62,64 Z" fill="${accent}"/>`;
    case 2:
      return `<circle cx="71" cy="79" r="16" fill="none" stroke="${accent}" stroke-width="2.5"/><circle cx="71" cy="79" r="7" fill="${foil}"/>`;
    case 3:
      return `<path d="M57,92 A14,14 0 0,1 85,92 Z" fill="${accent}"/><line x1="71" y1="65" x2="71" y2="92" stroke="${foil}" stroke-width="2"/>`;
    case 4:
      return `<rect x="58" y="66" width="26" height="26" fill="none" stroke="${accent}" stroke-width="2"/><circle cx="71" cy="79" r="7" fill="${foil}"/>`;
    case 5:
      return `<circle cx="71" cy="72" r="12" fill="${accent}"/><line x1="56" y1="90" x2="86" y2="90" stroke="${foil}" stroke-width="2.5"/>`;
    case 6:
      return `<circle cx="71" cy="70" r="13" fill="${accent}"/><path d="M55,90 Q71,80 87,90" fill="none" stroke="${foil}" stroke-width="2.2"/>`;
    case 7:
      return `<polygon points="71,62 87,79 71,96 55,79" fill="none" stroke="${accent}" stroke-width="2.2"/><circle cx="71" cy="79" r="5" fill="${foil}"/>`;
    case 8:
      return `<line x1="55" y1="72" x2="87" y2="72" stroke="${foil}" stroke-width="2"/><circle cx="61" cy="84" r="6" fill="${accent}"/><circle cx="81" cy="84" r="6" fill="${accent}"/>`;
    case 9:
      return `<path d="M71,62 C84,72 86,88 71,96 C56,88 58,72 71,62 Z" fill="${accent}"/>`;
    case 10:
      return `<rect x="65" y="66" width="12" height="28" fill="${foil}" rx="1"/><circle cx="71" cy="62" r="6" fill="${accent}"/>`;
    case 11:
    default:
      return `<circle cx="71" cy="79" r="16" fill="none" stroke="${foil}" stroke-width="2"/><ellipse cx="71" cy="79" rx="16" ry="6" fill="none" stroke="${accent}" stroke-width="2"/>`;
  }
}

function buildCoverInner(meta: MonthMetadata, locale: SupportedLocale, year: number): string {
  const monthTitle = meta.names[locale].toUpperCase();
  const numStr = String(meta.index + 1).padStart(2, '0');
  const palette = MONTH_PALETTES[meta.index] ?? MONTH_PALETTES[0];
  const titleFontSize = monthTitle.length > 9 ? 40 : 48;
  const emblem = buildMinimalEmblem(meta.index, palette.foil, palette.accent);

  return `
    <!-- Distinct Archival Cloth Background -->
    <rect width="474" height="900" fill="${palette.bg}"/>

    <!-- Elegant Minimalist Gold/Foil Double Border -->
    <rect x="22" y="22" width="430" height="856" rx="4" fill="none" stroke="${palette.foil}" stroke-opacity="0.35" stroke-width="1.6"/>
    <rect x="32" y="32" width="410" height="836" rx="2" fill="none" stroke="${palette.border}" stroke-width="1"/>

    <!-- Subtle corner ornaments -->
    <g fill="${palette.accent}">
      <polygon points="32,32 38,32 38,38 32,38"/>
      <polygon points="442,32 436,32 436,38 442,38"/>
      <polygon points="32,868 38,868 38,862 32,862"/>
      <polygon points="442,868 436,868 436,862 442,862"/>
    </g>

    <!-- Top Edition Header -->
    <text x="52" y="68" font-family="'Inter Tight', sans-serif" font-size="12" font-weight="600" letter-spacing="3" fill="${palette.foil}" fill-opacity="0.85">Memoria</text>
    <text x="422" y="68" text-anchor="end" font-family="'Inter Tight', sans-serif" font-size="12" font-weight="700" letter-spacing="2.5" fill="${palette.accent}">VOL. ${meta.roman}</text>
    <line x1="52" y1="84" x2="422" y2="84" stroke="${palette.foil}" stroke-opacity="0.25" stroke-width="1"/>

    <!-- Month Title & Roman Subtitle -->
    <text x="237" y="172" text-anchor="middle" font-family="'Cormorant Garamond', 'Newsreader', Georgia, serif" font-size="${titleFontSize}" font-weight="700" letter-spacing="4" fill="${palette.foil}">${escXml(monthTitle)}</text>
    <line x1="120" y1="196" x2="354" y2="196" stroke="${palette.accent}" stroke-width="1.4"/>
    <text x="237" y="222" text-anchor="middle" font-family="'Inter Tight', sans-serif" font-size="11.5" font-weight="600" letter-spacing="3" fill="${palette.accent}">${meta.quarter} · NO. ${numStr}</text>

    <!-- Minimalist Medallion Frame and Emblem -->
    <g transform="translate(237, 460)">
      <circle r="120" fill="${palette.bg}" stroke="${palette.border}" stroke-width="1.5"/>
      <circle r="110" fill="none" stroke="${palette.foil}" stroke-opacity="0.2" stroke-width="1"/>
      ${emblem}
    </g>

    <!-- Bottom Colophon & Year Badge -->
    <line x1="52" y1="734" x2="422" y2="734" stroke="${palette.foil}" stroke-opacity="0.25" stroke-width="1"/>
    <text x="52" y="776" font-family="'Inter Tight', sans-serif" font-size="11.5" font-weight="600" letter-spacing="2.5" fill="${palette.foil}" fill-opacity="0.75">ALMANAC CHRONICLE</text>
    <text x="52" y="802" font-family="'Newsreader', Georgia, serif" font-style="italic" font-size="14" fill="${palette.accent}">30 Archival Pages</text>

    <!-- Prominent Active Year Badge -->
    <rect x="312" y="756" width="110" height="46" rx="4" fill="${palette.tagBg}" stroke="${palette.accent}" stroke-width="1.2"/>
    <text x="367" y="785" text-anchor="middle" font-family="'Inter Tight', sans-serif" font-size="16" font-weight="700" letter-spacing="3" fill="${palette.tagText}">${year}</text>

    <!-- Subtle spine hinge shadow on left edge -->
    <rect x="0" y="0" width="12" height="900" fill="#000000" fill-opacity="0.25"/>
    <line x1="13" y1="0" x2="13" y2="900" stroke="#000000" stroke-width="1" stroke-opacity="0.35"/>
  `;
}

function buildSpineSvg(meta: MonthMetadata, locale: SupportedLocale, year: number): string {
  const monthTitle = meta.names[locale].toUpperCase();
  const numStr = String(meta.index + 1).padStart(2, '0');
  const palette = MONTH_PALETTES[meta.index] ?? MONTH_PALETTES[0];
  const emblem = buildSpineEmblem(meta.index, palette.accent, palette.foil);
  const titleFontSize = monthTitle.length > 8 ? 28 : 32;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="142" height="840" viewBox="0 0 142 840">
    <!-- Distinct Archival Cloth Background -->
    <rect width="142" height="840" fill="${palette.bg}"/>

    <!-- Embossed Vertical Cloth Crease Lines -->
    <line x1="8" y1="0" x2="8" y2="840" stroke="#000000" stroke-width="1.5" stroke-opacity="0.3"/>
    <line x1="134" y1="0" x2="134" y2="840" stroke="#000000" stroke-width="1.5" stroke-opacity="0.3"/>
    <rect x="14" y="16" width="114" height="808" rx="2" fill="none" stroke="${palette.border}" stroke-width="1.2"/>

    <!-- Top Accent Ribbon & Month Number -->
    <rect x="14" y="16" width="114" height="8" fill="${palette.accent}"/>
    <text x="71" y="48" text-anchor="middle" font-family="'Inter Tight', sans-serif" font-size="13" font-weight="700" letter-spacing="2" fill="${palette.accent}">N° ${numStr}</text>
    ${emblem}
    <line x1="28" y1="120" x2="114" y2="120" stroke="${palette.foil}" stroke-opacity="0.3" stroke-width="1.2"/>

    <!-- Vertical Rotated Month Title in Crisp Foil Typography -->
    <text x="71" y="415" text-anchor="middle" transform="rotate(-90 71 415)" font-family="'Cormorant Garamond', 'Newsreader', Georgia, serif" font-size="${titleFontSize}" font-weight="700" letter-spacing="6" fill="${palette.foil}">${escXml(monthTitle)}</text>

    <!-- Lower Roman Numeral -->
    <line x1="28" y1="655" x2="114" y2="655" stroke="${palette.foil}" stroke-opacity="0.3" stroke-width="1.2"/>
    <text x="71" y="694" text-anchor="middle" font-family="'Newsreader', Georgia, serif" font-size="26" font-weight="600" fill="${palette.accent}">${meta.roman}</text>

    <!-- Bottom Boxed Year Badge (replaces plain FOLIO with current active year e.g. 2026) -->
    <rect x="24" y="746" width="94" height="46" rx="4" fill="${palette.tagBg}" stroke="${palette.accent}" stroke-width="1.4"/>
    <text x="71" y="775" text-anchor="middle" font-family="'Inter Tight', sans-serif" font-size="17" font-weight="700" letter-spacing="3" fill="${palette.tagText}">${year}</text>
  </svg>`;
}

export function getBookArt(monthIndex: number, locale: SupportedLocale, year: number = 2026): BookArtPair {
  const safeIndex = ((monthIndex % 12) + 12) % 12;
  const key = `${safeIndex}-${locale}-${year}`;
  const cached = artCache.get(key);
  if (cached) return cached;

  const meta = MONTHS_METADATA[safeIndex];
  const coverInner = buildCoverInner(meta, locale, year);
  const coverSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="474" height="900" viewBox="0 0 474 900">${coverInner}</svg>`;
  const spineSvg = buildSpineSvg(meta, locale, year);

  const pair: BookArtPair = {
    coverUri: toDataUri(coverSvg),
    spineUri: toDataUri(spineSvg),
    coverSvgInner: coverInner,
  };
  artCache.set(key, pair);
  return pair;
}

export function prewarmBookArt(locale: SupportedLocale, year: number = 2026): void {
  for (let i = 0; i < 12; i++) {
    getBookArt(i, locale, year);
  }
}
