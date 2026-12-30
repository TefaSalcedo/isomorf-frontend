import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { LocaleProvider } from '@/lib/i18n/locale-context';
import { createColumn, createDoor, createLine, createOpening, createWall, createWindow } from '@/lib/editor/elements';
import { applyGrip, gripsFor } from '@/lib/editor/edit-ops';
import { openingPlanPath } from '@/lib/editor/plan-geometry';
import type { ArcElement, CircleElement, PolylineElement, Project } from '@/types/project';
import { useEditorState } from './use-editor-state';

const project: Project = {
  id: 'project-1',
  public_id: 'P-TEST',
  name: 'Test project',
  description: '',
  design_settings: {},
  created_at: '',
  updated_at: '',
  elements: [],
};

function wrapper({ children }: { children: ReactNode }) {
  return <LocaleProvider>{children}</LocaleProvider>;
}

function renderEditor() {
  return renderHook(() => useEditorState(project), { wrapper });
}

describe('wall-hosted opening anchors', () => {
  it.each([
    ['door', createDoor, undefined],
    ['door', createDoor, 50],
    ['window', createWindow, null],
    ['window', createWindow, 50],
  ] as const)('keeps the %s Width field effective after a grip resize (%#)', (_type, create, explicitWidth) => {
    const wall = createWall('wall', project.id, { x: 0, y: 0 }, { x: 500, y: 0 });
    const opening = create('opening', project.id, { x: 20, y: 0 }, { x: 70, y: 0 });
    opening.properties = { ...opening.properties, host_id: wall.id, local_s: 200, width_bo: explicitWidth };
    const { result } = renderHook(() => useEditorState({ ...project, elements: [wall, opening] }), { wrapper });
    const grip = gripsFor(opening, wall).find(({ key }) => key === 'corner:2')!;
    act(() => result.current.actions.replaceElement(applyGrip(opening, grip, { x: grip.point.x + 30, y: grip.point.y }, wall)));
    const resized = result.current.state.elements[1];
    if (resized.element_type !== 'door' && resized.element_type !== 'window') throw new Error('Expected a door or window');
    expect(resized.properties.width).toBe(0.8);
    expect(resized.properties.width_bo).toBe(explicitWidth == null ? explicitWidth : 80);
    expect(openingPlanPath(resized, wall).map(({ x }) => x)).toEqual([200, 280, 280, 200]);

    act(() => result.current.actions.updateElement(opening.id, { properties: { width: 1.2 } }));
    const edited = result.current.state.elements[1];
    if (edited.element_type !== 'door' && edited.element_type !== 'window') throw new Error('Expected a door or window');
    expect(edited.properties.width_bo).toBe(explicitWidth == null ? explicitWidth : 120);
    expect(openingPlanPath(edited, wall).map(({ x }) => x)).toEqual([200, 320, 320, 200]);
  });

  it.each([[1000, 50, 450], [-1000, 50, 0], [1000, 600, 0]])('clamps a displacement of %s with width %s to %s', (dx, width, expected) => {
    const wall = createWall('wall', project.id, { x: 0, y: 0 }, { x: 500, y: 0 });
    const opening = createOpening('opening', project.id, { x: 100, y: 0 }, { x: 150, y: 30 });
    opening.properties = { ...opening.properties, width_bo: width, host_id: wall.id, local_s: 100 };
    const { result } = renderHook(() => useEditorState({ ...project, elements: [wall, opening] }), { wrapper });
    const { actions } = result.current;
    act(() => actions.updateElement(opening.id, { x1: 100 + dx, x2: 150 + dx }));
    const moved = result.current.state.elements[1];
    if (moved.element_type !== 'opening') throw new Error('Expected an opening');
    expect(moved.properties.local_s).toBe(expected);
    expect(openingPlanPath(moved, wall)).toHaveLength(4);
  });

  it.each([[250, 250], [175, 100]])('mirrors the visible cutout about x = %s', (axisX, expected) => {
    const wall = createWall('wall', project.id, { x: 0, y: 0 }, { x: 500, y: 0 });
    const opening = createOpening('opening', project.id, { x: 20, y: 0 }, { x: 70, y: 30 });
    opening.properties = { ...opening.properties, width_bo: 50, host_id: wall.id, local_s: 200 };
    const { result } = renderHook(() => useEditorState({ ...project, elements: [wall, opening] }), { wrapper });
    const { actions } = result.current;
    act(() => actions.select(opening.id, false));
    act(() => actions.armEdit('mirror'));
    act(() => actions.editPick({ x: axisX, y: 0 }, null, true));
    act(() => actions.editPick({ x: axisX, y: 40 }, null, true));
    const mirrored = result.current.state.elements[1];
    if (mirrored.element_type !== 'opening') throw new Error('Expected an opening');
    expect(mirrored.properties.local_s).toBe(expected);
    expect(openingPlanPath(mirrored, wall).map(({ x }) => x)).toEqual([expected, expected + 50, expected + 50, expected]);
  });

  it.each([[0, -20, 180, 70], [2, 20, 200, 70], [2, 0, 200, 50]])('resizes from corner %s without moving the opposite edge', (index, dx, start, width) => {
    const wall = createWall('wall', project.id, { x: 0, y: 0 }, { x: 500, y: 0 });
    const opening = createOpening('opening', project.id, { x: 20, y: 0 }, { x: 70, y: 30 });
    opening.properties = { ...opening.properties, width_bo: 50, host_id: wall.id, local_s: 200 };
    const { result } = renderHook(() => useEditorState({ ...project, elements: [wall, opening] }), { wrapper });
    const grip = gripsFor(opening, wall).find((candidate) => candidate.index === index)!;
    expect(grip.point.x).toBe(index === 0 ? 200 : 250);
    act(() => result.current.actions.replaceElement(applyGrip(opening, grip, { x: grip.point.x + dx, y: grip.point.y + 15 }, wall)));
    const resized = result.current.state.elements[1];
    if (resized.element_type !== 'opening') throw new Error('Expected an opening');
    expect(resized.properties).toMatchObject({ local_s: start, width_bo: width });
    expect(openingPlanPath(resized, wall).map(({ x }) => x)).toEqual([start, start + width, start + width, start]);
  });

  it.each(['grip', 'position', 'move'])('updates the saved wall cutout by the opening displacement (%s)', (method) => {
    const wall = createWall('wall', project.id, { x: 0, y: 0 }, { x: 500, y: 0 });
    const opening = createOpening('opening', project.id, { x: 100, y: 0 }, { x: 150, y: 30 });
    opening.properties = { ...opening.properties, width_bo: 50, host_id: wall.id, local_s: null };
    const { result } = renderHook(() => useEditorState({ ...project, elements: [wall, opening] }), { wrapper });
    const { actions } = result.current;
    act(() => actions.replaceElement({ ...wall, x1: 200, x2: 700 }));
    const anchored = result.current.state.elements[1];
    if (method === 'grip') {
      const grip = gripsFor(anchored).find((candidate) => candidate.kind === 'center')!;
      act(() => actions.replaceElement(applyGrip(anchored, grip, { x: grip.point.x + 40, y: grip.point.y + 15 })));
    } else if (method === 'position') {
      act(() => actions.updateElement(opening.id, { x1: 140, y1: 15, x2: 190, y2: 45 }));
    } else {
      act(() => actions.select(opening.id, false));
      act(() => actions.armEdit('move'));
      act(() => actions.editPick({ x: 0, y: 0 }, null, true));
      act(() => actions.editPick({ x: 40, y: 15 }, null, true));
    }
    const [movedWall, moved] = result.current.state.elements;
    if (movedWall.element_type !== 'wall' || moved.element_type !== 'opening') throw new Error('Expected a wall and opening');
    expect(result.current.state.dirty).toBe(true);
    expect(moved.properties.local_s).toBe(140);
    expect(openingPlanPath(moved, movedWall).map(({ x }) => x)).toEqual([340, 390, 390, 340]);
  });

  it.each(['link', 'load', 'history'])('anchors an opening before the host moves (%s)', (source) => {
    const wall = createWall('wall', project.id, { x: 0, y: 0 }, { x: 300, y: 0 });
    const opening = createOpening('opening', project.id, { x: 100, y: 0 }, { x: 150, y: 30 });
    opening.properties.width_bo = 50;
    const legacy = { ...opening, properties: { ...opening.properties, host_id: wall.id, local_s: null } };
    const { result } = renderHook(() => useEditorState({ ...project, elements: [wall, source === 'load' ? legacy : opening] }), { wrapper });
    const { actions } = result.current;
    if (source === 'link') {
      act(() => actions.updateElement(opening.id, { properties: { host_id: wall.id } }));
    } else if (source === 'history') {
      act(() => actions.applyDocument([wall, legacy], {}, 1, 1));
    }
    expect(result.current.state.elements[1].properties.local_s).toBe(100);
    act(() => actions.replaceElement({ ...wall, x1: 200, x2: 500 }));
    const [movedWall, anchored] = result.current.state.elements;
    if (movedWall.element_type !== 'wall' || anchored.element_type !== 'opening') throw new Error('Expected a wall and opening');
    expect(anchored.properties.local_s).toBe(100);
    expect(openingPlanPath(anchored, movedWall).map(({ x }) => x)).toEqual([300, 350, 350, 300]);
  });
});

