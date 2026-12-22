/**
 * Cocoa Materials: the graph of a graph material (decision C2: React Flow, in CocoaCanvas styling). Nodes show
 * what they make; wires go from an output (right) to an input (left). Right-click, Space, Ctrl+A or “+ Node” adds a
 * node; Delete removes the picked nodes or wires. Dragging on empty graph draws a box that picks nodes (moved
 * together); the middle or right button pans. Sections are labelled boxes behind nodes that carry the nodes
 * inside them when moved. The right side shows the material on a shape (or the picked node's picture flat) and
 * the settings of the picked node, or of the material when no node is picked; the preview can be kept on one
 * node (its ◉ button, or double-click) while another node is picked and changed.
 */
import { BAKE_SIZES, type MaterialDef } from '@cocoaworlds/core';
import {
  GROUPS,
  NODES,
  SECTION_COLORS,
  connect,
  disconnect,
  expose,
  exposedOf,
  unexpose,
  withOverrides,
  newNode,
  newSection,
  nodeDef,
  paramsOf,
  removeNodes,
  removeSections,
  sectionMembers,
  setParam,
  setSection,
  wouldLoop,
  type GraphNode,
  type GraphSection,
  type L,
  type MatGraph,
  type Param,
  type ParamValue,
  type RampStop,
} from '@cocoaworlds/materials';
import { Button, ColorField, NumberField, Segmented, Switch } from '@cocoaworlds/ui';
import {
  Background,
  Controls,
  Handle,
  NodeResizer,
  Position,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  applyNodeChanges,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getLang, t } from '../i18n';
import { LiveGraph, bakeLater, bakeNow, endGraphGesture, loadGraph, nodeIcons, setGraph, setGraphLive, useGraphs } from '../materials/graphs';
import { useEditor } from '../store';
import { BarSlider, ImagePick, MaterialPreview, Row, WearSettings, type Shape } from './MaterialsPanel';

const say = (x: L) => (getLang() === 'ru' ? x.ru : x.en);

/** Search aliases do not change serialized graph node types. */
const nodeSearchAliases: Record<string, string> = { gradientMap: 'color ramp colour ramp' };
const matchesNodeSearch = (n: (typeof NODES)[number], query: string): boolean =>
  !query || [say(n.label), n.label.en, say(n.hint), nodeSearchAliases[n.type] ?? '']
    .some((text) => text.toLowerCase().includes(query));
/** The live picture size: the baked size, but no more than 512 while editing. */
const liveSize = (m: MaterialDef) => Math.min(m.bakeSize ?? 512, 512);

interface Ctx {
  live: LiveGraph | null;
  /** Start lifting the wire plugged into an input (to move it to another input, or unplug it). */
  lift?: (to: string, input: string, e: React.PointerEvent) => void;
  /** Bumped when pictures are redrawn (nodes repaint their errors). */
  errors: ReadonlyMap<string, string>;
  /** The node the preview is kept on (whatever is picked), or null when it follows the picked node. */
  viewed?: string | null;
  toggleView?: (id: string) => void;
  editSection?: (id: string, patch: Partial<Omit<GraphSection, 'id'>>, label: string, key?: string) => void;
}
const GraphCtx = createContext<Ctx>({ live: null, errors: new Map() });

type CmNode = Node<{ node: GraphNode; wired: string[] }, 'cm'>;
type SecNode = Node<{ section: GraphSection }, 'section'>;
type AnyNode = CmNode | SecNode;
/** Sections lie under everything (even when picked, which lifts a node by 1000). */
const SECTION_Z = -2000;

const Thumb = memo(function Thumb({ id, size = 116 }: { id: string; size?: number }) {
  const { live } = useContext(GraphCtx);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!live || !ref.current) return;
    return live.attachThumb(id, ref.current);
  }, [live, id]);
  return <canvas ref={ref} width={size} height={size} className="cm-thumb" style={{ width: size, height: size }} />;
});

function CmNodeView({ id, data, selected }: NodeProps<CmNode>) {
  const def = nodeDef(data.node.type)!;
  // (Before the early return: hooks run in the same order every time.)
  const { errors, lift, viewed, toggleView } = useContext(GraphCtx);
  if (def.type === 'reroute')
    return (
      <div className={`cm-reroute${selected ? ' on' : ''}`} data-node-type="reroute" aria-label={say(def.label)}>
        <Handle type="target" position={Position.Left} id="in" className="cm-h color" />
        <Handle type="source" position={Position.Right} id="out" className="cm-h color" />
      </div>
    );
  const err = errors.get(id);
  const shown = viewed === id;
  return (
    <div className={`cm-node g-${def.group}${def.group === 'output' ? ' out' : ''}${selected ? ' on' : ''}${err ? ' bad' : ''}${shown ? ' viewed' : ''}`} title={err ?? undefined} data-node-type={def.type} aria-label={say(def.label)}>
      <div className="cm-node-h">
        <span>{say(def.label)}</span>
        {/* (Keeps the preview on this node; doesn't pick it, so another node can be changed meanwhile.) */}
        <button
          type="button"
          className={`cm-view nodrag${shown ? ' on' : ''}`}
          aria-pressed={shown}
          aria-label={shown ? t('cm.unlockView') : t('cm.lockView')}
          title={shown ? t('cm.unlockView') : t('cm.lockView')}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            toggleView?.(id);
          }}
        >
          ◉
        </button>
      </div>
      <div className="cm-node-b">
        <div className="cm-ports">
          {def.inputs.map((p) => (
            <div
              className={`cm-port${data.wired.includes(p.id) ? ' wired nodrag' : ''}`}
              key={p.id}
              // A plugged input: grabbing it lifts the wire instead of starting a new one.
              onPointerDownCapture={(e) => {
                if (e.button !== 0 || !data.wired.includes(p.id) || !(e.target as HTMLElement).closest('.react-flow__handle')) return;
                e.preventDefault();
                e.stopPropagation();
                lift?.(id, p.id, e);
              }}
              onMouseDownCapture={(e) => data.wired.includes(p.id) && (e.target as HTMLElement).closest('.react-flow__handle') && e.stopPropagation()}
            >
              <Handle type="target" position={Position.Left} id={p.id} className={`cm-h ${p.kind}`} />
              <span>{say(p.label)}</span>
            </div>
          ))}
        </div>
        {def.group === 'output' ? <Thumb id={id} size={56} /> : <Thumb id={id} />}
      </div>
      {def.output && <Handle type="source" position={Position.Right} id="out" className={`cm-h ${def.output}`} />}
    </div>
  );
}

/** A section: a labelled, coloured box behind nodes (dragged by its title, resized by its edges when picked). */
function SectionView({ id, data, selected }: NodeProps<SecNode>) {
  const { editSection } = useContext(GraphCtx);
  const s = data.section;
  const [editing, setEditing] = useState(false);
  const color = s.color ?? SECTION_COLORS[0]!;
  return (
    <>
      <NodeResizer isVisible={!!selected} minWidth={120} minHeight={80} color={color} handleClassName="cm-sec-handle" lineClassName="cm-sec-line" onResizeEnd={() => endGraphGesture()} />
      <div className={`cm-sec${selected ? ' on' : ''}`} style={{ '--sec': color } as React.CSSProperties} data-testid="graph-section" role="group" aria-label={s.label}>
        <div className="cm-sec-h" title={t('cm.sectionHint')} onDoubleClick={() => setEditing(true)}>
          {editing ? (
            <input
              className="cw-input nodrag"
              autoFocus
              defaultValue={s.label}
              aria-label={t('cm.sectionName')}
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') e.currentTarget.blur();
                if (e.key === 'Escape') {
                  e.currentTarget.value = s.label;
                  e.currentTarget.blur();
                }
              }}
              onBlur={(e) => {
                const v = e.currentTarget.value.trim();
                setEditing(false);
                if (v && v !== s.label) editSection?.(id, { label: v }, 'Rename section');
              }}
            />
          ) : (
            <span className="cm-sec-name">{s.label}</span>
          )}
          <button
            type="button"
            className="cm-sec-col nodrag"
            style={{ background: color }}
            aria-label={t('cm.sectionColour')}
            title={t('cm.sectionColour')}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              const next = SECTION_COLORS[(SECTION_COLORS.indexOf(color) + 1) % SECTION_COLORS.length]!;
              editSection?.(id, { color: next === SECTION_COLORS[0] ? undefined : next }, 'Section colour');
            }}
          />
        </div>
      </div>
    </>
  );
}
const nodeTypes = { cm: CmNodeView, section: SectionView };

/** Node types added lately (newest first), shown at the top of the add menu. */
const RECENT_KEY = 'cw-cm-recent';
function recentTypes(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!nodeDef(x)) : [];
  } catch {
    return [];
  }
}
function noteRecent(type: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([type, ...recentTypes().filter((x) => x !== type)].slice(0, 5)));
  } catch {
    /* ignore */
  }
}

/** The add-node menu: search box, the recently added nodes, then the nodes by group. */
function AddMenu({ at, onPick, onClose }: { at: { x: number; y: number }; onPick: (type: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const query = q.trim().toLowerCase();
  const list = NODES.filter((n) => !n.hidden).filter((n) => matchesNodeSearch(n, query));
  const [recent] = useState(recentTypes);
  // In the order shown (so the arrow keys follow what is on screen).
  const sections = [
    ...(query ? [] : [{ id: 'recent', label: t('cm.recent'), items: recent.map((r) => NODES.find((n) => n.type === r && !n.hidden)!).filter(Boolean) }]),
    ...GROUPS.map((g) => ({ id: g.id, label: say(g.label), items: list.filter((n) => n.group === g.id) })),
  ].filter((x) => x.items.length);
  const shown = sections.flatMap((x) => x.items);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as globalThis.Node) && onClose();
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [onClose]);
  useEffect(() => {
    ref.current?.querySelector('.cm-add-list .hi')?.scrollIntoView({ block: 'nearest' });
  }, [hi]);
  let i = 0;
  return (
    <div className="cm-add" ref={ref} style={{ left: at.x, top: at.y }} role="dialog" aria-label={t('cm.addNode')}>
      <input
        className="cw-input"
        autoFocus
        placeholder={t('cm.search')}
        aria-label={t('cm.search')}
        value={q}
        onChange={(e) => {
          setQ(e.currentTarget.value);
          setHi(0);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') onClose();
          if (e.key === 'ArrowDown') setHi((h) => Math.min(shown.length - 1, h + 1));
          if (e.key === 'ArrowUp') setHi((h) => Math.max(0, h - 1));
          if (e.key === 'Enter' && shown[hi]) onPick(shown[hi]!.type);
        }}
      />
      <div className="cm-add-list" role="menu">
        {sections.map((g) => (
          <div key={g.id}>
            <div className="cm-add-g">{g.label}</div>
            {g.items.map((n) => {
              const k = i++;
              return (
                <button key={`${g.id}-${n.type}`} type="button" role="menuitem" className={k === hi ? 'hi' : ''} onClick={() => onPick(n.type)}>
                  <i className={`cm-dot g-${n.group}`} />
                  {say(n.label)}
                </button>
              );
            })}
          </div>
        ))}
        {!shown.length && <div className="cw-muted cm-add-none">{t('cm.noMatch')}</div>}
      </div>
    </div>
  );
}

