import { box, buildMesh } from '@cocoaworlds/geometry';
import * as THREE from 'three';
import { WEAR_RING } from '../viewport/world-build';

/** The preview uses the same inset wear rings as an actual 128-unit level brush. */
export function previewCube(tiles = 1): THREE.BufferGeometry {
  const half = 64;
  const m = buildMesh([box([-half, -half, -half], [half, half, half])], { wearRing: WEAR_RING });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
  g.setAttribute('aWear', new THREE.BufferAttribute(m.wear!, 2));
  g.setIndex(new THREE.BufferAttribute(m.indices, 1));

  // Match the old BoxGeometry's face UVs (including V flip), even at the new inset vertices.
  // Changing texture repeats must not scale the edge distances, which are in level units.
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    const u = nx !== 0 ? -nx * z : ny !== 0 ? x : nz * x;
    const v = ny !== 0 ? ny * z : -y;
    uv[i * 2] = (u + half) / half * tiles;
    uv[i * 2 + 1] = (v + half) / half * tiles;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}
