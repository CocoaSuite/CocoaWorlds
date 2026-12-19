import { afterEach, describe, expect, it, vi } from 'vitest';
import { newEntity, newMaterial, newScene, SceneDoc } from '@cocoaworlds/core';
import { VoxelField } from '@cocoaworlds/geometry';
import * as THREE from 'three';
import { setAssetProject, setAssetReader } from '../src/renderer/assets';
import { addTerrainField, changed, forgetTerrains, loadTerrain, packTerrain, saveTerrains, terrainChunks, TerrainRenderer, unsavedTerrains } from '../src/renderer/viewport/terrains';
import { setProjectMaterials, setSceneReflection } from '../src/renderer/viewport/project-materials';

const path = 'assets/terrain/painted.cwvox';
const flat = () => {
  const f = new VoxelField([17, 9, 17], 8);
  f.fillFlat(32);
  return f;
};
const bytes = (packed: Uint8Array) => packed.slice().buffer as ArrayBuffer;

afterEach(() => {
  setProjectMaterials([]);
  setSceneReflection(null);
  setAssetProject(null);
  forgetTerrains();
  vi.unstubAllGlobals();
});

describe('terrain vertex material paint', () => {
  it('persists the edited weight map rather than reopening the cached unpainted terrain', async () => {
    let disk = await packTerrain(flat());
    setAssetReader(async () => bytes(disk));
    vi.stubGlobal('window', { cocoa: { projects: { writeTerrain: async (_dir: string, _name: string, packed: Uint8Array) => { disk = packed; return { ok: true }; } } } });
    const field = (await loadTerrain(path))!;
    field.paint(1, [64, 32, 64], 40, 1);
    changed(path, null);
    const painted = terrainChunks(path, field).map(({ mesh }) => Array.from(mesh.weights));
    expect(painted.some((w) => w.some((v, i) => i % 4 === 1 && v > 0.5))).toBe(true);
    expect(await saveTerrains('project')).toBeNull();
    expect(unsavedTerrains.has(path)).toBe(false);
    forgetTerrains();
    const reloaded = (await loadTerrain(path))!;
    expect(reloaded).not.toBe(field);
    expect(reloaded.weights).toEqual(field.weights);
    expect(terrainChunks(path, reloaded).map(({ mesh }) => Array.from(mesh.weights))).toEqual(painted);
  });

  it('uses the correct paint and material colors in a second renderer (Play)', async () => {
    setAssetReader(async () => { throw new Error('must use the edited grid'); });
    const f = flat();
    f.paint(1, [64, 32, 64], 40, 1);
    addTerrainField(path, f);
    const red = newMaterial('Red', { color: '#ff0000' });
    const green = newMaterial('Green', { color: '#00ff00' });
    setSceneReflection(new THREE.Texture());
    setProjectMaterials([red, green]);
    const scene = newScene('Paint');
    scene.entities.push(newEntity('Terrain', { terrain: { file: path, texture0: red.id, texture1: green.id } }));
    const doc = new SceneDoc(scene);
    const editor = new TerrainRenderer();
    const game = new TerrainRenderer();
    try {
      editor.sync(doc);
      game.sync(new SceneDoc(doc.toFile()));
      await Promise.resolve();
      expect(editor.meshes.length).toBeGreaterThan(0);
      expect(game.meshes.length).toBe(editor.meshes.length);
      for (let i = 0; i < editor.meshes.length; i++) {
        expect(game.meshes[i]!.geometry.getAttribute('aWeights').array).toEqual(editor.meshes[i]!.geometry.getAttribute('aWeights').array);
      }
      for (const view of [editor, game]) {
        const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>' } as unknown as THREE.WebGLProgramParametersWithUniforms;
        (view.meshes[0]!.material as THREE.Material).onBeforeCompile(shader, {} as THREE.WebGLRenderer);
        expect(shader.uniforms.uLayers!.value[0].getHexString()).toBe('ff0000');
        expect(shader.uniforms.uLayers!.value[1].getHexString()).toBe('00ff00');
        expect(shader.vertexShader).toContain('vWeights = aWeights');
      }
    } finally {
      editor.dispose(); game.dispose();
    }
  });

  it('cannot replace another project’s painted grid with a late read of the same file', async () => {
    const old = await packTerrain(flat());
    const f = flat();
    f.paint(2, [64, 32, 64], 48, 1);
    const next = await packTerrain(f);
    let finish!: (data: ArrayBuffer) => void;
    setAssetReader(() => new Promise((resolve) => { finish = resolve; }));
    const stale = loadTerrain(path);
    setAssetReader(async () => bytes(next));
    const current = await loadTerrain(path);
    finish(bytes(old));
    expect(await stale).toBeNull();
    expect(await loadTerrain(path)).toBe(current);
    expect(current!.weights).toEqual(f.weights);
  });
});
