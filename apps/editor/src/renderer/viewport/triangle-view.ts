/** Editor-only topology display. No project geometry or materials are edited. */
import * as THREE from 'three';

export type SurfaceViewMode = 'shaded' | 'wireframe' | 'xray';
type WireMode = Exclude<SurfaceViewMode, 'shaded'>;

function drawn(mat: THREE.Material): boolean {
  return mat.visible && mat.colorWrite;
}

function surfaceMaterial(original: THREE.Material | THREE.Material[], replacement: THREE.Material): THREE.Material | THREE.Material[] {
  // Keep the original material-group layout and invisible slots (e.g. marker pick volumes).
  return Array.isArray(original) ? original.map((m) => drawn(m) ? replacement : m) : replacement;
}

function renderable(o: THREE.Object3D): boolean {
  return o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Points || o instanceof THREE.Sprite;
}

export class TriangleViewRenderer {
  // A muted depth-writing surface hides occluded edges. Push its depth away slightly to prevent z-fighting.
  private readonly fill = new THREE.MeshBasicMaterial({
    color: 0x303942, side: THREE.DoubleSide, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  private readonly wire = new THREE.MeshBasicMaterial({
    color: 0xb8d4e2, wireframe: true, side: THREE.DoubleSide, toneMapped: false,
    depthTest: true, depthWrite: false,
  });
  private readonly xray = new THREE.MeshBasicMaterial({
    color: 0x8dbed6, wireframe: true, side: THREE.DoubleSide, toneMapped: false,
    depthTest: false, depthWrite: false, transparent: true, opacity: 0.8,
  });

  render(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, roots: THREE.Object3D[], mode: WireMode, lighting: THREE.Object3D): void {
    const candidates = new Set<THREE.Mesh>();
    for (const root of roots) {
      root.traverseVisible((o) => {
        if (!(o instanceof THREE.Mesh) || !camera.layers.test(o.layers)) return;
        const materials = Array.isArray(o.material) ? o.material : [o.material];
        if (materials.some(drawn)) candidates.add(o);
      });
    }
    // Check ancestor visibility as well (a world surface can be passed directly, not via its parent).
    const surfaces = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    scene.traverseVisible((o) => {
      if (o instanceof THREE.Mesh && candidates.has(o)) surfaces.set(o, o.material);
    });

    const masks = new Map<THREE.Object3D, number>();
    const background = scene.background;
    const fog = scene.fog;
    const shadows = r.shadowMap.enabled;
    const lightingVisible = lighting.visible;
    try {
      scene.background = null;
      scene.fog = null;
      lighting.visible = false;
      r.shadowMap.enabled = false;

      if (mode === 'wireframe' && surfaces.size) {
        // First pass: only actual surfaces, not grids, gizmos, selection fills or other editor helpers.
        // Camera layers, rather than visibility on parent nodes, allow nested mesh children to stay drawable.
        scene.traverseVisible((o) => {
          if (renderable(o) && !(o instanceof THREE.Mesh && surfaces.has(o))) {
            masks.set(o, o.layers.mask);
            o.layers.mask = 0;
          }
        });
        for (const [mesh, original] of surfaces) mesh.material = surfaceMaterial(original, this.fill);
        r.render(scene, camera);
        for (const [o, mask] of masks) o.layers.mask = mask;
        masks.clear();
      }

      // Draw every triangle edge (including the triangulation diagonals), using the original meshes
      // so instance transforms, skinning, morph targets and material groups are retained.
      const wire = mode === 'wireframe' ? this.wire : this.xray;
      for (const [mesh, original] of surfaces) mesh.material = surfaceMaterial(original, wire);
      r.render(scene, camera);
    } finally {
      // No persistent changes: picking, material editing, exports and Play keep their own materials.
      for (const [mesh, material] of surfaces) mesh.material = material;
      for (const [o, mask] of masks) o.layers.mask = mask;
      scene.background = background;
      scene.fog = fog;
      lighting.visible = lightingVisible;
      r.shadowMap.enabled = shadows;
    }
  }

  dispose(): void {
    this.fill.dispose();
    this.wire.dispose();
    this.xray.dispose();
  }
}
