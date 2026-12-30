'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import type Konva from 'konva';
import { Layers3, PanelRightClose, SlidersHorizontal, X } from 'lucide-react';
import { useEditorState } from '@/hooks/use-editor-state';
import { useIsCompact } from '@/hooks/use-media-query';
import { CanvasStage } from '@/components/editor/canvas-stage';
import { EditorToolbar } from '@/components/editor/editor-toolbar';
import { EditorSidebar } from '@/components/editor/editor-sidebar';
import { PropertiesPanel } from '@/components/editor/properties-panel';
import { SelectionSummary } from '@/components/editor/selection-summary';
import { ProjectSettingsPanel } from '@/components/editor/project-settings-panel';
import { LoadEditor } from '@/components/editor/load-editor';
import { LayersPanel } from '@/components/editor/layers-panel';
import { AxesLevelsPanel } from '@/components/editor/axes-levels-panel';
import { MobileToolbar } from '@/components/editor/mobile-toolbar';
import { FemWorkspace } from '@/components/editor/fem-workspace';
import { HistoryPanel } from '@/components/editor/history-panel';
import { MemberDesignPanel, isDesignable } from '@/components/editor/member-design-panel';
import type { DesignPatch } from '@/components/editor/member-design-panel';
import { CommandPalette } from '@/components/editor/command-palette';
import { CatalogPanel } from '@/components/editor/catalog-panel';
import { BlocksPanel } from '@/components/editor/blocks-panel';
import { ElementTable } from '@/components/editor/element-table';
import { buildEditorCommands, type EditorView } from '@/lib/editor/commands';
import { api, ApiError } from '@/lib/api-client';
import { emptyCatalog, type CatalogData } from '@/lib/editor/catalog';
import { createBlockFromSelection } from '@/lib/editor/blocks';
import type { BlockCreatePayload, DesignSettings, DocumentState, MaterialCategory, Project, ProjectElement, SectionShape } from '@/types/project';
import { defaultDesignSettings } from '@/lib/editor/elements';
import { ensureLayers, isElementVisibleInDiscipline } from '@/lib/editor/layers';
import { DISCIPLINE_VIEWS } from '@/lib/editor/discipline';
import { ensureDimStyles } from '@/lib/editor/annotations';

function ensureAnnotationSettings(settings: Project['design_settings'], locale: string): Project['design_settings'] {
  const dimStyles = ensureDimStyles(settings.dim_styles).map((style) =>
    style.id === 'arq' && ['Architectural', 'Arquitectónico'].includes(style.name)
      ? { ...style, name: locale === 'es' ? 'Arquitectónico' : 'Architectural' }
      : style,
  );
  return {
    ...settings,
    annotation_scale: settings.annotation_scale ?? 50,
    dim_styles: dimStyles,
    active_dim_style_id: dimStyles.some((style) => style.id === settings.active_dim_style_id)
      ? settings.active_dim_style_id
      : dimStyles[0].id,
  };
}

const Model3DPreview = dynamic(
  () => import('@/components/editor/model-3d-preview').then((mod) => mod.Model3DPreview),
  { ssr: false },
);

