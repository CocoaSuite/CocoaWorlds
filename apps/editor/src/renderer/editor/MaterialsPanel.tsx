/**
 * The Materials workspace: the project's materials on the left, a lit preview of the picked one in the middle
 * (sphere, cube or wall, turned with the mouse), and its settings on the right. Materials belong to the
 * project, so every scene can use them; changes show at once on every face that uses one, and are undoable.
 */
import { SURFACES, newMaterial, newWear, type MaterialDef, type Surface, type WearDef } from '@cocoaworlds/core';
import { Button, ColorField, ContextMenu, NumberField, Segmented, Switch } from '@cocoaworlds/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import placeholderModel from '../assets/preview/placeholder.glb?url';
import { brushOf } from '../brush/brushes';
import { getLang, t } from '../i18n';
import { surfaceGuess } from '../viewport/surface-sounds';
import { surfaceLabel } from './SurfaceSounds';
import { useEditor } from '../store';
import { projectMaterial, releaseMaterial, tickMaterials } from '../viewport/project-materials';
import type { FaceRef } from '../viewport/world-render';
import { MaterialSwatch } from './MaterialSwatch';
import { GraphWorkspace } from './MaterialGraph';
import { bakeLater, createGraphMaterial, useGraphs } from '../materials/graphs';
import { bakeImported, importCocoaMats } from '../materials/export';
import { ImagesDialog, exportItems } from './MaterialExport';

export type Shape = 'sphere' | 'cube' | 'wall' | 'model';

/** A unique name: base, base 2, … */
function unique(base: string, taken: Iterable<string>): string {
  const set = new Set(taken);
  if (!set.has(base)) return base;
  let i = 2;
  while (set.has(`${base} ${i}`)) i++;
  return `${base} ${i}`;
}

// Dragging a slider or a colour is one undo step: changes with the same key join until it rests a moment.
let gesture: { key: string; timer: ReturnType<typeof setTimeout> } | null = null;
function endGesture(): void {
  if (!gesture) return;
  clearTimeout(gesture.timer);
  gesture = null;
  useEditor.getState().commit();
}

function setAll(list: MaterialDef[], label: string, key?: string): void {
  const st = useEditor.getState();
  if (key) {
    if (gesture?.key !== key) {
      endGesture();
      st.begin(label);
    } else clearTimeout(gesture.timer);
    gesture = { key, timer: setTimeout(endGesture, 700) };
  } else endGesture();
  st.setMaterials(list, label, key);
}

/** Faces in the open scene that use material `id`. */
function facesUsing(id: string): FaceRef[] {
  const doc = useEditor.getState().doc;
  const out: FaceRef[] = [];
  for (const e of doc?.entities ?? []) {
    const b = brushOf(e);
    b?.brush.faces.forEach((f, face) => f.surface.material === id && out.push({ id: e.id, face }));
  }
  return out;
}

