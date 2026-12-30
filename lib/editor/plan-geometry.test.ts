import { describe, expect, it } from 'vitest';
import type { GridSystem } from '@/types/project';
import { createOpening, createPolygon, createSlab, createSpline, createWall, drawModeOf } from './elements';
import { applyGrip, definingPoints, gripsFor, mirrorElement, translateElement } from './edit-ops';
import { add, rotate, sub, type Point } from './geometry';
import { defaultLayerFor } from './layers';
import { disciplineForType } from './discipline';
import { chainPaths, discretizeSpline, gridAxisPaths, isStoryId, openingPlanPath, polylinePath, slabOpeningProfile, wallOpeningProfile, wallThicknessMeters } from './plan-geometry';

const points = [{ x: 0, y: 0 }, { x: 50, y: 100 }, { x: 100, y: 0 }];

describe('plan geometry', () => {
  it('accepts non-UUID story references of one to 64 Unicode characters', () => {
    expect(isStoryId('planta-baja')).toBe(true);
    expect(isStoryId('界'.repeat(64))).toBe(true);
    expect(isStoryId('')).toBe(false);
    expect(isStoryId('x'.repeat(65))).toBe(false);
  });

  it('samples Bézier, clamped B-spline and weighted NURBS profiles', () => {
    const midpoint = (path: typeof points) => path[(path.length - 1) / 2];
    const bezier = discretizeSpline({ curve_type: 'bezier', control_points: points });
    const bspline = discretizeSpline({ curve_type: 'bspline', control_points: points, degree: 2 });
    const nurbs = discretizeSpline({ curve_type: 'nurbs', control_points: points, degree: 2, weights: [1, 2, 1], knots: [0, 0, 0, 1, 1, 1] });
    expect(bezier[0]).toEqual(points[0]);
    expect(bezier.at(-1)).toEqual(points[2]);
    expect(midpoint(bezier)).toEqual({ x: 50, y: 50 });
    expect(midpoint(bspline)).toEqual(midpoint(bezier));
    expect(midpoint(nurbs).y).toBeCloseTo(200 / 3);
    expect(discretizeSpline({ curve_type: 'bspline', control_points: points, knots: [0, 0] })).toEqual(bspline);
    expect(discretizeSpline({})).toEqual([]);
  });

  it('renders bulged segments and keeps vertices editable on polygons and splines', () => {
    const curved = polylinePath([{ ...points[0], bulge: 1 }, points[2]], false);
    expect(curved[(curved.length - 1) / 2].y).toBeCloseTo(-50);
    const polygon = createPolygon('polygon', 'project', points);
    polygon.properties.inner_rings = [[{ x: 41, y: 10 }, { x: 49, y: 20 }, { x: 59, y: 10 }]];
    const spline = createSpline('spline', 'project', points);
    for (const element of [polygon, spline]) {
      expect(drawModeOf(element.element_type)).toBe('poly');
      expect(disciplineForType(element.element_type)).toBe('architecture');
      expect(defaultLayerFor(element.element_type)).toBe('architecture');
      expect(definingPoints(element).length).toBeGreaterThanOrEqual(4);
      const grip = gripsFor(element).find((item) => item.index === 1);
      if (!grip) throw new Error('Vertex grip not found');
      const changed = applyGrip(element, grip, { x: 60, y: 100 });
      expect(gripsFor(changed).find((item) => item.index === 1)?.point).toEqual({ x: 60, y: 100 });
      const translated = translateElement(element, 5, 10);
      expect(chainPaths(translated)[0][0]).toEqual({ x: 5, y: 10 });
    }
    const mirrored = mirrorElement(polygon, { x: 0, y: 0 }, { x: 0, y: 1 });
    expect(chainPaths(mirrored)[1][0]).toEqual({ x: -41, y: 10 });
    expect(chainPaths(polygon)[0].at(-1)).toEqual(points[0]);
  });

  it('places rotated axes and radial rings, skipping non-positive radii', () => {
    const axis = { id: 'axis', label: 'A', coordinate: 300, locked: false, bubble_jog: true };
    const grid: GridSystem = { id: 'grid', name: 'Grid', system_type: 'rotated', origin_x: 10, origin_y: 20, rotation_deg: 90, axes_u: [axis], axes_v: [], locked: false };
    const path = gridAxisPaths(grid, 500)[0].points;
    expect(path[0].x).toBeCloseTo(510);
    expect(path[0].y).toBeCloseTo(320);
    const radial = gridAxisPaths({ ...grid, system_type: 'radial', axes_u: [], axes_v: [axis, { ...axis, coordinate: 0 }] }, 500);
    expect(radial).toHaveLength(1);
    expect(radial[0].points[0].x).toBeCloseTo(10);
    expect(radial[0].points[0].y).toBeCloseTo(320);
  });

  it('projects a hosted opening into the wall and clips it to the host', () => {
    const host = createWall('wall', 'project', { x: 0, y: 0 }, { x: 300, y: 0 });
    const opening = createOpening('opening', 'project', { x: 240, y: -10 }, { x: 280, y: 10 });
    opening.properties = { local_s: 260, width_bo: 100, height_ho: 110, sill_z: 90 };
    const profile = wallOpeningProfile(opening, host);
    expect(Math.max(...profile.map((p) => p.x))).toBe(300);
    expect(Math.min(...profile.map((p) => p.y))).toBe(90);
    expect(wallOpeningProfile({ ...opening, properties: { ...opening.properties, local_s: 400 } }, host)).toEqual([]);
  });

  it('converts structural wall thickness from millimeters for the mesh and plan cutout', () => {
    const wall = createWall('wall', 'project', { x: 0, y: 0 }, { x: 300, y: 0 }, { thickness: 0.15 });
    const opening = createOpening('opening', 'project', { x: 100, y: -10 }, { x: 150, y: 10 });
    expect(wallThicknessMeters(wall)).toBe(0.15);
    wall.properties.thickness_tw = 200;
    expect(wallThicknessMeters(wall)).toBe(0.2);
    expect(openingPlanPath(opening, wall).map((point) => point.y)).toEqual([-11, -11, 11, 11]);
  });

  it('clips slab openings against the rotated slab edges instead of its bounding box', () => {
    const slab = { ...createSlab('slab', 'project', { x: 0, y: 0 }, { x: 200, y: 100 }), rotation: Math.PI / 4 };
    const center = { x: 100, y: 50 };
    const turn = (p: Point, angle: number) => add(center, rotate(sub(p, center), angle));
    const opening = createOpening('opening', 'project', { x: 80, y: -20 }, { x: 120, y: 20 });
    const profile = (top: number, bottom: number) => slabOpeningProfile({
      ...opening,
      properties: { ...opening.properties, shape: 'polygon', polygon: {
        outer_ring: [{ x: 80, y: top }, { x: 120, y: top }, { x: 120, y: bottom }, { x: 80, y: bottom }]
          .map((p) => turn(p, slab.rotation)),
      } },
    }, slab).map((p) => turn(p, -slab.rotation));
    expect(profile(-20, 20)).toHaveLength(4);
    expect(Math.min(...profile(-20, 20).map((p) => p.y))).toBeCloseTo(0);
    expect(Math.min(...profile(10, 20).map((p) => p.y))).toBeCloseTo(10);
    expect(profile(-20, -10)).toEqual([]);
  });
});
