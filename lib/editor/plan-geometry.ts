import type { GridSystem, Point2D, PolygonProperties, ProjectElement, SlabElement, SplineProperties, WallElement } from '@/types/project';
import { add, distance, pointsEqual, projectPointOnSegment, rectCorners, rotate, sub, type Point } from './geometry';

const radians = Math.PI / 180;

export function isStoryId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && Array.from(value).length <= 64;
}

export function closePath(points: Point2D[]): Point2D[] {
  return points.length > 1 && !pointsEqual(points[0], points[points.length - 1]) ? [...points, points[0]] : points;
}

export function discretizeSpline(properties: SplineProperties): Point2D[] {
  const points = properties.control_points ?? [];
  if (points.length < 2) return points;
  const last = points.length - 1;
  const bezier = !properties.curve_type || properties.curve_type === 'bezier';
  const degree = bezier ? last : Math.min(last, Math.max(1, properties.degree ?? 3));
  const supplied = properties.knots;
  const knots = supplied?.length === points.length + degree + 1
    && supplied.every((knot, i) => Number.isFinite(knot) && (!i || knot >= supplied[i - 1]))
    && supplied[degree] < supplied[last + 1]
    ? supplied
    : Array.from({ length: points.length + degree + 1 }, (_, i) => Math.max(0, Math.min(last - degree + 1, i - degree)));
  const weights = properties.curve_type === 'nurbs' ? properties.weights : null;
  const resolution = Math.max(8, Math.min(512, Math.ceil(180 / (properties.discretization?.max_angle_deg ?? 5))));
  const result = Array.from({ length: resolution + 1 }, (_, step) => {
    const fraction = step / resolution;
    const t = bezier ? fraction : knots[degree] + fraction * (knots[last + 1] - knots[degree]);
    let span = degree;
    while (span < last && t >= knots[span + 1]) span += 1;
    const work = Array.from({ length: degree + 1 }, (_, j) => {
      const i = bezier ? j : span - degree + j;
      const w = weights?.[i] ?? 1;
      return { x: points[i].x * w, y: points[i].y * w, w };
    });
    for (let r = 1; r <= degree; r += 1) {
      for (let j = degree; j >= r; j -= 1) {
        const i = span - degree + j;
        const denominator = knots[i + degree + 1 - r] - knots[i];
        const a = bezier ? t : denominator === 0 ? 0 : (t - knots[i]) / denominator;
        const left = work[j - 1];
        const right = work[j];
        work[j] = {
          x: (1 - a) * left.x + a * right.x,
          y: (1 - a) * left.y + a * right.y,
          w: (1 - a) * left.w + a * right.w,
        };
      }
    }
    const p = work[degree];
    return { x: p.x / p.w, y: p.y / p.w };
  });
  return properties.closed ? closePath(result) : result;
}

export function polygonPaths(properties: PolygonProperties): Point2D[][] {
  return [properties.outer_ring ?? [], ...(properties.inner_rings ?? [])].map(closePath);
}

export function polylinePath(points: Point2D[], closed: boolean): Point2D[] {
  const vertices = closed ? closePath(points) : points;
  return vertices.flatMap((start, i) => {
    const end = vertices[i + 1];
    const bulge = start.bulge;
    if (!end || !bulge || pointsEqual(start, end)) return [start];
    const sweep = 4 * Math.atan(bulge);
    const offset = (1 - bulge ** 2) / (4 * bulge);
    const center = { x: (start.x + end.x) / 2 - (end.y - start.y) * offset, y: (start.y + end.y) / 2 + (end.x - start.x) * offset };
    const angle = Math.atan2(start.y - center.y, start.x - center.x);
    const radius = distance(start, center);
    const count = Math.ceil(Math.abs(sweep) / (5 * radians));
    return Array.from({ length: count }, (_, j) => {
      if (!j) return start;
      const a = angle + sweep * j / count;
      return { x: center.x + radius * Math.cos(a), y: center.y + radius * Math.sin(a) };
    });
  });
}

export function chainControls(element: ProjectElement): Point2D[] {
  if (element.element_type === 'polyline') return element.properties.points ?? [];
  if (element.element_type === 'spline') return element.properties.control_points ?? [];
  if (element.element_type === 'polygon') return element.properties.outer_ring ?? [];
  return [];
}

export function chainPaths(element: ProjectElement): Point2D[][] {
  if (element.element_type === 'polyline') return [polylinePath(chainControls(element), Boolean(element.properties.closed))];
  if (element.element_type === 'spline') return [discretizeSpline(element.properties)];
  if (element.element_type === 'polygon') return polygonPaths(element.properties);
  return [];
}

