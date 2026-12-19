/**
 * On-disk formats. Every file is JSON with a `format` tag and a `schemaVersion`.
 * Bump CURRENT_SCHEMA_VERSION and add a migration in migrate.ts whenever a format changes shape.
 */
import type { MaterialDef } from './materials';
import type { Transform } from './math';
import type { UiSettings } from './ui';

/**
 * 1: first format (transforms and brush faces in world space).
 * 2: nested transforms (decision G3): transforms are relative to the parent; brush faces are in the parent's space.
 * 3: edited meshes (decision G4): brush data may carry `mesh` (explicit corners and polygons). Older files load unchanged.
 */
export const CURRENT_SCHEMA_VERSION = 3;

export const PROJECT_FILE = 'project.cwproj';
export const SCENE_EXT = '.cwscene';
export const SCENES_DIR = 'scenes';
export const ASSETS_DIR = 'assets';
export const SCRIPTS_DIR = 'scripts';
export const PREFABS_DIR = 'prefabs';
/** Caches, autosaves and recovery data. Safe to delete; ignored by version control. */
export const WORK_DIR = '.cocoaworlds';

export interface ProjectSettings {
  /** Grid step in units used by the editor when snapping. */
  gridSize: number;
  /** Units per metre, used to convert to physics space. */
  unitsPerMetre: number;
  /** Which built-in game systems the project uses (missing in older files: everything on). */
  game?: Partial<GameRules>;
  /** Game values shared by every script (Cash, Gems, Round …). */
  values?: GameValue[];
  /** Materials made in the Materials workspace, shared by every scene. */
  materials?: MaterialDef[];
  /** Plants made in the Plants workspace, shared by every scene. */
  plants?: import('./plants').PlantDef[];
  /** Materials starred in the pickers (ids; missing: none). */
  favouriteMaterials?: string[];
  /** Skies saved from the Sky workspace, for any scene (missing: none). */
  skies?: SavedSky[];
  /** Effects made in the VFX workspace, shared by every scene (missing: none). */
  effects?: import('./vfx').VfxEffect[];
  /** Each surface kind's footstep and hit sounds (missing: silent). */
  surfaceSounds?: import('./surfaces').SurfaceSounds;
  /** How voice-over captions look while playing (missing: the defaults). */
  captions?: Partial<CaptionStyle>;
}

/** How voice-over captions look: where, in what font and size, and on what background. */
export interface CaptionStyle {
  show: boolean;
  position: 'top' | 'middle' | 'bottom';
  /** Distance from the top or bottom edge (% of the screen height; ignored in the middle). */
  offset: number;
  /** 'sans' | 'serif' | 'mono' | 'rounded', or a font file in the project (`assets/fonts/…`). */
  font: string;
  /** Text size, 1 = normal. */
  scale: number;
  /** Widest a caption gets (% of the screen width). */
  width: number;
  color: string;
  background: 'none' | 'box' | 'outline';
  /** How see-through the box is not (0–1). */
  boxOpacity: number;
  align: 'left' | 'center' | 'right';
}

export const defaultCaptionStyle = (): CaptionStyle => ({ show: true, position: 'bottom', offset: 14, font: 'sans', scale: 1, width: 70, color: '#ffffff', background: 'box', boxOpacity: 0.55, align: 'center' });

/** A project's caption style with defaults filled in and odd values put right. */
export function captionStyle(settings: Pick<ProjectSettings, 'captions'> | undefined): CaptionStyle {
  const c = (settings?.captions ?? {}) as Record<string, unknown>;
  const d = defaultCaptionStyle();
  const num = (k: 'offset' | 'scale' | 'width' | 'boxOpacity', lo: number, hi: number) => (typeof c[k] === 'number' && Number.isFinite(c[k]) ? Math.min(hi, Math.max(lo, c[k] as number)) : d[k]);
  const one = <T extends string>(k: keyof CaptionStyle, list: readonly T[]): T => (list.includes(c[k] as T) ? (c[k] as T) : (d[k] as T));
  return {
    show: typeof c.show === 'boolean' ? c.show : d.show,
    position: one('position', ['top', 'middle', 'bottom'] as const),
    offset: num('offset', 0, 45),
    font: typeof c.font === 'string' && (['sans', 'serif', 'mono', 'rounded'].includes(c.font) || c.font.startsWith('assets/fonts/')) ? c.font : d.font,
    scale: num('scale', 0.5, 3),
    width: num('width', 20, 100),
    color: typeof c.color === 'string' && /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : d.color,
    background: one('background', ['none', 'box', 'outline'] as const),
    boxOpacity: num('boxOpacity', 0, 1),
    align: one('align', ['left', 'center', 'right'] as const),
  };
}