/** The node library (left of the graph, as in Substance Designer): search, groups, a picture of each node. */
function NodeLibrary({ onAdd, onDropAt, onHide, wide }: { onAdd: (type: string) => void; onDropAt: (type: string, x: number, y: number) => void; onHide: () => void; wide: boolean }) {
  const [q, setQ] = useState('');
  // Width: dragged by the right edge, kept between visits (grid of pictures once it is wide enough).
  const [width, setWidth] = useState<number | null>(() => {
    try {
      const v = Number(localStorage.getItem('cw-cm-library-w'));
      return v > 0 ? v : null;
    } catch {
      return null;
    }
  });
  const w = width ?? (wide ? 360 : 200);
  const resize = (e: React.PointerEvent) => {
    e.preventDefault();
    const x0 = e.clientX, w0 = w;
    let last = w0;
    const move = (ev: PointerEvent) => {
      last = Math.round(Math.min(560, Math.max(150, w0 + ev.clientX - x0)));
      setWidth(last);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      try {
        localStorage.setItem('cw-cm-library-w', String(last));
      } catch {
        /* storage off */
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  // Touch: hold a node for a moment (or slide it sideways) to drag it onto the graph.
  const listRef = useRef<HTMLDivElement>(null);
  const [ghost, setGhost] = useState<{ type: string; x: number; y: number } | null>(null);
  const touch = useRef<{ type: string; x: number; y: number; at: number; dragging: boolean; timer: number } | null>(null);
  const dropped = useRef(0);
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const start = (e: TouchEvent) => {
      const item = (e.target as HTMLElement).closest<HTMLElement>('[data-node-type]');
      const t0 = e.touches[0];
      if (!item || !t0 || e.touches.length !== 1) return;
      const type = item.dataset.nodeType!;
      const cur = { type, x: t0.clientX, y: t0.clientY, at: performance.now(), dragging: false, timer: 0 };
      cur.timer = window.setTimeout(() => {
        if (touch.current !== cur) return;
        cur.dragging = true;
        setGhost({ type, x: cur.x, y: cur.y });
      }, 280);
      touch.current = cur;
    };
    const move = (e: TouchEvent) => {
      const cur = touch.current;
      const t0 = e.touches[0];
      if (!cur || !t0) return;
      const dx = t0.clientX - cur.x, dy = t0.clientY - cur.y;
      if (!cur.dragging) {
        if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.5) cur.dragging = true;
        else if (Math.hypot(dx, dy) > 10) {
          // A scroll of the list.
          clearTimeout(cur.timer);
          touch.current = null;
          return;
        } else return;
      }
      e.preventDefault();
      setGhost({ type: cur.type, x: t0.clientX, y: t0.clientY });
    };
    const end = (e: TouchEvent) => {
      const cur = touch.current;
      touch.current = null;
      if (!cur) return;
      clearTimeout(cur.timer);
      if (!cur.dragging) return;
      const t0 = e.changedTouches[0];
      setGhost(null);
      dropped.current = performance.now();
      if (t0 && e.type === 'touchend') onDropAt(cur.type, t0.clientX, t0.clientY);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [onDropAt]);
  const [shut, setShut] = useState<Set<string>>(new Set());
  const icons = useMemo(() => nodeIcons(), []);
  const query = q.trim().toLowerCase();
  const match = (n: (typeof NODES)[number]) => !n.hidden && (matchesNodeSearch(n, query));
  return (
    <aside className={`cm-lib${w >= 300 ? ' wide' : ''}`} style={{ width: w }} aria-label={t('cm.library')}>
      <div className="cm-lib-grip" role="separator" aria-orientation="vertical" aria-label={t('cm.resizeLibrary')} onPointerDown={resize} onDoubleClick={() => { setWidth(null); try { localStorage.removeItem('cw-cm-library-w'); } catch { /* storage off */ } }} />
      <div className="cm-lib-h">
        <span>{t('cm.library')}</span>
        <button type="button" className="cw-iconbtn" aria-label={t('cm.hideLibrary')} title={t('cm.hideLibrary')} onClick={onHide}>
          ‹
        </button>
      </div>
      <input className="cw-input" placeholder={t('cm.search')} aria-label={t('cm.searchLibrary')} value={q} onChange={(e) => setQ(e.currentTarget.value)} onKeyDown={(e) => e.stopPropagation()} />
      <div className="cm-lib-list" ref={listRef}>
        {GROUPS.map((g) => {
          const items = NODES.filter((n) => n.group === g.id && match(n));
          if (!items.length) return null;
          const open = !!query || !shut.has(g.id);
          return (
            <section key={g.id} aria-label={say(g.label)}>
              <button
                type="button"
                className="cm-lib-g"
                aria-expanded={open}
                onClick={() =>
                  setShut((s) => {
                    const n = new Set(s);
                    n.has(g.id) ? n.delete(g.id) : n.add(g.id);
                    return n;
                  })
                }
              >
                <i className={`cm-dot g-${g.id}`} />
                {say(g.label)}
                <span className="cw-muted">{items.length}</span>
              </button>
              {open && (
                <div className="cm-lib-items">
                  {items.map((n) => (
                    <button
                      key={n.type}
                      type="button"
                      className="cm-lib-item"
                      draggable
                      data-node-type={n.type}
                      aria-label={say(n.label)}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(NODE_DRAG, n.type);
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => performance.now() - dropped.current > 400 && onAdd(n.type)}
                      onContextMenu={(e) => e.preventDefault()}
                    >
                      {icons.get(n.type) ? <img src={icons.get(n.type)} alt="" width={40} height={40} draggable={false} /> : <i className={`cm-lib-ph g-${n.group}`} />}
                      <span>{say(n.label)}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          );
        })}
        {!NODES.some(match) && <div className="cw-muted cm-add-none">{t('cm.noMatch')}</div>}
      </div>
      {ghost && (
        <div className="cm-lib-ghost" style={{ left: ghost.x, top: ghost.y }} aria-hidden>
          {icons.get(ghost.type) ? <img src={icons.get(ghost.type)} alt="" width={40} height={40} /> : <i className={`cm-lib-ph g-${nodeDef(ghost.type)?.group}`} />}
          <span>{say(nodeDef(ghost.type)!.label)}</span>
        </div>
      )}
    </aside>
  );
}

const NODE_DRAG = 'application/x-cocoaworlds-node';

/** Copied nodes (and the wires between them). Lives for the session, so it pastes into another material too. */
let nodeClipboard: { nodes: GraphNode[]; links: MatGraph['links'] } | null = null;

function copyNodes(g: MatGraph, ids: string[]): boolean {
  const set = new Set(ids);
  const nodes = g.nodes.filter((n) => set.has(n.id));
  if (!nodes.length) return false;
  nodeClipboard = { nodes: structuredClone(nodes), links: g.links.filter((l) => set.has(l.from) && set.has(l.to)) };
  return true;
}

/** The copied nodes with new ids, their top-left corner at `at` (or a step off where they were). */
function pasteNodes(g: MatGraph, at: { x: number; y: number } | null): { graph: MatGraph; ids: string[] } | null {
  const c = nodeClipboard;
  if (!c) return null;
  const minX = Math.min(...c.nodes.map((n) => n.x)), minY = Math.min(...c.nodes.map((n) => n.y));
  const [dx, dy] = at ? [Math.round(at.x - minX), Math.round(at.y - minY)] : [40, 40];
  const ids = new Map(c.nodes.map((n) => [n.id, newNode(n.type).id]));
  const nodes = c.nodes.map((n) => ({ ...structuredClone(n), id: ids.get(n.id)!, x: n.x + dx, y: n.y + dy }));
  const links = c.links.map((l) => ({ from: ids.get(l.from)!, to: ids.get(l.to)!, input: l.input }));
  return { graph: { ...g, nodes: [...g.nodes, ...nodes], links: [...g.links, ...links] }, ids: nodes.map((n) => n.id) };
}

function Flow({ path, graph, sel, onSelect, wideLibrary }: { path: string; graph: MatGraph; sel: string[]; onSelect: (ids: string[]) => void; wideLibrary: boolean }) {
  const rf = useReactFlow();
  const host = useRef<HTMLDivElement>(null);
  const ctx = useContext(GraphCtx);
  const pointer = useRef({ x: 0, y: 0 });
  const [menu, setMenu] = useState<{ x: number; y: number; flow: { x: number; y: number } } | null>(null);
  const [nodes, setNodes] = useState<AnyNode[]>([]);
  const [edgeSel, setEdgeSel] = useState<Set<string>>(new Set());
  /** A wire being lifted off an input (drawn from its output to the mouse, in the graph's own pixels). */
  const [lifted, setLifted] = useState<{ from: string; to: string; input: string; start: { x: number; y: number }; at: { x: number; y: number } } | null>(null);

  const graphRef = useRef(graph);
  graphRef.current = graph;
  const selRef = useRef(sel);
  selRef.current = sel;

  // The graph is the truth; React Flow's own list follows it (keeping drags and selection smooth).
  useEffect(() => {
    setNodes((prev) => {
      const old = new Map(prev.map((n) => [n.id, n]));
      const sections: SecNode[] = (graph.sections ?? []).map((s) => {
        const o = old.get(s.id);
        const dragging = o?.dragging;
        return {
          id: s.id,
          type: 'section',
          position: dragging ? o!.position : { x: s.x, y: s.y },
          width: s.w,
          height: s.h,
          data: { section: s },
          selected: sel.includes(s.id),
          dragging,
          zIndex: SECTION_Z,
          dragHandle: '.cm-sec-h',
          className: 'cm-sec-node',
          ...(o?.measured ? { measured: o.measured } : {}),
        };
      });
      const cm: CmNode[] = graph.nodes.map((n) => {
        const o = old.get(n.id);
        const dragging = o?.dragging;
        const wired = graph.links.filter((l) => l.to === n.id).map((l) => l.input);
        return { id: n.id, type: 'cm', position: dragging ? o!.position : { x: n.x, y: n.y }, data: { node: n, wired }, selected: sel.includes(n.id), dragging, ...(o?.measured ? { measured: o.measured } : {}) };
      });
      return [...sections, ...cm];
    });
  }, [graph, sel]);

  /** A node's size on the graph (as drawn, or a typical node's before it is). */
  const sizeOf = useCallback(
    (id: string) => {
      const m = rf.getInternalNode(id)?.measured;
      return { w: m?.width ?? 132, h: m?.height ?? 160 };
    },
    [rf],
  );

  /** While sections are dragged: the nodes (and smaller sections) each one carries, found when the drag began. */
  const carried = useRef(new Map<string, { nodes: string[]; sections: string[] }>());
  const startCarry = useCallback(
    (dragged: AnyNode[]) => {
      const g = graphRef.current;
      carried.current = new Map();
      for (const d of dragged) {
        const s = g.sections?.find((x) => x.id === d.id);
        if (!s) continue;
        const inner = (g.sections ?? []).filter((o) => o.id !== s.id && o.x >= s.x && o.y >= s.y && o.x + o.w <= s.x + s.w && o.y + o.h <= s.y + s.h).map((o) => o.id);
        carried.current.set(s.id, { nodes: sectionMembers(g, s, sizeOf), sections: inner });
      }
    },
    [sizeOf],
  );
  const endCarry = useCallback(() => {
    carried.current = new Map();
    endGraphGesture();
  }, []);

  const edges: Edge[] = useMemo(
    () =>
      graph.links.map((l) => {
        const id = `${l.to}:${l.input}`;
        const kind = nodeDef(graph.nodes.find((n) => n.id === l.from)?.type ?? '')?.output ?? 'grey';
        const off = lifted?.to === l.to && lifted.input === l.input;
        return { id, source: l.from, sourceHandle: 'out', target: l.to, targetHandle: l.input, selected: edgeSel.has(id), className: `cm-e ${kind}${off ? ' lifted' : ''}` };
      }),
    [graph, edgeSel, lifted],
  );

  const onNodesChange = useCallback(
    (changes: NodeChange<AnyNode>[]) => {
      setNodes((ns) => applyNodeChanges(changes, ns));
      const g = graphRef.current;
      const secIds = new Set((g.sections ?? []).map((s) => s.id));
      const removed = changes.filter((c) => c.type === 'remove').map((c) => c.id);
      if (removed.length) {
        const secs = removed.filter((id) => secIds.has(id)), ns = removed.filter((id) => !secIds.has(id));
        const next = removeSections(removeNodes(g, ns), secs);
        setGraph(path, next, ns.length ? (ns.length === 1 ? 'Remove node' : 'Remove nodes') : secs.length === 1 ? 'Remove section' : 'Remove sections');
        onSelect([]);
        return;
      }
      const moved = changes.flatMap((c) => (c.type === 'position' && c.position ? [[c.id, c.position] as const] : []));
      const sized = changes.flatMap((c) => (c.type === 'dimensions' && c.resizing !== undefined && c.dimensions && secIds.has(c.id) ? [[c.id, c.dimensions] as const] : []));
      if (moved.length || sized.length) {
        const pos = new Map(moved.map(([id, p]) => [id, { x: Math.round(p.x), y: Math.round(p.y) }]));
        // A dragged section carries what was inside it (unless that is being dragged too).
        const shift = new Map<string, { x: number; y: number }>();
        for (const [id, p] of pos) {
          const c = carried.current.get(id);
          const s = g.sections?.find((x) => x.id === id);
          if (!c || !s) continue;
          const d = { x: p.x - s.x, y: p.y - s.y };
          for (const m of [...c.nodes, ...c.sections]) if (!pos.has(m) && !shift.has(m)) shift.set(m, d);
        }
        const at = (id: string, x: number, y: number) => {
          const p = pos.get(id);
          if (p) return p;
          const d = shift.get(id);
          return d ? { x: x + d.x, y: y + d.y } : null;
        };
        const size = new Map(sized);
        const next = {
          ...g,
          nodes: g.nodes.map((n) => {
            const p = at(n.id, n.x, n.y);
            return p ? { ...n, ...p } : n;
          }),
          ...(g.sections
            ? {
                sections: g.sections.map((s) => {
                  const p = at(s.id, s.x, s.y), z = size.get(s.id);
                  return p || z ? { ...s, ...(p ?? {}), ...(z ? { w: Math.round(z.width), h: Math.round(z.height) } : {}) } : s;
                }),
              }
            : {}),
        };
        const keys = [...pos.keys(), ...size.keys()].sort().join(',');
        setGraphLive(path, next, sized.length ? 'Resize section' : 'Move nodes', `${sized.length ? 'size' : 'move'}:${keys}`);
      }
      const selChanges = changes.filter((c) => c.type === 'select');
      if (selChanges.length) {
        const set = new Set(sel);
        for (const c of selChanges) if (c.type === 'select') c.selected ? set.add(c.id) : set.delete(c.id);
        onSelect([...set]);
      }
    },
    [path, sel, onSelect],
  );

  const editSection = useCallback(
    (id: string, patch: Partial<Omit<GraphSection, 'id'>>, label: string, key?: string) => {
      const next = setSection(graphRef.current, id, patch);
      if (key) setGraphLive(path, next, label, key);
      else setGraph(path, next, label);
    },
    [path],
  );

  /** A new section: around the picked nodes, or in the middle of the view. */
  const addSection = () => {
    const g = graphRef.current;
    const picked = g.nodes.filter((n) => selRef.current.includes(n.id));
    const box = host.current!.getBoundingClientRect();
    const p = rf.screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
    const s = newSection(
      t('cm.sectionName'),
      { x: p.x - 200, y: p.y - 130, w: 400, h: 260 },
      picked.map((n) => ({ x: n.x, y: n.y, ...sizeOf(n.id) })),
    );
    setGraph(path, { ...g, sections: [...(g.sections ?? []), s] }, 'Add section');
    onSelect([s.id]);
  };

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      let g = graphRef.current;
      // (Wires of nodes being deleted go with their nodes, in the same undo step.)
      const going = new Set(selRef.current);
      const removed = changes.flatMap((c) => {
        if (c.type !== 'remove') return [];
        const [to, input] = c.id.split(':') as [string, string];
        const link = g.links.find((l) => l.to === to && l.input === input);
        return link && !going.has(link.to) && !going.has(link.from) ? [c.id] : [];
      });
      for (const id of removed) {
        const [to, input] = id.split(':') as [string, string];
        g = disconnect(g, to, input);
      }
      if (removed.length) setGraph(path, g, removed.length === 1 ? 'Remove wire' : 'Remove wires');
      const selChanges = changes.filter((c) => c.type === 'select');
      if (selChanges.length)
        setEdgeSel((prev) => {
          const set = new Set(prev);
          for (const c of selChanges) if (c.type === 'select') c.selected ? set.add(c.id) : set.delete(c.id);
          return set;
        });
    },
    [path],
  );

  const onConnect = useCallback(
    (c: Connection) => {
      if (!c.targetHandle) return;
      const next = connect(graphRef.current, c.source, c.target, c.targetHandle);
      if (next !== graphRef.current) setGraph(path, next, 'Connect nodes');
    },
    [path],
  );

  const addRef = useRef<(type: string, at: { x: number; y: number }) => void>(() => {});
  const add = (type: string, at: { x: number; y: number }) => {
    const n = newNode(type, Math.round(at.x), Math.round(at.y));
    noteRecent(type);
    setGraph(path, { ...graphRef.current, nodes: [...graphRef.current.nodes, n] }, `Add ${nodeDef(type)!.label.en} node`);
    onSelect([n.id]);
    setMenu(null);
  };
  addRef.current = add;

  /** Image files dropped from the desktop: imported into the project, one Image node each. */
  const dropImages = async (files: File[], at: { x: number; y: number }) => {
    const paths = await useEditor.getState().importAssets('textures', files);
    if (!paths.length) return;
    const made = paths.map((image, i) => newNode('image', Math.round(at.x - 66 + i * 24), Math.round(at.y - 20 + i * 24), { image }));
    setGraph(path, { ...graphRef.current, nodes: [...graphRef.current.nodes, ...made] }, made.length === 1 ? 'Import image' : 'Import images');
    onSelect(made.map((n) => n.id));
  };

  /** Where a node clicked in the library goes: the middle of the view, a little further each time. */
  const stagger = useRef(0);
  /** A node dragged from the library by touch, let go at a point on screen (ignored outside the graph). */
  const dropAt = useCallback(
    (type: string, x: number, y: number) => {
      const b = host.current?.getBoundingClientRect();
      if (!b || x < b.left || x > b.right || y < b.top || y > b.bottom || !nodeDef(type)) return;
      const p = rf.screenToFlowPosition({ x, y });
      addRef.current(type, { x: p.x - 66, y: p.y - 20 });
    },
    [rf],
  );
  const addInView = (type: string) => {
    const box = host.current!.getBoundingClientRect();
    const k = (stagger.current = (stagger.current + 1) % 6);
    const p = rf.screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
    add(type, { x: p.x - 66 + k * 24, y: p.y - 90 + k * 24 });
  };
  const [showLib, setShowLib] = useState(() => {
    try {
      const saved = localStorage.getItem('cw-cm-library');
      return saved === null ? !(window.cocoa.platform === 'web' && matchMedia('(max-width: 700px) and (orientation: portrait)').matches) : saved !== 'hidden';
    } catch {
      return true;
    }
  });
  const toggleLib = (on: boolean) => {
    setShowLib(on);
    try {
      localStorage.setItem('cw-cm-library', on ? 'shown' : 'hidden');
    } catch {
      /* ignore */
    }
  };

  /** Duplicate picked nodes without replacing the user's clipboard. One undo step, including internal wires. */
  const duplicatePicked = () => {
    const g = graphRef.current;
    const keep = nodeClipboard;
    if (!copyNodes(g, selRef.current)) return;
    const result = pasteNodes(g, null);
    nodeClipboard = keep;
    if (!result) return;
    setGraph(path, result.graph, 'Duplicate nodes');
    onSelect(result.ids);
  };

  /** Ctrl+C, X, V, D on the picked nodes (wires between them come along). */
  const clipboardKey = (e: KeyboardEvent): boolean => {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return false;
    const k = e.code.replace(/^Key/, '').toLowerCase();
    if (!['c', 'x', 'v', 'd'].includes(k)) return false;
    e.preventDefault();
    const g = graphRef.current;
    const picked = selRef.current;
    if (k === 'c') return copyNodes(g, picked), true;
    if (k === 'x') {
      if (copyNodes(g, picked)) {
        setGraph(path, removeNodes(g, picked), picked.length === 1 ? 'Cut node' : 'Cut nodes');
        onSelect([]);
      }
      return true;
    }
    if (k === 'd') {
      duplicatePicked();
      return true;
    }
    // Pasted where the mouse is (when it is over the graph); duplicates a step off the originals.
    const box = host.current!.getBoundingClientRect();
    const p = pointer.current;
    const inside = p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom;
    const r = pasteNodes(g, inside ? rf.screenToFlowPosition(p) : null);
    if (!r) return true;
    setGraph(path, r.graph, 'Paste nodes');
    onSelect(r.ids);
    return true;
  };

  // (On the window: picking a node can leave nothing focused. Only when focus is in the graph or nowhere, and
  // never while typing.)
  /** Where the mouse is, if it is over the graph (else the graph's top-left corner). */
  const pointerOrCorner = () => {
    const box = host.current!.getBoundingClientRect();
    const p = pointer.current;
    const inside = p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom;
    return inside ? p : { x: box.left + 200, y: box.top + 120 };
  };
  /** B adds a Blend node at the mouse; Ctrl+A opens the add menu (as Space does). */
  const graphKey = (e: KeyboardEvent) => {
    if (e.repeat || menu) return;
    const k = e.code.replace(/^Key/, '').toLowerCase();
    if (k === 'b' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      const p = rf.screenToFlowPosition(pointerOrCorner());
      add('blend', { x: p.x - 66, y: p.y - 20 });
    } else if (k === 'a' && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      const p = pointerOrCorner();
      openMenu(p.x, p.y);
    } else clipboardKey(e);
  };
  const keyRef = useRef(graphKey);
  keyRef.current = graphKey;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const a = document.activeElement;
      if (a && a !== document.body && !host.current?.contains(a)) return;
      if (a?.closest('input, select, textarea, [contenteditable="true"]')) return;
      if (document.querySelector('.cw-modal')) return;
      keyRef.current(e);
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, []);

  // ── Lifting a wire off an input ──
  const lift = useCallback(
    (to: string, input: string, e: React.PointerEvent) => {
      const link = graphRef.current.links.find((l) => l.to === to && l.input === input);
      const box = host.current?.getBoundingClientRect();
      const out = host.current?.querySelector(`.react-flow__node[data-id="${link?.from}"] .react-flow__handle-right`)?.getBoundingClientRect();
      if (!link || !box || !out) return;
      const rel = (x: number, y: number) => ({ x: x - box.left, y: y - box.top });
      setLifted({ from: link.from, to, input, start: rel(out.left + out.width / 2, out.top + out.height / 2), at: rel(e.clientX, e.clientY) });
      const move = (ev: PointerEvent) => setLifted((l) => (l ? { ...l, at: rel(ev.clientX, ev.clientY) } : l));
      const up = (ev: PointerEvent) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        setLifted(null);
        // Dropped on (or near) an input: moved there; anywhere else: unplugged.
        let best: { node: string; input: string; d: number } | null = null;
        for (const h of host.current?.querySelectorAll<HTMLElement>('.react-flow__handle.target') ?? []) {
          const r = h.getBoundingClientRect();
          const d = Math.hypot(r.left + r.width / 2 - ev.clientX, r.top + r.height / 2 - ev.clientY);
          const node = h.dataset.nodeid, inp = h.dataset.handleid;
          if (node && inp && d < 28 && (!best || d < best.d)) best = { node, input: inp, d };
        }
        if (best && best.node === to && best.input === input) return;
        const g = graphRef.current;
        const off = disconnect(g, to, input);
        const moved = best ? connect(off, link.from, best.node, best.input) : off;
        setGraph(path, moved, moved !== off ? 'Move wire' : 'Unplug wire');
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    },
    [path],
  );

  // ── Reroute dots ──
  const lastEdgeTap = useRef<{ id: string; at: number } | null>(null);
  const addReroute = (to: string, input: string, at: { x: number; y: number }) => {
    const g = graphRef.current;
    const link = g.links.find((l) => l.to === to && l.input === input);
    if (!link) return;
    const dot = newNode('reroute', Math.round(at.x - 7), Math.round(at.y - 7));
    let next: MatGraph = { ...g, nodes: [...g.nodes, dot] };
    next = connect(next, link.from, dot.id, 'in');
    next = connect(next, dot.id, to, input);
    setGraph(path, next, 'Add reroute');
    onSelect([dot.id]);
  };

  // ── Moving all of a node's outgoing wires to another node (Ctrl+drag from its output, or Rewire on touch) ──
  const moveWires = (from: string, to: string) => {
    const g0 = graphRef.current;
    const target = g0.nodes.find((n) => n.id === to);
    if (to === from || !target || !nodeDef(target.type)?.output) return false;
    let g = g0;
    for (const l of g0.links) if (l.from === from && l.to !== to) g = connect(g, to, l.to, l.input);
    if (g !== g0) setGraph(path, g, 'Move wires');
    return g !== g0;
  };
  /** Rewire on touch: off, waiting for the old node, or waiting for the new one. */
  const [rewiring, setRewiring] = useState<null | { from: string | null }>(null);
  const deletePicked = () => {
    const picked = selRef.current;
    if (!picked.length) return;
    const g = graphRef.current;
    const sections = (g.sections ?? []).filter((x) => picked.includes(x.id)).map((x) => x.id);
    let next = removeNodes(g, picked);
    if (sections.length) next = removeSections(next, sections);
    setGraph(path, next, picked.length === 1 ? 'Remove node' : 'Remove nodes');
    onSelect([]);
  };
  const addBlendInView = () => addInView('blend');
  // ── Touch: one finger pans; a double tap held and dragged on empty graph draws a box that picks nodes ──
  const coarse = useMemo(() => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, []);
  const lastTap = useRef<{ x: number; y: number; at: number } | null>(null);
  const fingers = useRef(new Set<number>());
  const tapStart = useRef<{ x: number; y: number; at: number; id: number } | null>(null);
  const boxPointer = useRef<number | null>(null);
  const pinchActive = useRef(false);
  const cancelTouchBox = () => {
    boxRef.current = null;
    boxPointer.current = null;
    lastTap.current = null;
    tapStart.current = null;
    setBox(null);
  };
  /** When a box was last finished (the click that follows must not clear what it picked). */
  const justBoxed = useRef(0);
  const [box, setBox] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const boxRef = useRef(box);
  boxRef.current = box;
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    // The second tap of a double tap must not start a pan (React Flow pans on touchstart).
    const start = (e: TouchEvent) => {
      const t0 = e.touches[0];
      const last = lastTap.current;
      if (e.touches.length > 1) {
        cancelTouchBox();
        return;
      }
      if (!t0 || !(e.target as HTMLElement).closest('.react-flow__pane')) return;
      if (boxRef.current || (last && performance.now() - last.at < 420 && Math.hypot(t0.clientX - last.x, t0.clientY - last.y) < 38)) {
        e.stopPropagation();
        e.preventDefault();
      }
    };
    // (Nor its moves, while the box is drawn.)
    const move = (e: TouchEvent) => {
      if (e.touches.length > 1) { cancelTouchBox(); return; }
      if (!boxRef.current) return;
      e.stopPropagation();
      e.preventDefault();
    };
    el.addEventListener('touchstart', start, { capture: true, passive: false });
    el.addEventListener('touchmove', move, { capture: true, passive: false });
    return () => {
      el.removeEventListener('touchstart', start, { capture: true });
      el.removeEventListener('touchmove', move, { capture: true });
    };
  }, []);
  const touchDown = (e: React.PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    fingers.current.add(e.pointerId);
    if (fingers.current.size > 1) {
      pinchActive.current = true;
      cancelTouchBox();
      cancelPress();
      return;
    }
    if (!(e.target as HTMLElement).closest('.react-flow__pane')) { lastTap.current = null; return; }
    tapStart.current = { x: e.clientX, y: e.clientY, at: performance.now(), id: e.pointerId };
    const last = lastTap.current;
    if (last && performance.now() - last.at < 420 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 38) {
      lastTap.current = null;
      cancelPress();
      const b = host.current!.getBoundingClientRect();
      const first = { x0: e.clientX - b.left, y0: e.clientY - b.top, x1: e.clientX - b.left, y1: e.clientY - b.top };
      boxRef.current = first;
      boxPointer.current = e.pointerId;
      tapStart.current = null;
      setBox(first);
      e.stopPropagation();
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    }
  };
  const touchMove = (e: React.PointerEvent) => {
    const t0 = tapStart.current;
    if (t0 && Math.hypot(e.clientX - t0.x, e.clientY - t0.y) > 10) tapStart.current = null;
    if (!boxRef.current || boxPointer.current !== e.pointerId) return;
    e.stopPropagation();
    const b = host.current!.getBoundingClientRect();
    const next = { ...boxRef.current, x1: e.clientX - b.left, y1: e.clientY - b.top };
    boxRef.current = next;
    setBox(next);
  };
  const touchUp = (e: React.PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    fingers.current.delete(e.pointerId);
    if (pinchActive.current) {
      if (!fingers.current.size) pinchActive.current = false;
      cancelTouchBox();
      return;
    }
    const bx = boxPointer.current === e.pointerId ? boxRef.current : null;
    if (!bx) {
      const first = tapStart.current;
      tapStart.current = null;
      lastTap.current = first && first.id === e.pointerId && performance.now() - first.at < 300 && Math.hypot(e.clientX - first.x, e.clientY - first.y) < 10
        ? { x: e.clientX, y: e.clientY, at: performance.now() } : null;
      return;
    }
    boxPointer.current = null;
    boxRef.current = null;
    setBox(null);
    e.stopPropagation();
    justBoxed.current = performance.now();
    const b = host.current!.getBoundingClientRect();
    const a = rf.screenToFlowPosition({ x: b.left + Math.min(bx.x0, bx.x1), y: b.top + Math.min(bx.y0, bx.y1) });
    const z = rf.screenToFlowPosition({ x: b.left + Math.max(bx.x0, bx.x1), y: b.top + Math.max(bx.y0, bx.y1) });
    const ids = rf
      .getNodes()
      .filter((n) => {
        const w = n.measured?.width ?? n.width ?? 0, h = n.measured?.height ?? n.height ?? 0;
        return n.position.x >= a.x && n.position.y >= a.y && n.position.x + w <= z.x && n.position.y + h <= z.y;
      })
      .map((n) => n.id);
    onSelect(ids);
  };

  /** A long press on empty graph (touch) opens the add menu. */
  const press = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const cancelPress = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };

  const rewire = (from: string, e: React.PointerEvent) => {
    const box = host.current?.getBoundingClientRect();
    const out = host.current?.querySelector(`.react-flow__node[data-id="${from}"] .react-flow__handle-right`)?.getBoundingClientRect();
    if (!box || !out || !graphRef.current.links.some((l) => l.from === from)) return false;
    const rel = (x: number, y: number) => ({ x: x - box.left, y: y - box.top });
    setLifted({ from, to: '', input: '', start: rel(out.left + out.width / 2, out.top + out.height / 2), at: rel(e.clientX, e.clientY) });
    const move = (ev: PointerEvent) => setLifted((l) => (l ? { ...l, at: rel(ev.clientX, ev.clientY) } : l));
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setLifted(null);
      // Dropped on another node (anywhere on it): every wire that left the old node now leaves this one.
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('.react-flow__node');
      if (el?.dataset.id) moveWires(from, el.dataset.id);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return true;
  };

  /** Right button: a click opens the add menu, a drag pans (so the menu waits for the button to come up). */
  const rightDown = useRef<{ x: number; y: number } | null>(null);

  const openMenu = (clientX: number, clientY: number) => {
    const box = host.current!.getBoundingClientRect();
    setMenu({ x: Math.max(4, Math.min(clientX - box.left, box.width - 250)), y: Math.max(4, Math.min(clientY - box.top, box.height - 340)), flow: rf.screenToFlowPosition({ x: clientX, y: clientY }) });
  };

  return (
    <GraphCtx.Provider value={{ ...ctx, lift, editSection }}>
    <div className="cm-graph">
    {showLib ? <NodeLibrary onAdd={addInView} onDropAt={dropAt} onHide={() => toggleLib(false)} wide={wideLibrary} /> : (
      <button type="button" className="cm-lib-show" aria-label={t('cm.showLibrary')} title={t('cm.showLibrary')} onClick={() => toggleLib(true)}>
        ›
      </button>
    )}
    <div
      className="cm-flow"
      ref={host}
      data-testid="material-graph"
      tabIndex={-1}
      onPointerMove={(e) => {
        pointer.current = { x: e.clientX, y: e.clientY };
        if (press.current && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 8) cancelPress();
      }}
      onPointerMoveCapture={touchMove}
      onPointerUp={cancelPress}
      onPointerCancel={(e) => {
        fingers.current.delete(e.pointerId);
        if (!fingers.current.size) pinchActive.current = false;
        cancelPress();
        cancelTouchBox();
      }}
      // (Keys go to the graph once it has been clicked, even on the empty background.)
      onPointerDown={() => {
        if (!host.current!.contains(document.activeElement)) host.current!.focus({ preventScroll: true });
      }}
      onPointerDownCapture={(e) => {
        if (e.button === 2) rightDown.current = { x: e.clientX, y: e.clientY };
        touchDown(e);
        if (!boxRef.current && !pinchActive.current && e.pointerType === 'touch' && (e.target as HTMLElement).closest('.react-flow__pane')) {
          cancelPress();
          const x = e.clientX, y = e.clientY;
          press.current = { x, y, timer: setTimeout(() => { press.current = null; tapStart.current = null; lastTap.current = null; openMenu(x, y); }, 500) };
        }
        if (e.button === 0 && (e.ctrlKey || e.metaKey)) {
          const id = (e.target as HTMLElement).closest<HTMLElement>('.react-flow__handle.source')?.dataset.nodeid;
          if (id && rewire(id, e)) {
            e.preventDefault();
            e.stopPropagation();
          }
        }
      }}
      onPointerUpCapture={(e) => {
        touchUp(e);
        const start = rightDown.current;
        if (e.button !== 2 || !start) return;
        rightDown.current = null;
        const still = Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5;
        if (still && (e.target as HTMLElement).closest('.react-flow__pane')) openMenu(e.clientX, e.clientY);
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(NODE_DRAG) && !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(e) => {
        // The node-library thumbnail is an image too. Prefer our explicit node type over
        // browser-supplied image files, or the first drag can import an Image node instead.
        const type = e.dataTransfer.getData(NODE_DRAG);
        if (type && nodeDef(type)) {
          e.preventDefault();
          const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
          add(type, { x: p.x - 66, y: p.y - 20 });
          return;
        }
        const images = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
        if (images.length) {
          e.preventDefault();
          const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
          void dropImages(images, p);
        }
      }}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).closest('input, select, textarea')) return;
        if (e.code === 'Space' && !menu) {
          e.preventDefault();
          openMenu(pointer.current.x || host.current!.getBoundingClientRect().left + 200, pointer.current.y || host.current!.getBoundingClientRect().top + 120);
        }
      }}
    >
      <ReactFlow<AnyNode, Edge>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        connectionRadius={coarse ? 44 : 30}
        connectOnClick={true}
        zoomOnPinch={true}
        nodeDragThreshold={coarse ? 8 : 1}
        onEdgeClick={(e, edge) => {
          const [to, input] = edge.id.split(':') as [string, string];
          // Alt+click unplugs a wire.
          if (e.altKey) return setGraph(path, disconnect(graphRef.current, to, input), 'Unplug wire');
          // A double click or double tap drops a reroute dot on it.
          const now = performance.now(), last = lastEdgeTap.current;
          lastEdgeTap.current = { id: edge.id, at: now };
          if (last && last.id === edge.id && now - last.at < 350) {
            lastEdgeTap.current = null;
            addReroute(to, input, rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
          }
        }}
        onNodeDragStart={(_, __, dragged) => startCarry(dragged)}
        onNodeDragStop={endCarry}
        onSelectionDragStart={(_, dragged) => startCarry(dragged)}
        onSelectionDragStop={endCarry}
        onNodeDoubleClick={(_, n) => n.type === 'cm' && ctx.toggleView?.(n.id)}
        onNodeClick={(_, n) => {
          if (!rewiring || n.type !== 'cm') return;
          if (!rewiring.from) {
            if (graphRef.current.links.some((l) => l.from === n.id)) setRewiring({ from: n.id });
          } else if (n.id !== rewiring.from) {
            moveWires(rewiring.from, n.id);
            setRewiring(null);
          }
        }}
        isValidConnection={(c) => c.source !== c.target && !wouldLoop(graphRef.current, c.source, c.target)}
        // (The menu opens when the right button comes up still: see onPointerUpCapture.)
        onPaneContextMenu={(e) => e.preventDefault()}
        onPaneClick={() => {
          if (pinchActive.current) return;
          if (performance.now() - justBoxed.current < 400) return;
          setMenu(null);
          onSelect([]);
        }}
        deleteKeyCode={['Delete', 'Backspace']}
        multiSelectionKeyCode={['Shift', 'Control', 'Meta']}
        selectionKeyCode={null}
        // Dragging on empty graph draws a box that picks the nodes wholly inside it; the middle or right button pans.
        selectionOnDrag={!coarse}
        selectionMode={SelectionMode.Full}
        panOnDrag={coarse ? true : [1, 2]}
        zoomOnDoubleClick={false}
        colorMode="dark"
        minZoom={0.2}
        maxZoom={2.5}
        fitView
        fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={24} size={1.2} color="#2c2c2c" />
        <Controls showInteractive={false} />
      </ReactFlow>
      <div className="cm-flow-tools">
        <Button size="sm" onClick={() => openMenu(host.current!.getBoundingClientRect().left + 24, host.current!.getBoundingClientRect().top + 40)}>
          {t('cm.addNode')}
        </Button>
        <Button size="sm" onClick={addSection} title={t('cm.addSectionHint')}>
          {t('cm.addSection')}
        </Button>
        <Button size="sm" onClick={addBlendInView}>
          {t('cm.blend')}
        </Button>
        <Button size="sm" variant={rewiring ? 'primary' : undefined} aria-pressed={!!rewiring} onClick={() => setRewiring((r) => (r ? null : { from: null }))}>
          {rewiring ? (rewiring.from ? t('cm.rewireTo') : t('cm.rewireFrom')) : t('cm.rewire')}
        </Button>
        {coarse && <Button size="sm" disabled={!sel.length} onClick={() => void rf.fitView({ nodes: sel.map(id => ({ id })), padding: .2, maxZoom: 1.5, duration: 180 })}>{say({ en: 'Fit selection', ru: 'К выделению' })}</Button>}
        {coarse && edgeSel.size > 0 && <Button size="sm" onClick={() => {
          let g = graphRef.current;
          for (const id of edgeSel) { const [to, input] = id.split(':') as [string, string]; g = disconnect(g, to, input); }
          setGraph(path, g, 'Unplug wires');
          setEdgeSel(new Set());
        }}>{say({ en: 'Disconnect', ru: 'Отсоединить' })}</Button>}
        <Button size="sm" disabled={!sel.length} onClick={deletePicked}>
          {t('cm.delete')}
        </Button>
        <span className="cw-muted">{t('cm.flowHint')}</span>
      </div>
      {lifted && (
        <svg className="cm-lifted" aria-hidden>
          <path
            d={`M ${lifted.start.x} ${lifted.start.y} C ${lifted.start.x + Math.max(40, (lifted.at.x - lifted.start.x) / 2)} ${lifted.start.y}, ${lifted.at.x - Math.max(40, (lifted.at.x - lifted.start.x) / 2)} ${lifted.at.y}, ${lifted.at.x} ${lifted.at.y}`}
          />
        </svg>
      )}
      {box && <div className="cm-touch-box" style={{ left: Math.min(box.x0, box.x1), top: Math.min(box.y0, box.y1), width: Math.abs(box.x1 - box.x0), height: Math.abs(box.y1 - box.y0) }} />}
      {coarse && sel.length > 0 && (
        <div className="cm-float-actions">
          {graph.nodes.some(n => sel.includes(n.id)) && <button type="button" className="cm-float-duplicate" onClick={duplicatePicked}>
            {t('mat.duplicate')}{sel.length > 1 ? ' (' + sel.length + ')' : ''}
          </button>}
          <button type="button" className="cm-float-delete" onClick={deletePicked}>
            {t('cm.delete')}{sel.length > 1 ? ' (' + sel.length + ')' : ''}
          </button>
        </div>
      )}
      {menu && <AddMenu at={menu} onPick={(type) => add(type, menu.flow)} onClose={() => setMenu(null)} />}
    </div>
    </div>
    </GraphCtx.Provider>
  );
}

