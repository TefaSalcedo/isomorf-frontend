import { describe, expect, it } from 'vitest';
import { applyGrip } from '@/lib/editor/edit-ops';
import { createArc, createColumn, createJoist, createMatFoundation, createSlab, createStair, createWall } from '@/lib/editor/elements';
import type { ProjectElement } from '@/types/project';
import { applyElementChanges, propagateEndpointChange } from './use-editor-state';

describe('propagateEndpointChange', () => {
  it.each(['ground', null])('only propagates to shared endpoints on story %s', (level_id) => {
    const start = { x: 0, y: 0 };
    const end = { x: 100, y: 0 };
    const moved = { x: 150, y: 0 };
    const source = createWall('source', 'project', start, end, { level_id });
    const adjacent = createWall('adjacent', 'project', end, { x: 200, y: 0 }, { level_id });
    const upstairs = { ...adjacent, id: 'upstairs', properties: { ...adjacent.properties, level_id: 'upper' } };
    const result = propagateEndpointChange([source, adjacent, upstairs], source, start, end, start, moved);
    expect(result[1]).toMatchObject({ x1: 150, length: 50 });
    expect(result[2]).toBe(upstairs);
    expect(propagateEndpointChange([], source, start, end, start, moved)).toEqual([]);
  });
});

describe('applyElementChanges', () => {
  it.each([
    { sweep_angle_rad: Math.PI / 6 },
    { end_angle: Math.PI / 6 },
  ])('keeps a shortened arc short when its endpoint is dragged (%j)', (properties) => {
    const at = (angle: number) => ({ x: 100 * Math.cos(angle), y: 100 * Math.sin(angle) });
    const arc = createArc('arc', 'project', at(0), at(Math.PI / 2), at(Math.PI))!;
    const shortened = applyElementChanges(arc, { properties } as Partial<ProjectElement>, [arc]);
    if (shortened.element_type !== 'arc') throw new Error('Expected an arc');
    expect(shortened.properties.mid.x).toBeCloseTo(at(Math.PI / 12).x);
    expect(shortened.properties.mid.y).toBeCloseTo(at(Math.PI / 12).y);
    expect(shortened.properties.through_point).toEqual(shortened.properties.mid);
    const dragged = applyGrip(shortened, { kind: 'end', key: 'end', point: at(Math.PI / 6) }, at(Math.PI / 4));
    expect(dragged.properties).toMatchObject({ sweep_angle_rad: expect.closeTo(Math.PI / 4) });
  });
  const start = { x: 0, y: 0 };
  const end = { x: 400, y: 200 };
  it.each([
    [createStair, 'num_steps', 'step_count', 16, 16, 18, 18],
    [createStair, 'riser_c', 'riser', 180, 0.18, 0.2, 200],
    [createStair, 'tread_h', 'tread', 250, 0.25, 0.3, 300],
    [createWall, 'thickness_tw', 'thickness', 200, 0.2, 0.3, 300],
    [createJoist, 'width_bw', 'width', 200, 0.2, 0.3, 300],
    [createSlab, 'thickness_h', 'thickness', 200, 0.2, 0.3, 300],
  ] as const)('synchronizes %s dimensions (%s ↔ %s)', (create, contract, geometry, value, converted, geometryEdit, contractEdit) => {
    const el = create('element', 'project', start, end);
    const patch = (element: ProjectElement, properties: Record<string, unknown>) =>
      applyElementChanges(element, { properties } as Partial<ProjectElement>, [element]);
    expect(patch(el, { [geometry]: geometryEdit }).properties).not.toHaveProperty(contract);
    const updated = patch(el, { [contract]: value });
    expect(updated.properties).toMatchObject({ [contract]: value, [geometry]: converted });
    expect(patch(updated, { [geometry]: geometryEdit }).properties)
      .toMatchObject({ [contract]: contractEdit, [geometry]: geometryEdit });
    expect(patch(updated, { [contract]: undefined }).properties)
      .toMatchObject({ [contract]: undefined, [geometry]: converted });
    expect(patch(updated, { [geometry]: 0 }).properties).toMatchObject({ [contract]: undefined });
  });

  it('does not resize the drawn footprint when editing mat thickness or structural stair width', () => {
    const start = { x: 0, y: 0 };
    const end = { x: 400, y: 200 };
    const mat = createMatFoundation('mat', 'project-1', start, end);
    const stair = createStair('stair', 'project-1', start, end);
    expect(applyElementChanges(mat, { properties: { ...mat.properties, depth: 0.7 } }, [mat]))
      .toMatchObject({ x2: 400, y2: 200, properties: { depth: 0.7 } });
    expect(applyElementChanges(stair, { properties: { ...stair.properties, width: 2000 } }, [stair]))
      .toMatchObject({ x2: 400, y2: 200, properties: { width: 2000 } });
  });

  it('preserves text rotation when its position changes and retains column behavior', () => {
    const text = {
      id: 'text-1',
      project_id: 'project-1',
      element_type: 'text',
      x1: 300,
      y1: 0,
      x2: 301,
      y2: 0,
      length: 1,
      rotation: Math.PI / 6,
      material_id: null,
      section_id: null,
      created_at: '',
      updated_at: '',
      properties: { text: 'Label', height: 2.5 },
    } as unknown as ProjectElement;

    const movedX = applyElementChanges(text, { x1: 400, x2: 401 }, [text]);
    const movedY = applyElementChanges(text, { y1: 100 }, [text]);
    expect(movedX.rotation).toBeCloseTo(Math.PI / 6);
    expect(movedY.rotation).toBeCloseTo(Math.PI / 6);

    const column = createColumn('column-1', 'project-1', { x: 0, y: 0 });
    const rotatedColumn = applyElementChanges(
      column,
      { x1: 0, y1: 0, x2: 100, y2: 200 },
      [column],
    );
    expect(rotatedColumn.rotation).toBeCloseTo(Math.atan2(200, 100));
  });
});