/** A value every script in the game shares, defined once for the project. */
export interface GameValue {
  name: string;
  type: 'number' | 'boolean' | 'text';
  initial: number | boolean | string;
  /** Shown on screen while playing. */
  show: boolean;
  /** Kept between sessions: the game starts with its last value (saved progress). */
  saved?: boolean;
}

/** Built-in game systems a project can switch off (a building or farming game may want neither). */
export interface GameRules {
  /** The player has health: damage, falls, dying, the health bar. Off: nothing hurts and the player can't die. */
  health: boolean;
  /**
   * Health is kept but not shown (missing: off): no health or armour bar; low health shows instead as a pulsing
   * red vignette, a narrower view and slower movement.
   */
  hideHealth: boolean;
  /** The game keeps a score, shown once a script changes it. */
  score: boolean;
  /** The camera follows behind the player (Roblox-style) instead of looking through their eyes. */
  thirdPerson: boolean;
  /** The player's items are kept between sessions (saved progress). */
  saveItems: boolean;
  /** Shift sprints; sprinting and jumping use up stamina, shown as a bar, which comes back when resting. */
  stamina: boolean;
  /** Frames per second in a corner while playing. */
  showFps: boolean;
  /** Base building: plans place build sites, rooms seal, comfort, sleeping to save (missing: off). */
  building: boolean;
  /** Mining: an endless block mine around the Player start, pickaxes, skills and cave monsters (missing: off). */
  mining: boolean;
  /** The world is kept between sessions: where every object is, copies, what was taken away, creatures, the player (missing: off). */
  saveWorld: boolean;
  /** Esc shows a menu to save and load (one save); the game then saves only from there or by blocks (missing: off). */
  saveMenu: boolean;
  /** Exported games open the dev console with ` too (missing: off; Play in the editor always has it). */
  devConsole: boolean;
}

export const defaultGameRules = (): GameRules => ({ health: true, hideHealth: false, score: true, thirdPerson: false, saveItems: false, stamina: false, showFps: false, building: false, mining: false, saveWorld: false, saveMenu: false, devConsole: false });

/** A project's game rules with defaults filled in. */
export function gameRules(settings: Pick<ProjectSettings, 'game'> | undefined): GameRules {
  const g = settings?.game ?? {};
  const d = defaultGameRules();
  const pick = (k: keyof GameRules) => (typeof g[k] === 'boolean' ? (g[k] as boolean) : d[k]);
  return { health: pick('health'), hideHealth: pick('hideHealth'), score: pick('score'), thirdPerson: pick('thirdPerson'), saveItems: pick('saveItems'), stamina: pick('stamina'), showFps: pick('showFps'), building: pick('building'), mining: pick('mining'), saveWorld: pick('saveWorld'), saveMenu: pick('saveMenu'), devConsole: pick('devConsole') };
}

export interface ProjectFile {
  format: 'cocoaworlds.project';
  schemaVersion: number;
  id: string;
  name: string;
  /** Relative path of the scene the game starts in, e.g. `scenes/level_01.cwscene`. */
  startScene: string;
  /** Relative paths of every scene, in build order. */
  scenes: string[];
  settings: ProjectSettings;
  createdAt: string;
  engineVersion: string;
}

/** Component data is plain JSON keyed by component type, e.g. `{ light: { kind: 'point', ... } }`. */
export type ComponentData = Record<string, unknown>;

export type EmptyClass = 'point' | 'assetSpawn' | 'audioEmitter' | 'script' | 'camera' | 'prop';

export interface EntityData {
  id: string;
  name: string;
  /** Parent entity id, or null for scene roots. */
  parent: string | null;
  transform: Transform;
  tags: string[];
  layer: string;
  visible: boolean;
  locked: boolean;
  /** True: grass grows under it (it doesn't clear Foliage it stands on). */
  keepsGrass?: boolean;
  /** What an empty object stands for (an editor icon only). */
  emptyClass?: EmptyClass;
  components: Record<string, ComponentData>;
}