/** A colour ramp: the bar, then each stop's colour and place. */
function RampField({ value, onChange }: { value: RampStop[]; onChange: (v: RampStop[], key: string) => void }) {
  const stops = [...value].sort((a, b) => a.at - b.at);
  const bar = `linear-gradient(to right, ${stops.map((s) => `${s.color} ${Math.round(s.at * 100)}%`).join(', ')})`;
  return (
    <div className="cm-ramp">
      <div className="cm-ramp-bar" style={{ background: stops.length > 1 ? bar : stops[0]?.color }} />
      {value.map((s, i) => (
        <div className="cm-ramp-row" key={i}>
          <ColorField label={`${t('cm.stop')} ${i + 1}`} value={s.color} onChange={(c) => onChange(value.map((x, j) => (j === i ? { ...x, color: c } : x)), `ramp-c-${i}`)} />
          <BarSlider label={`${t('cm.stopAt')} ${i + 1}`} value={s.at} onChange={(v) => onChange(value.map((x, j) => (j === i ? { ...x, at: v } : x)), `ramp-a-${i}`)} />
          <button type="button" className="cw-iconbtn" aria-label={`${t('cm.removeStop')} ${i + 1}`} disabled={value.length < 2} onClick={() => onChange(value.filter((_, j) => j !== i), 'ramp-del')}>
            ×
          </button>
        </div>
      ))}
      {value.length < 8 && (
        <Button
          size="sm"
          onClick={() => {
            // A new stop halfway along the widest gap, in the colour already there.
            let best = 0, gap = -1;
            for (let i = 0; i + 1 < stops.length; i++) {
              const d = stops[i + 1]!.at - stops[i]!.at;
              if (d > gap) [gap, best] = [d, i];
            }
            const a = stops[best]!, b = stops[Math.min(best + 1, stops.length - 1)]!;
            onChange([...value, { at: (a.at + b.at) / 2, color: a.color }], 'ramp-add');
          }}
        >
          {t('cm.addStop')}
        </Button>
      )}
    </div>
  );
}

