'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { Euler, Path, Shape } from 'three';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type {
  BlockDefinition,
  BlockRefElement,
  BraceElement,
  ColumnElement,
  FootingElement,
  MatFoundationElement,
  JoistElement,
  GradeBeamElement,
  OpeningElement,
  PileElement,
  PlanLayer,
  ProjectElement,
  RampElement,
  SlabElement,
  StairElement,
  StoryLevel,
  WallElement,
  BeamElement,
} from '@/types/project';
import { ANNOTATION_TYPES } from '@/lib/editor/elements';
import { blockById, instantiateBlock } from '@/lib/editor/blocks';
import type { DisciplineView } from '@/lib/editor/discipline';
import { isElementVisibleInDiscipline } from '@/lib/editor/layers';
import { chainPaths, isHostedOpening, slabOpeningProfile, wallOpeningProfile, type HostedOpening } from '@/lib/editor/plan-geometry';
import { rectCorners, sampleArcPoints, type Point } from '@/lib/editor/geometry';

function cmToMeters(value: number): number {
  return value / 100;
}

const SELECT_COLOR = '#22d3ee';
const NO_LAYERS: PlanLayer[] = [];

function planCenter(el: ProjectElement): { x: number; z: number } {
  return { x: cmToMeters((el.x1 + el.x2) / 2), z: -cmToMeters((el.y1 + el.y2) / 2) };
}

function planSize(el: ProjectElement): { w: number; d: number } {
  return { w: cmToMeters(Math.abs(el.x2 - el.x1)), d: cmToMeters(Math.abs(el.y2 - el.y1)) };
}

type Selectable = { selected: boolean; onSelect: () => void };

function Mesh({ children, selected, onSelect, ...props }: Selectable & { children: React.ReactNode } & Record<string, unknown>) {
  return (
    <mesh
      castShadow
      receiveShadow
      onPointerDown={(event) => {
        event.stopPropagation();
        onSelect();
      }}
      {...props}
    >
      {children}
    </mesh>
  );
}

function shapeOf(outer: Point[], holes: Point[][] = []): Shape {
  const addPath = (path: Path, points: Point[]) => {
    path.moveTo(cmToMeters(points[0].x), cmToMeters(points[0].y));
    points.slice(1).forEach((p) => path.lineTo(cmToMeters(p.x), cmToMeters(p.y)));
    path.closePath();
    return path;
  };
  const shape = new Shape();
  if (outer.length >= 3) addPath(shape, outer);
  shape.holes = holes.filter((hole) => hole.length >= 3).map((hole) => addPath(new Path(), hole));
  return shape;
}

function WallMesh({ wall, openings, selected, onSelect, translucent }: { wall: WallElement; openings: HostedOpening[]; translucent: boolean } & Selectable) {
  const startX = cmToMeters(wall.x1);
  const startZ = -cmToMeters(wall.y1);
  const endX = cmToMeters(wall.x2);
  const endZ = -cmToMeters(wall.y2);
  const x = (startX + endX) / 2;
  const z = (startZ + endZ) / 2;
  const length = Math.hypot(endX - startX, endZ - startZ);
  const height = wall.properties.height_hw ?? wall.properties.height ?? 2.5;
  const thickness = wall.properties.thickness_tw ?? wall.properties.thickness ?? 0.15;
  const base = wall.properties.base_elevation ?? 0;
  const holes = openings.map((opening) => wallOpeningProfile(opening, wall));
  const outline = [{ x: 0, y: 0 }, { x: length * 100, y: 0 }, { x: length * 100, y: height * 100 }, { x: 0, y: height * 100 }];
  const material = <meshStandardMaterial color={selected ? SELECT_COLOR : '#64748b'} transparent={translucent && !selected} opacity={translucent && !selected ? 0.45 : 1} />;
  if (holes.some((hole) => hole.length >= 3)) return (
    <group position={[startX, base, startZ]} rotation={[0, wall.rotation, 0]}>
      <Mesh position={[0, 0, -thickness / 2]} selected={selected} onSelect={onSelect}>
        <extrudeGeometry args={[shapeOf(outline, holes), { depth: thickness, bevelEnabled: false }]} />
        {material}
      </Mesh>
      {openings.map((opening, i) => <CadOutline key={opening.id} paths={[holes[i]]} mode="vertical"
        selected={false} onSelect={onSelect} />)}
    </group>
  );

  return (
    <Mesh position={[x, base + height / 2, z]} rotation={[0, wall.rotation, 0]} selected={selected} onSelect={onSelect}>
      <boxGeometry args={[length, height, thickness]} />
      {material}
    </Mesh>
  );
}

