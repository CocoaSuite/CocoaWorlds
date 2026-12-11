import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { previewCube } from '../src/renderer/editor/preview-cube';
import { WEAR_RING } from '../src/renderer/viewport/world-build';

describe('material preview cube', () => {
  it('provides outer-edge distances on all six faces without artificial creases', () => {
    const g = previewCube();
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), w = g.getAttribute('aWear');
    expect(w.itemSize).toBe(2);
    expect(w.count).toBe(p.count);
    const faces = new Map<string, number[]>();
    for (let i = 0; i < p.count; i++) {
      const normal = [n.getX(i), n.getY(i), n.getZ(i)];
      const position = [p.getX(i), p.getY(i), p.getZ(i)];
      const key = normal.join(',');
      const distances = faces.get(key) ?? [];
      distances.push(w.getX(i));
      faces.set(key, distances);
      const edge = Math.min(...position.filter((_, axis) => normal[axis] === 0).map((v) => 64 - Math.abs(v)));
      expect(w.getX(i)).toBeCloseTo(1 + Math.min(WEAR_RING, edge), 4);
      expect(w.getY(i)).toBeCloseTo(1 + WEAR_RING, 4);
    }
    expect(faces.size).toBe(6);
    for (const distances of faces.values()) {
      expect(Math.min(...distances)).toBeCloseTo(1, 4);
      expect(Math.max(...distances)).toBeCloseTo(1 + WEAR_RING, 4);
    }
    g.computeBoundingBox();
    expect(g.boundingBox!.getSize(new THREE.Vector3()).toArray()).toEqual([128, 128, 128]);
    g.dispose();
  });

  it('preserves the original box face UVs and keeps edge widths independent of tiling', () => {
    const old = new THREE.BoxGeometry(128, 128, 128);
    const g = previewCube(1), tiled = previewCube(2.5);
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv');
    const op = old.getAttribute('position'), on = old.getAttribute('normal'), ou = old.getAttribute('uv');
    let corners = 0;
    for (let i = 0; i < op.count; i++) {
      const match = Array.from({ length: p.count }, (_, j) => j).find((j) =>
        Math.hypot(p.getX(j) - op.getX(i), p.getY(j) - op.getY(i), p.getZ(j) - op.getZ(i)) < 1e-4 &&
        n.getX(j) === on.getX(i) && n.getY(j) === on.getY(i) && n.getZ(j) === on.getZ(i));
      expect(match).toBeDefined();
      if (match === undefined) continue;
      expect(uv.getX(match)).toBeCloseTo(ou.getX(i) * 2, 4);
      expect(uv.getY(match)).toBeCloseTo((1 - ou.getY(i)) * 2, 4);
      corners++;
    }
    expect(corners).toBe(24);
    expect(Array.from(tiled.getAttribute('aWear').array)).toEqual(Array.from(g.getAttribute('aWear').array));
    for (let i = 0; i < uv.count; i++) {
      expect(tiled.getAttribute('uv').getX(i)).toBeCloseTo(uv.getX(i) * 2.5, 4);
      expect(tiled.getAttribute('uv').getY(i)).toBeCloseTo(uv.getY(i) * 2.5, 4);
    }
    old.dispose(); g.dispose(); tiled.dispose();
  });
});