/** A settings row for a control that names itself (a slider): the whole width, no label column. */
function BareRow({ children }: { label: string; children: React.ReactNode }) {
  return <div className="cw-screens-row bare">{children}</div>;
}

function ParamField({ p, value, onChange, textures, label: named }: { p: Param; value: ParamValue; onChange: (v: ParamValue, key?: string) => void; textures: { path: string; name: string }[]; label?: string }) {
  const label = named ?? say(p.label);
  switch (p.kind) {
    case 'number':
      return <BarSlider label={label} value={Number(value)} max={p.max} min={p.min} step={p.step ?? (p.max - p.min > 20 ? 1 : 0.01)} onChange={(v) => onChange(v, p.id)} />;
    case 'int':
      return <BarSlider label={label} value={Number(value)} max={p.max} min={p.min} step={1} digits={0} onChange={(v) => onChange(Math.round(v), p.id)} />;
    case 'seed':
      return (
        <span className="cw-screens-pair">
          <NumberField label="#" ariaLabel={label} value={Number(value)} onCommit={(v) => onChange(Math.round(v))} />
          <Button size="sm" onClick={() => onChange(Math.floor(Math.random() * 9999) + 1)}>
            {t('cm.reroll')}
          </Button>
        </span>
      );
    case 'choice':
      return (
        <select className="cw-input" aria-label={label} value={String(value)} onChange={(e) => onChange(e.currentTarget.value)}>
          {p.options.map((o) => (
            <option key={o.value} value={o.value}>
              {say(o.label)}
            </option>
          ))}
        </select>
      );
    case 'color':
      return <ColorField label={label} value={String(value)} onChange={(v) => onChange(v, p.id)} />;
    case 'bool':
      return <Switch label={label} checked={!!value} onChange={(v) => onChange(v)} />;
    case 'ramp':
      return <RampField value={value as RampStop[]} onChange={(v, key) => onChange(v, `${p.id}-${key}`)} />;
    case 'image':
      return <ImagePick label={label} value={String(value) || undefined} textures={textures} onChange={(v) => onChange(v ?? '')} />;
  }
}