describe('discipline views', () => {
  it('keeps compatible tools in the view and widens to Unified for a hidden tool', () => {
    const { result } = renderEditor();
    const { actions } = result.current;
    expect(result.current.state.discipline).toBe('unified');
    act(() => {
      actions.setDiscipline('architecture');
      actions.setTool('wall');
    });
    expect(result.current.state.discipline).toBe('architecture');
    act(() => actions.setTool('column'));
    expect(result.current.state.discipline).toBe('unified');
    act(() => {
      actions.setDiscipline('structure');
      actions.armDimension('linear');
    });
    expect(result.current.state.discipline).toBe('unified');
    expect(result.current.state.dirty).toBe(false);
    expect(result.current.state.elements).toEqual([]);
  });

  it('places drawing types on their default layer without moving existing elements', () => {
    const { result } = renderEditor();
    const { actions } = result.current;
    act(() => {
      actions.setDiscipline('structure');
      actions.setTool('column');
      actions.beginDraft({ x: 100, y: 100 });
      actions.commitDraft();
    });
    expect(result.current.state.elements[0].properties.layer_id).toBe('structure');
    expect(result.current.state.selectedIds).toHaveLength(1);
    act(() => actions.setDiscipline('architecture'));
    expect(result.current.state.selectedIds).toEqual([]);
    expect(result.current.state.elements[0].properties.layer_id).toBe('structure');
    act(() => {
      actions.addLayer();
      actions.setTool('column');
      actions.beginDraft({ x: 500, y: 500 });
      actions.commitDraft();
    });
    expect(result.current.state.elements[1].properties.layer_id).toBe(result.current.state.activeLayerId);
    expect(result.current.state.elements[1].properties.layer_id).not.toBe('structure');
  });

  it('does not snap to elements hidden by the current discipline', () => {
    const annotation = createLine('line', project.id, { x: 100, y: 100 }, { x: 300, y: 100 });
    const { result } = renderHook(() => useEditorState({ ...project, elements: [annotation] }), { wrapper });
    const { actions } = result.current;
    act(() => {
      actions.setDiscipline('structure');
      actions.setTool('wall');
      actions.beginDraft({ x: 102, y: 101 });
    });
    expect(result.current.state.draft?.start).toEqual({ x: 102, y: 101 });
    expect(result.current.state.draft?.snap).toBeNull();
  });

  it('places and edits a wall over a hidden column in Architecture', () => {
    const column = createColumn('column', project.id, { x: 100, y: 100 });
    const { result } = renderHook(() => useEditorState({ ...project, elements: [column] }), { wrapper });
    const { actions } = result.current;
    act(() => {
      actions.setDiscipline('architecture');
      actions.setTool('wall');
      actions.beginDraft({ x: 100, y: 100 });
      actions.updateDraft({ x: 300, y: 100 }, true);
      actions.commitDraft();
    });
    expect(result.current.state.elements).toHaveLength(2);
    const wall = result.current.state.elements[1];
    expect(wall).toMatchObject({ element_type: 'wall', x1: 100, y1: 100 });
    act(() => actions.updateElement(wall.id, { x2: 400 }));
    expect(result.current.state.elements[1].x2).toBe(400);
  });

  it('still rejects a wall through a visible column in Unified', () => {
    const column = createColumn('column', project.id, { x: 100, y: 100 });
    const { result } = renderHook(() => useEditorState({ ...project, elements: [column] }), { wrapper });
    const { actions } = result.current;
    act(() => {
      actions.setTool('wall');
      actions.beginDraft({ x: 0, y: 100 });
      actions.updateDraft({ x: 300, y: 100 }, true);
      actions.commitDraft();
    });
    expect(result.current.state.elements.map((element) => element.id)).toEqual([column.id]);
    expect(result.current.state.draft).toBeNull();
  });
});