function ColumnMesh({ column, selected, onSelect }: { column: ColumnElement } & Selectable) {
  const x = cmToMeters(column.x1);
  const z = -cmToMeters(column.y1);
  const { width, depth, height, diameter, shape } = column.properties;
  const base = column.properties.base_elevation ?? 0;

  return (
    <Mesh position={[x, base + height / 2, z]} rotation={[0, column.rotation, 0]} selected={selected} onSelect={onSelect}>
      {shape === 'circular' && diameter ? (
        <cylinderGeometry args={[diameter / 2, diameter / 2, height, 24]} />
      ) : (
        <boxGeometry args={[width, height, depth]} />
      )}
      <meshStandardMaterial color={selected ? SELECT_COLOR : '#8b5cf6'} />
    </Mesh>
  );
}

function HorizontalMemberMesh({
  element,
  width,
  height,
  topElevation,
  color,
  selected,
  onSelect,
}: {
  element: ProjectElement;
  width: number;
  height: number;
  topElevation: number;
  color: string;
} & Selectable) {
  const startX = cmToMeters(element.x1);
  const startZ = -cmToMeters(element.y1);
  const endX = cmToMeters(element.x2);
  const endZ = -cmToMeters(element.y2);
  const span = Math.hypot(endX - startX, endZ - startZ);

  return (
    <Mesh
      position={[(startX + endX) / 2, topElevation - height / 2, (startZ + endZ) / 2]}
      rotation={[0, -Math.atan2(endZ - startZ, endX - startX), 0]}
      selected={selected}
      onSelect={onSelect}
    >
      <boxGeometry args={[span, height, width]} />
      <meshStandardMaterial color={selected ? SELECT_COLOR : color} />
    </Mesh>
  );
}

function BraceMesh({ brace, selected, onSelect }: { brace: BraceElement } & Selectable) {
  const { x, z } = planCenter(brace);
  const planLen = cmToMeters(brace.length);
  const { width, depth, bottom_z, top_z } = brace.properties;
  const dz = top_z - bottom_z;
  const len3d = Math.hypot(planLen, dz);
  const yaw = -Math.atan2(-cmToMeters(brace.y2 - brace.y1), cmToMeters(brace.x2 - brace.x1));
  const pitch = Math.atan2(dz, planLen);

  return (
    <Mesh position={[x, (bottom_z + top_z) / 2, z]} rotation={new Euler(0, yaw, pitch, 'YZX')} selected={selected} onSelect={onSelect}>
      <boxGeometry args={[len3d, width, depth]} />
      <meshStandardMaterial color={selected ? SELECT_COLOR : '#fb7185'} />
    </Mesh>
  );
}

function SlabMesh({ slab, openings, selected, onSelect }: { slab: SlabElement; openings: HostedOpening[] } & Selectable) {
  const { x, z } = planCenter(slab);
  const { w, d } = planSize(slab);
  const { thickness, top_elevation } = slab.properties;
  if (openings.length || slab.rotation) return (
    <Mesh position={[0, top_elevation - thickness, 0]} rotation={[-Math.PI / 2, 0, 0]} selected={selected} onSelect={onSelect}>
      <extrudeGeometry args={[shapeOf(rectCorners(slab), openings.map((opening) => slabOpeningProfile(opening, slab))), { depth: thickness, bevelEnabled: false }]} />
      <meshStandardMaterial color={selected ? SELECT_COLOR : '#475569'} transparent opacity={0.85} />
    </Mesh>
  );

  return (
    <Mesh position={[x, top_elevation - thickness / 2, z]} selected={selected} onSelect={onSelect}>
      <boxGeometry args={[w, thickness, d]} />
      <meshStandardMaterial color={selected ? SELECT_COLOR : '#475569'} transparent opacity={0.85} />
    </Mesh>
  );
}