export function MaterialsPanel() {
  useEditor((s) => s.rev);
  const list = useEditor((s) => s.session?.project.settings.materials) ?? [];
  const textures = useEditor((s) => s.assets.textures);
  const picked = useEditor((s) => s.faceSelection.length);
  const selected = useEditor((s) => s.materialPick);
  const setSelected = (id: string | null) => useEditor.getState().pickMaterial(id);
  const [shape, setShape] = useState<Shape>('sphere');
  const fileRef = useRef<HTMLInputElement>(null);
  const mat = list.find((m) => m.id === selected) ?? list[0] ?? null;
  const used = mat ? facesUsing(mat.id) : [];
  // Ctrl+click picks more materials (for exporting several at once).
  const [extra, setExtra] = useState<string[]>([]);
  const picks = mat ? [mat, ...list.filter((m) => m.id !== mat.id && extra.includes(m.id))] : [];
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [imagesFor, setImagesFor] = useState<MaterialDef[] | null>(null);
  const clickItem = (e: React.MouseEvent, id: string) => {
    if (e.ctrlKey || e.metaKey) {
      if (id !== mat?.id) setExtra((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
      return;
    }
    setExtra([]);
    setSelected(id);
  };
  const importFiles = async () => {
    const st = useEditor.getState();
    const r = await window.cocoa.materials.openFiles();
    if (!r.ok) return st.notify(r.error);
    if (!r.value.length) return;
    try {
      const { made, problems } = await importCocoaMats(r.value);
      for (const p of problems) st.log('warn', 'Materials', p);
      if (made.length) {
        const cur = useEditor.getState().session?.project.settings.materials ?? [];
        setAll([...cur, ...made], made.length === 1 ? `Import material ${made[0]!.name}` : 'Import materials');
        setSelected(made[made.length - 1]!.id);
        bakeImported(made);
      }
      st.notify(problems.length ? problems[0]! : t('mex.imported').replace('{n}', String(made.length)));
    } catch (e) {
      st.notify((e as Error).message);
    }
  };

  useEffect(() => endGesture, []);

  const edit = (patch: Partial<MaterialDef>, label: string, key?: string) => {
    if (!mat) return;
    const cur = useEditor.getState().session?.project.settings.materials ?? [];
    setAll(
      cur.map((m) => {
        if (m.id !== mat.id) return m;
        const next = { ...m, ...patch };
        // (Settings switched back off are left out of the file.)
        for (const k of Object.keys(next) as (keyof MaterialDef)[]) if (next[k] === undefined) delete next[k];
        return next;
      }),
      label,
      key,
    );
  };
  const add = (m: MaterialDef, label: string) => {
    const cur = useEditor.getState().session?.project.settings.materials ?? [];
    setAll([...cur, m], label);
    setSelected(m.id);
  };
  const fromImages = async (files: File[]) => {
    const st = useEditor.getState();
    const paths = await st.importAssets('textures', files);
    const cur = useEditor.getState().session?.project.settings.materials ?? [];
    const names = cur.map((m) => m.name);
    const made = paths.map((p) => {
      const base = p.split('/').pop()!.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      const name = unique(base.charAt(0).toUpperCase() + base.slice(1), names);
      names.push(name);
      return newMaterial(name, { color: '#ffffff', map: p });
    });
    if (!made.length) return;
    setAll([...cur, ...made], made.length === 1 ? `Add material ${made[0]!.name}` : 'Add materials');
    setSelected(made[made.length - 1]!.id);
  };

  const goToScene = () => useEditor.getState().setWorkspace('scene');

  // The list can fold away (remembered), giving the graph and its library the room.
  const [listShut, setListShut] = useState(() => {
    try {
      return localStorage.getItem('cw-mats-list') === 'shut';
    } catch {
      return false;
    }
  });
  const shutList = (shut: boolean) => {
    setListShut(shut);
    try {
      localStorage.setItem('cw-mats-list', shut ? 'shut' : 'open');
    } catch {
      /* ignore */
    }
  };

  const removeMat = () => {
    if (!mat) return;
    setAll(
      list.filter((m) => m.id !== mat.id),
      `Remove material ${mat.name}`,
    );
    setSelected(null);
  };
  /** A graph material's copy gets a copy of the graph (so changing one leaves the other alone). */
  const duplicateGraphMaterial = async (src: MaterialDef) => {
    const name = unique(src.name, list.map((m) => m.name));
    const made = await createGraphMaterial(name);
    if (!made) return;
    const g = useGraphs.getState().graphs[src.graph!];
    if (g) {
      useGraphs.setState((s) => ({ graphs: { ...s.graphs, [made.graph!]: g } }));
      await window.cocoa.projects.writeGraph(useEditor.getState().session!.dir, made.graph!, g);
    }
    const { id, graph } = made;
    add({ ...src, id, name, graph, map: undefined, normalMap: undefined, roughnessMap: undefined, metalnessMap: undefined, occlusionMap: undefined, glowMap: undefined, heightMap: undefined, opacityMap: undefined }, `Duplicate material ${src.name}`);
    // (The bake queued when the graph file was made may have run before the copy was in the project.)
    bakeLater(graph!);
  };
  const useRow = mat ? (
    <div className="cw-mats-use">
            <span className="cw-muted" data-testid="material-uses">
              {used.length ? t('mat.usedBy').replace('{n}', String(used.length)) : t('mat.unused')}
            </span>
            <Button
              size="sm"
              disabled={!picked}
              title={picked ? undefined : t('mat.noFacesHint')}
              onClick={() => {
                useEditor.getState().setFaces({ material: mat.id }, undefined, `Set material ${mat.name}`);
              }}
            >
              {t('mat.useOnFaces').replace('{n}', String(picked))}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                const st = useEditor.getState();
                st.setPaintMaterial(mat.id);
                st.setTool('paint');
                goToScene();
              }}
            >
              {t('mat.paint')}
            </Button>
            <Button
              size="sm"
              disabled={!used.length}
              onClick={() => {
                const st = useEditor.getState();
                st.setTool('face');
                useEditor.setState({ faceSelection: used });
                goToScene();
              }}
            >
              {t('mat.findFaces')}
            </Button>
          </div>
  ) : null;

  return (
    <div className={`cw-screens cw-mats${listShut ? ' list-shut' : ''}`} role="region" aria-label={t('ws.materials')}>
      {listShut ? (
        // Folded away: a narrow strip of swatches, to switch materials without opening it.
        <aside className="cw-mats-rail" aria-label={t('mat.list')}>
          <button type="button" className="cw-iconbtn" aria-label={t('mat.showList')} title={t('mat.showList')} onClick={() => shutList(false)}>
            ›
          </button>
          <ul className="cw-mats-rail-list" role="listbox" aria-label={t('mat.list')}>
            {list.map((m) => (
              <li key={m.id} role="option" aria-selected={m.id === mat?.id} aria-label={m.name} title={m.name} className={m.id === mat?.id ? 'on' : ''} onClick={() => setSelected(m.id)}>
                <MaterialSwatch def={m} className="cw-mats-sw" />
              </li>
            ))}
          </ul>
        </aside>
      ) : (
      <aside className="cw-screens-side" aria-label={t('mat.list')}>
        <div className="cw-screens-h">
          <span>{t('mat.list')}</span>
          <span className="cw-mats-h-tools">
            <Button size="sm" onClick={() => add(newMaterial(unique(t('mat.newName'), list.map((m) => m.name))), 'Add material')}>
              {t('mat.add')}
            </Button>
            <button type="button" className="cw-iconbtn" aria-label={t('mat.hideList')} title={t('mat.hideList')} onClick={() => shutList(true)}>
              ‹
            </button>
          </span>
        </div>
        {window.cocoa.platform === 'web' ? <WebImageInput label={t('mat.fromImage')} multiple onFiles={fromImages} /> :
          <Button size="sm" onClick={() => fileRef.current?.click()}>{t('mat.fromImage')}</Button>}
        <span className="cw-mats-io">
          <Button size="sm" disabled={!mat} onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setMenu({ x: r.left, y: r.bottom + 4 });
          }}>
            {t('mex.exportMenu')}
          </Button>
          <Button size="sm" onClick={() => void importFiles()}>
            {t('mex.import')}
          </Button>
        </span>
        <Button
          size="sm"
          onClick={async () => {
            const m = await createGraphMaterial(unique(t('cm.newName'), list.map((x) => x.name)));
            if (m) add(m, `Add graph material ${m.name}`);
          }}
        >
          {t('cm.add')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          accept=".png,.jpg,.jpeg,.webp"
          data-testid="material-images"
          onChange={(e) => {
            const files = [...(e.currentTarget.files ?? [])];
            e.currentTarget.value = '';
            if (files.length) void fromImages(files);
          }}
        />
        {!list.length && <p className="cw-muted cw-screens-hint">{t('mat.none')}</p>}
        <ul className="cw-mats-list" role="listbox" aria-label={t('mat.list')}>
          {list.map((m) => (
            <li
              key={m.id}
              role="option"
              aria-selected={m.id === mat?.id || extra.includes(m.id)}
              aria-label={m.name}
              className={m.id === mat?.id ? 'on' : extra.includes(m.id) ? 'also' : ''}
              onClick={(e) => clickItem(e, m.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                if (m.id !== mat?.id && !extra.includes(m.id)) {
                  setExtra([]);
                  setSelected(m.id);
                }
                setMenu({ x: e.clientX, y: e.clientY });
              }}
            >
              <MaterialSwatch def={m} className="cw-mats-sw" />
              <span>{m.name}</span>
            </li>
          ))}
        </ul>
        <p className="cw-muted cw-screens-hint">{t('mat.hint')}</p>
      </aside>
      )}
      {menu && <ContextMenu x={menu.x} y={menu.y} items={exportItems(picks, () => setImagesFor(picks))} onClose={() => setMenu(null)} />}
      {imagesFor && <ImagesDialog ms={imagesFor} onClose={() => setImagesFor(null)} />}

      {mat?.graph ? (
        <GraphWorkspace
          m={mat}
          edit={edit}
          used={used.length}
          onDuplicate={() => void duplicateGraphMaterial(mat)}
          onVariant={() => {
            const name = unique(`${mat.name} ${t('cm.variantName')}`, list.map((m) => m.name));
            const { id } = newMaterial(name);
            add({ ...mat, id, name, map: undefined, normalMap: undefined, roughnessMap: undefined, metalnessMap: undefined, occlusionMap: undefined, glowMap: undefined, heightMap: undefined, opacityMap: undefined }, `Make variant ${name}`);
            bakeLater(mat.graph!);
          }}
          onRemove={removeMat}
          tools={useRow}
          wideLibrary={listShut}
        />
      ) : (
        <>
      <div className="cw-screens-main">
        <div className="cw-screens-tools">
          <Segmented<Shape>
            label={t('mat.shape')}
            value={shape}
            onChange={setShape}
            options={[
              { value: 'sphere', label: t('mat.sphere') },
              { value: 'cube', label: t('mat.cube') },
              { value: 'wall', label: t('mat.wall') },
              { value: 'model', label: t('mat.model') },
            ]}
          />
          <span className="cw-muted cw-screens-tip">{mat ? t('mat.viewHint') : ''}</span>
        </div>
        <div className="cw-mats-stage">{mat ? <MaterialPreview id={mat.id} shape={shape} /> : <div className="cw-muted cw-screens-empty">{t('mat.pick')}</div>}</div>
        {mat && useRow}
      </div>

      <aside className="cw-screens-side right" aria-label={t('mat.settings')}>
        {mat ? (
          <MaterialProps
            m={mat}
            textures={textures.map((x) => ({ path: x.path, name: x.name }))}
            edit={edit}
            onDuplicate={() => add({ ...mat, id: newMaterial(mat.name).id, name: unique(mat.name, list.map((m) => m.name)) }, `Duplicate material ${mat.name}`)}
            onRemove={removeMat}
            used={used.length}
          />
        ) : (
          <p className="cw-muted cw-screens-hint">{t('mat.pick')}</p>
        )}
      </aside>
        </>
      )}
    </div>
  );
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="cw-screens-row">
      <span className="cw-screens-l">{label}</span>
      <span className="cw-screens-v">{children}</span>
    </div>
  );
}