export interface SceneSettings {
  ambientColor: string;
  ambientIntensity: number;
  backgroundColor: string;
  fog: { enabled: boolean; color: string; near: number; far: number };
  gravity: number;
  /** A gradient sky behind the level (missing in older files: off, the plain background shows). */
  sky?: SkySettings;
  /** Screen UI and the items the player can carry (missing: none). */
  ui?: UiSettings;
  /** Shiny and metal materials reflect the level around the camera (missing: on). */
  reflections?: boolean;
  /** Reflection probes for the rooms the level's brushes make (missing: on). Placed Reflection probes count either way. */
  autoProbes?: boolean;
  /** Ambient occlusion: corners, creases and the ground under things darken (missing: on, as default). */
  ao?: AoSettings;
  /** Glow around very bright things: lamps, glowing materials, the sun's glare (missing: on). */
  bloom?: BloomSettings;
  /** Camera lens effects and a noise overlay: depth of field, distortion, colour fringes, vignette, grain, scanlines (missing: all off). */
  lens?: Partial<LensSettings>;
  /** Day and night: the sun goes round, the sky and light change with it (missing: off). */
  day?: DayCycle;
  /** The map's background sound (wind, birds, a hum), looping and heard everywhere while playing (missing: none). */
  backgroundSound?: BackgroundSound;
  /**
   * Sound that behaves like sound (missing: on): walls, floors and closed doors muffle it by their material, it
   * travels round corners and through doorways, and places echo by their size and surfaces where no Sound
   * area says otherwise. Off: every sound is heard straight, as before.
   */
  acoustics?: boolean;
  /** Base building: the game's own build pieces (JSON, as building/data/*.json), base settings merged over base.json, and the project material each menu section's pieces are drawn with when finished (`looks`: section → material). */
  building?: { pieces?: unknown[]; base?: unknown; looks?: Record<string, string> };
  /** Mining: settings merged over the built-in mine (runtime mining/data/mine.json). */
  mining?: unknown;
}

export interface BackgroundSound {
  /** A project sound, by its path ('' for none). */
  sound: string;
  volume: number;
}
export const backgroundSoundOf = (s: { backgroundSound?: Partial<BackgroundSound> } | undefined): BackgroundSound => ({ sound: '', volume: 1, ...(s?.backgroundSound ?? {}) });

export interface AoSettings {
  enabled: boolean;
  /** 0–2: how dark. */
  strength: number;
  /** How far, in units, things darken each other (32 is half a grid square of 64). */
  radius: number;
}
export const DEFAULT_AO: AoSettings = { enabled: true, strength: 1, radius: 32 };
export interface BloomSettings {
  enabled: boolean;
  /** 0–3: how strong the glow is. */
  strength: number;
  /** How bright a pixel must be to glow (1: brighter than white; lower makes more things glow). */
  threshold: number;
  /** 0–1: how far the glow spreads. */
  radius: number;
}
export const DEFAULT_BLOOM: BloomSettings = { enabled: true, strength: 0.6, threshold: 1, radius: 0.4 };
export const bloomOf = (s: { bloom?: BloomSettings } | undefined): BloomSettings => ({ ...DEFAULT_BLOOM, ...(s?.bloom ?? {}) });

/**
 * Camera lens effects and a noise overlay, drawn over the finished picture (Lighting: Game, Play and exported games).
 * Every amount is 0 (off) by default; `enabled` switches the whole set off without losing the numbers.
 */
