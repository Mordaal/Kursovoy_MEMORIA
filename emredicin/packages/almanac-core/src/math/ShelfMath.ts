/**
 * Pure mathematical functions governing the MEMORİA 3D endless book shelf.
 * Decoupled from the DOM so all spatial kinematics are deterministic and unit-testable.
 */

export interface BookGeometry {
  readonly H: number;
  readonly ws: number;
  readonly d: number;
  readonly gap: number;
}

export interface BookPose {
  readonly r: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly openness: number;
  readonly rotZ: number;
  readonly rotX: number;
  readonly rotY: number;
  readonly zIndex: number;
  readonly spineShade: number;
  readonly coverShade: number;
  readonly visible: boolean;
}

export const SPINE_ASPECT = 142 / 840;
export const COVER_ASPECT = 474 / 900;
export const GAP_RATIO = 0.03;
export const BOOK_COUNT = 12;
export const VIRTUAL_COPIES = 3;
export const VIRTUAL_COUNT = BOOK_COUNT * VIRTUAL_COPIES; // 36

/**
 * Computes cuboid dimensions from the master book height H (in CSS pixels).
 */
export function computeBookGeometry(H: number): BookGeometry {
  return {
    H,
    ws: H * SPINE_ASPECT,
    d: H * COVER_ASPECT,
    gap: H * GAP_RATIO,
  };
}

/**
 * Hermite smoothstep clamped to [0, 1].
 */
export function smoothstep(u: number): number {
  const c = u <= 0 ? 0 : u >= 1 ? 1 : u;
  return c * c * (3 - 2 * c);
}

/**
 * C2-smooth step function B(r) widening the active book slot from spine width ws to cover width d.
 * B(r) = (r + sin(pi * r) / pi) / 2 for |r| < 1, else 0.5 * sign(r).
 */
export function B(r: number): number {
  if (Math.abs(r) < 1) {
    return (r + Math.sin(Math.PI * r) / Math.PI) / 2;
  }
  return r > 0 ? 0.5 : -0.5;
}

/**
 * Horizontal center offset F(r) of a virtual book at relative index r from the shelf center.
 */
export function F(r: number, ws: number, d: number, gap: number): number {
  return r * (ws + gap) + (d - ws + 1.6 * gap) * B(r);
}

/**
 * Wraps virtual book index v relative to continuous scroll position s into [-18, +18).
 */
export function wrapVirtualIndex(v: number, s: number, totalVirtual: number = VIRTUAL_COUNT): number {
  const half = totalVirtual / 2;
  const shift = totalVirtual + half;
  return ((((v - s) % totalVirtual) + shift) % totalVirtual) - half;
}

/**
 * Computes the shortest signed delta on a cyclic ring of length `period` (default 12 months).
 */
export function shortestLoopDelta(fromIndex: number, toIndex: number, period: number = BOOK_COUNT): number {
  const raw = (((toIndex - fromIndex) % period) + period) % period;
  return raw > period / 2 ? raw - period : raw;
}

/**
 * Maps any continuous index (positive or negative) into canonical month index [0, 11].
 */
export function canonicalMonthIndex(index: number, period: number = BOOK_COUNT): number {
  const rounded = Math.round(index);
  return ((rounded % period) + period) % period;
}

/**
 * Computes openness o in [0, 1] for relative index r.
 */
export function computeOpenness(r: number): number {
  return smoothstep(Math.max(0, 1 - Math.abs(r)));
}

/**
 * Computes full 3D pose, lighting shade, and visibility culling for a single virtual book.
 */
export function computeBookPose(
  r: number,
  geom: BookGeometry,
  viewportWidth: number,
  lift: number,
  tiltX: number,
  tiltY: number
): BookPose {
  const { H, ws, d, gap } = geom;
  const x = F(r, ws, d, gap);
  const visible = Math.abs(x) <= viewportWidth / 2 + 1.5 * d;
  const openness = computeOpenness(r);
  const y = -openness * 0.025 * H - lift * 0.045 * H;
  const z = openness * 0.2 * H;
  const rotZ = -4.5 * openness;
  const rotX = tiltX * openness;
  const rotY = (-90 + tiltY) * openness;
  const zIndex = Math.round(100 - Math.abs(r) * 4);
  const spineShade = openness * 0.55;
  const coverShade = (1 - openness) * 0.5;

  return {
    r,
    x,
    y,
    z,
    openness,
    rotZ,
    rotX,
    rotY,
    zIndex,
    spineShade,
    coverShade,
    visible,
  };
}

/**
 * Advances an exponential critically-damped spring toward target T.
 */
export function stepSpring(current: number, target: number, k: number, dt: number): number {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  const next = current + (target - current) * (1 - Math.exp(-k * clampedDt));
  return Math.abs(target - next) < 1e-4 ? target : next;
}

/**
 * Keeps continuous spring coordinates s and T bounded without visual jumps by shifting multiples of 12.
 */
export function normalizeSpringPair(
  s: number,
  T: number,
  threshold: number = 48,
  period: number = BOOK_COUNT
): { s: number; T: number } {
  if (Math.abs(s) > threshold) {
    const shift = Math.trunc(s / period) * period;
    return { s: s - shift, T: T - shift };
  }
  return { s, T };
}