/** Safari's transparent native range input is unreliable during touch drags in scrollable inspectors.
 * Keep the native input for keyboard/mouse/accessibility; capture touch and pencil explicitly.
 */
function useTouchRange(min: number, max: number, step: number, onChange: (v: number) => void) {
  const drag = useRef<{ id: number; last: number | null } | null>(null);
  const latest = useRef(onChange);
  latest.current = onChange;
  const apply = (e: React.PointerEvent<HTMLInputElement>) => {
    const active = drag.current;
    if (!active || active.id !== e.pointerId) return;
    const b = e.currentTarget.getBoundingClientRect();
    if (!b.width || max <= min) return;
    const at = Math.max(0, Math.min(1, (e.clientX - b.left) / b.width));
    const v = at === 1 ? max : Math.max(min, Math.min(max, Number((min + Math.round(at * (max - min) / step) * step).toFixed(10))));
    if (active.last !== v) { active.last = v; latest.current(v); }
  };
  return {
    onPointerDown: (e: React.PointerEvent<HTMLInputElement>) => {
      if (window.cocoa.platform !== 'web' || (e.pointerType !== 'touch' && e.pointerType !== 'pen')) return;
      if (drag.current) return;
      e.preventDefault();
      e.stopPropagation();
      drag.current = { id: e.pointerId, last: null };
      e.currentTarget.setPointerCapture(e.pointerId);
      apply(e);
    },
    onPointerMove: (e: React.PointerEvent<HTMLInputElement>) => {
      if (drag.current?.id !== e.pointerId) return;
      e.preventDefault();
      e.stopPropagation();
      apply(e);
    },
    onPointerUp: (e: React.PointerEvent<HTMLInputElement>) => {
      if (drag.current?.id !== e.pointerId) return;
      e.preventDefault();
      apply(e);
      drag.current = null;
    },
    onPointerCancel: (e: React.PointerEvent<HTMLInputElement>) => { if (drag.current?.id === e.pointerId) drag.current = null; },
    onLostPointerCapture: (e: React.PointerEvent<HTMLInputElement>) => { if (drag.current?.id === e.pointerId) drag.current = null; },
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => { if (!drag.current) latest.current(Number(e.currentTarget.value)); },
  };
}

/** A min–max slider with its value beside it; the value can be typed (Enter or leaving the box sets it). */
export function Slider({ label, value, min = 0, max = 1, step = 0.01, digits, onChange }: { label: string; value: number; min?: number; max?: number; step?: number; digits?: number; onChange: (v: number) => void }) {
  const touchRange = useTouchRange(min, max, step, onChange);
  const d = digits ?? (step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3);
  const [text, setText] = useState<string | null>(null);
  // (Escape blurs the box too: the blur must not set what was typed.)
  const cancelled = useRef(false);
  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false;
      setText(null);
      return;
    }
    if (text === null) return;
    if (!text.trim()) { setText(null); return; }
    const v = Number(text.replace(',', '.'));
    setText(null);
    if (Number.isFinite(v) && v !== value) onChange(Math.min(max, Math.max(min, v)));
  };
  return (
    <span className="cw-mats-slider">
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} {...touchRange} />
      <input
        className="mono cw-mats-slider-num"
        inputMode="decimal"
        aria-label={`${label} (number)`}
        value={text ?? value.toFixed(d)}
        onFocus={(e) => {
          setText(value.toFixed(d));
          e.currentTarget.select();
        }}
        onChange={(e) => setText(e.currentTarget.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            cancelled.current = true;
            e.currentTarget.blur();
          }
        }}
      />
    </span>
  );
}