export interface LensSettings {
  enabled: boolean;
  /** Depth of field: things nearer or further than the focus blur. */
  dof: boolean;
  /** Focus on whatever is in the middle of the screen (else at `focus` units from the camera). */
  autoFocus: boolean;
  focus: number;
  /** Units around the focus that stay sharp. */
  focusRange: number;
  /** 0–1: how blurry what is out of focus gets (1: about 16 pixels). */
  blur: number;
  /** -1–1: lens distortion (above 0 bulges like a wide or fisheye lens, below 0 pinches). */
  distortion: number;
  /** 0–1: colour fringes towards the edges (chromatic aberration). */
  aberration: number;
  /** 0–1: how dark the corners get; `vignetteSoftness` 0–1 how gradually. */
  vignette: number;
  vignetteSoftness: number;
  /** 0–1: film grain over the picture; size in pixels (1–8), changes per second (0: still), in colour or grey. */
  grain: number;
  grainSize: number;
  grainSpeed: number;
  grainColor: boolean;
  /** 0–1: grain mostly in the dark parts (as film and camera sensors do) rather than everywhere alike. */
  grainShadows: number;
  /** 0–1: dark lines across the screen (an old monitor or a security camera); `scanlineSize` pixels per line (2–16). */
  scanlines: number;
  scanlineSize: number;
  /** 0–1: the brightness flickers (old film). */
  flicker: number;
}
export const DEFAULT_LENS: LensSettings = {
  enabled: true,
  dof: false,
  autoFocus: true,
  focus: 256,
  focusRange: 128,
  blur: 0.4,
  distortion: 0,
  aberration: 0,
  vignette: 0,
  vignetteSoftness: 0.5,
  grain: 0,
  grainSize: 1,
  grainSpeed: 24,
  grainColor: false,
  grainShadows: 0.5,
  scanlines: 0,
  scanlineSize: 3,
  flicker: 0,
};
export const lensOf = (s: { lens?: Partial<LensSettings> } | undefined): LensSettings => ({ ...DEFAULT_LENS, ...(s?.lens ?? {}) });
/** Whether any lens effect or noise is showing. */
export const lensOn = (l: LensSettings): boolean =>
  l.enabled && ((l.dof && l.blur > 0) || l.distortion !== 0 || l.aberration > 0 || l.vignette > 0 || l.grain > 0 || l.scanlines > 0 || l.flicker > 0);

/** Ready-made looks for the lens settings (the editor's Look menu). */
export const LENS_PRESETS: { id: string; en: string; ru: string; lens: Partial<LensSettings> }[] = [
  { id: 'none', en: 'Clean (all off)', ru: 'Чисто (всё выкл.)', lens: { dof: false, distortion: 0, aberration: 0, vignette: 0, grain: 0, scanlines: 0, flicker: 0 } },
  { id: 'cinematic', en: 'Cinematic', ru: 'Кино', lens: { dof: true, autoFocus: true, focusRange: 160, blur: 0.35, distortion: 0.04, aberration: 0.15, vignette: 0.35, vignetteSoftness: 0.6, grain: 0.12, grainSize: 1, grainSpeed: 24, grainColor: false, grainShadows: 0.6, scanlines: 0, flicker: 0 } },
  { id: 'film', en: 'Old film', ru: 'Старая плёнка', lens: { dof: false, distortion: 0.08, aberration: 0.05, vignette: 0.7, vignetteSoftness: 0.7, grain: 0.3, grainSize: 2, grainSpeed: 18, grainColor: false, grainShadows: 0.3, scanlines: 0, flicker: 0.5 } },
  { id: 'vhs', en: 'VHS tape', ru: 'Видеокассета', lens: { dof: false, distortion: 0.12, aberration: 0.7, vignette: 0.3, vignetteSoftness: 0.5, grain: 0.3, grainSize: 2, grainSpeed: 30, grainColor: true, grainShadows: 0.2, scanlines: 0.35, scanlineSize: 3, flicker: 0.15 } },
  { id: 'security', en: 'Security camera', ru: 'Камера наблюдения', lens: { dof: false, distortion: 0.55, aberration: 0.2, vignette: 0.55, vignetteSoftness: 0.4, grain: 0.35, grainSize: 1, grainSpeed: 15, grainColor: false, grainShadows: 0.5, scanlines: 0.25, scanlineSize: 2, flicker: 0.05 } },
  { id: 'dream', en: 'Dreamy', ru: 'Сон', lens: { dof: true, autoFocus: true, focusRange: 64, blur: 0.8, distortion: -0.05, aberration: 0.3, vignette: 0.45, vignetteSoftness: 0.9, grain: 0.05, grainColor: true, scanlines: 0, flicker: 0 } },
  { id: 'tiny', en: 'Tiny world (tilt-shift)', ru: 'Игрушечный мир', lens: { dof: true, autoFocus: true, focusRange: 24, blur: 1, distortion: 0, aberration: 0, vignette: 0.2, vignetteSoftness: 0.8, grain: 0, scanlines: 0, flicker: 0 } },
];
export interface DayCycle {
  enabled: boolean;
  /** Real minutes for a whole day (0: time stands still unless a block changes it). */
  minutes: number;
  /** The hour the game starts at (0–24; 12 is noon). */
  startHour: number;
  /** 0–1: how bright the moonlit night is. */
  night: number;
  /** The day the game starts on (the count goes up at midnight). */
  startDay: number;
  /** Show the day count on screen while playing. */
  showDay: boolean;
  /** Show the clock on screen while playing. */
  showClock?: boolean;
}
export const DEFAULT_DAY: DayCycle = { enabled: false, minutes: 12, startHour: 9, night: 0.25, startDay: 1, showDay: false, showClock: false };
export const dayOf = (s: { day?: DayCycle } | undefined): DayCycle => ({ ...DEFAULT_DAY, ...(s?.day ?? {}) });
export const aoOf = (s: { ao?: AoSettings } | undefined): AoSettings => ({ ...DEFAULT_AO, ...(s?.ao ?? {}) });

