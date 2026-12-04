import { describe, expect, it } from 'vitest';
import {
  B,
  canonicalMonthIndex,
  computeBookGeometry,
  computeBookPose,
  computeOpenness,
  F,
  normalizeSpringPair,
  shortestLoopDelta,
  smoothstep,
  stepSpring,
  wrapVirtualIndex,
} from '@folio12/almanac-core';

describe('ShelfMath', () => {
  it('computes smoothstep clamped to [0, 1]', () => {
    expect(smoothstep(-0.5)).toBe(0);
    expect(smoothstep(0)).toBe(0);
    expect(smoothstep(0.5)).toBe(0.5);
    expect(smoothstep(1)).toBe(1);
    expect(smoothstep(2)).toBe(1);
  });

  it('computes B(r) smoothly across [-1, 1] and ±0.5 outside', () => {
    expect(B(0)).toBeCloseTo(0, 6);
    expect(B(1)).toBe(0.5);
    expect(B(-1)).toBe(-0.5);
    expect(B(3.2)).toBe(0.5);
    expect(B(-4.5)).toBe(-0.5);
    expect(B(0.5)).toBeCloseTo((0.5 + 1 / Math.PI) / 2, 6);
  });

  it('computes F(r) symmetrically and opens wider gap around r = 0', () => {
    const geom = computeBookGeometry(400);
    expect(F(0, geom.ws, geom.d, geom.gap)).toBe(0);
    const x1 = F(1, geom.ws, geom.d, geom.gap);
    const xNeg1 = F(-1, geom.ws, geom.d, geom.gap);
    expect(x1).toBeCloseTo(-xNeg1, 6);
    expect(x1).toBeGreaterThan(geom.ws + geom.gap);
  });

  it('wraps virtual index into [-18, +18)', () => {
    expect(wrapVirtualIndex(12, 12, 36)).toBe(0);
    expect(wrapVirtualIndex(13, 12, 36)).toBe(1);
    expect(wrapVirtualIndex(11, 12, 36)).toBe(-1);
    expect(wrapVirtualIndex(35, 0, 36)).toBe(-1);
    expect(wrapVirtualIndex(0, 35, 36)).toBe(1);
    expect(wrapVirtualIndex(18, 0, 36)).toBe(-18);
  });

  it('computes shortest cyclic delta across December <-> January boundary', () => {
    expect(shortestLoopDelta(11, 0, 12)).toBe(1);
    expect(shortestLoopDelta(0, 11, 12)).toBe(-1);
    expect(shortestLoopDelta(2, 5, 12)).toBe(3);
    expect(shortestLoopDelta(5, 2, 12)).toBe(-3);
    expect(shortestLoopDelta(4, 4, 12)).toBe(0);
    expect(canonicalMonthIndex(-1, 12)).toBe(11);
    expect(canonicalMonthIndex(14, 12)).toBe(2);
  });

  it('computes openness, culling, and 3D pose accurately', () => {
    const geom = computeBookGeometry(400);
    const active = computeBookPose(0, geom, 1440, 0, 2, 3);
    expect(computeOpenness(0)).toBe(1);
    expect(active.visible).toBe(true);
    expect(active.rotZ).toBeCloseTo(-4.5, 5);
    expect(active.rotY).toBeCloseTo(-87, 5);
    expect(active.spineShade).toBeCloseTo(0.55, 5);
    expect(active.coverShade).toBeCloseTo(0, 5);

    const farOff = computeBookPose(17, geom, 1440, 0, 0, 0);
    expect(farOff.openness).toBe(0);
    expect(farOff.visible).toBe(false);
  });

  it('integrates spring and normalizes large coordinates by multiples of 12', () => {
    const next = stepSpring(0, 1, 5.2, 0.016);
    expect(next).toBeGreaterThan(0);
    expect(next).toBeLessThan(1);
    expect(stepSpring(0.99999, 1, 5.2, 0.016)).toBe(1);

    const norm = normalizeSpringPair(60.5, 61, 48, 12);
    expect(norm.s).toBeCloseTo(0.5, 6);
    expect(norm.T).toBeCloseTo(1, 6);
  });
});
