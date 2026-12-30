import { useReducer, useCallback, useMemo } from 'react';
import type { Point } from '@/lib/editor/geometry';
import type { ArcElement, BlockDefinition, BlockRefElement, DimKind, ElementType, PlanLayer, Project, ProjectElement, WallElement } from '@/types/project';
import {
  createArc,
  createBeam,
  createBrace,
  createCircle,
  createColumn,
  createDoor,
  createEllipse,
  createFooting,
  createMatFoundation,
  createGradeBeam,
  createHatch,
  createJoist,
  createLine,
  createOpening,
  createPile,
  createPolyline,
  createPolygon,
  createSpline,
  createRamp,
  createRectangle,
  createSlab,
  createStair,
  createWall,
  createWindow,
  drawModeOf,
  normalizeElement,
  updateRectSize,
  updateWallLength,
  recomputeWallJoin,
  updateBeamLength,
  defaultDesignSettings,
  arcSpecFromPoints,
} from '@/lib/editor/elements';
import { findColumnContainingPoint, isPointInsideColumn, snapForColumn, snapForWall, snapToNearest, snapWallStart, wallCrossesColumnInterior, type SnapResult } from '@/lib/editor/snapping';
import {
  ccwSweep,
  cmToMeters,
  distance,
  isClose,
  metersToCm,
  pointsEqual,
  polarSnapPoint,
  resolveTJoin,
  toRadians,
} from '@/lib/editor/geometry';
import { calculateSelectionSummary } from '@/lib/editor/calculations';
import {
  applyTransform,
  bestExtend,
  bestTrim,
  CUTTER_OPS,
  filletLines,
  offsetElement,
  translateElement,
  PICK_FIRST_OPS,
  type EditOp,
  type EditRequest,
} from '@/lib/editor/edit-ops';
import { parsePointInput, resolvePoint } from '@/lib/editor/coords';
import { displayToCm, type DisplayUnit } from '@/lib/editor/units';
import { createLayer, defaultLayerFor, ensureLayers, isElementLocked, isElementVisibleInDiscipline, resolveNewElementLayerId } from '@/lib/editor/layers';
import { disciplineForType, disciplineIncludes, type DisciplineView } from '@/lib/editor/discipline';
import { blockById, createBlockRef, explodeBlockRef } from '@/lib/editor/blocks';
import { useLocale } from '@/lib/i18n/locale-context';
import type { Locale } from '@/lib/i18n/messages';
import { linearOrientation, paperToWorld } from '@/lib/editor/annotations';
import { chainControls, chainGeometry, chainPaths, clampWallOpeningStart, isHostedOpening, isOpeningHost, isStoryId, openingDimensions, wallHostFor, wallOpeningLocalStart } from '@/lib/editor/plan-geometry';

export type Tool = 'select' | ElementType;

export type ActiveSection =
  | 'home'
  | 'projects'
  | 'draw'
  | 'structure'
  | 'layers'
  | 'axes'
  | 'blocks'
  | 'catalog'
  | 'calculations'
  | 'history'
  | 'settings';

export type DraftState = {
  tool: Tool;
  dimKind: DimKind;
  start: Point;
  startInput: Point;
  columnAnchorId: string | null;
  end: Point;
  /** Confirmed vertices for multi-click tools: ``polyline`` holds every
   *  clicked point (the first one included); ``arc`` holds the start point
   *  and the through-point once the second click lands. */
  vertices: Point[];
  snap: SnapResult | null;
  host: ProjectElement | null;
  joinAt: 'start' | 'end' | null;
  polar: boolean;
  dimensionTarget?: ProjectElement;
  dimensionTargetPoint?: Point;
};

/** Interactive edit session (roadmap week 9): a small state machine on top
 *  of the element list — pick targets → base point → target point → commit.
 *  The pure math lives in ``lib/editor/edit-ops.ts``; this state only holds
 *  where the user is inside that flow. */
export type EditSession = EditRequest & {
  /** Live snap marker under the cursor, like the draft's snap ring. */
  snap: SnapResult | null;
};

export type EditorState = {
  elements: ProjectElement[];
  tool: Tool;
  selectedIds: string[];
  draft: DraftState | null;
  edit: EditSession | null;
  viewport: { zoom: number; pan: Point };
  showGrid: boolean;
  snapEnabled: boolean;
  polarEnabled: boolean;
  cleanMode: boolean;
  activeSection: ActiveSection;
  discipline: DisciplineView;
  layers: PlanLayer[];
  activeLayerId: string;
  activeLevelId: string | null;
  /** Project block library (server rows) plus the definition currently
   *  armed for single-click insertion. */
  blocks: BlockDefinition[];
  armedBlockId: string | null;
  dimKind: DimKind;
  annotationEditingId: string | null;
  annotationEditingNew: boolean;
  /** Owning project id, kept so elements can be created before any exist. */
  projectId: string;
  revision: number;
  headRevision: number;
  historyBusy: boolean;
  dirty: boolean;
  readOnly: boolean;
  error: string;
};

export type EditorAction =
  | { type: 'load'; project: Project; locale?: Locale }
  | { type: 'setTool'; tool: Tool }
  | { type: 'setDiscipline'; discipline: DisciplineView }
  | { type: 'setSection'; section: ActiveSection }
  | { type: 'setActiveLevel'; id: string | null }
  | { type: 'select'; id: string; add: boolean }
  | { type: 'selectMany'; ids: string[] }
  | { type: 'selectBox'; ids: string[] }
  | { type: 'clearSelection' }
  | { type: 'toggleGrid' }
  | { type: 'toggleSnap' }
  | { type: 'togglePolar' }
  | { type: 'toggleCleanMode' }
  | { type: 'setZoom'; zoom: number }
  | { type: 'zoomIn' }
  | { type: 'zoomOut' }
  | { type: 'pan'; delta: Point }
  | { type: 'fit' }
  | { type: 'beginDraft'; point: Point; dimensionTarget?: ProjectElement }
  | { type: 'updateDraft'; point: Point; exact?: boolean }
  | { type: 'extendDraft' }
  | { type: 'commitDraft'; close?: boolean; annotationScale?: number }
  | { type: 'cancelDraft' }
  | { type: 'armEdit'; op: EditOp }
  | { type: 'editCursor'; point: Point }
  | { type: 'editPick'; point: Point; elementId?: string | null; exact?: boolean }
  | { type: 'editPickMany'; ids: string[] }
  | { type: 'editDone' }
  | { type: 'editValue'; text: string; unit: DisplayUnit }
  | { type: 'cancelEdit' }
  | { type: 'replaceElement'; element: ProjectElement }
  | { type: 'updateElement'; id: string; changes: Partial<ProjectElement> }
  | { type: 'updateMany'; ids: string[]; changes: Partial<ProjectElement> }
  | { type: 'deleteSelection' }
  | { type: 'applyDocument'; elements: ProjectElement[]; designSettings: Project['design_settings']; revision: number; headRevision: number; locale?: Locale }
  | { type: 'markSaved'; revision: number; headRevision: number; keepDirty?: boolean }
  | { type: 'setHistoryBusy'; busy: boolean }
  | { type: 'addLayer'; locale?: Locale }
  | { type: 'updateLayer'; id: string; changes: Partial<PlanLayer> }
  | { type: 'removeLayer'; id: string }
  | { type: 'setActiveLayer'; id: string }
  | { type: 'assignSelectionToLayer'; id: string }
  | { type: 'setBlocks'; blocks: BlockDefinition[] }
  | { type: 'armBlock'; blockId: string }
  | { type: 'armDimension'; kind: DimKind }
  | { type: 'setAnnotationEditing'; id: string | null }
  | { type: 'cancelAnnotationEditing' }
  | { type: 'explodeSelection' }
  | { type: 'markClean' }
  | { type: 'setError'; error: string }
  | { type: 'clearError' };

const WORLD_PER_PIXEL = 1;
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 5;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function boundZoom(zoom: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
}

function replaceInArray<T extends ProjectElement>(arr: T[], id: string, next: T): T[] {
  return arr.map((el) => (el.id === id ? next : el));
}

