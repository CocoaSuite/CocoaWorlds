import { afterEach, describe, expect, it, vi } from 'vitest';
import { newMaterial, type ModelData } from '@cocoaworlds/core';
import * as THREE from 'three';
import { assetCache, assetUrl, assetVersion, forgetAsset, setAssetProject, setAssetReader } from '../src/renderer/assets';
import { bakedMapName, bakedMapPath, needsBakedMapRepair } from '../src/renderer/materials/baked-maps';
import { batchKey } from '../src/renderer/viewport/model-batches';
import { loadImage } from '../src/renderer/viewport/project-materials';

afterEach(() => {
  setAssetProject(null);
  vi.restoreAllMocks();
});

describe('material identity', () => {
  const path = 'assets/textures/shared.png';
  const buffer = (n: number) => new Uint8Array([n]).buffer;
  it('invalidates asset URLs and decoded images for the same filename in a new game/project', async () => {
    const load = vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation(async (url) => {
      const data = new Uint8Array(await (await fetch(url)).arrayBuffer());
      return new THREE.DataTexture(data, 1, 1);
    });
    setAssetReader(async () => buffer(7));
    const old = await loadImage(path);
    expect((old.image as { data: Uint8Array }).data[0]).toBe(7);
    expect(await loadImage(path)).toBe(old);

    setAssetReader(async () => buffer(93));
    const current = await loadImage(path);
    expect(current).not.toBe(old);
    expect((current.image as { data: Uint8Array }).data[0]).toBe(93);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('refreshes a rewritten map and keeps a late failed request from deleting its replacement', async () => {
    const cache = assetCache<number>();
    let reject!: (reason: Error) => void;
    const pending = cache.get(path, () => new Promise((_ok, fail) => { reject = fail; }));
    const v = assetVersion(path);
    forgetAsset(path);
    expect(assetVersion(path)).not.toBe(v);
    const fresh = cache.get(path, async () => 42);
    reject(new Error('old read failed'));
    await expect(pending).rejects.toThrow('old read failed');
    expect(await fresh).toBe(42);
    expect(await cache.get(path, async () => 999)).toBe(42);
  });

  it('reloads same-path URLs when the file is regenerated', async () => {
    let value = 1;
    setAssetReader(async () => buffer(value));
    const a = await assetUrl(path);
    expect(new Uint8Array(await (await fetch(a)).arrayBuffer())[0]).toBe(1);
    value = 2;
    forgetAsset(path);
    const b = await assetUrl(path);
    expect(b).not.toBe(a);
    expect(new Uint8Array(await (await fetch(b)).arrayBuffer())[0]).toBe(2);
  });

  it('allocates distinct stable baked names for variants with identical id prefixes and graph names', () => {
    const a = newMaterial('Stone', { id: 'mat/abcdef0000000000', graph: 'materials/stone.cwmat' });
    const b = newMaterial('Stone variant', { id: 'mat/abcdef1111111111', graph: a.graph });
    expect(bakedMapName(a.id, 'color')).not.toBe(bakedMapName(b.id, 'color'));
    expect(bakedMapName(a.id, 'color')).not.toBe(bakedMapName(a.id, 'normal'));
    expect(needsBakedMapRepair({ ...a, map: 'assets/textures/generated/stone_color.png' })).toBe(true);
    expect(needsBakedMapRepair({ ...a, map: bakedMapPath(a.id, 'color') })).toBe(false);
    expect(needsBakedMapRepair({ ...a, map: 'assets/textures/manual.png' })).toBe(false);
    expect(needsBakedMapRepair({ ...b, map: bakedMapPath(a.id, 'color') })).toBe(true);
  });

  it('does not group identical GLBs with different tints, texture overrides or animations', () => {
    const base: ModelData = { model: 'assets/models/crate.glb', units: 'units', castShadows: true, collision: 'none', animation: '', materials: { Body: 'mat/stone' } };
    expect(batchKey(base)).toBe(batchKey({ ...base }));
    expect(batchKey(base)).not.toBe(batchKey({ ...base, tint: '#ff0000' }));
    expect(batchKey(base)).not.toBe(batchKey({ ...base, maps: { Body: { color: 'assets/textures/red.png' } } }));
    expect(batchKey({ ...base, maps: { Body: { color: 'assets/textures/red.png' } } })).not.toBe(batchKey({ ...base, maps: { Body: { color: 'assets/textures/blue.png' } } }));
    expect(batchKey(base)).not.toBe(batchKey({ ...base, animation: 'Idle' }));
  });
});