describe('CAD draft flows', () => {
  it('builds a polyline from repeated clicks and finishes on commit', () => {
    const { result } = renderEditor();
    act(() => result.current.actions.setTool('polyline'));
    act(() => result.current.actions.beginDraft({ x: 0, y: 0 }));
    act(() => result.current.actions.updateDraft({ x: 600, y: 0 }));
    act(() => result.current.actions.extendDraft());
    act(() => result.current.actions.updateDraft({ x: 600, y: 400 }));
    act(() => result.current.actions.extendDraft());
    act(() => result.current.actions.updateDraft({ x: 0, y: 400 }));
    act(() => result.current.actions.commitDraft());

    const el = result.current.state.elements[0] as PolylineElement;
    expect(el.element_type).toBe('polyline');
    expect(el.properties.points).toHaveLength(3);
    expect(el.properties.points[2]).toEqual({ x: 600, y: 400 });
    expect(result.current.state.tool).toBe('select');
  });

  it('closes a polyline when commitDraft(true) is used', () => {
    const { result } = renderEditor();
    act(() => result.current.actions.setTool('polyline'));
    act(() => result.current.actions.beginDraft({ x: 0, y: 0 }));
    act(() => result.current.actions.updateDraft({ x: 600, y: 0 }));
    act(() => result.current.actions.extendDraft());
    act(() => result.current.actions.updateDraft({ x: 0, y: 400 }));
    act(() => result.current.actions.commitDraft(true));

    const el = result.current.state.elements[0] as PolylineElement;
    expect(el.properties.closed).toBe(true);
    // Closing repeats the first vertex at the tail.
    expect(el.properties.points[el.properties.points.length - 1]).toEqual({ x: 0, y: 0 });
  });

  it('builds a three-point arc through begin → extend → commit', () => {
    const { result } = renderEditor();
    act(() => result.current.actions.setTool('arc'));
    act(() => result.current.actions.beginDraft({ x: 100, y: 0 }));
    act(() => result.current.actions.updateDraft({ x: 70.71, y: 70.71 }));
    act(() => result.current.actions.extendDraft());
    act(() => result.current.actions.updateDraft({ x: 0, y: 100 }));
    act(() => result.current.actions.commitDraft());

    const el = result.current.state.elements[0] as ArcElement;
    expect(el.element_type).toBe('arc');
    expect(el.properties.cx).toBeCloseTo(0, 0);
    expect(el.properties.cy).toBeCloseTo(0, 0);
    expect(el.properties.radius).toBeCloseTo(100, 0);
  });

  it('creates a circle from center + radius drag', () => {
    const { result } = renderEditor();
    act(() => result.current.actions.setTool('circle'));
    act(() => result.current.actions.beginDraft({ x: 300, y: 300 }));
    act(() => result.current.actions.updateDraft({ x: 450, y: 300 }));
    act(() => result.current.actions.commitDraft());

    const el = result.current.state.elements[0] as CircleElement;
    expect(el.element_type).toBe('circle');
    expect(el.properties.radius).toBeCloseTo(150);
    expect(el.x1).toBe(300);
    expect(el.x2).toBeCloseTo(450);
  });

  it('exact updates bypass snapping for typed coordinates', () => {
    const { result } = renderEditor();
    // Seed a wall whose endpoint would normally capture a nearby cursor.
    act(() => result.current.actions.setTool('line'));
    act(() => result.current.actions.beginDraft({ x: 0, y: 0 }));
    act(() => result.current.actions.updateDraft({ x: 400, y: 0 }, true));
    act(() => result.current.actions.commitDraft());

    act(() => result.current.actions.setTool('line'));
    act(() => result.current.actions.beginDraft({ x: 0, y: 500 }));
    // A raw cursor at (397, 2) snaps to the wall end (400, 0) — explicit
    // anchors outrank the closer "nearest" edge projection…
    act(() => result.current.actions.updateDraft({ x: 397, y: 2 }));
    expect(result.current.state.draft?.end).toEqual({ x: 400, y: 0 });
    expect(result.current.state.draft?.snap?.target.type).toBe('end');
    // …but the same point typed as coordinates stays exact.
    act(() => result.current.actions.updateDraft({ x: 397, y: 2 }, true));
    expect(result.current.state.draft?.end).toEqual({ x: 397, y: 2 });
    expect(result.current.state.draft?.snap).toBeNull();
  });
});