export function propagateEndpointChange(
  elements: ProjectElement[],
  changed: ProjectElement,
  oldStart: Point,
  oldEnd: Point,
  newStart: Point,
  newEnd: Point,
): ProjectElement[] {
  return elements.map((el) => {
    if (el.id === changed.id || (el.properties.level_id ?? null) !== (changed.properties.level_id ?? null)) return el;
    // Elements whose x1..x2 are derived geometry (polyline bbox, arc chord,
    // circle radius point) must not participate in shared-endpoint propagation.
    const mode = drawModeOf(el.element_type);
    if (mode === 'poly' || mode === 'arc' || mode === 'center') return el;
    let next = { ...el };
    if (pointsEqual({ x: el.x1, y: el.y1 }, oldStart)) {
      next.x1 = newStart.x;
      next.y1 = newStart.y;
    } else if (pointsEqual({ x: el.x1, y: el.y1 }, oldEnd)) {
      next.x1 = newEnd.x;
      next.y1 = newEnd.y;
    }
    if (pointsEqual({ x: el.x2, y: el.y2 }, oldStart)) {
      next.x2 = newStart.x;
      next.y2 = newStart.y;
    } else if (pointsEqual({ x: el.x2, y: el.y2 }, oldEnd)) {
      next.x2 = newEnd.x;
      next.y2 = newEnd.y;
    }
    if (next.x1 !== el.x1 || next.y1 !== el.y1 || next.x2 !== el.x2 || next.y2 !== el.y2) {
      next.length = distance({ x: next.x1, y: next.y1 }, { x: next.x2, y: next.y2 });
      next.rotation = Math.atan2(next.y2 - next.y1, next.x2 - next.x1);
    }
    return next;
  });
}

function applySnap(point: Point, elements: ProjectElement[], zoom: number, tool?: Tool, fromPoint?: Point): SnapResult | null {
  if (elements.length === 0) return null;
  if (tool === 'wall') return snapForWall(point, elements, zoom, WORLD_PER_PIXEL, undefined, fromPoint);
  return snapToNearest(point, elements, zoom, WORLD_PER_PIXEL, undefined, fromPoint);
}

function normalizeRectCorners<T extends ProjectElement>(el: T): T {
  const minX = Math.min(el.x1, el.x2);
  const minY = Math.min(el.y1, el.y2);
  const maxX = Math.max(el.x1, el.x2);
  const maxY = Math.max(el.y1, el.y2);
  // ``rotation`` lives on the bbox center and must survive corner swaps.
  if (el.x1 === minX && el.y1 === minY && el.x2 === maxX && el.y2 === maxY) return el;
  return { ...el, x1: minX, y1: minY, x2: maxX, y2: maxY, length: Math.max(1, maxX - minX) };
}

function wallNeedsJoinRecompute(
  wall: WallElement,
  changes: Partial<ProjectElement>,
): boolean {
  if (!wall.properties.join_host_id) return false;
  if (changes.x1 !== undefined || changes.y1 !== undefined || changes.x2 !== undefined || changes.y2 !== undefined) return true;
  if (changes.length !== undefined) return true;
  if (changes.properties && ('join_angle' in changes.properties || 'join_mode' in changes.properties)) return true;
  return false;
}

const dimensionAliases: Partial<Record<ElementType, readonly (readonly [contract: string, geometry: string, scale: number, minimum: number])[]>> = {
  stair: [['num_steps', 'step_count', 1, 1], ['riser_c', 'riser', 1000, 0], ['tread_h', 'tread', 1000, 0]],
  wall: [['thickness_tw', 'thickness', 1000, 100]],
  joist: [['width_bw', 'width', 1000, 100]],
  slab: [['thickness_h', 'thickness', 1000, 0]],
  door: [['width_bo', 'width', 100, 0]],
  window: [['width_bo', 'width', 100, 0]],
};

function syncDimensionAliases(element: ProjectElement, patch: Record<string, unknown>) {
  const properties = { ...element.properties, ...patch } as Record<string, unknown>;
  for (const [contract, geometry, scale, minimum] of dimensionAliases[element.element_type] ?? []) {
    const contractValue = patch[contract];
    const geometryValue = patch[geometry];
    if (typeof contractValue === 'number') {
      properties[geometry] = contractValue / scale;
    } else if (!Object.hasOwn(patch, contract) && typeof properties[contract] === 'number' && typeof geometryValue === 'number') {
      const converted = geometryValue * scale;
      properties[contract] = converted > 0 && converted >= minimum && (contract !== 'num_steps' || Number.isInteger(converted))
        ? converted
        : undefined;
    }
  }
  return properties;
}

export function applyElementChanges(
  el: ProjectElement,
  changes: Partial<ProjectElement>,
  allElements: ProjectElement[],
): ProjectElement {
  let next = { ...el } as ProjectElement;
  if ('properties' in changes && changes.properties) {
    const level = changes.properties.level_id;
    if (level != null && !isStoryId(level)) return el;
    next.properties = syncDimensionAliases(el, changes.properties) as typeof next.properties;
  }
  if (changes.x1 !== undefined) next.x1 = changes.x1;
  if (changes.y1 !== undefined) next.y1 = changes.y1;
  if (changes.x2 !== undefined) next.x2 = changes.x2;
  if (changes.y2 !== undefined) next.y2 = changes.y2;
  if (changes.rotation !== undefined) next.rotation = changes.rotation;
  if (changes.material_id !== undefined) next.material_id = changes.material_id;
  if (changes.section_id !== undefined) next.section_id = changes.section_id;
  const mode = drawModeOf(next.element_type);
  if (mode === 'center') {
    // Circle: ``x1,y1`` is the center and ``properties.radius`` is
    // authoritative; ``x2`` always mirrors the point at (cx + r, cy).
    let radius = (next.properties as { radius?: number }).radius ?? Math.abs(next.x2 - next.x1);
    if (changes.length !== undefined) radius = Math.max(1, changes.length / (2 * Math.PI));
    const propRadius = (changes.properties as { radius?: number } | undefined)?.radius;
    if (typeof propRadius === 'number') radius = Math.max(1, propRadius);
    const centerMoved = changes.x1 !== undefined || changes.y1 !== undefined;
    if (!centerMoved && (changes.x2 !== undefined || changes.y2 !== undefined)) {
      radius = Math.max(1, distance({ x: next.x1, y: next.y1 }, { x: next.x2, y: next.y2 }));
    }
    next.x2 = next.x1 + radius;
    next.y2 = next.y1;
    next.length = 2 * Math.PI * radius;
    next.rotation = 0;
    next.properties = { ...next.properties, radius, center: { x: next.x1, y: next.y1 } } as typeof next.properties;
    return next;
  }
  if (mode === 'poly') {
    // Translate the whole vertex chain when the stored bbox corners move.
    const dx = (changes.x1 ?? el.x1) - el.x1 || (changes.x2 ?? el.x2) - el.x2;
    const dy = (changes.y1 ?? el.y1) - el.y1 || (changes.y2 ?? el.y2) - el.y2;
    if (dx || dy) return translateElement(next, dx, dy);
    const points = chainControls(next);
    return points.length ? { ...next, ...chainGeometry(points, chainPaths(next)) } : next;
  }
  if (next.element_type === 'arc' && changes.properties) {
    const patch = changes.properties;
    const legacyAnglesEdited = 'start_angle' in patch || 'end_angle' in patch || 'clockwise' in patch;
    if (legacyAnglesEdited || 'start_angle_rad' in patch || 'sweep_angle_rad' in patch || 'radius' in patch) {
      return normalizeElement({ ...next, properties: {
        ...next.properties,
        ...('start_angle' in patch && !('start_angle_rad' in patch) ? { start_angle_rad: null } : {}),
        ...(legacyAnglesEdited && !('sweep_angle_rad' in patch) ? { sweep_angle_rad: null } : {}),
      } });
    }
  }
  if (mode === 'arc' && (changes.x1 !== undefined || changes.y1 !== undefined || changes.x2 !== undefined || changes.y2 !== undefined)) {
    const arc = next as ArcElement;
    const start = { x: next.x1, y: next.y1 };
    const end = { x: next.x2, y: next.y2 };
    const isTranslate =
      changes.x1 !== undefined && changes.x2 !== undefined &&
      isClose(changes.x1 - el.x1, changes.x2 - el.x2) && isClose((changes.y1 ?? el.y1) - el.y1, (changes.y2 ?? el.y2) - el.y2);
    if (isTranslate) {
      const dx = changes.x1! - el.x1;
      const dy = (changes.y1 ?? el.y1) - el.y1;
      return translateElement({ ...arc, x1: el.x1, y1: el.y1, x2: el.x2, y2: el.y2 }, dx, dy);
    }
    const spec = arcSpecFromPoints(start, arc.properties.mid, end);
    if (!spec) return el;
    const sweep = spec.clockwise ? ccwSweep(spec.end_angle, spec.start_angle) : ccwSweep(spec.start_angle, spec.end_angle);
    next.length = Math.max(1, spec.radius * sweep);
    next.rotation = 0;
    next.properties = { ...next.properties, ...spec } as typeof next.properties;
    return next;
  }
  if (changes.length !== undefined) {
    if (next.element_type === 'wall') {
      next = updateWallLength(next as WallElement, cmToMeters(changes.length));
    } else if (next.element_type === 'beam') {
      next = updateBeamLength(next, cmToMeters(changes.length));
    } else if (mode === 'rect') {
      next = updateRectSize(next, changes.length, Math.abs(next.y2 - next.y1));
    } else if (mode === 'line') {
      const dir = { x: Math.cos(next.rotation), y: Math.sin(next.rotation) };
      next = { ...next, length: changes.length, x2: next.x1 + dir.x * changes.length, y2: next.y1 + dir.y * changes.length };
    } else {
      next = { ...next, length: changes.length };
    }
  } else if (mode === 'line' && changes.rotation !== undefined) {
    const length = distance({ x: next.x1, y: next.y1 }, { x: next.x2, y: next.y2 });
    next = {
      ...next,
      x2: next.x1 + Math.cos(changes.rotation) * length,
      y2: next.y1 + Math.sin(changes.rotation) * length,
      length,
    };
    if (next.element_type === 'beam') {
      next.properties = { ...next.properties, length: cmToMeters(next.length) };
    }
  } else if (changes.x1 !== undefined || changes.y1 !== undefined || changes.x2 !== undefined || changes.y2 !== undefined) {
    if (mode === 'rect') {
      next = normalizeRectCorners(next);
    } else {
      const start = { x: next.x1, y: next.y1 };
      const end = { x: next.x2, y: next.y2 };
      next.length = distance(start, end);
      if (next.element_type !== 'text') next.rotation = Math.atan2(end.y - start.y, end.x - start.x);
      if (next.element_type === 'beam') {
        next.properties = { ...next.properties, length: cmToMeters(next.length) };
      }
    }
  }
  if (mode === 'rect' && changes.properties) {
    const widthM = next.element_type !== 'stair' ? (changes.properties as Record<string, unknown>).width : undefined;
    const depthM = next.element_type !== 'mat_foundation' ? (changes.properties as Record<string, unknown>).depth : undefined;
    if (typeof widthM === 'number' || typeof depthM === 'number') {
      const size = Math.abs(next.x2 - next.x1);
      const depth = Math.abs(next.y2 - next.y1);
      next = updateRectSize(next, typeof widthM === 'number' ? metersToCm(widthM) : size, typeof depthM === 'number' ? metersToCm(depthM) : depth);
    }
  }
  if (next.element_type === 'wall' && wallNeedsJoinRecompute(next as WallElement, changes)) {
    next = recomputeWallJoin(next as WallElement, allElements);
  }
  return next;
}

