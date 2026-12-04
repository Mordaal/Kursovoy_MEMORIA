/**
 * Generates the fixed 220x220 inline SVG feTurbulence archival paper grain data URI.
 */

const PAPER_GRAIN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
  <filter id="g">
    <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch"/>
    <feColorMatrix type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.42  0 0 0 0 0.38  0 0 0 0.22 0"/>
  </filter>
  <rect width="220" height="220" filter="url(#g)"/>
</svg>`;

export const PAPER_GRAIN_DATA_URI = `url("data:image/svg+xml,${encodeURIComponent(PAPER_GRAIN_SVG)}")`;

export function createPaperGrainLayer(): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'paper-grain';
  el.setAttribute('aria-hidden', 'true');
  el.style.backgroundImage = PAPER_GRAIN_DATA_URI;
  return el;
}