function NodeProps({ path, graph, node, onSelect }: { path: string; graph: MatGraph; node: GraphNode; onSelect: (ids: string[]) => void }) {
  const def = nodeDef(node.type)!;
  const params = paramsOf(node);
  const textures = useEditor((s) => s.assets.textures).map((x) => ({ path: x.path, name: x.name }));
  const { errors } = useContext(GraphCtx);
  const change = (key: string, v: ParamValue, gesture?: string) => {
    const current = useGraphs.getState().graphs[path] ?? graph;
    if (!current.nodes.some(n => n.id === node.id)) return;
    const next = setParam(current, node.id, key, v);
    const label = `${def.label.en}: ${def.params.find((p) => p.id === key)?.label.en ?? key}`;
    if (gesture) setGraphLive(path, next, label, `${node.id}:${gesture}`);
    else { endGraphGesture(); setGraph(path, next, label); }
  };
  return (
    <div className="cw-screens-props" key={node.id} aria-label={t('cm.nodeSettings')}>
      <div className="cm-props-h">
        <i className={`cm-dot g-${def.group}`} />
        <strong>{say(def.label)}</strong>
      </div>
      <p className="cw-muted cw-screens-note">{say(def.hint)}</p>
      {node.type === 'freeTransform' && <p className="cw-muted cw-screens-note">{t('cm.placeHint')}</p>}
      {errors.get(node.id) && <p className="cw-screens-note cm-bad">{errors.get(node.id)}</p>}
      {def.params.map((p) => {
        const shown = (graph.exposed ?? []).some((e) => e.node === node.id && e.param === p.id);
        // (Sliders carry their own name.)
        const Wrap = p.kind === 'number' || p.kind === 'int' ? BareRow : Row;
        return (
          <Wrap key={p.id} label={say(p.label)}>
            <span className="cm-param">
              <ParamField p={p} value={params[p.id]!} textures={textures} onChange={(v, key) => change(p.id, v, key)} />
              <button
                type="button"
                className={`cw-iconbtn cm-expose${shown ? ' on' : ''}`}
                aria-pressed={shown}
                aria-label={`${t('cm.expose')} ${say(p.label)}`}
                onClick={() =>
                  setGraph(
                    path,
                    shown ? unexpose(graph, node.id, p.id) : expose(graph, node.id, p.id, `${say(def.label)}: ${say(p.label)}`),
                    shown ? 'Stop exposing a setting' : 'Expose a setting',
                  )
                }
              >
                {shown ? '◆' : '◇'}
              </button>
            </span>
          </Wrap>
        );
      })}
      {!def.params.length && <p className="cw-muted cw-screens-note">{t('cm.noSettings')}</p>}
      <div className="cw-screens-pair">
        <Button
          size="sm"
          onClick={() => {
            const copy = { ...newNode(node.type, node.x + 40, node.y + 40), params: { ...node.params } };
            setGraph(path, { ...graph, nodes: [...graph.nodes, copy] }, `Duplicate ${def.label.en} node`);
            onSelect([copy.id]);
          }}
        >
          {t('cm.duplicateNode')}
        </Button>
        <Button
          size="sm"
          onClick={() => {
            setGraph(path, removeNodes(graph, [node.id]), 'Remove node');
            onSelect([]);
          }}
        >
          {t('cm.removeNode')}
        </Button>
      </div>
    </div>
  );
}