function withLayer(element: ProjectElement, layerId: string): ProjectElement {
  return { ...element, properties: { ...element.properties, layer_id: layerId } } as ProjectElement;
}

/* ------------------------------------------------------------------ */
/* Edit sessions (week 9)                                               */
/* ------------------------------------------------------------------ */

function editableSelection(state: EditorState): string[] {
  const wanted = new Set(state.selectedIds);
  return state.elements
    .filter((el) => wanted.has(el.id) && !isElementLocked(el, state.layers))
    .map((el) => el.id);
}

function isAnnotationEditExcluded(element: ProjectElement): boolean {
  return element.element_type === 'dimension' || element.element_type === 'leader' || element.element_type === 'text' || element.element_type === 'table';
}

function newEditSession(op: EditOp): EditSession {
  return {
    op,
    phase: 'pick',
    ids: [],
    base: null,
    ref: null,
    cursor: null,
    pickedId: null,
    value: null,
    angle: null,
    rows: 2,
    cols: 2,
    count: 6,
    fill: null,
    snap: null,
  };
}

function moveWallOpeningAnchor(previous: ProjectElement, next: ProjectElement, elements: ProjectElement[]): ProjectElement {
  if (!isHostedOpening(previous) || !isHostedOpening(next) || !next.properties.host_id
    || previous.properties.host_id !== next.properties.host_id
    || previous.properties.local_s !== next.properties.local_s) return next;
  const dx = ((next.x1 - previous.x1) + (next.x2 - previous.x2)) / 2;
  const dy = ((next.y1 - previous.y1) + (next.y2 - previous.y2)) / 2;
  if (!dx && !dy) return next;
  const wall = wallHostFor(next, elements);
  if (!wall) return next;
  const wx = wall.x2 - wall.x1;
  const wy = wall.y2 - wall.y1;
  const length = Math.hypot(wx, wy);
  if (!length) return next;
  const start = previous.properties.local_s ?? wallOpeningLocalStart(previous, wall);
  const local_s = clampWallOpeningStart(start + (dx * wx + dy * wy) / length, length, openingDimensions(next, wall).width);
  return { ...next, properties: { ...next.properties, local_s } };
}

/** Swap edited elements in and append clones — one document change, one
 *  dirty flag; persistence rides the existing PUT + revision flow. */
function commitEdits(state: EditorState, replaced: ProjectElement[], added: ProjectElement[], op?: EditOp): EditorState {
  const byId = new Map(replaced.map((el) => [el.id, el]));
  const elements = state.elements.map((el) => {
    const next = byId.get(el.id);
    if (!next) return el;
    if (op === 'mirror') return next;
    if (isHostedOpening(next) && next.properties.host_id && byId.has(next.properties.host_id)) return next;
    return moveWallOpeningAnchor(el, next, state.elements);
  }).concat(added);
  return { ...state, elements, dirty: true };
}

/** Cursor point with object snapping applied (edit sessions share the draw
 *  tools' snap behaviour). ``exact`` bypasses snapping for typed input. */
function editSnapPoint(state: EditorState, point: Point, exact?: boolean): { point: Point; snap: SnapResult | null } {
  if (exact || !state.snapEnabled) return { point, snap: null };
  const snap = snapToNearest(point, visibleElements(state), state.viewport.zoom, WORLD_PER_PIXEL);
  return { point: snap?.point ?? point, snap };
}

function visibleElements(state: EditorState): ProjectElement[] {
  return state.elements.filter((element) => isElementVisibleInDiscipline(element, state.layers, state.discipline)
    && (!state.activeLevelId || !element.properties.level_id || element.properties.level_id === state.activeLevelId));
}

function wallIntersectsVisibleColumn(state: EditorState, start: Point, end: Point): boolean {
  const candidates = visibleElements(state);
  return isPointInsideColumn(start, candidates)
    || isPointInsideColumn(end, candidates)
    || wallCrossesColumnInterior(start, end, candidates);
}

function viewForTool(discipline: DisciplineView, tool: Tool): DisciplineView {
  return tool === 'select' || disciplineIncludes(discipline, disciplineForType(tool)) ? discipline : 'unified';
}

function dedupePoints(points: Point[]): Point[] {
  return points.filter((p, i) => i === 0 || !pointsEqual(p, points[i - 1]));
}