/**
 * The material editor's slider: one bar with its name inside on the left and its value on the right, filled up
 * to the value with a white edge. Dragging or clicking anywhere sets it (a range input laid over the bar, so
 * keys, touch and screen readers work as usual); clicking the number lets it be typed (Enter sets it, Escape
 * leaves it). `percent` shows 0–1 as 0–100%.
 */
export function BarSlider({ label, value, min = 0, max = 1, step = 0.01, digits, percent, onChange }: { label: string; value: number; min?: number; max?: number; step?: number; digits?: number; percent?: boolean; onChange: (v: number) => void }) {
  const touchRange = useTouchRange(min, max, step, onChange);
  const k = percent ? 100 : 1;
  const d = digits ?? (percent ? 0 : step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3);
  const shown = `${(value * k).toFixed(d)}${percent ? '%' : ''}`;
  const [text, setText] = useState<string | null>(null);
  // (Escape blurs the box too: the blur must not set what was typed.)
  const cancelled = useRef(false);
  const commit = () => {
    const typed = text;
    setText(null);
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    if (typed === null || !typed.replace('%', '').trim()) return;
    const v = Number(typed.replace(',', '.').replace('%', '').trim()) / k;
    if (Number.isFinite(v) && v !== value) onChange(Math.min(max, Math.max(min, v)));
  };
  const at = max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;
  return (
    <span className="cw-bar-slider" style={{ '--at': at } as React.CSSProperties}>
      <span className="cw-bar-fill" aria-hidden />
      <span className="cw-bar-edge" aria-hidden />
      <span className="cw-bar-label" aria-hidden>
        {label}
      </span>
      <input type="range" className="cw-bar-range" aria-label={label} min={min} max={max} step={step} value={value} {...touchRange} />
      <input
        className="cw-bar-num"
        inputMode="decimal"
        aria-label={`${label} (number)`}
        value={text ?? shown}
        onFocus={(e) => {
          setText((value * k).toFixed(d));
          // (After the box shows the plain number, or the new text would land beside the selection.)
          const el = e.currentTarget;
          requestAnimationFrame(() => document.activeElement === el && el.select());
        }}
        onChange={(e) => setText(e.currentTarget.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            cancelled.current = true;
            e.currentTarget.blur();
          }
        }}
      />
    </span>
  );
}

/** A native file input directly receives the tap, including on iOS Safari and installed PWAs. */
function WebImageInput({ label, multiple = false, onFiles }: { label: string; multiple?: boolean; onFiles: (files: File[]) => void | Promise<void> }) {
  return <span className="cmw-image-picker">
    <span className="cmw-image-button" aria-hidden="true"><Button size="sm">{label}</Button></span>
    <input type="file" accept="image/*,.png,.jpg,.jpeg,.webp,.heic,.heif" multiple={multiple} aria-label={label}
      onChange={e => {
        const picked = Array.from(e.currentTarget.files ?? []);
        e.currentTarget.value = '';
        if (picked.length) void Promise.resolve(onFiles(picked)).catch(err => useEditor.getState().notify(String(err)));
      }} />
  </span>;
}

export function ImagePick({ label, value, textures, onChange }: { label: string; value: string | undefined; textures: { path: string; name: string }[]; onChange: (v: string | undefined) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const web = window.cocoa.platform === 'web';
  const importOne = async (files: File[]) => {
    const [p] = await useEditor.getState().importAssets('textures', files.slice(0, 1));
    if (p) onChange(p);
  };
  return (
    <>
      <select
        className="cw-input"
        aria-label={label}
        value={value ?? ''}
        onChange={(e) => {
          const v = e.currentTarget.value;
          if (v === IMPORT_IMAGE) return file.current?.click();
          onChange(v || undefined);
        }}
      >
        <option value="">{t('mat.noImage')}</option>
        {textures.map((x) => (
          <option key={x.path} value={x.path}>
            {x.name}
          </option>
        ))}
        {value && !textures.some((x) => x.path === value) && <option value={value}>{value.split('/').pop()} ({t('mat.missing')})</option>}
        {!web && <option value={IMPORT_IMAGE}>{t('mat.importImage')}</option>}
      </select>
      {web ? <WebImageInput label={t('mat.importImage')} onFiles={importOne} /> : <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (!f) return;
          await importOne([f]);
        }}
      />}
    </>
  );
}
const IMPORT_IMAGE = '\u0000import';