function GraphMaterialProps({
  m,
  graph,
  edit,
  onDuplicate,
  onVariant,
  onRemove,
  used,
}: {
  m: MaterialDef;
  graph: MatGraph | undefined;
  edit: (patch: Partial<MaterialDef>, label: string, key?: string) => void;
  onDuplicate: () => void;
  onVariant: () => void;
  onRemove: () => void;
  used: number;
}) {
  const exposed = graph ? exposedOf(graph) : [];
  const textures = useEditor((s) => s.assets.textures).map((x) => ({ path: x.path, name: x.name }));
  const own = (m.overrides ?? {}) as Record<string, ParamValue>;
  const [name, setName] = useState(m.name);
  useEffect(() => setName(m.name), [m.id, m.name]);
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
      {exposed.length > 0 && (
        <div className="cm-own" role="group" aria-label={t('cm.ownSettings')}>
          <div className="cw-model-mats-h">{t('cm.ownSettings')}</div>
          {exposed.map((e) => {
            const n = graph!.nodes.find((x) => x.id === e.node)!;
            const p = nodeDef(n.type)!.params.find((x) => x.id === e.param)!;
            const value = own[e.id] ?? paramsOf(n)[e.param]!;
            const Wrap = p.kind === 'number' || p.kind === 'int' ? BareRow : Row;
            const set = (v: ParamValue | undefined, key?: string) => {
              const next = { ...own };
              if (v === undefined) delete next[e.id];
              else next[e.id] = v;
              edit({ overrides: Object.keys(next).length ? next : undefined }, `Material setting ${e.label}`, key ? `mat-own-${m.id}-${e.id}` : undefined);
            };
            return (
              <Wrap key={e.id} label={e.label}>
                <span className="cm-param">
                  <ParamField p={p} value={value} textures={textures} label={e.label} onChange={(v, key) => set(v, key)} />
                  <button type="button" className="cw-iconbtn" aria-label={`${t('cm.resetOwn')} ${e.label}`} title={t('cm.resetOwn')} disabled={own[e.id] === undefined} onClick={() => set(undefined)}>
                    ↺
                  </button>
                </span>
              </Wrap>
            );
          })}
          <p className="cw-muted cw-screens-note">{t('cm.ownHint')}</p>
        </div>
      )}
      <Row label={t('cm.tile')}>
        <NumberField label="u" ariaLabel={t('cm.tile')} value={m.tile ?? 128} step={16} onCommit={(v) => v > 0 && edit({ tile: v }, 'Material size in the world')} />
      </Row>
      <p className="cw-muted cw-screens-note">{t('cm.tileHint')}</p>
      <Row label={t('mat.mapping')}>
        <select className="cw-input" aria-label={t('mat.mapping')} value={m.mapping ?? 'face'} onChange={(e) => edit({ mapping: e.currentTarget.value === 'face' ? undefined : (e.currentTarget.value as 'world' | 'object') }, 'Material mapping')}>
          <option value="face">{t('mat.mapFace')}</option>
          <option value="world">{t('mat.mapWorld')}</option>
          <option value="object">{t('mat.mapObject')}</option>
        </select>
      </Row>
      <p className="cw-muted cw-screens-note">{t('mat.mappingHint')}</p>
      <Row label={t('cm.bakeSize')}>
        <select className="cw-input" aria-label={t('cm.bakeSize')} value={m.bakeSize ?? 512} onChange={(e) => edit({ bakeSize: Number(e.currentTarget.value) }, 'Baked size')}>
          {BAKE_SIZES.map((s) => (
            <option key={s} value={s}>
              {s} × {s}
            </option>
          ))}
        </select>
      </Row>
      <BarSlider label={t('mat.bumps')} value={m.normalStrength ?? 1} max={2} onChange={(v) => edit({ normalStrength: v === 1 ? undefined : v }, 'Bump strength', `mat-bumps-${m.id}`)} />
      <BarSlider label={t('mat.glowStrength')} value={m.emissiveStrength ?? 1} max={10} step={0.1} onChange={(v) => edit({ emissiveStrength: v === 1 ? undefined : v }, 'Glow strength', `mat-glow-i-${m.id}`)} />
      <BarSlider label={t('mat.opacity')} value={m.opacity ?? 1} onChange={(v) => edit({ opacity: v >= 1 ? undefined : v }, 'Material opacity', `mat-opacity-${m.id}`)} />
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
        <Switch label={t('mat.cutout')} checked={m.cutout !== false} onChange={(v) => edit({ cutout: v ? undefined : false }, v ? 'Cut-out on' : 'Cut-out off')} />
        {t('mat.cutout')}
      </label>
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
      <p className="cw-muted cw-screens-note">{t('cm.pickNodeHint')}</p>
      <div className="cw-screens-pair">
        <Button size="sm" onClick={onVariant}>
          {t('cm.variant')}
        </Button>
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

/** Local workspace preference, independent of the serialized material. */
function usePreviewPreference<T extends string | number | boolean>(key: string, fallback: T) {
  const name = 'cw-cm-preview-' + key;
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(name);
      if (stored === null) return fallback;
      const v = JSON.parse(stored);
      return typeof v === typeof fallback ? v as T : fallback;
    } catch { return fallback; }
  });
  const change = useCallback((next: T) => {
    setValue(next);
    try { localStorage.setItem(name, JSON.stringify(next)); } catch { /* storage unavailable */ }
  }, [name]);
  return [value, change] as const;
}