export function chainGeometry(points: Point2D[], paths: Point2D[][] = [points]) {
  const first = points[0] ?? { x: 0, y: 0 };
  const last = points[points.length - 1] ?? first;
  return { x1: first.x, y1: first.y, x2: last.x, y2: last.y, length: Math.max(1, paths.reduce((sum, path) =>
    path.reduce((length, p, i) => i ? length + distance(path[i - 1], p) : length, sum), 0)), rotation: 0 };
}

export function gridAxisPaths(grid: GridSystem, extent: number) {
  const rotation = grid.system_type === 'orthogonal' ? 0 : grid.rotation_deg * radians;
  const world = (x: number, y: number): Point => ({
    x: grid.origin_x + x * Math.cos(rotation) - y * Math.sin(rotation),
    y: grid.origin_y + x * Math.sin(rotation) + y * Math.cos(rotation),
  });
  if (grid.system_type === 'radial') {
    return [
      ...grid.axes_u.map((axis) => {
        const angle = axis.coordinate * radians;
        return { axis, points: [world(0, 0), world(extent * Math.cos(angle), extent * Math.sin(angle))] };
      }),
      ...grid.axes_v.filter((axis) => axis.coordinate > 0).map((axis) => ({
        axis,
        points: Array.from({ length: 73 }, (_, i) => world(axis.coordinate * Math.cos(i * Math.PI / 36), axis.coordinate * Math.sin(i * Math.PI / 36))),
      })),
    ];
  }
  return [
    ...grid.axes_u.map((axis) => ({ axis, points: [world(axis.coordinate, -extent), world(axis.coordinate, extent)] })),
    ...grid.axes_v.map((axis) => ({ axis, points: [world(-extent, axis.coordinate), world(extent, axis.coordinate)] })),
  ];
}

export function isHostedOpening(element: ProjectElement) {
  return element.element_type === 'opening' || element.element_type === 'door' || element.element_type === 'window';
}

export function isOpeningHost(element: ProjectElement) {
  return element.element_type === 'wall' || element.element_type === 'slab';
}

export type HostedOpening = Extract<ProjectElement, { element_type: 'opening' | 'door' | 'window' }>;
export type OpeningHost = WallElement | SlabElement;

export function wallHostFor(element: ProjectElement, elements: ProjectElement[]): WallElement | undefined {
  if (!isHostedOpening(element) || !element.properties.host_id) return undefined;
  return elements.find((host): host is WallElement => host.element_type === 'wall'
    && host.id === element.properties.host_id && host.project_id === element.project_id);
}

export function clampWallOpeningStart(start: number, wallLength: number, openingWidth: number): number {
  return Math.min(Math.max(0, wallLength - openingWidth), Math.max(0, start));
}

export function wallThicknessMeters(wall: WallElement): number {
  const { thickness_tw, thickness } = wall.properties;
  return thickness_tw != null ? thickness_tw / 1000 : thickness ?? 0.15;
}

export function boundsOf(points: Point[]) {
  return points.reduce((bounds, point) => ({
    minX: Math.min(bounds.minX, point.x), minY: Math.min(bounds.minY, point.y),
    maxX: Math.max(bounds.maxX, point.x), maxY: Math.max(bounds.maxY, point.y),
  }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });
}

export function openingDimensions(opening: HostedOpening, host?: OpeningHost) {
  const props = opening.properties;
  const drawn = distance({ x: opening.x1, y: opening.y1 }, { x: opening.x2, y: opening.y2 });
  const width = props.width_bo ?? ('width' in props && props.width ? props.width * 100 : drawn || 100);
  const height = props.height_ho ?? (host?.element_type === 'slab' ? Math.abs(opening.y2 - opening.y1) || width
    : 'height' in props && props.height ? props.height * 100 : 210);
  const sill = props.sill_z ?? ('sill_height' in props && props.sill_height ? props.sill_height * 100 : 0);
  return { width, height, sill };
}

export function wallOpeningLocalStart(opening: HostedOpening, host: WallElement): number {
  const a = { x: host.x1, y: host.y1 };
  const b = { x: host.x2, y: host.y2 };
  const projected = projectPointOnSegment({ x: (opening.x1 + opening.x2) / 2, y: (opening.y1 + opening.y2) / 2 }, a, b).point;
  return Math.max(0, distance(a, projected) - openingDimensions(opening, host).width / 2);
}