function MaterialProps({
  m,
  textures,
  edit,
  onDuplicate,
  onRemove,
  used,
}: {
  m: MaterialDef;
  textures: { path: string; name: string }[];
  edit: (patch: Partial<MaterialDef>, label: string, key?: string) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  used: number;
}) {
  const [name, setName] = useState(m.name);
  useEffect(() => setName(m.name), [m.id, m.name]);
  const glows = !!m.emissive;
  const scroll = m.scroll ?? [0, 0];
  return (
    <div className="cw-screens-props" key={m.id}>
      <Row label={t('mat.name')}>
        <input
          className="cw-input"
          aria-label={t('mat.name')}
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          onBlur={() => (name.trim() && name.trim() !== m.name ? edit({ name: name.trim() }, 'Rename material') : setName(m.name))}
        />
      </Row>
      <Row label={t('mat.folder')}>
        <input
          className="cw-input"
          aria-label={t('mat.folder')}
          key={`folder-${m.id}`}
          defaultValue={m.folder ?? ''}
          placeholder={t('mat.folderHint')}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          onBlur={(e) => {
            const v = e.currentTarget.value.trim();
            if (v !== (m.folder ?? '')) edit({ folder: v || undefined }, 'Material folder');
          }}
        />
      </Row>
      <Row label={t('mat.color')}>
        <ColorField label={t('mat.color')} value={m.color} onChange={(v) => edit({ color: v }, 'Material colour', `mat-color-${m.id}`)} />
      </Row>
      <Row label={t('mat.image')}>
        <ImagePick label={t('mat.image')} value={m.map} textures={textures} onChange={(v) => edit({ map: v, color: v && !m.map && m.color === '#b4b4b4' ? '#ffffff' : m.color }, 'Material image')} />
      </Row>
      {m.map && (
        <Row label={t('mat.scale')}>
          <NumberField label="×" ariaLabel={t('mat.scale')} value={m.scale ?? 1} step={0.25} onCommit={(v) => edit({ scale: v > 0 && v !== 1 ? v : undefined }, 'Material image scale')} />
        </Row>
      )}
      {m.map && (
        <label className="cw-screens-sw">
          <Switch label={t('mat.cutout')} checked={m.cutout !== false} onChange={(v) => edit({ cutout: v ? undefined : false }, v ? 'Cut-out on' : 'Cut-out off')} />
          {t('mat.cutout')}
        </label>
      )}
      <Row label={t('mat.sound')}>
        <select className="cw-input" aria-label={t('mat.sound')} value={m.sound ?? ''} onChange={(e) => edit({ sound: (e.currentTarget.value || undefined) as Surface | undefined }, 'Material sound')}>
          <option value="">{`${t('mat.soundGuess')} (${surfaceLabel(surfaceGuess(m))})`}</option>
          {SURFACES.map((s) => (
            <option key={s} value={s}>
              {surfaceLabel(s)}
            </option>
          ))}
        </select>
      </Row>
      <Row label={t('mat.mapping')}>
        <select className="cw-input" aria-label={t('mat.mapping')} value={m.mapping ?? 'face'} onChange={(e) => edit({ mapping: e.currentTarget.value === 'face' ? undefined : (e.currentTarget.value as 'world' | 'object') }, 'Material mapping')}>
          <option value="face">{t('mat.mapFace')}</option>
          <option value="world">{t('mat.mapWorld')}</option>
          <option value="object">{t('mat.mapObject')}</option>
        </select>
      </Row>
      {m.mapping && m.mapping !== 'face' && (
        <Row label={t('cm.tile')}>
          <NumberField label="u" ariaLabel={t('cm.tile')} value={m.tile ?? 128} step={16} onCommit={(v) => v > 0 && edit({ tile: v }, 'Material size in the world')} />
        </Row>
      )}
      <p className="cw-muted cw-screens-note">{t('mat.mappingHint')}</p>
      <Row label={t('mat.normal')}>
        <ImagePick label={t('mat.normal')} value={m.normalMap} textures={textures} onChange={(v) => edit({ normalMap: v, normalStrength: v ? m.normalStrength : undefined }, 'Material surface map')} />
      </Row>
      {m.normalMap && (
        <BarSlider label={t('mat.bumps')} value={m.normalStrength ?? 1} max={2} onChange={(v) => edit({ normalStrength: v === 1 ? undefined : v }, 'Bump strength', `mat-bumps-${m.id}`)} />
      )}
      <BarSlider label={t('mat.roughness')} value={m.roughness} onChange={(v) => edit({ roughness: v }, 'Material roughness', `mat-rough-${m.id}`)} />
      <BarSlider label={t('mat.metalness')} value={m.metalness} onChange={(v) => edit({ metalness: v }, 'Material metalness', `mat-metal-${m.id}`)} />
      <BarSlider percent label={t('mat.opacity')} value={m.opacity ?? 1} onChange={(v) => edit({ opacity: v >= 1 ? undefined : v }, 'Material opacity', `mat-opacity-${m.id}`)} />
      <label className="cw-screens-sw">
        <Switch label={t('mat.glows')} checked={glows} onChange={(v) => edit({ emissive: v ? m.color : undefined, emissiveStrength: v ? 1 : undefined }, v ? 'Material glows' : 'Material stops glowing')} />
        {t('mat.glows')}
      </label>
      {glows && (
        <>
          <Row label={t('mat.glowMap')}>
            <ImagePick label={t('mat.glowMap')} value={m.glowMap} textures={textures} onChange={(v) => edit({ glowMap: v }, 'Glow image')} />
          </Row>
          <Row label={t('mat.glowColor')}>
            <ColorField label={t('mat.glowColor')} value={m.emissive!} onChange={(v) => edit({ emissive: v }, 'Glow colour', `mat-glow-${m.id}`)} />
          </Row>
          <BarSlider label={t('mat.glowStrength')} value={m.emissiveStrength ?? 1} max={10} step={0.1} onChange={(v) => edit({ emissiveStrength: v }, 'Glow strength', `mat-glow-i-${m.id}`)} />
        </>
      )}
      <BarSlider label={t('mat.refraction')} value={m.refraction ?? 0} onChange={(v) => edit({ refraction: v > 0 ? v : undefined }, 'Glass', `mat-glass-${m.id}`)} />
      {(m.refraction ?? 0) > 0 && (
        <>
          <Row label={t('mat.ior')}>
            <NumberField label="#" ariaLabel={t('mat.ior')} value={m.ior ?? 1.5} step={0.05} onCommit={(v) => edit({ ior: Math.max(1, Math.min(2.4, v)) }, 'Glass bending')} />
          </Row>
          <Row label={t('mat.thickness')}>
            <NumberField label="u" ariaLabel={t('mat.thickness')} value={m.thickness ?? 8} step={1} onCommit={(v) => edit({ thickness: Math.max(0, v) }, 'Glass thickness')} />
          </Row>
          <p className="cw-muted cw-screens-note">{t('mat.glassHint')}</p>
        </>
      )}
      <BarSlider label={t('mat.bevel')} value={m.bevel ?? 0} min={0} max={32} step={1} digits={0} onChange={(v) => edit({ bevel: v > 0 ? v : undefined }, 'Bevel edges', `mat-bevel-${m.id}`)} />
      <BarSlider label={t('mat.blend')} value={m.blend ?? 0} min={0} max={64} step={1} digits={0} onChange={(v) => edit({ blend: v > 0 ? v : undefined }, 'Blend into ground', `mat-blend-${m.id}`)} />
      {(m.blend ?? 0) > 0 && (
        <>
          <BarSlider label={t('mat.blendNoise')} value={m.blendNoise ?? 0.5} min={0} max={1} step={0.05} onChange={(v) => edit({ blendNoise: v }, 'Blend edge', `mat-blendn-${m.id}`)} />
          <BarSlider label={t('mat.blendSize')} value={m.blendSize ?? 24} min={2} max={128} step={1} digits={0} onChange={(v) => edit({ blendSize: v }, 'Blend edge', `mat-blends-${m.id}`)} />
        </>
      )}
      <WearSettings m={m} edit={edit} />
      <label className="cw-screens-sw">
        <Switch label={t('mat.twoSided')} checked={!!m.doubleSided} onChange={(v) => edit({ doubleSided: v || undefined }, v ? 'Two-sided on' : 'Two-sided off')} />
        {t('mat.twoSided')}
      </label>
      <Row label={t('mat.scroll')}>
        <span className="cw-screens-pair">
          <NumberField label="↔" ariaLabel={t('mat.scrollX')} value={scroll[0]} step={4} onCommit={(v) => edit({ scroll: v || scroll[1] ? [v, scroll[1]] : undefined }, 'Material scroll')} />
          <NumberField label="↕" ariaLabel={t('mat.scrollY')} value={scroll[1]} step={4} onCommit={(v) => edit({ scroll: v || scroll[0] ? [scroll[0], v] : undefined }, 'Material scroll')} />
        </span>
      </Row>
      <p className="cw-muted cw-screens-note">{t('mat.scrollHint')}</p>
      <div className="cw-screens-pair">
        <Button size="sm" onClick={onDuplicate}>
          {t('mat.duplicate')}
        </Button>
        <Button size="sm" onClick={onRemove}>
          {t('mat.remove')}
        </Button>
      </div>
      {used > 0 && <p className="cw-muted cw-screens-note">{t('mat.removeHint')}</p>}
    </div>
  );
}