export interface SkySettings {
  enabled: boolean;
  /** Straight up, at the horizon, and below the horizon. */
  top: string;
  horizon: string;
  ground: string;
  // (The rest is missing in older files: filled in by skyOf.)
  /** 0…1: how high the horizon's colour reaches up the sky. */
  haze?: number;
  /** The sun's disc, across (degrees; 0: none) and the glow round it (0…1). It sits where the scene's Sun shines from. */
  sunSize?: number;
  sunGlow?: number;
  /** Optional project image for the sun and an independently positioned, decorative moon. */
  sunTexture?: string;
  moonEnabled?: boolean;
  moonTexture?: string;
  moonSize?: number;
  moonHeight?: number;
  moonDirection?: number;
  moonColour?: string;
  moonGlow?: number;
  /** Keep the moon opposite the sun (including during the day/night cycle). */
  moonFollowSun?: boolean;
  /** Clouds: how much of the sky they cover (0…1), how soft their edges are (0…1), how big (×) and how fast they drift. */
  clouds?: number;
  cloudSoftness?: number;
  cloudSize?: number;
  cloudSpeed?: number;
  /** Their lit side and their shaded side. */
  cloudColour?: string;
  cloudShade?: string;
  /** 0…1: stars, showing where the sky is dark. */
  stars?: number;
  starColour?: string;
  starSize?: number;
  starTwinkle?: number;
  /** An optional equirectangular star map, replacing procedural stars. */
  starTexture?: string;
  starRotation?: number;
  /** Animated, optionally night-only aurora curtains. Angles in degrees. */
  aurora?: number;
  auroraColour?: string;
  auroraUpperColour?: string;
  auroraSpeed?: number;
  auroraHeight?: number;
  auroraWidth?: number;
  auroraDirection?: number;
  auroraCoverage?: number;
  auroraNightOnly?: boolean;
  /** Procedural galactic band (0…1) and its tilt (degrees). */
  milkyWay?: number;
  milkyWayTilt?: number;
  /** The scene's ambient light (and fog) take their colours from the sky. */
  lightFromSky?: boolean;
  /** Distant mountains round the horizon: on, how high (degrees), how rugged (0…1), snow (0…1: none…all), colours,
   *  shape seed, ranges (1…3), texture detail (1…8 octaves) and smooth (filtered) texture. */
  mountains?: boolean;
  mtnHeight?: number;
  mtnRugged?: number;
  mtnSnow?: number;
  mtnRock?: string;
  mtnSnowColour?: string;
  mtnSeed?: number;
  mtnLayers?: number;
  mtnDetail?: number;
  mtnSmooth?: boolean;
  /** Valley fog between the ranges: amount (0…1), how high it reaches (degrees) and its colour. */
  valleyFog?: number;
  valleyFogHeight?: number;
  valleyFogColour?: string;
  /** Forest on the mountains: cover (0…1), tree line (0…1 of a range's height), colour, tree size (×), and a
   *  forested shore band along the horizon (its height, degrees; 0: none). */
  forest?: number;
  forestLine?: number;
  forestColour?: string;
  treeSize?: number;
  forestBand?: number;
  /** Which trees: conifers, broadleaf or a mix. */
  forestType?: 'conifer' | 'broadleaf' | 'mixed';
  /** A sea below the horizon: on, its colour, wave size (×), choppiness (0…1) and how much it reflects (0…1). */
  sea?: boolean;
  seaColour?: string;
  seaWaves?: number;
  seaChop?: number;
  seaReflect?: number;
}