function makeElementFromDraft(draft: DraftState, projectId: string, close = false, armedBlock?: BlockDefinition | null, annotationScale = 50): ProjectElement | null {
  const id = crypto.randomUUID();
  let start = draft.start;
  let end = draft.end;
  const mode = draft.tool === 'select' ? null : drawModeOf(draft.tool);
  // A block ref inserts at the click — the rect-mode bbox comes from the
  // definition's bounds, not from a dragged corner pair.
  if (draft.tool === 'block_ref') {
    return armedBlock ? createBlockRef(id, projectId, armedBlock, end) : null;
  }
  if (draft.tool === 'dimension') {
    const kind = draft.dimKind;
    let p1 = draft.vertices[0] ?? start;
    let p2 = draft.vertices[1] ?? end;
    const dimPoint = end;
    let vertex: Point | undefined;
    let radius: number | undefined;
    if (kind === 'angular') {
      if (draft.vertices.length < 3) return null;
      vertex = draft.vertices[0];
      p1 = draft.vertices[1];
      p2 = draft.vertices[2];
    } else if (kind === 'radial' || kind === 'diameter') {
      const target = draft.dimensionTarget;
      const targetPoint = draft.dimensionTargetPoint;
      if (!target || !targetPoint) return null;
      if (target.element_type !== 'circle' && target.element_type !== 'arc') return null;
      const targetProperties = target.properties as { cx?: number; cy?: number; radius?: number };
      const center = target.element_type === 'circle'
        ? { x: target.x1, y: target.y1 }
        : { x: targetProperties.cx ?? target.x1, y: targetProperties.cy ?? target.y1 };
      if (!center) return null;
      radius = targetProperties.radius;
      if (radius === undefined) return null;
      const direction = { x: targetPoint.x - center.x, y: targetPoint.y - center.y };
      const length = Math.hypot(direction.x, direction.y) || 1;
      p1 = center;
      p2 = { x: center.x + (direction.x / length) * radius, y: center.y + (direction.y / length) * radius };
    } else if (draft.vertices.length < 2) {
      return null;
    }
    const now = new Date().toISOString();
    const properties = {
      kind,
      dim_point: dimPoint,
      ...(vertex ? { vertex } : {}),
      ...(kind === 'linear' ? { orientation: linearOrientation(p1, p2, dimPoint) } : {}),
      ...(radius !== undefined ? { radius } : {}),
      dim_style_id: null,
      text_override: '',
      layer_id: null,
    };
    return {
      id,
      project_id: projectId,
      element_type: 'dimension',
      x1: p1.x,
      y1: p1.y,
      x2: p2.x,
      y2: p2.y,
      length: Math.max(1, distance(p1, p2)),
      rotation: 0,
      material_id: null,
      section_id: null,
      created_at: now,
      updated_at: now,
      properties,
    };
  }
  if (draft.tool === 'text' || draft.tool === 'leader' || draft.tool === 'table') {
    const now = new Date().toISOString();
    const point = draft.tool === 'text' ? end : start;
    if (draft.tool === 'text') {
      return {
        id, project_id: projectId, element_type: 'text', x1: point.x, y1: point.y, x2: point.x + 1, y2: point.y,
        length: 1, rotation: 0, material_id: null, section_id: null, created_at: now, updated_at: now,
        properties: { text: '', height: 2.5, bold: false, italic: false, underline: false, align: 'left', layer_id: null },
      };
    }
    if (draft.tool === 'leader') {
      return {
        id, project_id: projectId, element_type: 'leader', x1: start.x, y1: start.y, x2: end.x, y2: end.y,
        length: Math.max(1, distance(start, end)), rotation: Math.atan2(end.y - start.y, end.x - start.x),
        material_id: null, section_id: null, created_at: now, updated_at: now,
        properties: { text: '', dim_style_id: null, layer_id: null },
      };
    }
    const dragWidth = Math.abs(end.x - start.x);
    const dragHeight = Math.abs(end.y - start.y);
    const isDragRectangle = dragWidth >= 5 && dragHeight >= 5;
    const cellHeight = paperToWorld(2.5 * 2.4, annotationScale);
    const width = isDragRectangle ? dragWidth : cellHeight * 4 * 3;
    const height = isDragRectangle ? dragHeight : cellHeight * 3;
    const x1 = isDragRectangle ? Math.min(start.x, end.x) : point.x;
    const y1 = isDragRectangle ? Math.min(start.y, end.y) : point.y;
    return {
      id, project_id: projectId, element_type: 'table', x1, y1, x2: x1 + width, y2: y1 + height,
      length: width, rotation: 0, material_id: null, section_id: null, created_at: now, updated_at: now,
      properties: { rows: 3, cols: 3, cells: [['', '', ''], ['', '', ''], ['', '', '']], header: true, text_height: 2.5, layer_id: null },
    };
  }
  if (draft.tool === 'wall' && draft.host && draft.joinAt) {
    const hostStart = { x: draft.host.x1, y: draft.host.y1 };
    const hostEnd = { x: draft.host.x2, y: draft.host.y2 };
    if (draft.joinAt === 'start') {
      end = resolveTJoin(start, hostStart, hostEnd, end, 90);
    } else if (draft.joinAt === 'end') {
      start = resolveTJoin(end, hostStart, hostEnd, start, 90);
    }
  }
  if (mode === 'rect') {
    if (Math.abs(end.x - start.x) < 5 || Math.abs(end.y - start.y) < 5) return null;
  } else if (mode === 'line' && distance(start, end) < 0.1) {
    return null;
  } else if (mode === 'center' && distance(start, end) < 0.1) {
    return null;
  }
  switch (draft.tool) {
    case 'wall': {
      const props = draft.host
        ? { join_target: draft.joinAt, join_host_id: draft.host.id, join_mode: 'perpendicular' as const, join_angle: 90 }
        : {};
      return createWall(id, projectId, start, end, props);
    }
    case 'door':
      return createDoor(id, projectId, start, end);
    case 'window':
      return createWindow(id, projectId, start, end);
    case 'beam':
      return createBeam(id, projectId, start, end);
    case 'joist':
      return createJoist(id, projectId, start, end);
    case 'grade_beam':
      return createGradeBeam(id, projectId, start, end);
    case 'brace':
      return createBrace(id, projectId, start, end);
    case 'column':
      return createColumn(id, projectId, end);
    case 'pile':
      return createPile(id, projectId, end);
    case 'slab':
      return createSlab(id, projectId, start, end);
    case 'footing':
      return createFooting(id, projectId, start, end);
    case 'mat_foundation':
      return createMatFoundation(id, projectId, start, end);
    case 'stair':
      return createStair(id, projectId, start, end);
    case 'ramp':
      return createRamp(id, projectId, start, end);
    case 'opening':
      return createOpening(id, projectId, start, end);
    case 'line':
      return createLine(id, projectId, start, end);
    case 'polyline': {
      const points = dedupePoints(draft.vertices);
      if (points.length < 2) return null;
      return createPolyline(id, projectId, points, close);
    }
    case 'spline': {
      const points = dedupePoints(draft.vertices);
      return points.length < 2 ? null : createSpline(id, projectId, points, close);
    }
    case 'polygon': {
      const points = dedupePoints(draft.vertices);
      if (points.length > 1 && pointsEqual(points[0], points[points.length - 1])) points.pop();
      return points.length < 3 ? null : createPolygon(id, projectId, points);
    }
    case 'arc': {
      if (draft.vertices.length < 2 || distance(draft.vertices[0], end) < 0.1) return null;
      return createArc(id, projectId, draft.vertices[0], draft.vertices[1], end);
    }
    case 'circle':
      return createCircle(id, projectId, start, distance(start, end));
    case 'ellipse':
      return createEllipse(id, projectId, start, end);
    case 'rectangle':
      return createRectangle(id, projectId, start, end);
    case 'hatch':
      return createHatch(id, projectId, start, end);
    default:
      return null;
  }
}

const MUTATING_ACTIONS: ReadonlySet<EditorAction['type']> = new Set([
  'beginDraft',
  'updateDraft',
  'extendDraft',
  'commitDraft',
  'cancelDraft',
  'armEdit',
  'editPick',
  'editPickMany',
  'editDone',
  'editValue',
  'cancelEdit',
  'replaceElement',
  'updateElement',
  'updateMany',
  'deleteSelection',
  'addLayer',
  'updateLayer',
  'removeLayer',
  'assignSelectionToLayer',
  'explodeSelection',
  'cancelAnnotationEditing',
]);

function normalizeDocumentElements(elements: ProjectElement[]): ProjectElement[] {
  const normalized = elements.map(normalizeElement);
  const walls = new Map(normalized.filter((element) => element.element_type === 'wall').map((wall) => [wall.id, wall]));
  return normalized.map((element) => {
    if (!isHostedOpening(element) || !element.properties.host_id || element.properties.local_s != null) return element;
    const wall = walls.get(element.properties.host_id);
    if (!wall || wall.project_id !== element.project_id) return element;
    return { ...element, properties: { ...element.properties, local_s: wallOpeningLocalStart(element, wall) } };
  });
}

