import type { ElementType, ProjectElement } from '@/types/project';

export const DISCIPLINE_VIEWS = ['architecture', 'structure', 'unified'] as const;
export type DisciplineView = (typeof DISCIPLINE_VIEWS)[number];
export type ElementDiscipline = 'architecture' | 'structure' | 'shared';

const STRUCTURAL_TYPES = new Set<ElementType>(['column', 'beam', 'joist', 'grade_beam', 'brace', 'footing', 'pile', 'mat_foundation']);
const SHARED_TYPES = new Set<ElementType>(['slab', 'stair', 'opening', 'wall']);

export function disciplineForType(type: ElementType): ElementDiscipline {
  if (STRUCTURAL_TYPES.has(type)) return 'structure';
  if (SHARED_TYPES.has(type)) return 'shared';
  return 'architecture';
}

export function elementDiscipline(element: ProjectElement): ElementDiscipline {
  if (element.element_type === 'wall' && element.properties.wall_type === 'partition') return 'architecture';
  return disciplineForType(element.element_type);
}

export function disciplineIncludes(view: DisciplineView, discipline: ElementDiscipline): boolean {
  return view === 'unified' || discipline === 'shared' || discipline === view;
}