export function wallOpeningProfile(opening: HostedOpening, host: WallElement): Point[] {
  const { width, height, sill } = openingDimensions(opening, host);
  const s = opening.properties.local_s ?? wallOpeningLocalStart(opening, host);
  const w = Math.hypot(host.x2 - host.x1, host.y2 - host.y1);
  const h = (host.properties.height_hw ?? host.properties.height ?? 2.5) * 100;
  if (opening.properties.shape === 'polygon' && (opening.properties.polygon?.outer_ring?.length ?? 0) >= 3) {
    const ring = opening.properties.polygon!.outer_ring!;
    const bounds = boundsOf(ring);
    return clipPolygon(ring.map((p) => ({ x: s + p.x - bounds.minX, y: sill + bounds.maxY - p.y })), { minX: 0, minY: 0, maxX: w, maxY: h });
  }
  const profile = opening.properties.shape === 'circle'
    ? ellipsePath(s + width / 2, sill + height / 2, width / 2, height / 2)
    : [{ x: s, y: sill }, { x: s + width, y: sill }, { x: s + width, y: sill + height }, { x: s, y: sill + height }];
  return clipPolygon(profile, { minX: 0, minY: 0, maxX: w, maxY: h });
}

function ellipsePath(x: number, y: number, rx: number, ry: number): Point[] {
  return Array.from({ length: 48 }, (_, i) => {
    const angle = i * Math.PI / 24;
    return { x: x + rx * Math.cos(angle), y: y + ry * Math.sin(angle) };
  });
}

export function openingPlanPath(opening: HostedOpening, host?: OpeningHost): Point[] {
  if (host?.element_type === 'wall') {
    const cut = wallOpeningProfile(opening, host);
    if (cut.length < 3) return [];
    const { minX, maxX } = boundsOf(cut);
    const length = Math.hypot(host.x2 - host.x1, host.y2 - host.y1);
    const dx = (host.x2 - host.x1) / length;
    const dy = (host.y2 - host.y1) / length;
    const t = wallThicknessMeters(host) * 50 + 1;
    return [[minX, -t], [maxX, -t], [maxX, t], [minX, t]].map(([s, n]) => ({ x: host.x1 + s * dx - n * dy, y: host.y1 + s * dy + n * dx }));
  }
  const ring = opening.properties.shape === 'polygon' ? opening.properties.polygon?.outer_ring : undefined;
  if (ring && ring.length >= 3) return ring;
  if (!host && !opening.properties.shape) return rectCorners(opening);
  const { width, height } = openingDimensions(opening, host);
  const x = (opening.x1 + opening.x2) / 2;
  const y = (opening.y1 + opening.y2) / 2;
  return opening.properties.shape === 'circle' ? ellipsePath(x, y, width / 2, height / 2)
    : [{ x: x - width / 2, y: y - height / 2 }, { x: x + width / 2, y: y - height / 2 },
      { x: x + width / 2, y: y + height / 2 }, { x: x - width / 2, y: y + height / 2 }];
}

function clipPolygon(points: Point[], bounds: ReturnType<typeof boundsOf>): Point[] {
  const edges = [['x', bounds.minX, 1], ['x', bounds.maxX, -1], ['y', bounds.minY, 1], ['y', bounds.maxY, -1]] as const;
  const clipped = edges.reduce((ring, [axis, boundary, side]) => ring.flatMap((end, i) => {
    const start = ring[(i + ring.length - 1) % ring.length];
    const from = (start[axis] - boundary) * side >= 0;
    const to = (end[axis] - boundary) * side >= 0;
    if (from === to) return to ? [end] : [];
    const t = (boundary - start[axis]) / (end[axis] - start[axis]);
    const at = { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t };
    return to ? [at, end] : [at];
  }), points);
  const { minX, minY, maxX, maxY } = boundsOf(clipped);
  return maxX > minX && maxY > minY ? clipped : [];
}

export function slabOpeningProfile(opening: HostedOpening, host: SlabElement): Point[] {
  const center = { x: (host.x1 + host.x2) / 2, y: (host.y1 + host.y2) / 2 };
  const path = openingPlanPath(opening, host);
  const local = path.map((point) => add(center, rotate(sub(point, center), -host.rotation)));
  const bounds = boundsOf(rectCorners({ ...host, rotation: 0 }));
  return clipPolygon(local, bounds).map((point) => add(center, rotate(sub(point, center), host.rotation)));
}