function editorReducer(state: EditorState, action: EditorAction): EditorState {
  if (state.readOnly && MUTATING_ACTIONS.has(action.type)) return state;
  switch (action.type) {
    case 'load': {
      const elements = normalizeDocumentElements(action.project.elements ?? []);
      const layers = ensureLayers(action.project.design_settings?.layers, action.locale);
      return {
        ...state,
        elements,
        layers,
        activeLayerId: layers[0].id,
        projectId: action.project.id,
        selectedIds: [],
        draft: null,
        edit: null,
        annotationEditingId: null,
        annotationEditingNew: false,
        dirty: false,
        readOnly: action.project.access_role === 'viewer',
        revision: action.project.current_revision ?? 0,
        headRevision: action.project.head_revision ?? 0,
        historyBusy: false,
      };
    }
    case 'setTool':
      if (state.readOnly && action.tool !== 'select') return state;
      return { ...state, tool: action.tool, discipline: viewForTool(state.discipline, action.tool), draft: null, edit: null, annotationEditingId: null, annotationEditingNew: false };
    case 'setDiscipline': {
      if (state.discipline === action.discipline) return state;
      const visibleIds = new Set(visibleElements({ ...state, discipline: action.discipline }).map((element) => element.id));
      return {
        ...state,
        discipline: action.discipline,
        tool: viewForTool(action.discipline, state.tool) === action.discipline ? state.tool : 'select',
        selectedIds: state.selectedIds.filter((id) => visibleIds.has(id)),
        draft: null,
        edit: null,
      };
    }
    case 'setSection':
      return { ...state, activeSection: action.section };
    case 'setActiveLevel':
      if (action.id !== null && !isStoryId(action.id)) return state;
      return { ...state, activeLevelId: action.id, selectedIds: [], draft: null, edit: null };
    case 'select': {
      if (action.add) {
        const has = state.selectedIds.includes(action.id);
        return {
          ...state,
          tool: 'select',
          selectedIds: has ? state.selectedIds.filter((id) => id !== action.id) : [...state.selectedIds, action.id],
        };
      }
      return { ...state, tool: 'select', selectedIds: [action.id] };
    }
    case 'selectMany':
      return { ...state, selectedIds: action.ids };
    case 'selectBox':
      return { ...state, selectedIds: action.ids };
    case 'addLayer': {
      const layer = createLayer(state.layers.length, action.locale);
      return { ...state, layers: [...state.layers, layer], activeLayerId: layer.id, dirty: true };
    }
    case 'updateLayer':
      return {
        ...state,
        layers: state.layers.map((layer) => (layer.id === action.id ? { ...layer, ...action.changes } : layer)),
        dirty: true,
      };
    case 'removeLayer': {
      if (state.layers.length <= 1) return state;
      const remaining = state.layers.filter((layer) => layer.id !== action.id);
      const fallbackId = remaining[0].id;
      const elements = state.elements.map((element) =>
        (element.properties.layer_id ?? defaultLayerFor(element.element_type)) === action.id
          ? withLayer(element, fallbackId)
          : element,
      );
      return {
        ...state,
        layers: remaining,
        elements,
        activeLayerId: state.activeLayerId === action.id ? fallbackId : state.activeLayerId,
        dirty: true,
      };
    }
    case 'setActiveLayer':
      return { ...state, activeLayerId: action.id };
    case 'assignSelectionToLayer': {
      if (state.selectedIds.length === 0) return state;
      const elements = state.elements.map((element) =>
        state.selectedIds.includes(element.id) ? withLayer(element, action.id) : element,
      );
      return { ...state, elements, dirty: true };
    }
    case 'setBlocks': {
      const armedBlockId = action.blocks.some((block) => block.id === state.armedBlockId) ? state.armedBlockId : null;
      return { ...state, blocks: action.blocks, armedBlockId };
    }
    case 'armBlock': {
      if (state.readOnly || !blockById(state.blocks, action.blockId)) return state;
      return { ...state, tool: 'block_ref', discipline: viewForTool(state.discipline, 'block_ref'), armedBlockId: action.blockId, draft: null, edit: null };
    }
    case 'armDimension':
      if (state.readOnly) return state;
      return { ...state, tool: 'dimension', discipline: viewForTool(state.discipline, 'dimension'), dimKind: action.kind, draft: null, edit: null };
    case 'setAnnotationEditing':
      if (state.readOnly) return state;
      return { ...state, annotationEditingId: action.id, annotationEditingNew: false };
    case 'cancelAnnotationEditing': {
      const id = state.annotationEditingId;
      if (!id) return state;
      const elements = state.annotationEditingNew ? state.elements.filter((element) => element.id !== id) : state.elements;
      return {
        ...state,
        elements,
        selectedIds: state.annotationEditingNew ? state.selectedIds.filter((selectedId) => selectedId !== id) : state.selectedIds,
        annotationEditingId: null,
        annotationEditingNew: false,
        dirty: state.dirty || state.annotationEditingNew,
      };
    }
    case 'explodeSelection': {
      const selected = new Set(state.selectedIds);
      const refs = state.elements.filter((el): el is BlockRefElement =>
        selected.has(el.id) && el.element_type === 'block_ref' && !isElementLocked(el, state.layers),
      );
      if (!refs.length) return state;
      const expanded = new Map<string, ProjectElement[]>();
      for (const ref of refs) {
        const def = blockById(state.blocks, ref.properties.block_id);
        const items = explodeBlockRef(ref, def);
        if (items.length) expanded.set(ref.id, items);
      }
      if (!expanded.size) return state;
      const elements = state.elements.flatMap((el) => expanded.get(el.id) ?? [el]);
      const newIds = [...expanded.values()].flat().map((el) => el.id);
      return { ...state, elements, selectedIds: newIds, dirty: true };
    }
    case 'clearSelection':
      return { ...state, selectedIds: [] };
    case 'toggleGrid':
      return { ...state, showGrid: !state.showGrid };
    case 'toggleSnap':
      return { ...state, snapEnabled: !state.snapEnabled };
    case 'togglePolar':
      return { ...state, polarEnabled: !state.polarEnabled };
    case 'toggleCleanMode':
      return { ...state, cleanMode: !state.cleanMode };
    case 'setZoom':
      return { ...state, viewport: { ...state.viewport, zoom: boundZoom(action.zoom) } };
    case 'zoomIn':
      return { ...state, viewport: { ...state.viewport, zoom: boundZoom(state.viewport.zoom * 1.1) } };
    case 'zoomOut':
      return { ...state, viewport: { ...state.viewport, zoom: boundZoom(state.viewport.zoom / 1.1) } };
    case 'pan':
      return {
        ...state,
        viewport: {
          ...state.viewport,
          pan: { x: state.viewport.pan.x + action.delta.x, y: state.viewport.pan.y + action.delta.y },
        },
      };
    case 'fit':
      return { ...state, viewport: { zoom: 1, pan: { x: 0, y: 0 } } };
    case 'beginDraft': {
      if (state.tool === 'select') return state;
      const candidates = visibleElements(state);
      const columnAnchor = state.tool === 'wall' ? findColumnContainingPoint(action.point, candidates) : null;
      const wallStart = columnAnchor ? snapWallStart(action.point, action.point, candidates) : null;
      const dimensionTarget = action.dimensionTarget;
      const targetCenter = dimensionTarget?.element_type === 'circle'
        ? { x: dimensionTarget.x1, y: dimensionTarget.y1 }
        : dimensionTarget?.element_type === 'arc'
          ? { x: dimensionTarget.properties.cx, y: dimensionTarget.properties.cy }
          : null;
      const snap = wallStart ?? (dimensionTarget ? null : state.snapEnabled
        ? (state.tool === 'column'
            ? snapForColumn(action.point, candidates, state.viewport.zoom, WORLD_PER_PIXEL)
            : applySnap(action.point, candidates, state.viewport.zoom, state.tool))
        : null);
      const start = targetCenter ?? (snap ? snap.point : action.point);
      const isStartT = snap?.target.type === 'midpoint';
      return {
        ...state,
        draft: {
          tool: state.tool,
          dimKind: state.dimKind,
          start,
          startInput: action.point,
          columnAnchorId: columnAnchor?.id ?? null,
          end: start,
          vertices: [start],
          snap,
          host: isStartT && snap ? state.elements.find((el) => 'elementId' in snap.target && el.id === snap.target.elementId) ?? null : null,
          joinAt: isStartT ? 'start' : null,
          polar: false,
          ...(dimensionTarget ? { dimensionTarget, dimensionTargetPoint: action.point } : {}),
        },
      };
    }
    case 'updateDraft': {
      if (!state.draft) return state;
      const { draft } = state;
      const raw = action.point;
      // Typed coordinates are exact: bypass snapping, joins and polar tracking.
      if (action.exact) {
        return { ...state, draft: { ...draft, end: raw, snap: null, polar: false } };
      }
      const candidates = visibleElements(state);
      const anchoredStart = draft.tool === 'wall' && draft.columnAnchorId
        ? snapWallStart(draft.startInput, raw, candidates)
        : null;
      const start = anchoredStart?.point ?? draft.start;

      const mode = draft.tool === 'select' ? 'line' : drawModeOf(draft.tool);
      if (mode === 'point') {
        let endSnap = state.snapEnabled
          ? (draft.tool === 'column'
              ? snapForColumn(raw, candidates, state.viewport.zoom, WORLD_PER_PIXEL)
              : snapToNearest(raw, candidates, state.viewport.zoom, WORLD_PER_PIXEL))
          : null;
        if (endSnap && pointsEqual(endSnap.point, draft.start)) endSnap = null;
        const end = endSnap ? endSnap.point : raw;
        return { ...state, draft: { ...draft, end, snap: endSnap } };
      }

      if (mode === 'rect') {
        let endSnap = state.snapEnabled ? snapToNearest(raw, candidates, state.viewport.zoom, WORLD_PER_PIXEL) : null;
        if (endSnap && pointsEqual(endSnap.point, draft.start)) endSnap = null;
        const end = endSnap ? endSnap.point : raw;
        return { ...state, draft: { ...draft, end, snap: endSnap } };
      }

      let endSnap = state.snapEnabled ? applySnap(raw, candidates, state.viewport.zoom, draft.tool, draft.start) : null;
      if (endSnap && pointsEqual(endSnap.point, draft.start)) endSnap = null;
      let end = raw;
      let host = draft.host;
      let joinAt = draft.joinAt;
      if (joinAt === 'start' && host) {
        const hostStart = { x: host.x1, y: host.y1 };
        const hostEnd = { x: host.x2, y: host.y2 };
        const ref = endSnap && endSnap.target.type !== 'midpoint' ? endSnap.point : raw;
        end = resolveTJoin(start, hostStart, hostEnd, ref, 90);
      } else if (endSnap?.target.type === 'midpoint') {
        end = endSnap.point;
        const endSnapTarget = endSnap.target;
        const hostEl = 'elementId' in endSnapTarget ? state.elements.find((el) => el.id === endSnapTarget.elementId) : undefined;
        if (hostEl) {
          host = hostEl;
          joinAt = 'end';
          const hostStart = { x: hostEl.x1, y: hostEl.y1 };
          const hostEnd = { x: hostEl.x2, y: hostEl.y2 };
          const newStart = resolveTJoin(end, hostStart, hostEnd, draft.start, 90);
          return {
            ...state,
            draft: { ...draft, start: newStart, end, snap: endSnap, host, joinAt },
          };
        }
      } else if (endSnap) {
        end = endSnap.point;
      }
      let polar = false;
      if (!endSnap && !host && state.polarEnabled) {
        const polarResult = polarSnapPoint(start, end);
        end = polarResult.point;
        polar = polarResult.locked;
      }
      return { ...state, draft: { ...draft, start, end, snap: anchoredStart ?? endSnap, host, joinAt, polar } };
    }
    case 'extendDraft': {
      if (!state.draft) return state;
      const { draft } = state;
      const mode = draft.tool === 'select' ? null : drawModeOf(draft.tool);
      if (mode !== 'poly' && mode !== 'arc' && mode !== 'dim') return state;
      const point = draft.end;
      if (pointsEqual(point, draft.vertices[draft.vertices.length - 1])) return state;
      return {
        ...state,
        draft: {
          ...draft,
          vertices: [...draft.vertices, point],
          // Polylines chain segments: the last vertex anchors the next one.
          start: mode === 'poly' ? point : draft.start,
          polar: false,
        },
      };
    }
    case 'commitDraft': {
      if (!state.draft) return state;
      const projectId = state.projectId || state.elements[0]?.project_id || '';
      const armedBlock = state.draft.tool === 'block_ref' ? blockById(state.blocks, state.armedBlockId) ?? null : null;
      const created = makeElementFromDraft(state.draft, projectId, action.close, armedBlock, action.annotationScale);
      if (!created) return { ...state, draft: null };
      if (created.element_type === 'wall' && wallIntersectsVisibleColumn(state, { x: created.x1, y: created.y1 }, { x: created.x2, y: created.y2 })) {
        return { ...state, draft: null };
      }
      const placed = withLayer(created, resolveNewElementLayerId(created.element_type, state.layers, state.activeLayerId));
      if (state.activeLevelId) placed.properties.level_id = state.activeLevelId;
      // Block insertion stays armed like AutoCAD's INSERT: the preview
      // re-anchors on the next mouse move and every click drops another
      // instance until Escape returns to the select tool.
      const stayArmed = placed.element_type === 'block_ref';
      return {
        ...state,
        elements: [...state.elements, placed],
        selectedIds: [placed.id],
        draft: null,
        tool: stayArmed ? 'block_ref' : 'select',
        annotationEditingId: placed.element_type === 'text' || placed.element_type === 'leader' ? placed.id : null,
        annotationEditingNew: placed.element_type === 'text' || placed.element_type === 'leader',
        dirty: true,
      };
    }
    case 'cancelDraft':
      return { ...state, draft: null };
    case 'armEdit': {
      const session = newEditSession(action.op);
      if (CUTTER_OPS.has(action.op)) {
        const cutters = editableSelection(state);
        return {
          ...state,
          draft: null,
          tool: 'select',
          edit: { ...session, ids: cutters, phase: cutters.length ? 'apply' : 'pick' },
        };
      }
      if (PICK_FIRST_OPS.has(action.op)) {
        return { ...state, draft: null, tool: 'select', edit: { ...session, phase: 'base' } };
      }
      const targets = editableSelection(state);
      return {
        ...state,
        draft: null,
        tool: 'select',
        edit: { ...session, ids: targets, phase: targets.length ? 'base' : 'pick' },
      };
    }
    case 'editCursor': {
      const edit = state.edit;
      if (!edit) return state;
      const { point, snap } = editSnapPoint(state, action.point);
      return { ...state, edit: { ...edit, cursor: point, snap } };
    }
    case 'editPick': {
      const edit = state.edit;
      if (!edit) return state;
      const { point, snap } = editSnapPoint(state, action.point, action.exact);
      const clicked = action.elementId
        ? state.elements.find((el) => el.id === action.elementId) ?? null
        : null;
      if (clicked && isElementLocked(clicked, state.layers)) return state;
      const touched: EditSession = { ...edit, cursor: point, snap };

      switch (edit.phase) {
        case 'pick': {
          if (!clicked) return { ...state, edit: touched };
          const has = edit.ids.includes(clicked.id);
          const ids = has ? edit.ids.filter((id) => id !== clicked.id) : [...edit.ids, clicked.id];
          return { ...state, edit: { ...touched, ids } };
        }
        case 'base': {
          if (edit.op === 'offset' || edit.op === 'fillet') {
            if (!clicked || isAnnotationEditExcluded(clicked) || (edit.op === 'fillet' && drawModeOf(clicked.element_type) !== 'line')) {
              return { ...state, edit: touched };
            }
            return { ...state, edit: { ...touched, pickedId: clicked.id, phase: 'target' } };
          }
          return { ...state, edit: { ...touched, base: point, phase: edit.op === 'scale' ? 'ref' : 'target' } };
        }
        case 'ref': {
          if (edit.base && distance(point, edit.base) < 1e-6) return { ...state, edit: touched };
          return { ...state, edit: { ...touched, ref: point, phase: 'target' } };
        }
        case 'target': {
          if (edit.op === 'fillet') {
            if (!clicked || isAnnotationEditExcluded(clicked) || clicked.id === edit.pickedId || drawModeOf(clicked.element_type) !== 'line') {
              return { ...state, edit: touched };
            }
            const first = state.elements.find((el) => el.id === edit.pickedId);
            if (!first) return { ...state, edit: null };
            const result = filletLines(first, clicked, edit.value ?? 0);
            if (!result) return { ...state, edit: { ...touched, phase: 'base', pickedId: null } };
            const sourceLayer = (first.properties as { layer_id?: string | null }).layer_id;
            const additions = result.arc ? [withLayer(result.arc, sourceLayer ?? resolveNewElementLayerId('arc', state.layers, state.activeLayerId))] : [];
            const committed = commitEdits(state, [result.a, result.b], additions);
            return { ...committed, edit: { ...touched, phase: 'base', pickedId: null } };
          }
          if (edit.op === 'offset') {
            const source = state.elements.find((el) => el.id === edit.pickedId);
            if (!source) return { ...state, edit: null };
            const copy = offsetElement(source, point, edit.value ?? undefined);
            if (!copy) return { ...state, edit: touched };
            const committed = commitEdits(state, [], [copy]);
            return { ...committed, edit: touched };
          }
          const outcome = applyTransform(touched, state.elements);
          if (!outcome || (!outcome.replaced.length && !outcome.added.length)) {
            return { ...state, edit: touched };
          }
          const committed = commitEdits(state, outcome.replaced, outcome.added, edit.op);
          // COPY stays armed for repeated placements, like AutoCAD.
          if (edit.op === 'copy') return { ...committed, edit: touched };
          return { ...committed, edit: null };
        }
        case 'apply': {
          if (!clicked || isAnnotationEditExcluded(clicked) || edit.ids.includes(clicked.id)) return { ...state, edit: touched };
          const partners = state.elements.filter((el) => edit.ids.includes(el.id) && !isAnnotationEditExcluded(el));
          const result = edit.op === 'trim' ? bestTrim(clicked, partners, point) : bestExtend(clicked, partners, point);
          if (!result) return { ...state, edit: touched };
          return { ...state, elements: replaceInArray(state.elements, clicked.id, result), dirty: true, edit: touched };
        }
        default:
          return state;
      }
    }
    case 'editPickMany': {
      const edit = state.edit;
      if (!edit || edit.phase !== 'pick') return state;
      const allowed = new Set(
        state.elements.filter((el) => !isElementLocked(el, state.layers) && !isAnnotationEditExcluded(el)).map((el) => el.id),
      );
      const ids = [...edit.ids];
      for (const id of action.ids) {
        if (allowed.has(id) && !ids.includes(id)) ids.push(id);
      }
      return { ...state, edit: { ...edit, ids } };
    }
    case 'editDone': {
      const edit = state.edit;
      if (!edit) return state;
      if (edit.phase === 'pick') {
        if (!edit.ids.length) return { ...state, edit: null };
        return { ...state, edit: { ...edit, phase: CUTTER_OPS.has(edit.op) ? 'apply' : 'base' } };
      }
      return { ...state, edit: null };
    }
    case 'editValue': {
      const edit = state.edit;
      if (!edit) return state;
      const text = action.text.trim().replace(/\s+/g, '');
      if (!text) return state;
      const sizeMatch = text.match(/^(-?\d+(?:\.\d+)?)[x×](-?\d+(?:\.\d+)?)$/i);
      const numberMatch = /^-?\d+(?:\.\d+)?$/.test(text);

      // Arrays take grid/fill parameters typed before the point clicks.
      if (edit.op === 'arrayRect' && sizeMatch) {
        return {
          ...state,
          edit: {
            ...edit,
            rows: Math.max(1, Math.round(Number(sizeMatch[1]))),
            cols: Math.max(1, Math.round(Number(sizeMatch[2]))),
          },
        };
      }
      if (edit.op === 'arrayPolar') {
        // Both ``NxD`` and ``N<D`` carry count + fill angle for a polar array.
        const countAngle = sizeMatch ?? text.match(/^(\d+(?:\.\d+)?)<(-?\d+(?:\.\d+)?)$/);
        if (countAngle) {
          return {
            ...state,
            edit: {
              ...edit,
              count: Math.max(2, Math.round(Number(countAngle[1]))),
              fill: toRadians(Number(countAngle[2])),
            },
          };
        }
        if (numberMatch) {
          return { ...state, edit: { ...edit, count: Math.max(2, Math.round(Number(text))) } };
        }
      }
      if (numberMatch) {
        const numeric = Number(text);
        if (edit.op === 'rotate' && edit.base) {
          const outcome = applyTransform({ ...edit, angle: toRadians(numeric) }, state.elements);
          if (outcome && outcome.replaced.length) {
            return { ...commitEdits(state, outcome.replaced, outcome.added), edit: null };
          }
          return state;
        }
        if (edit.op === 'scale' && edit.base && numeric > 0) {
          const outcome = applyTransform({ ...edit, value: numeric }, state.elements);
          if (outcome && outcome.replaced.length) {
            return { ...commitEdits(state, outcome.replaced, outcome.added), edit: null };
          }
          return state;
        }
        if (edit.op === 'offset' || edit.op === 'fillet') {
          return { ...state, edit: { ...edit, value: displayToCm(numeric, action.unit) } };
        }
        if ((edit.op === 'move' || edit.op === 'copy') && edit.base && edit.cursor) {
          // Direct-distance entry: a bare number displaces along the cursor.
          const d = distance(edit.base, edit.cursor);
          if (d < 1e-6) return state;
          const gap = displayToCm(numeric, action.unit);
          const point = {
            x: edit.base.x + ((edit.cursor.x - edit.base.x) / d) * gap,
            y: edit.base.y + ((edit.cursor.y - edit.base.y) / d) * gap,
          };
          const outcome = applyTransform({ ...edit, cursor: point }, state.elements);
          if (!outcome || (!outcome.replaced.length && !outcome.added.length)) return state;
          const committed = commitEdits(state, outcome.replaced, outcome.added);
          if (edit.op === 'copy') return { ...committed, edit };
          return { ...committed, edit: null };
        }
      }
      // Coordinate input resolves to a pick at an exact (unsnapped) point.
      const command = parsePointInput(text);
      if (command && (command.kind === 'absolute' || command.kind === 'relative' || command.kind === 'polar')) {
        const origin = edit.base ?? edit.cursor ?? { x: 0, y: 0 };
        const point = resolvePoint(command, origin, action.unit);
        return editorReducer(state, { type: 'editPick', point, elementId: null, exact: true });
      }
      return state;
    }
    case 'cancelEdit':
      return { ...state, edit: null };
    case 'replaceElement': {
      const previous = state.elements.find((el) => el.id === action.element.id);
      if (!previous || isElementLocked(previous, state.layers)) return state;
      const oldStart = { x: previous.x1, y: previous.y1 };
      const oldEnd = { x: previous.x2, y: previous.y2 };
      const replacement = moveWallOpeningAnchor(previous, action.element, state.elements);
      let elements = replaceInArray(state.elements, previous.id, replacement);
      // Line-mode endpoint grips keep the shared-endpoint propagation the
      // old circular handles provided.
      if (drawModeOf(previous.element_type) === 'line') {
        const newStart = { x: action.element.x1, y: action.element.y1 };
        const newEnd = { x: action.element.x2, y: action.element.y2 };
        if (!pointsEqual(oldStart, newStart) || !pointsEqual(oldEnd, newEnd)) {
          elements = propagateEndpointChange(elements, previous, oldStart, oldEnd, newStart, newEnd);
        }
      }
      return { ...state, elements, dirty: true };
    }
    case 'updateElement': {
      const el = state.elements.find((e) => e.id === action.id);
      if (!el) return state;
      const layerChange = action.changes.properties && 'layer_id' in action.changes.properties;
      if (!layerChange && isElementLocked(el, state.layers)) return state;
      const oldStart = { x: el.x1, y: el.y1 };
      const oldEnd = { x: el.x2, y: el.y2 };
      const proposedStart = {
        x: action.changes.x1 ?? el.x1,
        y: action.changes.y1 ?? el.y1,
      };
      const proposedEnd = {
        x: action.changes.x2 ?? el.x2,
        y: action.changes.y2 ?? el.y2,
      };
      if (el.element_type === 'wall' && wallIntersectsVisibleColumn(state, proposedStart, proposedEnd)) {
        return state;
      }
      let next = applyElementChanges(el, action.changes, state.elements);
      if (next === el) return state;
      if (!action.changes.properties || !('local_s' in action.changes.properties)) {
        next = moveWallOpeningAnchor(el, next, state.elements);
      }
      if (isHostedOpening(el) && isHostedOpening(next) && next.properties.host_id) {
        const host = state.elements.find((candidate) => candidate.id === next.properties.host_id && candidate.project_id === el.project_id && isOpeningHost(candidate));
        if (!host || !isOpeningHost(host)) return state;
        const relinked = next.properties.host_id !== el.properties.host_id;
        const patch = action.changes.properties;
        const explicitStart = patch && 'local_s' in patch && typeof patch.local_s === 'number' ? patch.local_s : undefined;
        const local_s = host.element_type === 'wall'
          ? (relinked ? explicitStart : next.properties.local_s) ?? wallOpeningLocalStart(next, host)
          : next.properties.local_s;
        next.properties = { ...next.properties, host_type: host.element_type, local_s };
      }
      const newStart = { x: next.x1, y: next.y1 };
      const newEnd = { x: next.x2, y: next.y2 };
      let nextElements = replaceInArray(state.elements, action.id, next);
      if (drawModeOf(el.element_type) === 'line' || drawModeOf(el.element_type) === 'point') {
        nextElements = propagateEndpointChange(nextElements, el, oldStart, oldEnd, newStart, newEnd);
      }
      return {
        ...state,
        elements: nextElements,
        dirty: true,
      };
    }
    case 'updateMany': {
      const ids = new Set(action.ids);
      const geometryKeys = ['x1', 'y1', 'x2', 'y2', 'length', 'rotation'] as const;
      const hasGeometryChange = geometryKeys.some((key) => action.changes[key] !== undefined);
      let changed = false;
      const elements = state.elements.map((el) => {
        if (!ids.has(el.id) || isElementLocked(el, state.layers)) return el;
        // Shared-endpoint propagation is ambiguous across a bulk edit, so it is
        // skipped here; geometry edits through updateMany affect each element
        // individually.
        if (hasGeometryChange && drawModeOf(el.element_type) === 'point') return el;
        changed = true;
        return moveWallOpeningAnchor(el, applyElementChanges(el, action.changes, state.elements), state.elements);
      });
      if (!changed) return state;
      return { ...state, elements, dirty: true };
    }
    case 'deleteSelection': {
      const removable = new Set(
        state.elements
          .filter((el) => state.selectedIds.includes(el.id) && !isElementLocked(el, state.layers))
          .map((el) => el.id),
      );
      if (removable.size === 0) return state;
      const remaining = state.elements.filter((el) => !removable.has(el.id)).map((el) => {
        if (!isHostedOpening(el) || !el.properties.host_id || !removable.has(el.properties.host_id)) return el;
        return { ...el, properties: { ...el.properties, host_id: null, host_type: null } } as ProjectElement;
      });
      return {
        ...state,
        elements: remaining,
        selectedIds: [],
        dirty: true,
      };
    }
    case 'applyDocument': {
      const layers = ensureLayers(action.designSettings?.layers, action.locale);
      const activeLayerStillExists = layers.some((layer) => layer.id === state.activeLayerId);
      return {
        ...state,
        elements: normalizeDocumentElements(action.elements),
        layers,
        activeLayerId: activeLayerStillExists ? state.activeLayerId : layers[0].id,
        selectedIds: [],
        annotationEditingId: null,
        annotationEditingNew: false,
        draft: null,
        edit: null,
        revision: action.revision,
        headRevision: action.headRevision,
        historyBusy: false,
        dirty: false,
      };
    }
    case 'markSaved':
      return {
        ...state,
        dirty: action.keepDirty ? state.dirty : false,
        revision: action.revision,
        headRevision: action.headRevision,
      };
    case 'setHistoryBusy':
      return { ...state, historyBusy: action.busy };
    case 'markClean':
      return { ...state, dirty: false };
    case 'setError':
      return { ...state, error: action.error };
    case 'clearError':
      return { ...state, error: '' };
    default:
      return state;
  }
}