export const defaultSky = (): SkySettings => ({ enabled: true, top: '#4a7fc1', horizon: '#c9dcef', ground: '#3b3a36' });

/** Celestial additions default to off; built-in presets reset them without altering existing landscape controls. */
export const DEFAULT_CELESTIAL = {
  sunTexture: '',
  moonEnabled: false,
  moonTexture: '',
  moonSize: 5,
  moonHeight: 30,
  moonDirection: 0,
  moonColour: '#c7d9f4',
  moonGlow: 0.18,
  moonFollowSun: false,
  starColour: '#ffffff',
  starSize: 1,
  starTwinkle: 0,
  starTexture: '',
  starRotation: 0,
  aurora: 0,
  auroraColour: '#38ffc4',
  auroraUpperColour: '#a17aff',
  auroraSpeed: 0.5,
  auroraHeight: 20,
  auroraWidth: 30,
  auroraDirection: 0,
  auroraCoverage: 360,
  auroraNightOnly: true,
  milkyWay: 0,
  milkyWayTilt: 45,
} as const;

/** A sky with every setting filled in. */
export function skyOf(s: SkySettings | undefined): Required<SkySettings> {
  return {
    ...defaultSky(),
    haze: 0.4,
    sunSize: 5,
    sunGlow: 0.5,
    ...DEFAULT_CELESTIAL,
    clouds: 0,
    cloudSoftness: 0.5,
    cloudSize: 1,
    cloudSpeed: 0.5,
    cloudColour: '#ffffff',
    cloudShade: '#9aa6b4',
    stars: 0,
    lightFromSky: false,
    mountains: false,
    mtnHeight: 8,
    mtnRugged: 0.6,
    mtnSnow: 0.4,
    mtnRock: '#76685c',
    mtnSnowColour: '#f4f6fa',
    mtnSeed: 1,
    mtnLayers: 3,
    mtnDetail: 5,
    mtnSmooth: true,
    valleyFog: 0,
    valleyFogHeight: 1.5,
    valleyFogColour: '#e6ebf0',
    forest: 0,
    forestLine: 0.45,
    forestColour: '#2c4a2e',
    treeSize: 1,
    forestBand: 0,
    forestType: 'conifer',
    sea: false,
    seaColour: '#1d4a5e',
    seaWaves: 1,
    seaChop: 0.5,
    seaReflect: 0.8,
    ...(s ?? {}),
  } as Required<SkySettings>;
}

/** A sky saved in the project: its settings and where its sun stood (height, colour, brightness). */
export interface SavedSky {
  id: string;
  name: string;
  sky: Omit<SkySettings, 'enabled'>;
  sun?: { height: number; colour: string; intensity: number };
}