/** Texture repeats on the preview shapes, so a material looks the size it will in the level (128-unit shapes). */
export function previewGeometry(shape: Exclude<Shape, 'model'>, tiles = 1): THREE.BufferGeometry {
  const g = shape === 'sphere' ? new THREE.SphereGeometry(72, 64, 32) : shape === 'cube' ? new THREE.BoxGeometry(128, 128, 128) : new THREE.PlaneGeometry(192, 128);
  // Face coordinates: one dev tile (256 texels) is 64 units.
  const [su, sv] = shape === 'sphere' ? [(2 * Math.PI * 72) / 64, (Math.PI * 72) / 64] : shape === 'cube' ? [2, 2] : [3, 2];
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su * tiles, (1 - uv.getY(i)) * sv * tiles);
  uv.needsUpdate = true;
  return g;
}

/** The preview model (loaded once): its meshes, centred and sized to the other shapes. */
let modelLoad: Promise<THREE.Object3D> | null = null;
function previewModel(): Promise<THREE.Object3D> {
  modelLoad ??= new GLTFLoader().loadAsync(placeholderModel).then((gltf) => {
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    // Parts far from the rest (stray objects in the file) are left out, so the model fills the view.
    const parts: { mesh: THREE.Object3D; box: THREE.Box3; c: THREE.Vector3 }[] = [];
    root.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const b = new THREE.Box3().setFromObject(o);
      parts.push({ mesh: o, box: b, c: b.getCenter(new THREE.Vector3()) });
    });
    const med = (k: 'x' | 'y' | 'z') => parts.map((q) => q.c[k]).sort((a, b) => a - b)[Math.floor(parts.length / 2)] ?? 0;
    const mid = new THREE.Vector3(med('x'), med('y'), med('z'));
    const dists = parts.map((q) => q.c.distanceTo(mid)).sort((a, b) => a - b);
    const typical = Math.max(dists[Math.floor(dists.length / 2)] ?? 0, 1e-3);
    const box = new THREE.Box3();
    for (const q of parts) {
      if (q.c.distanceTo(mid) > typical * 6) q.mesh.visible = false;
      else box.union(q.box);
    }
    const size = box.getSize(new THREE.Vector3());
    const k = 150 / Math.max(size.x, size.y, size.z, 1e-6);
    const centre = box.getCenter(new THREE.Vector3());
    const holder = new THREE.Group();
    root.position.sub(centre);
    holder.add(root);
    holder.scale.setScalar(k);
    return holder;
  });
  modelLoad.catch(() => (modelLoad = null));
  return modelLoad;
}