export function ProjectEditor({ initialProject }: { initialProject: Project }) {
  const t = useTranslations('editor');
  const locale = useLocale();
  const tm = useTranslations('editor.mobile');
  const { state, actions, selectedElements, summary } = useEditorState(initialProject);
  const disciplineCount = useMemo(
    () => state.elements.filter((element) => isElementVisibleInDiscipline(element, state.layers, state.discipline)).length,
    [state.elements, state.layers, state.discipline],
  );
  const [projectName, setProjectName] = useState(initialProject.name || t('defaults.projectName'));
  const [saving, setSaving] = useState(false);
  const [designSettings, setDesignSettings] = useState<Project['design_settings']>(
    ensureAnnotationSettings(initialProject.design_settings ?? defaultDesignSettings(), locale),
  );
  const stories = [...(designSettings.stories ?? [])].sort((a, b) => a.elevation_z - b.elevation_z);
  const activeStory = stories.find((story) => story.id === state.activeLevelId);
  const [activeView, setActiveView] = useState<EditorView>('2d');
  const [catalog, setCatalog] = useState<CatalogData>(emptyCatalog);
  const [mobilePanel, setMobilePanel] = useState<'none' | 'tools' | 'inspector'>('none');
  const [palette, setPalette] = useState<{ open: boolean; seed: string }>({ open: false, seed: '' });
  const openPalette = useCallback((seed = '') => setPalette({ open: true, seed }), []);
  const compact = useIsCompact();
  const stageRef = useRef<Konva.Stage | null>(null);
  const savingRef = useRef(false);
  const pendingSaveRef = useRef(false);
  const savePromiseRef = useRef<Promise<void> | null>(null);
  const saveRef = useRef<() => Promise<void>>(async () => undefined);
  const undoRef = useRef<() => Promise<void>>(async () => undefined);
  const redoRef = useRef<() => Promise<void>>(async () => undefined);
  const stateRef = useRef(state);
  const projectNameRef = useRef(projectName);
  const designSettingsRef = useRef(designSettings);
  stateRef.current = state;
  projectNameRef.current = projectName;
  designSettingsRef.current = designSettings;
  const initialNameRef = useRef(initialProject.name || t('defaults.projectName'));
  const initialSettingsRef = useRef(
    JSON.stringify({
      ...ensureAnnotationSettings(initialProject.design_settings ?? defaultDesignSettings(), locale),
      layers: ensureLayers(initialProject.design_settings?.layers),
    }),
  );

  function hasUnsavedChanges(): boolean {
    const current = stateRef.current;
    return (
      current.dirty ||
      projectNameRef.current.trim() !== initialNameRef.current ||
      JSON.stringify({ ...designSettingsRef.current, layers: current.layers }) !== initialSettingsRef.current
    );
  }

  async function save(): Promise<void> {
    if (stateRef.current.readOnly) return;
    if (savingRef.current) {
      pendingSaveRef.current = true;
      return savePromiseRef.current ?? Promise.resolve();
    }
    savingRef.current = true;
    setSaving(true);
    actions.clearError();
    const elementsSnapshot = stateRef.current.elements;
    const layersSnapshot = stateRef.current.layers;
    const run = (async () => {
      try {
        const settingsToSave = { ...ensureAnnotationSettings(designSettingsRef.current, locale), layers: layersSnapshot };
        const nameToSave = projectNameRef.current.trim() || t('defaults.projectName');
        const doc = await api.saveDocument(initialProject.id, {
          name: nameToSave,
          design_settings: settingsToSave,
          elements: elementsSnapshot.map((element) => ({
            id: element.id,
            element_type: element.element_type,
            x1: element.x1,
            y1: element.y1,
            x2: element.x2,
            y2: element.y2,
            length: element.length,
            rotation: element.rotation,
            material_id: element.material_id ?? null,
            section_id: element.section_id ?? null,
            properties: element.properties as Record<string, unknown>,
          })),
        });
        const seismic = settingsToSave.seismic;
        if (seismic && !doc.design_settings.seismic) {
          try {
            await api.updateProjectSeismic(initialProject.id, seismic);
          } catch (error) {
            if (!(error instanceof ApiError) || ![404, 405, 501].includes(error.status)) throw error;
            const project = await api.updateProject(initialProject.id, { design_settings: settingsToSave });
            if (!project.design_settings.seismic) throw new Error(t('errors.seismicNotSaved'));
          }
        }
        initialNameRef.current = nameToSave;
        initialSettingsRef.current = JSON.stringify(settingsToSave);
        const stillDirty = stateRef.current.elements !== elementsSnapshot || stateRef.current.layers !== layersSnapshot;
        actions.markSaved(doc.revision, doc.head_revision, stillDirty);
      } catch (saveError) {
        actions.setError(saveError instanceof Error ? saveError.message : t('errors.saveFailed'));
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    })();
    savePromiseRef.current = run;
    await run;
    savePromiseRef.current = null;
    if (pendingSaveRef.current) {
      pendingSaveRef.current = false;
      await save();
    }
  }

  async function flushPendingSave(): Promise<boolean> {
    for (let attempt = 0; attempt < 5; attempt++) {
      if (savePromiseRef.current) {
        await savePromiseRef.current;
        continue;
      }
      if (!hasUnsavedChanges()) return true;
      await save();
    }
    return !hasUnsavedChanges();
  }

  function applyDocumentState(doc: DocumentState) {
    setDesignSettings(ensureAnnotationSettings(doc.design_settings, locale));
    initialSettingsRef.current = JSON.stringify({
      ...ensureAnnotationSettings(doc.design_settings, locale),
      layers: ensureLayers(doc.design_settings?.layers),
    });
    actions.applyDocument(doc.elements, doc.design_settings, doc.revision, doc.head_revision);
    if (stateRef.current.activeLevelId && !doc.design_settings.stories?.some((story) => story.id === stateRef.current.activeLevelId)) {
      actions.setActiveLevel(null);
    }
  }

  async function saveGeometrySettings<T extends Partial<DesignSettings>>(write: () => Promise<T>): Promise<T> {
    if (!(await flushPendingSave())) throw new Error(t('errors.pendingSave'));
    savingRef.current = true;
    setSaving(true);
    const run = (async () => {
      const patch = await write();
      const settings = { ...designSettingsRef.current, ...patch };
      designSettingsRef.current = settings;
      setDesignSettings(settings);
      initialSettingsRef.current = JSON.stringify({ ...settings, layers: stateRef.current.layers });
      if (patch.stories && stateRef.current.activeLevelId && !patch.stories.some((story) => story.id === stateRef.current.activeLevelId)) {
        actions.setActiveLevel(null);
      }
      const project = await api.project(initialProject.id);
      actions.markSaved(project.current_revision ?? stateRef.current.revision, project.head_revision ?? stateRef.current.headRevision, true);
      return patch;
    })();
    savePromiseRef.current = run.then(() => undefined, () => undefined);
    try {
      return await run;
    } finally {
      savePromiseRef.current = null;
      savingRef.current = false;
      setSaving(false);
      if (pendingSaveRef.current) {
        pendingSaveRef.current = false;
        if (hasUnsavedChanges()) void saveRef.current();
      }
    }
  }

  async function runHistoryAction(action: () => Promise<DocumentState>) {
    if (stateRef.current.readOnly || stateRef.current.historyBusy) return;
    const flushed = await flushPendingSave();
    if (!flushed) {
      actions.setError(t('errors.pendingSave'));
      return;
    }
    actions.setHistoryBusy(true);
    try {
      applyDocumentState(await action());
    } catch (historyError) {
      actions.setError(historyError instanceof Error ? historyError.message : t('errors.historyFailed'));
    } finally {
      actions.setHistoryBusy(false);
    }
  }

  async function handleUndo() {
    if (stateRef.current.revision <= 1) return;
    await runHistoryAction(() => api.undoDocument(initialProject.id));
  }

  async function handleRedo() {
    if (stateRef.current.revision >= stateRef.current.headRevision) return;
    await runHistoryAction(() => api.redoDocument(initialProject.id));
  }

  async function handleRestore(revision: number) {
    if (revision === stateRef.current.revision) return;
    await runHistoryAction(() => api.restoreRevision(initialProject.id, revision));
  }

  useEffect(() => {
    saveRef.current = save;
    undoRef.current = handleUndo;
    redoRef.current = handleRedo;
  });

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.materials(initialProject.id), api.sections(initialProject.id), api.catalogPresets(), api.blocks(initialProject.id)])
      .then(([materials, sections, presets, blocks]) => {
        if (!cancelled) {
          setCatalog({ materials, sections, presets });
          actions.setBlocks(blocks);
        }
      })
      .catch(() => {
        if (!cancelled) setCatalog(emptyCatalog());
      });
    return () => { cancelled = true; };
  }, [initialProject.id, actions]);

  const catalogActions = useMemo(() => ({
    addMaterial: async (payload: { name: string; category: MaterialCategory }) => {
      const created = await api.createMaterial(initialProject.id, payload);
      setCatalog((prev) => ({ ...prev, materials: [...prev.materials, created] }));
    },
    removeMaterial: async (id: string) => {
      await api.deleteMaterial(initialProject.id, id);
      setCatalog((prev) => ({ ...prev, materials: prev.materials.filter((material) => material.id !== id) }));
    },
    addSection: async (payload: { name: string; shape: SectionShape; dimensions: Record<string, number> }) => {
      const created = await api.createSection(initialProject.id, payload);
      setCatalog((prev) => ({ ...prev, sections: [...prev.sections, created] }));
    },
    removeSection: async (id: string) => {
      await api.deleteSection(initialProject.id, id);
      setCatalog((prev) => ({ ...prev, sections: prev.sections.filter((section) => section.id !== id) }));
    },
  }), [initialProject.id]);

  // Block library CRUD rides the same project-scoped API as materials and
  // sections; the reducer keeps ``state.blocks`` in sync for insertion,
  // explode and the canvas previews.
  const blockActions = useMemo(() => ({
    createFromSelection: async (name: string, description?: string) => {
      const current = stateRef.current;
      const selected = current.elements.filter((el) => current.selectedIds.includes(el.id));
      const payload = createBlockFromSelection(name, selected, description);
      if (!payload) return;
      const created = await api.createBlock(initialProject.id, payload);
      actions.setBlocks([...stateRef.current.blocks, created]);
    },
    rename: async (id: string, name: string) => {
      const updated = await api.updateBlock(initialProject.id, id, { name });
      actions.setBlocks(stateRef.current.blocks.map((block) => (block.id === id ? updated : block)));
    },
    remove: async (id: string) => {
      await api.deleteBlock(initialProject.id, id);
      actions.setBlocks(stateRef.current.blocks.filter((block) => block.id !== id));
    },
    importPayloads: async (payloads: BlockCreatePayload[]) => {
      for (const payload of payloads) {
        const created = await api.createBlock(initialProject.id, payload);
        actions.setBlocks([...stateRef.current.blocks, created]);
      }
    },
  }), [initialProject.id, actions]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT' || target?.isContentEditable) return;
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key === 'k') {
        event.preventDefault();
        openPalette();
        return;
      }
      if (!(event.ctrlKey || event.metaKey)) {
        // Bare letters seed the palette only when the canvas is idle — during
        // a draft or an edit session the session owns the keyboard (e.g. the
        // 'x' in an array's "2x2" parameter must not reopen the palette).
        if (!event.altKey && /^[a-z]$/.test(key) && !stateRef.current.draft && !stateRef.current.edit) {
          event.preventDefault();
          openPalette(key);
        }
        return;
      }
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        void undoRef.current();
      } else if ((key === 'z' && event.shiftKey) || key === 'y') {
        event.preventDefault();
        void redoRef.current();
      } else if (key === 's') {
        event.preventDefault();
        void saveRef.current();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openPalette]);

  useEffect(() => {
    if (state.readOnly) return undefined;
    if (state.annotationEditingId) return undefined;
    const projectChanged =
      projectName.trim() !== initialNameRef.current ||
      JSON.stringify({ ...designSettings, layers: state.layers }) !== initialSettingsRef.current;
    if (!state.dirty && !projectChanged) return undefined;
    const timeout = window.setTimeout(() => void saveRef.current(), 700);
    return () => window.clearTimeout(timeout);
  }, [state.dirty, state.elements, state.readOnly, state.layers, state.annotationEditingId, projectName, designSettings, initialProject.name]);

  function commitProjectName(value: string) {
    if (state.readOnly) return;
    setProjectName(value.trim() || t('defaults.projectName'));
  }

  function handleExport() {
    const dataURL = stageRef.current?.toDataURL({ mimeType: 'image/png', pixelRatio: 2 });
    if (!dataURL) return;
    const a = document.createElement('a');
    a.href = dataURL;
    a.download = `${projectName || 'plan'}.png`;
    a.click();
  }

  function handleToggle3D() {
    setActiveView((view) => view === '3d' ? '2d' : '3d');
  }

  function handlePrint() {
    const dataURL = stageRef.current?.toDataURL({ mimeType: 'image/png', pixelRatio: 2 });
    if (!dataURL) return;
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<html><body style="margin:0"><img src="${dataURL}" style="width:100%" onload="window.print()"></body></html>`);
    w.document.close();
  }

  const designTarget =
    activeView === '3d' && selectedElements.length === 1 && isDesignable(selectedElements[0])
      ? selectedElements[0]
      : null;

  const readOnly = state.readOnly;

  const commands = buildEditorCommands({
    setTool: actions.setTool,
    armDimension: actions.armDimension,
    setSection: actions.setSection,
    setView: setActiveView,
    undo: () => void undoRef.current(),
    redo: () => void redoRef.current(),
    save: () => void saveRef.current(),
    deleteSelection: actions.deleteSelection,
    zoomIn: actions.zoomIn,
    zoomOut: actions.zoomOut,
    fit: actions.fit,
    toggleGrid: actions.toggleGrid,
    toggleSnap: actions.toggleSnap,
    togglePolar: actions.togglePolar,
    toggleCleanMode: actions.toggleCleanMode,
    exportPng: handleExport,
    print: handlePrint,
    armEdit: actions.armEdit,
    explodeSelection: actions.explodeSelection,
  });
  const visibleCommands = readOnly ? commands.filter((command) => !command.requiresEdit) : commands;

  let rightPanel: React.ReactNode = null;
  if (designTarget) {
    rightPanel = (
      <MemberDesignPanel
        element={designTarget}
        projectName={projectName}
        readOnly={readOnly}
        onUpdate={(id, properties: DesignPatch) =>
          actions.updateElement(id, { properties } as Partial<ProjectElement>)
        }
      />
    );
  } else if (state.activeSection === 'layers') {
    rightPanel = (
      <LayersPanel
        layers={state.layers}
        activeLayerId={state.activeLayerId}
        elements={state.elements}
        selectionCount={state.selectedIds.length}
        actions={actions}
        readOnly={readOnly}
      />
    );
  } else if (state.activeSection === 'axes') {
    rightPanel = <AxesLevelsPanel
      grids={{ grid_systems: designSettings.grid_systems ?? [], glue_elements: designSettings.glue_elements ?? true }}
      stories={stories}
      readOnly={readOnly}
      onSaveGrids={(payload) => saveGeometrySettings(() => api.updateProjectGrids(initialProject.id, payload))}
      onSaveLevels={(payload) => saveGeometrySettings(() => api.updateProjectLevels(initialProject.id, payload))}
    />;
  } else if (state.activeSection === 'catalog') {
    rightPanel = <CatalogPanel catalog={catalog} actions={catalogActions} readOnly={readOnly} />;
  } else if (state.activeSection === 'blocks') {
    rightPanel = (
      <BlocksPanel
        blocks={state.blocks}
        armedBlockId={state.tool === 'block_ref' ? state.armedBlockId : null}
        selectionCount={state.selectedIds.length}
        readOnly={readOnly}
        actions={{ armBlock: actions.armBlock, ...blockActions }}
      />
    );
  } else if (state.activeSection === 'history') {
    rightPanel = (
      <HistoryPanel
        projectId={initialProject.id}
        revision={state.revision}
        headRevision={state.headRevision}
        busy={state.historyBusy}
        onRestore={(revision) => void handleRestore(revision)}
      />
    );
  } else if (state.activeSection === 'settings') {
    rightPanel = (
      <ProjectSettingsPanel
        settings={designSettings}
        onChange={setDesignSettings}
        onSave={() => void saveRef.current()}
        readOnly={readOnly}
      />
    );
  } else if (state.activeSection === 'calculations') {
    rightPanel = <SelectionSummary summary={summary} />;
  } else {
    rightPanel = (
      <PropertiesPanel
        elements={selectedElements}
        projectElements={state.elements}
        settings={designSettings}
        layers={state.layers}
        catalog={catalog}
        onUpdate={actions.updateElement}
        onUpdateMany={actions.updateMany}
        onExplode={actions.explodeSelection}
        readOnly={readOnly}
        annotationScale={designSettings.annotation_scale ?? 50}
        dimStyles={ensureDimStyles(designSettings.dim_styles)}
        activeDimStyleId={designSettings.active_dim_style_id}
      />
    );
  }

  const canvas = activeView === '3d' ? (
    <Model3DPreview
      elements={state.elements}
      stories={designSettings.stories}
      blocks={state.blocks}
      layers={state.layers}
      discipline={state.discipline}
      selectedIds={state.selectedIds}
      onSelectElement={(id) => {
        actions.select(id, false);
        if (compact) setMobilePanel('inspector');
      }}
    />
  ) : activeView === 'table' ? (
    <ElementTable
      elements={state.elements}
      layers={state.layers}
      catalog={catalog}
      selectedIds={state.selectedIds}
      actions={actions}
      readOnly={readOnly}
    />
  ) : activeView === 'loads' ? (
    <LoadEditor projectId={initialProject.id} state={state} readOnly={readOnly} />
  ) : activeView === 'fem' ? (
    <FemWorkspace
      key={initialProject.id}
      projectId={initialProject.id}
      revision={state.revision}
      buildingCode={designSettings.building_code}
      readOnly={readOnly}
      flushPendingSave={flushPendingSave}
    />
  ) : (
    <CanvasStage
      state={state}
      grids={designSettings.grid_systems}
      actions={actions}
      stageRef={stageRef}
      displayUnit={designSettings.unit ?? 'm'}
      annotationScale={designSettings.annotation_scale ?? 50}
      dimStyles={ensureDimStyles(designSettings.dim_styles)}
      activeDimStyleId={designSettings.active_dim_style_id}
    />
  );

  const sidebar = (
    <EditorSidebar
      state={state}
      actions={actions}
      view={activeView}
      onOpenLoads={() => { setActiveView('loads'); setMobilePanel('none'); }}
      compact={compact}
      onClose={() => setMobilePanel('none')}
      readOnly={readOnly}
      onOpenPalette={() => openPalette()}
    />
  );

  return (
    <main className="flex h-[100dvh] w-full flex-col overflow-hidden bg-slate-950 text-slate-100">
      <EditorToolbar
        projectName={projectName}
        state={state}
        actions={actions}
        onUndo={() => void handleUndo()}
        onRedo={() => void handleRedo()}
        onOpenHistory={() => actions.setSection('history')}
        view={activeView}
        onViewChange={setActiveView}
        view3D={activeView === '3d'}
        onToggle3D={handleToggle3D}
        onProjectNameCommit={commitProjectName}
        onSave={() => void saveRef.current()}
        onExport={handleExport}
        onPrint={handlePrint}
        saving={saving}
        readOnly={readOnly}
      />
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-slate-800 bg-slate-950 px-3 py-2 lg:px-4">
        <div role="group" aria-label={t('discipline.label')} className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-700 bg-slate-900 p-1">
          {DISCIPLINE_VIEWS.map((view) => (
            <button
              key={view}
              type="button"
              aria-pressed={state.discipline === view}
              data-testid={`discipline-${view}`}
              onClick={() => actions.setDiscipline(view)}
              className="rounded-md px-2 py-1.5 text-sm font-semibold text-slate-300 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-cyan-400 aria-pressed:bg-violet-500/20 aria-pressed:text-violet-200 sm:px-3"
            >
              {t(`discipline.views.${view}`)}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 text-xs" aria-live="polite">
          <label className="flex items-center gap-1 text-slate-300">
            {t('axes.activeLevel')}
            <select value={activeStory?.id ?? ''} onChange={(event) => actions.setActiveLevel(event.target.value || null)}
              className="rounded border border-slate-700 bg-slate-900 p-1 text-slate-100">
              <option value="">{t('axes.allLevels')}</option>
              {stories.map((story) => <option key={story.id} value={story.id}>{story.name} · {story.elevation_z} cm</option>)}
            </select>
          </label>
          <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 font-semibold text-cyan-200">{t(`discipline.plans.${state.discipline}`)}</span>
          <span className="text-slate-400">{t('discipline.visibleCount', { count: disciplineCount })}</span>
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        {!state.cleanMode && !compact && activeView !== 'loads' && sidebar}
        <div className="relative min-h-0 min-w-0 flex-1">{canvas}</div>
        {!state.cleanMode && !compact && activeView !== 'loads' && (
          <aside className={`shrink-0 overflow-y-auto border-l border-slate-800 bg-slate-950 ${state.activeSection === 'settings' ? 'w-[min(42vw,680px)]' : 'w-72'}`}>
            {rightPanel}
          </aside>
        )}
      </div>

      {compact && !state.cleanMode && (
        <MobileToolbar
          state={state}
          readOnly={readOnly}
          actions={{ ...actions, undo: () => void handleUndo(), redo: () => void handleRedo() }}
          view={activeView}
          onViewChange={setActiveView}
          onOpenTools={() => setMobilePanel('tools')}
          onOpenInspector={() => {
            if (state.activeSection === 'layers' || state.activeSection === 'history') actions.setSection('draw');
            setMobilePanel('inspector');
          }}
          onOpenLayers={() => { actions.setSection('layers'); setMobilePanel('inspector'); }}
          onOpenHistory={() => { actions.setSection('history'); setMobilePanel('inspector'); }}
        />
      )}

      {compact && mobilePanel !== 'none' && (
        <div className="fixed inset-0 z-40 flex flex-col justify-end bg-slate-950/30" role="dialog" aria-modal="true">
          <button type="button" aria-label={tm('closePanel')} className="flex-1" onClick={() => setMobilePanel('none')} />
          <section className="max-h-[80dvh] overflow-hidden rounded-t-2xl bg-slate-950 shadow-2xl">
            <header className="flex items-center gap-2 border-b border-slate-800 px-4 py-3">
              {mobilePanel === 'tools' ? <SlidersHorizontal className="h-4 w-4 text-cyan-400" /> : state.activeSection === 'layers' ? <Layers3 className="h-4 w-4 text-cyan-400" /> : <PanelRightClose className="h-4 w-4 text-cyan-400" />}
              <h2 className="text-sm font-bold text-slate-100">{mobilePanel === 'tools' ? tm('tools') : state.activeSection === 'layers' ? tm('layers') : tm('properties')}</h2>
              <button type="button" onClick={() => setMobilePanel('none')} className="ml-auto rounded-md p-1 text-slate-400 hover:bg-slate-800" aria-label={tm('closePanel')}>
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="max-h-[70dvh] overflow-y-auto">
              {mobilePanel === 'tools' ? sidebar : rightPanel}
            </div>
          </section>
        </div>
      )}

      <CommandPalette
        open={palette.open}
        initialQuery={palette.seed}
        commands={visibleCommands}
        onClose={() => setPalette((current) => ({ ...current, open: false }))}
      />
    </main>
  );
}