const initialState: EditorState = {
  elements: [],
  tool: 'select',
  selectedIds: [],
  draft: null,
  edit: null,
  viewport: { zoom: 1, pan: { x: 0, y: 0 } },
  showGrid: false,
  snapEnabled: true,
  polarEnabled: true,
  cleanMode: false,
  activeSection: 'draw',
  discipline: 'unified',
  layers: ensureLayers(undefined),
  activeLayerId: ensureLayers(undefined)[0].id,
  activeLevelId: null,
  blocks: [],
  armedBlockId: null,
  dimKind: 'linear',
  annotationEditingId: null,
  annotationEditingNew: false,
  projectId: '',
  revision: 0,
  headRevision: 0,
  historyBusy: false,
  dirty: false,
  readOnly: false,
  error: '',
};

export function useEditorState(project: Project) {
  const { locale } = useLocale();
  const [state, dispatch] = useReducer(editorReducer, initialState, (init) =>
    editorReducer(init, { type: 'load', project, locale }),
  );

  const selectedElements = useMemo(
    () => state.elements.filter((el) => state.selectedIds.includes(el.id)),
    [state.elements, state.selectedIds],
  );

  const summary = useMemo(() => calculateSelectionSummary(selectedElements), [selectedElements]);

  const actions = useMemo(
    () => ({
      setTool: (tool: Tool) => dispatch({ type: 'setTool', tool }),
      setDiscipline: (discipline: DisciplineView) => dispatch({ type: 'setDiscipline', discipline }),
      setSection: (section: ActiveSection) => dispatch({ type: 'setSection', section }),
      setActiveLevel: (id: string | null) => dispatch({ type: 'setActiveLevel', id }),
      select: (id: string, add: boolean) => dispatch({ type: 'select', id, add }),
      selectMany: (ids: string[]) => dispatch({ type: 'selectMany', ids }),
      selectBox: (ids: string[]) => dispatch({ type: 'selectBox', ids }),
      clearSelection: () => dispatch({ type: 'clearSelection' }),
      toggleGrid: () => dispatch({ type: 'toggleGrid' }),
      toggleSnap: () => dispatch({ type: 'toggleSnap' }),
      togglePolar: () => dispatch({ type: 'togglePolar' }),
      toggleCleanMode: () => dispatch({ type: 'toggleCleanMode' }),
      setZoom: (zoom: number) => dispatch({ type: 'setZoom', zoom }),
      zoomIn: () => dispatch({ type: 'zoomIn' }),
      zoomOut: () => dispatch({ type: 'zoomOut' }),
      pan: (delta: Point) => dispatch({ type: 'pan', delta }),
      fit: () => dispatch({ type: 'fit' }),
      beginDraft: (point: Point, dimensionTarget?: ProjectElement) => dispatch({ type: 'beginDraft', point, dimensionTarget }),
      updateDraft: (point: Point, exact?: boolean) => dispatch({ type: 'updateDraft', point, exact }),
      extendDraft: () => dispatch({ type: 'extendDraft' }),
      commitDraft: (close?: boolean, annotationScale?: number) => dispatch({ type: 'commitDraft', close, annotationScale }),
      cancelDraft: () => dispatch({ type: 'cancelDraft' }),
      armEdit: (op: EditOp) => dispatch({ type: 'armEdit', op }),
      editCursor: (point: Point) => dispatch({ type: 'editCursor', point }),
      editPick: (point: Point, elementId?: string | null, exact?: boolean) =>
        dispatch({ type: 'editPick', point, elementId, exact }),
      editPickMany: (ids: string[]) => dispatch({ type: 'editPickMany', ids }),
      editDone: () => dispatch({ type: 'editDone' }),
      editValue: (text: string, unit: DisplayUnit) => dispatch({ type: 'editValue', text, unit }),
      cancelEdit: () => dispatch({ type: 'cancelEdit' }),
      replaceElement: (element: ProjectElement) => dispatch({ type: 'replaceElement', element }),
      updateElement: (id: string, changes: Partial<ProjectElement>) => dispatch({ type: 'updateElement', id, changes }),
      updateMany: (ids: string[], changes: Partial<ProjectElement>) => dispatch({ type: 'updateMany', ids, changes }),
      deleteSelection: () => dispatch({ type: 'deleteSelection' }),
      applyDocument: (elements: ProjectElement[], designSettings: Project['design_settings'], revision: number, headRevision: number) =>
        dispatch({ type: 'applyDocument', elements, designSettings, revision, headRevision, locale }),
      markSaved: (revision: number, headRevision: number, keepDirty = false) => dispatch({ type: 'markSaved', revision, headRevision, keepDirty }),
      setHistoryBusy: (busy: boolean) => dispatch({ type: 'setHistoryBusy', busy }),
      addLayer: () => dispatch({ type: 'addLayer', locale }),
      updateLayer: (id: string, changes: Partial<PlanLayer>) => dispatch({ type: 'updateLayer', id, changes }),
      removeLayer: (id: string) => dispatch({ type: 'removeLayer', id }),
      setActiveLayer: (id: string) => dispatch({ type: 'setActiveLayer', id }),
      assignSelectionToLayer: (id: string) => dispatch({ type: 'assignSelectionToLayer', id }),
      setBlocks: (blocks: BlockDefinition[]) => dispatch({ type: 'setBlocks', blocks }),
      armBlock: (blockId: string) => dispatch({ type: 'armBlock', blockId }),
      armDimension: (kind: DimKind) => dispatch({ type: 'armDimension', kind }),
      setAnnotationEditing: (id: string | null) => dispatch({ type: 'setAnnotationEditing', id }),
      cancelAnnotationEditing: () => dispatch({ type: 'cancelAnnotationEditing' }),
      explodeSelection: () => dispatch({ type: 'explodeSelection' }),
      markClean: () => dispatch({ type: 'markClean' }),
      setError: (error: string) => dispatch({ type: 'setError', error }),
      clearError: () => dispatch({ type: 'clearError' }),
      loadProject: (p: Project) => dispatch({ type: 'load', project: p, locale }),
    }),
    [locale],
  );

  return { state, actions, selectedElements, summary };
}