function FoundationPlateMesh({ element, selected, onSelect }: { element: FootingElement | MatFoundationElement } & Selectable) {
  const { x, z } = planCenter(element);
  const { w, d } = planSize(element);
  const { depth, top_elevation } = element.properties;
  const isMat = element.element_type === 'mat_foundation';
  const color = isMat ? '#64748b' : '#92400e';

  return (
    <Mesh position={[x, top_elevation - depth / 2, z]} rotation={[0, isMat ? element.rotation : 0, 0]} selected={selected} onSelect={onSelect}>
      <boxGeometry args={[w, depth, d]} />
      <meshStandardMaterial color={selected ? SELECT_COLOR : color} />
    </Mesh>
  );
}

function StairMesh({ stair, selected, onSelect }: { stair: StairElement } & Selectable) {
  const { x, z } = planCenter(stair);
  const { w, d } = planSize(stair);
  const { step_count, tread, riser, base_elevation, run_axis } = stair.properties;
  const axis = run_axis === 'y' ? 'y' : 'x';
  const run = axis === 'x' ? w : d;
  const width = axis === 'x' ? d : w;
  const stepRun = run / step_count;

  return (
    <group position={[x, base_elevation, z]} rotation={[0, axis === 'x' ? 0 : Math.PI / 2, 0]}>
      {Array.from({ length: step_count }, (_, i) => (
        <mesh
          key={i}
          position={[-run / 2 + stepRun * (i + 0.5), riser * (i + 0.5), 0]}
          castShadow
          receiveShadow
          onPointerDown={(event) => {
            event.stopPropagation();
            onSelect();
          }}
        >
          <boxGeometry args={[stepRun || tread, riser, width]} />
          <meshStandardMaterial color={selected ? SELECT_COLOR : '#34d399'} transparent opacity={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function RampMesh({ ramp, selected, onSelect }: { ramp: RampElement } & Selectable) {
  const { x, z } = planCenter(ramp);
  const { w, d } = planSize(ramp);
  const { slope_percent, thickness, base_elevation } = ramp.properties;
  const alongX = w >= d;
  const run = alongX ? w : d;
  const width = alongX ? d : w;
  const pitch = Math.atan((slope_percent / 100));
  const lift = run * (slope_percent / 100);

  return (
    <Mesh
      position={[x, base_elevation + lift / 2 + thickness / 2, z]}
      rotation={[0, alongX ? 0 : Math.PI / 2, pitch, 'YZX']}
      selected={selected}
      onSelect={onSelect}
    >
      <boxGeometry args={[Math.hypot(run, lift), thickness, width]} />
      <meshStandardMaterial color={selected ? SELECT_COLOR : '#f472b6'} transparent opacity={0.9} />
    </Mesh>
  );
}

function OpeningMesh({ opening, selected, onSelect }: { opening: OpeningElement } & Selectable) {
  const { x, z } = planCenter(opening);
  const { w, d } = planSize(opening);
  const y = 2.5;
  const h = w / 2;
  const v = d / 2;
  const points = new Float32Array([
    -h, 0, -v, h, 0, -v,
    h, 0, -v, h, 0, v,
    h, 0, v, -h, 0, v,
    -h, 0, v, -h, 0, -v,
  ]);

  return (
    <group position={[x, y, z]}>
      <lineSegments
        onPointerDown={(event) => {
          event.stopPropagation();
          onSelect();
        }}
      >
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[points, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color={selected ? SELECT_COLOR : '#94a3b8'} />
      </lineSegments>
    </group>
  );
}

function PileMesh({ pile, selected, onSelect }: { pile: PileElement } & Selectable) {
  const x = cmToMeters(pile.x1);
  const z = -cmToMeters(pile.y1);
  const { diameter, pile_length, top_elevation } = pile.properties;

  return (
    <Mesh position={[x, top_elevation - pile_length / 2, z]} selected={selected} onSelect={onSelect}>
      <cylinderGeometry args={[diameter / 2, diameter / 2, pile_length, 20]} />
      <meshStandardMaterial color={selected ? SELECT_COLOR : '#f97316'} />
    </Mesh>
  );
}

function CadOutline({ paths, mode = 'plan', color = '#c4b5fd', selected, onSelect }: { paths: Point[][]; mode?: 'vertical' | 'plan'; color?: string } & Selectable) {
  return <>{paths.map((path, index) => path.length > 1 && <lineSegments key={index} onPointerDown={(event) => { event.stopPropagation(); onSelect(); }}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[new Float32Array(path.slice(1).flatMap((p, i) => [path[i], p].flatMap((v) =>
        mode === 'vertical' ? [cmToMeters(v.x), cmToMeters(v.y), 0.09] : [cmToMeters(v.x), 0.015, -cmToMeters(v.y)]))), 3]} />
    </bufferGeometry>
    <lineBasicMaterial color={selected ? SELECT_COLOR : color} />
  </lineSegments>)}</>;
}

const CAD_PREVIEW_TYPES = new Set(['circle', 'arc', 'polyline', 'spline', 'polygon']);

function cadPaths(element: ProjectElement): Point[][] {
  if (element.element_type === 'arc') {
    const p = element.properties;
    return [sampleArcPoints(p.cx, p.cy, p.radius, p.start_angle, p.end_angle, p.clockwise)];
  }
  if (element.element_type === 'circle') {
    return [Array.from({ length: 73 }, (_, i) => ({
      x: element.x1 + element.properties.radius * Math.cos(i * Math.PI / 36),
      y: element.y1 + element.properties.radius * Math.sin(i * Math.PI / 36),
    }))];
  }
  return chainPaths(element);
}

function ElementMesh({ element, openings, discipline, selectedIds, onSelectElement }: { element: ProjectElement; openings: HostedOpening[]; discipline: DisciplineView; selectedIds: string[]; onSelectElement?: (id: string) => void }) {
  const props = {
    selected: selectedIds.includes(element.id),
    onSelect: () => onSelectElement?.(element.id),
  };
  switch (element.element_type) {
    case 'wall':
      return <WallMesh wall={element} openings={openings} translucent={discipline === 'unified'} {...props} />;
    case 'column':
      return <ColumnMesh column={element} {...props} />;
    case 'beam': {
      const p = element.properties;
      return <HorizontalMemberMesh element={element} width={p.width} height={p.height} topElevation={p.top_elevation ?? 2.5} color="#a78bfa" {...props} />;
    }
    case 'joist': {
      const p = (element as JoistElement).properties;
      return <HorizontalMemberMesh element={element} width={p.width} height={p.height} topElevation={p.top_elevation ?? 2.5} color="#7dd3fc" {...props} />;
    }
    case 'grade_beam': {
      const p = (element as GradeBeamElement).properties;
      return <HorizontalMemberMesh element={element} width={p.width} height={p.height} topElevation={p.top_elevation ?? 0} color="#c4b5fd" {...props} />;
    }
    case 'brace':
      return <BraceMesh brace={element as BraceElement} {...props} />;
    case 'slab':
      return <SlabMesh slab={element as SlabElement} openings={openings} {...props} />;
    case 'footing':
    case 'mat_foundation':
      return <FoundationPlateMesh element={element} {...props} />;
    case 'stair':
      return <StairMesh stair={element as StairElement} {...props} />;
    case 'ramp':
      return <RampMesh ramp={element as RampElement} {...props} />;
    case 'pile':
      return <PileMesh pile={element as PileElement} {...props} />;
    case 'opening':
      return element.properties.host_id ? null : <OpeningMesh opening={element as OpeningElement} {...props} />;
    case 'circle':
    case 'arc':
    case 'polyline':
    case 'spline':
    case 'polygon':
      return <CadOutline paths={cadPaths(element)} {...props} />;
    default:
      return null;
  }
}

function sceneBounds(elements: ProjectElement[]) {
  if (elements.length === 0) {
    return { center: { x: 0, z: 0 }, size: 20 };
  }
  const xs: number[] = [];
  const zs: number[] = [];
  for (const el of elements) {
    for (const p of CAD_PREVIEW_TYPES.has(el.element_type) ? cadPaths(el).flat() : []) {
      xs.push(cmToMeters(p.x));
      zs.push(-cmToMeters(p.y));
    }
    xs.push(cmToMeters(el.x1), cmToMeters(el.x2));
    zs.push(-cmToMeters(el.y1), -cmToMeters(el.y2));
  }
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);
  const center = { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 };
  const size = Math.max(maxX - minX, maxZ - minZ, 10);
  return { center, size };
}

export function Model3DPreview({
  elements,
  stories,
  blocks = [],
  layers = NO_LAYERS,
  discipline = 'unified',
  selectedIds = [],
  onSelectElement,
}: {
  elements: ProjectElement[];
  stories?: StoryLevel[];
  blocks?: BlockDefinition[];
  layers?: PlanLayer[];
  discipline?: DisciplineView;
  selectedIds?: string[];
  onSelectElement?: (id: string) => void;
}) {
  const t = useTranslations('editor.canvas');
  // Block refs expand into their items so the 3D scene shows real geometry;
  // ``ghostParent`` lets a click on a ghost select its owning ref, and the
  // selected ref highlights every ghost it spawned.
  const { renderable, ghostParent } = useMemo(() => {
    const ghostParent = new Map<string, string>();
    const expanded: ProjectElement[] = [];
    for (const el of elements) {
      if (!isElementVisibleInDiscipline(el, layers, discipline)) continue;
      if (el.element_type === 'block_ref') {
        const def = blockById(blocks, (el.properties as { block_id?: string }).block_id);
        if (def) {
          for (const ghost of instantiateBlock(def, el as BlockRefElement)) {
            ghostParent.set(ghost.id, el.id);
            expanded.push(ghost);
          }
        }
        continue;
      }
      expanded.push(el);
    }
    return {
      renderable: expanded.filter(
        (el) => el.element_type !== 'door' && el.element_type !== 'window' && (CAD_PREVIEW_TYPES.has(el.element_type) || !ANNOTATION_TYPES.has(el.element_type)),
      ),
      ghostParent,
    };
  }, [elements, blocks, layers, discipline]);
  const openingsByHost = useMemo(() => {
    const result = new Map<string, HostedOpening[]>();
    elements.filter(isHostedOpening).forEach((opening) => {
      const id = opening.properties.host_id;
      if (id) result.set(id, [...(result.get(id) ?? []), opening]);
    });
    return result;
  }, [elements]);
  const effectiveSelected = useMemo(() => {
    const ids = new Set(selectedIds);
    for (const [ghostId, parentId] of ghostParent) {
      if (ids.has(parentId)) ids.add(ghostId);
    }
    return [...ids];
  }, [selectedIds, ghostParent]);
  const bounds = useMemo(() => sceneBounds(renderable), [renderable]);
  const cameraDistance = Math.max(bounds.size * 1.2, 8);
  const cameraY = Math.max(bounds.size * 0.6, 6);

  return (
    <div
      className="relative h-full w-full bg-slate-950"
      role="application"
      aria-label={t('label3d')}
      aria-describedby="canvas-3d-help"
    >
      <p id="canvas-3d-help" className="sr-only">{t('help3d')}</p>
      <p className="sr-only" role="status" aria-live="polite">
        {t('status3d', { elements: renderable.length, selected: renderable.filter((element) => effectiveSelected.includes(element.id)).length })}
      </p>
      <Canvas
        camera={{
          position: [bounds.center.x + cameraDistance, cameraY, bounds.center.z + cameraDistance],
          fov: 45,
        }}
        shadows="percentage"
      >
        <ambientLight intensity={0.55} />
        <directionalLight
          position={[bounds.center.x + 10, cameraY + 10, bounds.center.z + 10]}
          intensity={1.2}
          castShadow
        />
        <gridHelper args={[bounds.size, 20, '#334155', '#1e293b']} position={[bounds.center.x, 0, bounds.center.z]} />
        {renderable.map((element) => (
          <group key={element.id} position-y={cmToMeters(stories?.find((story) => story.id === element.properties.level_id)?.elevation_z ?? 0)}>
          <ElementMesh
            element={element}
            openings={openingsByHost.get(element.id) ?? []}
            discipline={discipline}
            selectedIds={effectiveSelected}
            onSelectElement={(id) => onSelectElement?.(ghostParent.get(id) ?? id)}
          />
          </group>
        ))}
        <OrbitControls makeDefault target={[bounds.center.x, 1, bounds.center.z]} />
      </Canvas>
    </div>
  );
}