export function MaterialPreview({ id, shape }: { id: string; shape: Shape }) {
  /** How many times the material repeats (kept between previews). */
  const [tiles, setTilesState] = useState(() => {
    try {
      return Math.min(16, Math.max(0.25, Number(localStorage.getItem('cw-mats-tiles')) || 1));
    } catch {
      return 1;
    }
  });
  const setTiles = (v: number) => {
    const n = Math.min(16, Math.max(0.25, Math.round(v * 100) / 100));
    setTilesState(n);
    try {
      localStorage.setItem('cw-mats-tiles', String(n));
    } catch {
      /* ignore */
    }
  };
  /** What is being typed in the tile box (set on Enter or leaving it, so 0.5 can be typed past “0”). */
  const [tilesText, setTilesText] = useState<string | null>(null);
  const tilesCancelled = useRef(false);
  const commitTiles = () => {
    if (tilesCancelled.current) {
      tilesCancelled.current = false;
      setTilesText(null);
      return;
    }
    if (tilesText === null) return;
    const v = Number(tilesText.replace(',', '.'));
    setTilesText(null);
    if (Number.isFinite(v) && v > 0) setTiles(v);
  };
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!full) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [full]);
  const host = useRef<HTMLDivElement>(null);
  const turn = useRef({ yaw: 0.6, pitch: 0.25, drag: null as null | { x: number; y: number; light: boolean }, idle: 0 });
  /** Closer or further (1 = the whole shape in view), and where the main light comes from. */
  const [zoomValue, setZoomValue] = useState(() => {
    try { return Math.max(.3, Math.min(2.5, Number(localStorage.getItem('cw-mats-preview-zoom')) || 1)); }
    catch { return 1; }
  });
  const view = useRef({ zoom: zoomValue, az: -0.6, el: 0.6, panX: 0, panY: 0, dirty: () => {} });
  const reportZoom = (n: number) => {
    setZoomValue(n);
    try { localStorage.setItem('cw-mats-preview-zoom', String(n)); } catch { /* storage unavailable */ }
  };
  const [lightMode, setLightMode] = useState(false);
  const lightRef = useRef(false);
  lightRef.current = lightMode;
  const geometry = useMemo(() => (shape === 'model' ? null : previewGeometry(shape, tiles)), [shape, tiles]);
  useEffect(() => () => geometry?.dispose(), [geometry]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio, window.cocoa.platform === 'web' && matchMedia('(pointer: coarse)').matches ? 1.5 : 2));
    r.domElement.setAttribute('aria-label', t('mat.preview'));
    r.domElement.setAttribute('data-testid', 'material-preview');
    el.appendChild(r.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xdfe8f2, 0x3a3834, 1.2));
    const key = new THREE.DirectionalLight(0xffffff, 2.8);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xbcd2ff, 0.6);
    rim.position.set(260, 60, -300);
    scene.add(rim);
    const cam = new THREE.PerspectiveCamera(30, 1, 10, 4000);
    const base = shape === 'cube' ? 560 : shape === 'wall' ? 500 : shape === 'model' ? 520 : 420;
    let dirty = true;
    view.current.dirty = () => (dirty = true);
    const material = projectMaterial(id, () => (dirty = true));
    // (The model's own geometry is copied, so its UVs can be scaled for the tile amount.)
    const mesh: THREE.Object3D = geometry ? new THREE.Mesh(geometry, material) : new THREE.Group();
    scene.add(mesh);
    const owned: THREE.BufferGeometry[] = [];
    let gone = false;
    if (!geometry)
      void previewModel().then((src) => {
        if (gone) return;
        const copy = src.clone(true);
        copy.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          const g = m.geometry.clone();
          const uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined;
          if (uv) {
            for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * tiles, uv.getY(i) * tiles);
            uv.needsUpdate = true;
          }
          owned.push(g);
          m.geometry = g;
          m.material = material;
        });
        mesh.add(copy);
        dirty = true;
      });
    const size = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      r.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      dirty = true;
    };
    const obs = new ResizeObserver(size);
    obs.observe(el);
    size();
    let raf = 0;
    let last = performance.now();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const tr = turn.current;
      // Turns slowly on its own until dragged (or zoomed in); picks up again a few seconds after.
      if (!tr.drag && now > tr.idle && shape !== 'wall' && view.current.zoom >= 1) {
        tr.yaw += dt * 0.35;
        dirty = true;
      }
      if (!el.clientWidth || !el.clientHeight || document.hidden) return;
      if (tickMaterials(now)) dirty = true;
      if (!dirty) return;
      dirty = false;
      const v = view.current;
      cam.position.set(v.panX, v.panY, base * v.zoom);
      key.position.set(Math.sin(v.az) * Math.cos(v.el) * 450, Math.sin(v.el) * 450, Math.cos(v.az) * Math.cos(v.el) * 450);
      mesh.rotation.set(tr.pitch, tr.yaw, 0, 'XYZ');
      r.render(scene, cam);
    };
    loop();
    const fingers = new Map<number, { x: number; y: number }>();
    let pinch: { distance: number; x: number; y: number; zoom: number; panX: number; panY: number } | null = null;
    let tap: { x: number; y: number; at: number } | null = null;
    let origin: { x: number; y: number; at: number } | null = null;
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (fingers.size === 2) {
          const [a,b] = Array.from(fingers.values());
          if (a && b) pinch = { distance: Math.max(1, Math.hypot(a.x-b.x,a.y-b.y)), x: (a.x+b.x)/2, y: (a.y+b.y)/2, zoom: view.current.zoom, panX: view.current.panX, panY: view.current.panY };
          origin = null; tap = null; turn.current.drag = null;
        } else if (fingers.size === 1) origin = { x: e.clientX, y: e.clientY, at: performance.now() };
        if (pinch) { r.domElement.setPointerCapture(e.pointerId); return; }
      }
      turn.current.drag = { x: e.clientX, y: e.clientY, light: lightRef.current || e.shiftKey || e.button === 2 };
      r.domElement.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch) {
        const [a,b] = Array.from(fingers.values());
        if (!a || !b) return;
        const v = view.current;
        v.zoom = Math.max(.3, Math.min(2.5, pinch.zoom * pinch.distance / Math.max(1, Math.hypot(a.x-b.x,a.y-b.y))));
        const units = 2 * base * v.zoom * Math.tan(Math.PI / 12) / Math.max(1, el.clientHeight);
        v.panX = pinch.panX - ((a.x+b.x)/2-pinch.x)*units;
        v.panY = pinch.panY + ((a.y+b.y)/2-pinch.y)*units;
        reportZoom(v.zoom);
        dirty = true;
        return;
      }
      const tr = turn.current;
      if (!tr.drag) return;
      const dx = e.clientX - tr.drag.x, dy = e.clientY - tr.drag.y;
      if (tr.drag.light) {
        const v = view.current;
        v.az += dx * 0.012;
        v.el = Math.max(-1.3, Math.min(1.45, v.el - dy * 0.012));
      } else {
        tr.yaw += dx * 0.01;
        tr.pitch = Math.max(-1.2, Math.min(1.2, tr.pitch + dy * 0.01));
      }
      tr.drag = { ...tr.drag, x: e.clientX, y: e.clientY };
      dirty = true;
    };
    const up = (e: PointerEvent) => {
      const wasPinch = !!pinch;
      if (e.pointerType === 'touch') {
        fingers.delete(e.pointerId);
        if (!fingers.size) pinch = null;
        if (!wasPinch && e.type === 'pointerup' && origin && performance.now()-origin.at < 300 && Math.hypot(e.clientX-origin.x,e.clientY-origin.y) < 10) {
          if (tap && performance.now()-tap.at < 400 && Math.hypot(e.clientX-tap.x,e.clientY-tap.y) < 35) { reset(); tap = null; }
          else tap = { x: e.clientX, y: e.clientY, at: performance.now() };
        } else tap = null;
        origin = null;
      }
      turn.current.drag = null;
      turn.current.idle = performance.now() + 4000;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = view.current;
      v.zoom = Math.max(0.3, Math.min(2.5, v.zoom * Math.exp(e.deltaY * 0.0012)));
      reportZoom(v.zoom);
      turn.current.idle = performance.now() + 4000;
      dirty = true;
    };
    const reset = () => {
      Object.assign(view.current, { zoom: 1, az: -0.6, el: 0.6, panX: 0, panY: 0 });
      reportZoom(1);
      Object.assign(turn.current, { yaw: 0.6, pitch: 0.25 });
      dirty = true;
    };
    const noMenu = (e: Event) => e.preventDefault();
    r.domElement.addEventListener('pointerdown', down);
    r.domElement.addEventListener('pointermove', move);
    r.domElement.addEventListener('pointerup', up);
    r.domElement.addEventListener('pointercancel', up);
    r.domElement.addEventListener('wheel', wheel, { passive: false });
    r.domElement.addEventListener('dblclick', reset);
    r.domElement.addEventListener('contextmenu', noMenu);
    return () => {
      gone = true;
      for (const g of owned) g.dispose();
      cancelAnimationFrame(raf);
      obs.disconnect();
      releaseMaterial(material);
      material.dispose();
      r.dispose();
      // (Rebuilt on every shape, tile or material change: let the context go now rather than at garbage
      // collection, or the browser's limit drops the oldest one — the level's or the graph's.)
      r.forceContextLoss();
      r.domElement.remove();
    };
  }, [id, geometry, shape, tiles]);

  const zoomBy = (k: number) => {
    const v = view.current;
    v.zoom = Math.max(0.3, Math.min(2.5, v.zoom * k));
    reportZoom(v.zoom);
    turn.current.idle = performance.now() + 4000;
    v.dirty();
  };
  return (
    <div className={`cw-mats-preview-wrap${lightMode ? ' light' : ''}${full ? ' full' : ''}`}>
      <div className="cw-mats-preview" ref={host} />
      <div className="cw-mats-preview-tools">
        <label className="cw-mats-tiles">
          <span>{t('mat.tiles')}</span>
          <input
            inputMode="decimal"
            value={tilesText ?? String(tiles)}
            aria-label={t('mat.tiles')}
            onFocus={(e) => {
              setTilesText(String(tiles));
              e.currentTarget.select();
            }}
            onChange={(e) => setTilesText(e.currentTarget.value)}
            onBlur={commitTiles}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') e.currentTarget.blur();
              else if (e.key === 'Escape') {
                tilesCancelled.current = true;
                e.currentTarget.blur();
              } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault();
                const n = Math.min(16, Math.max(0.25, tiles + (e.key === 'ArrowUp' ? 0.25 : -0.25)));
                setTiles(n);
                setTilesText(String(n));
              }
            }}
          />
        </label>
        <button type="button" className="cw-iconbtn" aria-label={t('mat.zoomIn')} title={t('mat.zoomIn')} onClick={() => zoomBy(0.8)}>
          +
        </button>
        <button type="button" className="cw-iconbtn" aria-label={t('mat.zoomOut')} title={t('mat.zoomOut')} onClick={() => zoomBy(1.25)}>
          −
        </button>
        <span className="cm-preview-zoom-value mono" data-testid="material-preview-zoom">{Math.round(100 / zoomValue)}%</span>
        <button type="button" className="cw-iconbtn" aria-label={getLang() === 'ru' ? 'Вписать 3D' : 'Fit 3D view'} title="100%" onClick={() => { view.current.panX = 0; view.current.panY = 0; zoomBy(1 / view.current.zoom); }}>↺</button>
        <button type="button" className={`cw-iconbtn${lightMode ? ' on' : ''}`} aria-pressed={lightMode} aria-label={t('mat.turnLight')} title={t('mat.turnLightHint')} onClick={() => setLightMode((v) => !v)}>
          ☀
        </button>
        <button type="button" className={`cw-iconbtn${full ? ' on' : ''}`} aria-pressed={full} aria-label={full ? t('mat.exitFull') : t('mat.full')} onClick={() => setFull((v) => !v)}>
          {full ? '✕' : '⛶'}
        </button>
      </div>
    </div>
  );
}