/** Independent texture inspector; repeats are display-only copies of the live node image. */
function FlatPreview({ id, path, graph }: { id: string | null; path?: string; graph?: MatGraph }) {
  const { live } = useContext(GraphCtx);
  const ref = useRef<HTMLCanvasElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [tiling, setTiling] = usePreviewPreference<string>('tiling', '1');
  const [zoom, setZoom] = usePreviewPreference<number>('zoom', 1);
  const [boundaries, setBoundaries] = usePreviewPreference<boolean>('boundaries', false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [image, setImage] = useState('');
  const [full, setFull] = useState(false);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; x: number; y: number; zoom: number; ox: number; oy: number } | null>(null);
  const tap = useRef<{ x: number; y: number; at: number } | null>(null);
  const tapOrigin = useRef<{ x: number; y: number; at: number } | null>(null);
  const node = graph?.nodes.find((n) => n.id === id);
  const handles = node?.type === 'freeTransform' && !!path;
  const count = ['1', '2', '3', '5', '9', 'infinite'].includes(tiling) ? tiling : '1';
  const scale = clampTo(Number.isFinite(zoom) ? zoom : 1, .125, 16);
  const n = count === 'infinite' ? 3 : Number(count);
  const base = Math.max(1, Math.min(size.w, size.h) - (handles ? 36 : 12)) / n;
  const tile = base * scale;
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const resize = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!live || !id || !ref.current) { setImage(''); return; }
    const c = ref.current;
    const draw = () => {
      live.paint(id, c);
      if (count !== '1') setImage(c.toDataURL());
    };
    draw();
    return live.onDrawn(draw);
  }, [live, id, count]);
  useEffect(() => {
    if (!full) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [full]);
  const zoomAt = (next: number, x = 0, y = 0) => {
    const v = clampTo(next, .125, 16);
    const k = v / scale;
    setOffset(o => ({ x: x - (x - o.x) * k, y: y - (y - o.y) * k }));
    setZoom(v);
  };
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      const b = el.getBoundingClientRect();
      zoomAt(scale * Math.exp(-e.deltaY * .0015), e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [scale, setZoom]);
  const reset = () => { setZoom(1); setOffset({ x: 0, y: 0 }); };
  const touchEnd = (e: React.PointerEvent) => {
    const wasPinch = !!pinch.current;
    if (e.pointerType === 'touch') {
      touches.current.delete(e.pointerId);
      if (!touches.current.size) pinch.current = null;
      if (!wasPinch && e.type === 'pointerup' && tapOrigin.current) {
        const first = tapOrigin.current;
        if (performance.now() - first.at < 300 && Math.hypot(e.clientX - first.x, e.clientY - first.y) < 10) {
          const prev = tap.current;
          if (prev && performance.now() - prev.at < 400 && Math.hypot(prev.x - e.clientX, prev.y - e.clientY) < 35) { reset(); tap.current = null; }
          else tap.current = { x: e.clientX, y: e.clientY, at: performance.now() };
        } else tap.current = null;
      }
      tapOrigin.current = null;
    }
    drag.current = null;
  };
  const cx = size.w / 2 + offset.x, cy = size.h / 2 + offset.y;
  const originX = cx - n * tile / 2, originY = cy - n * tile / 2;
  const infinite = count === 'infinite';
  const tileIndex = Math.floor((n - 1) / 2);
  const tileX = originX + tileIndex * tile, tileY = originY + tileIndex * tile;
  const planeStyle: React.CSSProperties = infinite ? { inset: 0, backgroundPosition: originX + 'px ' + originY + 'px' } :
    { left: originX, top: originY, width: n * tile, height: n * tile };
  return (
    <div className={'cm-flat-inspector' + (full ? ' full' : '')}>
      <div ref={host} className="cm-flat-viewport" data-testid="flat-viewport" data-tiling={count} data-zoom={Math.round(scale * 100)}
        onContextMenu={e => e.preventDefault()}
        onPointerDown={e => {
          if (e.button !== 1 && e.button !== 2 && (e.button !== 0 || (e.target as Element).closest('.cm-place'))) return;
          e.preventDefault();
          if (e.pointerType === 'touch') {
            touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (touches.current.size === 2) {
              const [a, b] = Array.from(touches.current.values());
              if (a && b) pinch.current = { distance: Math.max(1, Math.hypot(a.x-b.x,a.y-b.y)), x: (a.x+b.x)/2, y: (a.y+b.y)/2, zoom: scale, ox: offset.x, oy: offset.y };
              drag.current = null; tap.current = null; tapOrigin.current = null;
            } else if (touches.current.size === 1) tapOrigin.current = { x: e.clientX, y: e.clientY, at: performance.now() };
          }
          if (!pinch.current) drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => {
          if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const p = pinch.current;
          if (p) {
            const [a,b] = Array.from(touches.current.values());
            if (!a || !b) return;
            const b0 = e.currentTarget.getBoundingClientRect();
            const next = clampTo(p.zoom * Math.hypot(a.x-b.x,a.y-b.y) / p.distance, .125, 16);
            const k = next / p.zoom;
            const x = (a.x+b.x)/2-b0.left-b0.width/2, y = (a.y+b.y)/2-b0.top-b0.height/2;
            setOffset({ x: x-(p.x-b0.left-b0.width/2-p.ox)*k, y: y-(p.y-b0.top-b0.height/2-p.oy)*k });
            setZoom(next);
          } else {
            const d = drag.current;
            if (d) setOffset({ x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y });
          }
        }}
        onPointerUp={touchEnd} onPointerCancel={touchEnd} onLostPointerCapture={touchEnd} onDoubleClick={reset}>
        {id ? <>
          {count !== '1' && <div className="cm-tile-plane" style={{ ...planeStyle, backgroundImage: image ? 'url(' + image + ')' : undefined, backgroundSize: tile + 'px ' + tile + 'px' }} />}
          <div className="cm-flat-box cm-flat-tile" style={{ left: tileX, top: tileY, width: tile, height: tile }}>
            <canvas ref={ref} width={512} height={512} className="cm-flat" data-testid="node-preview" aria-label={t('cm.flat')} />
            {handles && path && node && <PlaceHandles path={path} node={node} />}
          </div>
          {boundaries && <div className="cm-tile-boundaries" style={{ ...planeStyle, backgroundSize: tile + 'px ' + tile + 'px' }} />}
        </> : <div className="cw-muted cw-screens-empty">{t('cm.pickForFlat')}</div>}
      </div>
      <div className="cm-flat-toolbar">
        <select className="cw-input" aria-label={say({ en: '2D tiling', ru: 'Повторение 2D' })} value={count}
          onChange={e => { setTiling(e.currentTarget.value); setOffset({ x: 0, y: 0 }); }}>
          {['1','2','3','5','9','infinite'].map(k => <option key={k} value={k}>{k === 'infinite' ? say({ en: 'Infinite', ru: 'Бесконечно' }) : k + '×' + k}</option>)}
        </select>
        <button type="button" className="cw-iconbtn" aria-label={say({ en: 'Tile boundaries', ru: 'Границы плиток' })} aria-pressed={boundaries} onClick={() => setBoundaries(!boundaries)}>▦</button>
        <span className="cm-flat-spacer" />
        <button type="button" className="cw-iconbtn" aria-label={t('mat.zoomOut')} onClick={() => zoomAt(scale / 1.25)}>−</button>
        <span className="mono" data-testid="flat-zoom">{Math.round(scale * 100)}%</span>
        <button type="button" className="cw-iconbtn" aria-label={t('mat.zoomIn')} onClick={() => zoomAt(scale * 1.25)}>+</button>
        <button type="button" className="cw-iconbtn" aria-label={say({ en: 'Fit 2D view', ru: 'Вписать 2D' })} onClick={reset}>↺</button>
        <button type="button" className="cw-iconbtn" aria-label={full ? t('mat.exitFull') : t('mat.full')} onClick={() => setFull(!full)}>{full ? '✕' : '⛶'}</button>
      </div>
    </div>
  );
}

const clampTo = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const wrap01 = (v: number) => ((v % 1) + 1) % 1;
const turnOf = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

/**
 * Handles over a Free transform node's flat picture: drag the box to move it (it wraps around the edges), a
 * corner to size it from its middle (Shift keeps its shape), the round handle to turn it (Shift: 15° steps),
 * Alt+wheel to size it (plain wheel zooms the preview).
 */
function PlaceHandles({ path, node }: { path: string; node: GraphNode }) {
  const ref = useRef<SVGSVGElement>(null);
  const p = paramsOf(node);
  const cur = { x: Number(p.x), y: Number(p.y), a: Number(p.angle), w: Number(p.w), h: Number(p.h) };
  const rad = (cur.a * Math.PI) / 180, c = Math.cos(rad), s = Math.sin(rad);
  const at = (u: number, v: number) => [cur.x + c * u - s * v, cur.y + s * u + c * v] as const;
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => at((i! * cur.w) / 2, (j! * cur.h) / 2));
  const knob = at(0, -cur.h / 2 - 0.09);
  const top = at(0, -cur.h / 2);

  const put = (v: { x?: number; y?: number; a?: number; w?: number; h?: number }, key: string) => {
    let g = useGraphs.getState().graphs[path];
    if (!g) return;
    if (v.x !== undefined) g = setParam(g, node.id, 'x', Math.round(wrap01(v.x) * 1000) / 1000);
    if (v.y !== undefined) g = setParam(g, node.id, 'y', Math.round(wrap01(v.y) * 1000) / 1000);
    if (v.a !== undefined) g = setParam(g, node.id, 'angle', Math.round(turnOf(v.a) * 10) / 10);
    if (v.w !== undefined) g = setParam(g, node.id, 'w', Math.round(clampTo(v.w, 0.01, 4) * 1000) / 1000);
    if (v.h !== undefined) g = setParam(g, node.id, 'h', Math.round(clampTo(v.h, 0.01, 4) * 1000) / 1000);
    setGraphLive(path, g, 'Free transform: place', key);
  };

  const grab = (kind: 'move' | 'turn' | 'size') => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const box = ref.current!.getBoundingClientRect();
    const uvOf = (ev: { clientX: number; clientY: number }) => [(ev.clientX - box.left) / box.width, (ev.clientY - box.top) / box.height] as const;
    const [u0, v0] = uvOf(e);
    const p0 = { ...cur };
    const a0 = (Math.atan2(v0 - p0.y, u0 - p0.x) * 180) / Math.PI;
    const key = `${node.id}:place-${kind}-${performance.now()}`;
    const move = (ev: PointerEvent) => {
      const [u, v] = uvOf(ev);
      if (kind === 'move') put({ x: p0.x + u - u0, y: p0.y + v - v0 }, key);
      else if (kind === 'turn') {
        let a = p0.a + (Math.atan2(v - p0.y, u - p0.x) * 180) / Math.PI - a0;
        if (ev.shiftKey) a = Math.round(a / 15) * 15;
        put({ a }, key);
      } else {
        // The pointer, in the box's own turned frame: half the size each way from the middle.
        const r = (-p0.a * Math.PI) / 180, du = u - p0.x, dv = v - p0.y;
        let w = 2 * Math.abs(Math.cos(r) * du - Math.sin(r) * dv), h = 2 * Math.abs(Math.sin(r) * du + Math.cos(r) * dv);
        if (ev.shiftKey) {
          const k = Math.max(w / p0.w, h / p0.h);
          [w, h] = [p0.w * k, p0.h * k];
        }
        put({ w, h }, key);
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      endGraphGesture();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const wheelKey = useRef(`${node.id}:place-wheel`);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!e.altKey) return; // plain wheel zooms the inspector; Alt+wheel sizes the transform
      e.preventDefault();
      const k = Math.exp(-e.deltaY * 0.0015);
      const q = paramsOf(useGraphs.getState().graphs[path]?.nodes.find((n) => n.id === node.id) ?? node);
      put({ w: Number(q.w) * k, h: Number(q.h) * k }, wheelKey.current);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });

  const poly = corners.map(([u, v]) => `${u},${v}`).join(' ');
  return (
    <svg ref={ref} className="cm-place" viewBox="0 0 1 1" preserveAspectRatio="none" data-testid="place-handles" aria-label={t('cm.placeHandles')}>
      <polygon points={poly} className="cm-place-box" onPointerDown={grab('move')} data-handle="move" />
      <line x1={top[0]} y1={top[1]} x2={knob[0]} y2={knob[1]} className="cm-place-stem" />
      <circle cx={knob[0]} cy={knob[1]} r={0.022} className="cm-place-turn" onPointerDown={grab('turn')} data-handle="turn" />
      {corners.map(([u, v], i) => (
        <rect key={i} x={u - 0.018} y={v - 0.018} width={0.036} height={0.036} className="cm-place-corner" onPointerDown={grab('size')} data-handle={`size-${i}`} />
      ))}
      <circle cx={cur.x} cy={cur.y} r={0.008} className="cm-place-mid" />
    </svg>
  );
}

/**
 * A graph material's part of the Materials workspace: the graph in the middle, preview and settings on the
 * below it and properties on the right. `edit`, `onDuplicate` and `onRemove` work on the material itself.
 */
