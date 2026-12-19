import { describe, expect, it } from 'vitest';
import { defaultSky, newScene, sceneSettings, skyOf, SKY_PRESETS, validateScene } from '@cocoaworlds/core';
import * as THREE from 'three';
import { applySky, cachedSkyMesh, disposeSky, skyMaterial } from '../src/renderer/viewport/sky';
import { usedAssets } from '../src/main/export';

describe('celestial sky settings', () => {
  it('fills older scenes with inactive additions and leaves their procedural stars intact', () => {
    const sky = skyOf({ ...defaultSky(), stars: 0.8 });
    expect(sky).toMatchObject({ stars: 0.8, moonEnabled: false, sunTexture: '', moonTexture: '', starTexture: '', aurora: 0, milkyWay: 0, starTwinkle: 0 });
  });

  it('round-trips the Polar night settings and picks up image assets for game export', () => {
    const preset = SKY_PRESETS.find((p) => p.key === 'aurora')!;
    const file = newScene('celestial');
    file.settings.sky = {
      ...preset.sky, enabled: true,
      sunTexture: 'assets/textures/sun.png', moonTexture: 'assets/textures/moon.png', starTexture: 'assets/textures/stars.jpg',
    };
    const json = JSON.stringify(file);
    const result = validateScene(JSON.parse(json));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(sceneSettings(result.value.settings).sky).toEqual(file.settings.sky);
    expect(usedAssets(json)).toEqual(['assets/textures/moon.png', 'assets/textures/stars.jpg', 'assets/textures/sun.png']);
  });

  it('switches between the cached and live shader and places the independent moon', () => {
    const mat = skyMaterial();
    const dome = cachedSkyMesh(mat);
    const cached = dome.material;
    const sun = { dir: new THREE.Vector3(0, 1, 0), colour: new THREE.Color('white') };
    try {
      applySky(mat, { ...defaultSky(), moonEnabled: true, moonHeight: 30, moonDirection: 90, aurora: 1, auroraSpeed: 0 }, sun);
      expect(dome.material).toBe(cached);
      expect(mat.uniforms.moonDir!.value.x).toBeCloseTo(Math.sqrt(3) / 2);
      expect(mat.uniforms.moonDir!.value.y).toBeCloseTo(0.5);
      expect(mat.uniforms.moonSize!.value).toBe(5);
      applySky(mat, { ...defaultSky(), moonEnabled: true, moonFollowSun: true, aurora: 1, auroraSpeed: 0.8 }, sun);
      expect(dome.material).toBe(mat);
      expect(mat.uniforms.moonDir!.value.y).toBe(-1);
      applySky(mat, { ...defaultSky(), stars: 1, starTwinkle: 0.5 }, null);
      expect(dome.material).toBe(mat);
      applySky(mat, defaultSky(), null);
      expect(mat.uniforms.moonSize!.value).toBe(0);
      expect(dome.material).toBe(cached);
    } finally {
      disposeSky(dome);
      mat.dispose();
    }
  });
});