/** The wear layer (CM3): another look on edges, in creases and on top, broken up by noise. */
export function WearSettings({ m, edit }: { m: MaterialDef; edit: (patch: Partial<MaterialDef>, label: string, key?: string) => void }) {
  const w = m.wear;
  const set = (patch: Partial<WearDef>, label: string, key?: string) => w && edit({ wear: { ...w, ...patch } }, label, key ? `wear-${key}-${m.id}` : undefined);
  return (
    <div className="cm-own" role="group" aria-label={t('wear.title')}>
      <label className="cw-screens-sw">
        <Switch label={t('wear.title')} checked={!!w} onChange={(v) => edit({ wear: v ? newWear() : undefined }, v ? 'Wear on' : 'Wear off')} />
        {t('wear.title')}
      </label>
      {w && (
        <>
          <BarSlider label={t('wear.edge')} value={w.edge} onChange={(v) => set({ edge: v }, 'Wear on edges', 'edge')} />
          <BarSlider label={t('wear.crease')} value={w.crease} onChange={(v) => set({ crease: v }, 'Wear in creases', 'crease')} />
          <BarSlider label={t('wear.up')} value={w.up} onChange={(v) => set({ up: v }, 'Wear on top', 'up')} />
          <BarSlider label={t('wear.width')} value={w.width} min={0.5} max={32} step={0.5} onChange={(v) => set({ width: v }, 'Wear width', 'width')} />
          <BarSlider label={t('wear.noise')} value={w.noise} onChange={(v) => set({ noise: v }, 'Wear noise', 'noise')} />
          <Row label={t('wear.color')}>
            <ColorField label={t('wear.color')} value={w.color} onChange={(v) => set({ color: v }, 'Wear colour', 'color')} />
          </Row>
          <BarSlider label={t('wear.roughness')} value={w.roughness} onChange={(v) => set({ roughness: v }, 'Wear roughness', 'rough')} />
          <BarSlider label={t('wear.metalness')} value={w.metalness} onChange={(v) => set({ metalness: v }, 'Wear metal', 'metal')} />
          <p className="cw-muted cw-screens-note">{t(m.graph ? 'wear.graphHint' : 'wear.hint')}</p>
        </>
      )}
    </div>
  );
}