export function GraphWorkspace({
  m,
  edit,
  onDuplicate,
  onVariant,
  onRemove,
  used,
  tools,
  wideLibrary,
}: {
  m: MaterialDef;
  edit: (patch: Partial<MaterialDef>, label: string, key?: string) => void;
  onDuplicate: () => void;
  /** A new material sharing the graph, with its own values for the exposed settings. */
  onVariant: () => void;
  onRemove: () => void;
  used: number;
  tools: React.ReactNode;
  /** The materials list is folded away: the library spreads into several columns. */
  wideLibrary: boolean;
}) {
  const path = m.graph!;
  const graph = useGraphs((s) => s.graphs[path]);
  const error = useGraphs((s) => s.errors[path]);
  const baking = useGraphs((s) => s.baking[path]);
  const [live, setLive] = useState<LiveGraph | null>(null);
  const [imagesIn, setImagesIn] = useState(0);
  const [sel, setSel] = useState<string[]>([]);
  const [dockClosed, setDockClosed] = usePreviewPreference<boolean>('dock-closed', false);
  const [mobilePanel, setMobilePanel] = useState<'graph' | 'materials' | 'properties'>('graph');
  const [mobileView, setMobileView] = useState<'3d' | '2d'>('3d');
  const [floating, setFloating] = useState<'3d' | '2d' | null>(null);
  const [floatPosition, setFloatPosition] = useState({ x: 0, y: 0 });
  const [floatSize, setFloatSize] = usePreviewPreference<number>('float-size', 340);
  const floatGesture = useRef<{ id: number; x: number; y: number; left: number; top: number; width: number; resize: boolean } | null>(null);
  const clampFloat = (x: number, y: number, w: number, h: number) => ({
    x: clampTo(x, 8, Math.max(8, window.innerWidth - w - 8)),
    y: clampTo(y, 8, Math.max(8, window.innerHeight - h - 8))
  });
  const floatPreview = (kind: '3d' | '2d') => {
    if (!floating) setFloatPosition({ x: Math.max(8, window.innerWidth - floatSize - 24), y: Math.max(8, window.innerHeight - floatSize - 72) });
    setFloating(kind);
    setDockClosed(true);
  };
  const redock = () => { if (floating) setMobileView(floating); setFloating(null); setDockClosed(false); };
  const toggleDock = () => { if (floating) redock(); else setDockClosed(!dockClosed); };
  const beginFloat = (e: React.PointerEvent<HTMLElement>, resize = false) => {
    if (e.button !== 0 || (!resize && (e.target as HTMLElement).closest('button,input,select'))) return;
    const b = dockRef.current?.getBoundingClientRect();
    if (!b) return;
    e.preventDefault();
    floatGesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, left: b.left, top: b.top, width: b.width, resize };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveFloat = (e: React.PointerEvent<HTMLElement>) => {
    const d = floatGesture.current, b = dockRef.current?.getBoundingClientRect();
    if (!d || d.id !== e.pointerId || !b) return;
    if (d.resize) {
      const n = clampTo(d.width + e.clientX - d.x, 220, Math.max(220, Math.min(window.innerWidth - d.left - 8, window.innerHeight - d.top - 8)));
      setFloatSize(n);
    } else setFloatPosition(clampFloat(d.left + e.clientX - d.x, d.top + e.clientY - d.y, b.width, b.height));
  };
  const endFloat = () => { floatGesture.current = null; };
  useEffect(() => {
    if (!floating) return;
    const fit = () => {
      const b = dockRef.current?.getBoundingClientRect();
      if (b) setFloatPosition(p => clampFloat(p.x, p.y, b.width, b.height));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [floating, floatSize]);
  const [dockHeight, setDockHeight] = usePreviewPreference<number>('dock-height', 36);
  const [dockSplit, setDockSplit] = usePreviewPreference<number>('dock-split', 50);
  const mainRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const resizeDock = (e: React.PointerEvent<HTMLDivElement>, horizontal: boolean) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget;
    const box = (horizontal ? dockRef.current : mainRef.current)?.getBoundingClientRect();
    if (!box) return;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      if (horizontal) setDockSplit(clampTo((ev.clientX - box.left) / box.width * 100, 25, 75));
      else setDockHeight(clampTo((box.bottom - ev.clientY) / box.height * 100, 24, 65));
    };
    const end = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('lostpointercapture', end);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('lostpointercapture', end);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.code === 'KeyP' && !e.repeat) {
        e.preventDefault();
        setDockClosed(!dockClosed);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [dockClosed, setDockClosed]);
  const [shape, setShape] = useState<Shape>('sphere');
  const [errors, setErrors] = useState<ReadonlyMap<string, string>>(new Map());
  /** The node the preview is kept on, apart from the one picked for changing. */
  const [viewed, setViewed] = useState<string | null>(null);
  const toggleView = useCallback((id: string) => {
    setViewed((v) => (v === id ? null : id));
    if (floating) setFloating('2d');
    else setDockClosed(false);
    setMobileView('2d');
  }, [setDockClosed, floating]);

  useEffect(() => void loadGraph(path), [path]);
  useEffect(() => {
    setSel([]);
    setViewed(null);
    const lg = new LiveGraph(m.id, () => setImagesIn((n) => n + 1));
    setLive(lg);
    return () => lg.dispose();
  }, [m.id]);
  const size = liveSize(m);
  // Moving nodes or comment frames changes only their layout, not their texture values.
  const evaluationKey = graph ? JSON.stringify({ nodes: graph.nodes.map(({ x: _x, y: _y, ...n }) => n), links: graph.links, exposed: graph.exposed, overrides: m.overrides }) : '';
  const evaluationRef = useRef(graph);
  evaluationRef.current = graph;
  useEffect(() => {
    const current = evaluationRef.current;
    if (!current || !live) return;
    const evaluate = () => {
      live.run(withOverrides(current, m.overrides), size);
      setErrors(new Map(live.errors));
    };
    if (window.cocoa.platform !== 'web') { evaluate(); return; }
    const timer = window.setTimeout(evaluate, 45);
    return () => window.clearTimeout(timer);
  }, [evaluationKey, live, size, imagesIn]);
  // The material's own settings or its baked size changed (an edit or Undo): bake again. (Not on opening it,
  // nor on switching to another material.)
  const lastBake = useRef({ id: m.id, overrides: m.overrides, size: m.bakeSize });
  useEffect(() => {
    const was = lastBake.current;
    lastBake.current = { id: m.id, overrides: m.overrides, size: m.bakeSize };
    if (was.id !== m.id) return;
    if (was.size !== m.bakeSize) void bakeNow(path);
    else if (was.overrides !== m.overrides) bakeLater(path);
  }, [m.id, m.overrides, m.bakeSize, path]);
  useEffect(() => endGraphGesture, []);

  const node = sel.length === 1 ? graph?.nodes.find((n) => n.id === sel[0]) : undefined;
  // (A kept node that was removed lets go.)
  const viewedNode = viewed ? graph?.nodes.find((n) => n.id === viewed) : undefined;
  const viewedDef = viewedNode && nodeDef(viewedNode.type);
  // Picking a Free transform shows its picture flat, where its handles are.
  const pickedType = node?.type;
  useEffect(() => {
    if (pickedType === 'freeTransform') { if (floating) setFloating('2d'); else setDockClosed(false); setMobileView('2d'); }
  }, [node?.id, pickedType, setDockClosed]);
  const status = baking === 'baking' ? t('cm.baking') : baking === 'waiting' ? t('cm.waiting') : baking === 'failed' ? t('cm.bakeFailed') : t('cm.baked');

  return (
    <GraphCtx.Provider value={{ live, errors, viewed: viewedNode?.id ?? null, toggleView }}>
      <div className="cw-screens-main cm-main cm-docked-main" data-mobile-panel={mobilePanel} ref={mainRef}>
        <div className="cm-mobile-panels">
          <Segmented<'graph' | 'materials' | 'properties'> label={say({ en: 'Workspace panels', ru: 'Панели' })} value={mobilePanel} onChange={setMobilePanel} options={[
            { value: 'materials', label: t('mat.list') }, { value: 'graph', label: say({ en: 'Graph', ru: 'Граф' }) }, { value: 'properties', label: say({ en: 'Properties', ru: 'Свойства' }) }
          ]} />
        </div>
        <div className="cw-screens-tools">
          {tools}
          <span className={`cm-bake ${baking ?? 'done'}`} data-testid="bake-status">
            {status}
          </span>
          <Button size="sm" disabled={!graph} onClick={() => void bakeNow(path)}>
            {t('cm.bakeNow')}
          </Button>
        </div>
        {error ? (
          <div className="cw-muted cw-screens-empty">
            {t('cm.cantRead')} {error}
          </div>
        ) : graph ? (
          <ReactFlowProvider>
            <Flow path={path} graph={graph} sel={sel} onSelect={setSel} wideLibrary={wideLibrary} />
          </ReactFlowProvider>
        ) : (
          <div className="cw-muted cw-screens-empty">{t('cm.loading')}</div>
        )}
        <div className="cm-dock-heading" onClick={e => {
          if (!(e.target as Element).closest('button,input,select,[role="group"]')) toggleDock();
        }}>
          <button type="button" className="cm-dock-toggle" data-testid="preview-dock-toggle" aria-expanded={!dockClosed}
            title="Ctrl+Shift+P" onClick={toggleDock}>
            <span>{dockClosed ? '▸' : '▾'} {say({ en: 'Previews', ru: 'Предпросмотр' })}</span>
            <span className="cw-muted cm-dock-key">Ctrl+Shift+P</span>
          </button>
          {!dockClosed && <div className="cm-mobile-preview-switch"><Segmented<'3d' | '2d'> label={t('cm.previewKind')} value={mobileView} onChange={setMobileView} options={[{ value: '3d', label: '3D' }, { value: '2d', label: '2D' }]} /></div>}
          {window.cocoa.platform === 'web' && <div className="cm-float-choices">
            <Button size="sm" variant={floating === '3d' ? 'primary' : undefined} onClick={() => floating === '3d' ? redock() : floatPreview('3d')} title={say({ en: 'Floating 3D preview', ru: 'Плавающий 3D-просмотр' })}>↗ 3D</Button>
            <Button size="sm" variant={floating === '2d' ? 'primary' : undefined} onClick={() => floating === '2d' ? redock() : floatPreview('2d')} title={say({ en: 'Floating 2D preview', ru: 'Плавающий 2D-просмотр' })}>↗ 2D</Button>
          </div>}
        </div>
        {!dockClosed && !floating && <div className="cm-dock-grip" role="separator" aria-orientation="horizontal" aria-label={say({ en: 'Resize preview dock', ru: 'Размер панели просмотра' })}
            tabIndex={0} onPointerDown={(e) => resizeDock(e, false)}
            onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setDockHeight(clampTo(dockHeight + (e.key === 'ArrowUp' ? 5 : -5), 24, 65)); } }} />}
        {(!dockClosed || floating) && <div className={'cm-preview-dock' + (floating ? ' cm-floating-preview' : '')} data-testid="preview-dock" data-mobile-view={mobileView} data-floating={floating ?? undefined}
          ref={dockRef}
          style={floating ? { left: floatPosition.x, top: floatPosition.y, width: floatSize, height: floatSize } : { flexBasis: dockHeight + '%', gridTemplateColumns: 'minmax(0, ' + dockSplit + 'fr) 5px minmax(0, ' + (100 - dockSplit) + 'fr)' }}>
          {floating && <header className="cm-float-title" onPointerDown={e => beginFloat(e)} onPointerMove={moveFloat} onPointerUp={endFloat} onPointerCancel={endFloat} onLostPointerCapture={endFloat}>
            <strong>{say({ en: 'Preview', ru: 'Предпросмотр' })}</strong>
            <Segmented<'3d' | '2d'> label={t('cm.previewKind')} value={floating} onChange={setFloating} options={[{ value: '3d', label: '3D' }, { value: '2d', label: '2D' }]} />
            <button type="button" className="cw-iconbtn" aria-label={say({ en: 'Dock preview', ru: 'Вернуть в панель' })} onClick={redock}>↙</button>
            <button type="button" className="cw-iconbtn" aria-label={say({ en: 'Close floating preview', ru: 'Закрыть просмотр' })} onClick={() => { setFloating(null); setDockClosed(true); }}>✕</button>
          </header>}
          {floating !== '2d' && <section className="cm-dock-pane cm-dock-3d" aria-label={t('cm.on3d')}>
            <header className="cm-dock-pane-head">
              <strong>{t('cm.on3d')}</strong>
              <Segmented<Shape> label={t('mat.shape')} value={shape} onChange={setShape}
                options={[
                  { value: 'sphere', label: t('mat.sphere') },
                  { value: 'cube', label: t('mat.cube') },
                  { value: 'wall', label: t('mat.wall') },
                  { value: 'model', label: t('mat.model') },
                ]} />
            </header>
            <div className="cm-preview cm-dock-preview"><MaterialPreview id={m.id} shape={shape} /></div>
          </section>}
          {!floating && <div className="cm-dock-grip vertical" role="separator" aria-orientation="vertical" aria-label={say({ en: 'Resize preview split', ru: 'Ширина предпросмотра' })}
            tabIndex={0} onPointerDown={(e) => resizeDock(e, true)}
            onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setDockSplit(clampTo(dockSplit + (e.key === 'ArrowLeft' ? 5 : -5), 25, 75)); } }} />}
          {floating !== '3d' && <section className="cm-dock-pane cm-dock-2d" aria-label={t('cm.flat')}>
            <header className="cm-dock-pane-head">
              <strong>{t('cm.flat')}</strong>
              {viewedNode && viewedDef ? <div className="cm-preview-tools cm-viewing" data-testid="preview-kept">
                <span><i className={'cm-dot g-' + viewedDef.group} /> {t('cm.viewing')} <strong>{say(viewedDef.label)}</strong></span>
                <Button size="sm" onClick={() => setViewed(null)}>{t('cm.unlockView')}</Button>
              </div> : <span className="cw-muted">{node ? say(nodeDef(node.type)?.label ?? { en: node.type, ru: node.type }) : t('mat.preview')}</span>}
            </header>
            <FlatPreview id={viewedNode?.id ?? node?.id ?? graph?.nodes.find((n) => n.type === 'outColor')?.id ?? null} path={path} graph={graph} />
          </section>}
          {floating && <div className="cm-float-resize" role="separator" aria-label={say({ en: 'Resize floating preview', ru: 'Размер окна просмотра' })} tabIndex={0}
            onPointerDown={e => beginFloat(e, true)} onPointerMove={moveFloat} onPointerUp={endFloat} onPointerCancel={endFloat} onLostPointerCapture={endFloat}
            onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setFloatSize(clampTo(floatSize + (e.key === 'ArrowRight' ? 20 : -20), 220, Math.max(220, Math.min(innerWidth, innerHeight)-32))); } }}>◢</div>}
        </div>}
      </div>
      <aside className="cw-screens-side right cm-side cm-docked-props" aria-label={t('mat.settings')}>
        <div className="cm-inspector-heading">{say({ en: 'Properties', ru: 'Свойства' })}</div>
        {node && graph ? <NodeProps path={path} graph={graph} node={node} onSelect={setSel} /> : <GraphMaterialProps m={m} graph={graph} edit={edit} onDuplicate={onDuplicate} onVariant={onVariant} onRemove={onRemove} used={used} />}
      </aside>
    </GraphCtx.Provider>
  );
}