/** Ready-made skies, each with where its sun stands (degrees up, its colour and brightness). */
export const SKY_PRESETS: { key: string; name: { en: string; ru: string }; sky: Omit<SkySettings, 'enabled'>; sun: { height: number; colour: string; intensity: number } }[] = [
  { key: 'day', name: { en: 'Clear day', ru: 'Ясный день' }, sky: { top: '#3f78c9', horizon: '#cfe3f3', ground: '#4a4740', haze: 0.35, sunSize: 5, sunGlow: 0.55, clouds: 0.28, cloudSoftness: 0.5, cloudSize: 1, cloudSpeed: 0.5, cloudColour: '#ffffff', cloudShade: '#a3afbd', stars: 0, lightFromSky: true }, sun: { height: 55, colour: '#fff4e0', intensity: 2.2 } },
  { key: 'morning', name: { en: 'Morning', ru: 'Утро' }, sky: { top: '#6f9ad0', horizon: '#f3d7b8', ground: '#4a4238', haze: 0.6, sunSize: 6, sunGlow: 0.7, clouds: 0.3, cloudSoftness: 0.55, cloudSize: 1.2, cloudSpeed: 0.4, cloudColour: '#fff1e2', cloudShade: '#a99aa6', stars: 0, lightFromSky: true }, sun: { height: 14, colour: '#ffd9a8', intensity: 1.6 } },
  { key: 'sunset', name: { en: 'Sunset', ru: 'Закат' }, sky: { top: '#2f3f75', horizon: '#ff9a5c', ground: '#3a2c2a', haze: 0.8, sunSize: 7.5, sunGlow: 0.9, clouds: 0.45, cloudSoftness: 0.45, cloudSize: 1.3, cloudSpeed: 0.3, cloudColour: '#ffc9a0', cloudShade: '#6a4a6a', stars: 0.15, lightFromSky: true }, sun: { height: 4, colour: '#ffad6b', intensity: 1.3 } },
  { key: 'overcast', name: { en: 'Overcast', ru: 'Пасмурно' }, sky: { top: '#8d99a6', horizon: '#c3cad1', ground: '#4c4f52', haze: 0.9, sunSize: 0, sunGlow: 0.15, clouds: 0.88, cloudSoftness: 0.75, cloudSize: 1.4, cloudSpeed: 0.6, cloudColour: '#d9dde2', cloudShade: '#8a9098', stars: 0, lightFromSky: true }, sun: { height: 50, colour: '#e8eef5', intensity: 0.8 } },
  { key: 'storm', name: { en: 'Stormy', ru: 'Гроза' }, sky: { top: '#3b4450', horizon: '#7d858d', ground: '#2b2d30', haze: 0.7, sunSize: 0, sunGlow: 0.1, clouds: 0.72, cloudSoftness: 0.3, cloudSize: 0.7, cloudSpeed: 2, cloudColour: '#9aa2ab', cloudShade: '#3c434c', stars: 0, lightFromSky: true }, sun: { height: 30, colour: '#c9d2dc', intensity: 0.7 } },
  { key: 'night', name: { en: 'Night', ru: 'Ночь' }, sky: { top: '#050a1a', horizon: '#1b2440', ground: '#0a0b10', haze: 0.5, sunSize: 4, sunGlow: 0.25, clouds: 0.15, cloudSoftness: 0.6, cloudSize: 1, cloudSpeed: 0.3, cloudColour: '#3a4560', cloudShade: '#141a2a', stars: 0.9, lightFromSky: true }, sun: { height: 40, colour: '#9fb3d9', intensity: 0.35 } },
  { key: 'aurora', name: { en: 'Polar night', ru: 'Полярная ночь' }, sky: { top: '#050c20', horizon: '#142c38', ground: '#080f1b', haze: 0.4, sunSize: 0, sunGlow: 0, clouds: 0.08, cloudShade: '#101927', cloudColour: '#29374b', stars: 0.8, starTwinkle: 0.18, moonEnabled: true, moonHeight: 25, moonSize: 4, aurora: 1.0, auroraSpeed: 0.45, milkyWay: 0.2, lightFromSky: true }, sun: { height: -15, colour: '#93acd2', intensity: 0.12 } },
];

/** A scene's settings with everything filled in (older files lack the sky). */
export function sceneSettings(s: Partial<SceneSettings> | undefined): SceneSettings {
  const d = defaultSceneSettings();
  return {
    ...d,
    ...s,
    fog: { ...d.fog, ...(s?.fog ?? {}) },
    sky: { ...defaultSky(), enabled: false, ...(s?.sky ?? {}) },
  };
}

export interface SceneFile {
  format: 'cocoaworlds.scene';
  schemaVersion: number;
  id: string;
  name: string;
  settings: SceneSettings;
  entities: EntityData[];
}

export const defaultProjectSettings = (): ProjectSettings => ({ gridSize: 16, unitsPerMetre: 39.37 });

export const defaultSceneSettings = (): SceneSettings => ({
  ambientColor: '#b8c2d0',
  ambientIntensity: 0.35,
  backgroundColor: '#1f1f1f',
  fog: { enabled: false, color: '#1f1f1f', near: 512, far: 4096 },
  gravity: 800,
  sky: defaultSky(),
});
