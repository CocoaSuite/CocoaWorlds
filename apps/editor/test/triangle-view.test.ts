import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TriangleViewRenderer } from '../src/renderer/viewport/triangle-view';

function fixture() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x334455);
  scene.fog = new THREE.Fog(0xffffff, 10, 100);
  const root = new THREE.Group();
  const material = new THREE.MeshStandardMaterial();
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  const box = new THREE.Mesh(new THREE.BoxGeometry(), [material, hidden]);
  const instance = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, 2);
  const pick = new THREE.Mesh(new THREE.BoxGeometry(), hidden);
  const parent = new THREE.Group();
  parent.visible = false;
  const hiddenBox = new THREE.Mesh(new THREE.BoxGeometry(), material);
  parent.add(hiddenBox);
  root.add(box, instance, pick, parent);
  const helper = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial());
  const lighting = new THREE.Group();
  scene.add(root, helper, lighting);
  const camera = new THREE.PerspectiveCamera();
  const background = scene.background;
  const fog = scene.fog;
  const original = box.material;
  const passes: { material: THREE.MeshBasicMaterial; hiddenSlot: THREE.Material; instanced: THREE.Material; helper: boolean; pick: THREE.Material; hiddenBox: THREE.Material; lighting: boolean }[] = [];
  const r = {
    shadowMap: { enabled: true },
    render: (_s: THREE.Scene, c: THREE.Camera) => {
      expect(scene.background).toBeNull();
      expect(scene.fog).toBeNull();
      expect(r.shadowMap.enabled).toBe(false);
      passes.push({
        material: box.material[0] as THREE.MeshBasicMaterial,
        hiddenSlot: box.material[1]!,
        instanced: instance.material,
        helper: c.layers.test(helper.layers),
        pick: pick.material,
        hiddenBox: hiddenBox.material,
        lighting: lighting.visible,
      });
    },
  };
  const renderer = r as unknown as THREE.WebGLRenderer;
  return { scene, background, fog, root, box, original, hidden, material, instance, helper, lighting, camera, passes, r, renderer };
}

describe('editor triangle view', () => {
  it('draws an opaque depth pass and depth-tested triangle edges, restores helpers and materials', () => {
    const f = fixture();
    const view = new TriangleViewRenderer();
    view.render(f.renderer, f.scene, f.camera, [f.root], 'wireframe', f.lighting);
    expect(f.passes).toHaveLength(2);
    const [fill, wire] = f.passes;
    expect(fill!.material.wireframe).toBe(false);
    expect(fill!.material.depthWrite).toBe(true);
    expect(fill!.material.polygonOffset).toBe(true);
    expect(fill!.helper).toBe(false);
    expect(wire!.material.wireframe).toBe(true);
    expect(wire!.material.depthTest).toBe(true);
    expect(wire!.material.depthWrite).toBe(false);
    expect(wire!.instanced).toBe(wire!.material);
    expect(wire!.helper).toBe(true);
    expect(wire!.hiddenSlot).toBe(f.hidden);
    expect(wire!.pick).toBe(f.hidden);
    expect(wire!.hiddenBox).toBe(f.material);
    expect(wire!.lighting).toBe(false);
    expect(f.box.material).toBe(f.original);
    expect(f.instance.material).toBe(f.material);
    expect(f.lighting.visible).toBe(true);
    expect(f.scene.background).toBe(f.background);
    expect(f.scene.fog).toBe(f.fog);
    expect(f.r.shadowMap.enabled).toBe(true);
    view.dispose();
  });

  it('draws X-ray wireframe without a fill pass or depth testing', () => {
    const f = fixture();
    const view = new TriangleViewRenderer();
    view.render(f.renderer, f.scene, f.camera, [f.root], 'xray', f.lighting);
    expect(f.passes).toHaveLength(1);
    expect(f.passes[0]!.material.wireframe).toBe(true);
    expect(f.passes[0]!.material.depthTest).toBe(false);
    expect(f.passes[0]!.material.depthWrite).toBe(false);
    expect(f.passes[0]!.helper).toBe(true);
    expect(f.box.material).toBe(f.original);
    view.dispose();
  });

  it('restores the original scene and camera-layer masks even if rendering throws', () => {
    const f = fixture();
    const view = new TriangleViewRenderer();
    f.r.render = () => { throw new Error('render failed'); };
    expect(() => view.render(f.renderer, f.scene, f.camera, [f.root], 'wireframe', f.lighting)).toThrow('render failed');
    expect(f.box.material).toBe(f.original);
    expect(f.instance.material).toBe(f.material);
    expect(f.camera.layers.test(f.helper.layers)).toBe(true);
    expect(f.scene.background).toBe(f.background);
    expect(f.scene.fog).toBe(f.fog);
    expect(f.lighting.visible).toBe(true);
    expect(f.r.shadowMap.enabled).toBe(true);
    view.dispose();
  });
});
