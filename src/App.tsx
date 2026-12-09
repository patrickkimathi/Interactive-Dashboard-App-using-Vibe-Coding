import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Dataset,
  WidgetConfig,
  ReportPage,
  WorkspaceView,
  RibbonTab,
  GlobalFilterState,
  ChartType,
  DataRecord,
  ColumnMeta,
  CalculatedField,
  DataCleaningOptions,
  DateGranularity,
  QueryStep,
  Measure,
  QueryParameter,
  AggregationType,
} from './types/dashboard';
import {
  filterRecords,
  cleanAndCoerceRecords,
  downloadCSV,
  downloadExcel,
  downloadJSON,
  parseCSV,
  parseJSON,
  parseExcelWorkbook,
  inferColumns,
} from './utils/dataEngine';
import { applyCalculatedFields } from './utils/formulaEngine';
import { findMeasureByKey, isMeasureKey } from './utils/measureEngine';
import { runQueryPipeline } from './utils/powerQueryEngine';
import { exportDashboardAsPDF, exportElementAsPNG } from './utils/exportUtils';
import {
  MavennetProjectFile,
  SavedProjectSummary,
  buildProjectPayload,
  downloadProjectFile,
  writeToFileHandle,
  pickSaveFileHandle,
  parseProjectFileText,
  listSavedProjects,
  saveProjectToLibrary,
  loadProjectFromLibrary,
  deleteProjectFromLibrary,
} from './utils/projectFileUtils';
import {
  downloadPowerBITemplate,
  downloadPowerBIProjectZip,
  parsePowerBITemplateFile,
} from './utils/powerBiExporter';
import {
  DashboardTemplateId,
  DASHBOARD_TEMPLATES,
  generateTemplateWidgets,
} from './utils/dashboardTemplates';
import {
  WidgetRect,
  DEFAULT_CANVAS_WIDTH,
  colSpanFromWidth,
  normalizeWidgetsLayout,
  tidyWidgetsLayout,
  placeNewWidget,
  placeDuplicatedWidget,
  getNextZIndex,
  getMinZIndex,
  hasExplicitGeometry,
} from './utils/canvasLayout';
import { PowerBIRibbon } from './components/PowerBIRibbon';
import { SimpleTopBar } from './components/SimpleTopBar';
import { PowerBIPanes } from './components/PowerBIPanes';
import { EmptyReportCanvas } from './components/EmptyReportCanvas';
import { TableViewCanvas } from './components/TableViewCanvas';
import { ModelViewCanvas } from './components/ModelViewCanvas';
import { WidgetGrid } from './components/WidgetGrid';
import { WidgetEditorModal } from './components/WidgetEditorModal';
import { DataManagerModal } from './components/DataManagerModal';
import { ExportModal } from './components/ExportModal';
import { SaveAsModal, SaveFileFormat } from './components/SaveAsModal';
import { FormulaBuilderModal } from './components/GuidedFormulaBuilder';
import { PowerQueryEditorModal } from './components/PowerQueryEditorModal';
import { MeasureEditorModal } from './components/MeasureEditorModal';
import { ModelToolsModal, ModelToolDialogState } from './components/ModelToolsModal';
import {
  BarChart3,
  Table as TableIcon,
  GitFork,
  Plus,
  X,
  Check,
  Loader2,
  UploadCloud,
} from 'lucide-react';

const INITIAL_FILTERS: GlobalFilterState = {
  dateRange: { preset: 'all' },
  categorical: {},
  metricRanges: {},
  searchQuery: '',
};

const createEmptyPage = (index: number): ReportPage => ({
  id: `page_${Date.now()}_${index}`,
  name: `Page ${index}`,
  widgets: [],
});

export default function App() {
  // Empty workspace on startup — no default pre-loaded dataset
  const [activeDataset, setActiveDataset] = useState<Dataset | null>(null);
  const [pages, setPages] = useState<ReportPage[]>([
    { id: 'page_1', name: 'Page 1', widgets: [] },
  ]);
  const [activePageId, setActivePageId] = useState<string>('page_1');
  const [renamingPageId, setRenamingPageId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');

  // Simple Mode vs Studio Mode Shell State
  const [uiMode, setUiMode] = useState<'simple' | 'studio'>('simple');
  const [showSimpleFilters, setShowSimpleFilters] = useState<boolean>(false);
  const [activeTemplateId, setActiveTemplateId] = useState<DashboardTemplateId | null>(null);
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>('report');
  const [activeRibbonTab, setActiveRibbonTab] = useState<RibbonTab>('home');
  const [isRibbonCollapsed, setIsRibbonCollapsed] = useState(false);
  const [showGridlines, setShowGridlines] = useState(false);
  const [pageFit, setPageFit] = useState<'fit' | 'wide'>('fit');
  const [panesVisibility, setPanesVisibility] = useState({
    filters: true,
    visualizations: true,
    data: true,
  });
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(null);

  // Undo / Redo History Stack for Report Pages & Visuals
  const [historyPast, setHistoryPast] = useState<ReportPage[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<ReportPage[][]>([]);

  // Global Window Drag-and-Drop Overlay State
  const [isGlobalFileDragOver, setIsGlobalFileDragOver] = useState(false);
  const dragDepthRef = useRef<number>(0);

  // Filter State
  const [filters, setFilters] = useState<GlobalFilterState>(INITIAL_FILTERS);

  // Modals
  const [isDataManagerOpen, setIsDataManagerOpen] = useState(false);
  const [dataHubInitialTab, setDataHubInitialTab] = useState<
    'paste' | 'upload' | 'schema' | 'table'
  >('upload');
  const [isWidgetEditorOpen, setIsWidgetEditorOpen] = useState(false);
  const [editingWidget, setEditingWidget] = useState<WidgetConfig | null>(null);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isFormulaBuilderOpen, setIsFormulaBuilderOpen] = useState(false);
  const [isPowerQueryOpen, setIsPowerQueryOpen] = useState(false);
  const [measureModalState, setMeasureModalState] = useState<{
    open: boolean;
    mode: 'measure' | 'quick_measure';
    editingMeasure: Measure | null;
  }>({ open: false, mode: 'measure', editingMeasure: null });
  const [modelToolDialog, setModelToolDialog] = useState<ModelToolDialogState | null>(null);

  // File & Project Management State
  const [projectId, setProjectId] = useState<string>(() => `proj_${Date.now()}`);
  const [projectName, setProjectName] = useState<string>('Untitled Report');
  const [hasBeenSaved, setHasBeenSaved] = useState<boolean>(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [recentProjects, setRecentProjects] = useState<SavedProjectSummary[]>(() =>
    listSavedProjects()
  );
  const [isSaveAsOpen, setIsSaveAsOpen] = useState<boolean>(false);

  const fileHandleRef = useRef<any>(null);
  const openFileInputRef = useRef<HTMLInputElement | null>(null);
  const skipNextDirtyRef = useRef<boolean>(true);

  // Direct export & file status feedback
  const [exportStatus, setExportStatus] = useState<{
    busy?: boolean;
    message: string;
  } | null>(null);

  const showToast = (message: string, busy = false) => {
    setExportStatus({ message, busy });
    if (!busy) {
      setTimeout(() => setExportStatus(null), 2600);
    }
  };

  // Track unsaved edits when workspace has data or visuals
  useEffect(() => {
    if (skipNextDirtyRef.current) {
      skipNextDirtyRef.current = false;
      return;
    }
    if (activeDataset !== null || pages.some((p) => p.widgets.length > 0)) {
      setHasUnsavedChanges(true);
    }
  }, [activeDataset, pages, filters, showGridlines, pageFit]);

  // Derived active page, visual count, active filter count, and selected widget
  const activePage = useMemo(
    () => pages.find((p) => p.id === activePageId) || pages[0],
    [pages, activePageId]
  );

  const activeWidgets = activePage?.widgets || [];

  const totalVisualCount = useMemo(
    () => pages.reduce((sum, p) => sum + p.widgets.length, 0),
    [pages]
  );

  const activeFilterCount = useMemo(
    () =>
      (filters.dateRange.preset !== 'all' ? 1 : 0) +
      Object.values(filters.categorical).reduce(
        (acc, arr) => acc + (arr.length > 0 ? 1 : 0),
        0
      ) +
      Object.values(filters.metricRanges).reduce(
        (acc, r) => acc + (r.min !== undefined || r.max !== undefined ? 1 : 0),
        0
      ) +
      (filters.searchQuery.trim() ? 1 : 0),
    [filters]
  );

  const selectedWidget = useMemo(
    () => activeWidgets.find((w) => w.id === selectedWidgetId) || null,
    [activeWidgets, selectedWidgetId]
  );

  // Push current pages onto Undo stack before mutating layout/widgets
  const commitPagesChange = (updater: (prev: ReportPage[]) => ReportPage[]) => {
    setPages((prevPages) => {
      const nextPages = updater(prevPages);
      setHistoryPast((past) => [...past.slice(-29), prevPages]);
      setHistoryFuture([]);
      return nextPages;
    });
  };

  const handleUndo = () => {
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    setHistoryPast((past) => past.slice(0, -1));
    setHistoryFuture((future) => [pages, ...future.slice(0, 29)]);
    setPages(previous);
    if (!previous.some((p) => p.id === activePageId)) {
      setActivePageId(previous[0]?.id || 'page_1');
    }
    showToast('Undid last change.');
  };

  const handleRedo = () => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryFuture((future) => future.slice(1));
    setHistoryPast((past) => [...past.slice(-29), pages]);
    setPages(next);
    if (!next.some((p) => p.id === activePageId)) {
      setActivePageId(next[0]?.id || 'page_1');
    }
    showToast('Redid change.');
  };

  const updateActivePageWidgets = (
    updater: (prev: WidgetConfig[]) => WidgetConfig[]
  ) => {
    commitPagesChange((prevPages) =>
      prevPages.map((p) =>
        p.id === activePage.id ? { ...p, widgets: updater(p.widgets) } : p
      )
    );
  };

  // Filtered records
  const filteredRecords = useMemo(() => {
    if (!activeDataset) return [];
    return filterRecords(
      activeDataset.records,
      filters,
      activeDataset.columns,
      activeDataset.defaultDateColumn
    );
  }, [activeDataset, filters]);

  // Open Data Hub on specific tab
  const handleOpenDataHub = (tab: 'paste' | 'upload' | 'schema' | 'table') => {
    setDataHubInitialTab(tab);
    setIsDataManagerOpen(true);
  };

  // Apply imported custom dataset with automatic Executive Overview layout
  const handleApplyCustomDataset = (newDataset: Dataset) => {
    setActiveDataset(newDataset);
    setFilters(INITIAL_FILTERS);
    const starterWidgets = normalizeWidgetsLayout(
      generateTemplateWidgets(newDataset, 'executive'),
      DEFAULT_CANVAS_WIDTH
    );
    setPages([{ id: 'page_1', name: 'Page 1', widgets: starterWidgets }]);
    setHistoryPast([]);
    setHistoryFuture([]);
    setActiveTemplateId('executive');
    setActivePageId('page_1');
    setSelectedWidgetId(starterWidgets[0]?.id || null);
    setWorkspaceView('report');
    if (projectName === 'Untitled Report' && newDataset.name) {
      setProjectName(newDataset.name);
    }
  };

  // One-Click Instant Auto-Dashboard Template Switcher
  const handleApplyTemplate = (
    templateId: DashboardTemplateId,
    canvasWidth?: number
  ) => {
    if (!activeDataset) return;
    const generated = normalizeWidgetsLayout(
      generateTemplateWidgets(activeDataset, templateId),
      canvasWidth || DEFAULT_CANVAS_WIDTH
    );
    updateActivePageWidgets(() => generated);
    setActiveTemplateId(templateId);
    setSelectedWidgetId(generated[0]?.id || null);
    const tplName =
      DASHBOARD_TEMPLATES.find((t) => t.id === templateId)?.name || 'Instant';
    showToast(`Applied "${tplName}" layout (Ctrl+Z to undo).`);
  };

  // Create a blank editable table ("Enter data")
  const handleCreateBlankTable = () => {
    const today = new Date().toISOString().split('T')[0];
    const starterColumns: ColumnMeta[] = [
      { key: 'category', label: 'Category', type: 'string', uniqueValues: ['Item A', 'Item B', 'Item C'] },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'value', label: 'Value', type: 'number', min: 0, max: 0 },
    ];
    const starterRecords: DataRecord[] = [
      { category: 'Item A', date: today, value: 0 },
      { category: 'Item B', date: today, value: 0 },
      { category: 'Item C', date: today, value: 0 },
    ];
    const blankDataset: Dataset = {
      id: `table_${Date.now()}`,
      name: 'Table 1',
      category: 'Manual Entry',
      description: 'User-entered table',
      records: starterRecords,
      columns: starterColumns,
      calculatedFields: [],
      defaultDateColumn: 'date',
      defaultMetricColumn: 'value',
      defaultDimensionColumn: 'category',
    };
    setActiveDataset(blankDataset);
    setFilters(INITIAL_FILTERS);
    setPages([{ id: 'page_1', name: 'Page 1', widgets: [] }]);
    setActivePageId('page_1');
    setSelectedWidgetId(null);
    setWorkspaceView('table');
  };

  // File Management: New Report / Clear Workspace
  const handleNewReport = () => {
    skipNextDirtyRef.current = true;
    setProjectId(`proj_${Date.now()}`);
    setProjectName('Untitled Report');
    setHasBeenSaved(false);
    setHasUnsavedChanges(false);
    setLastSavedAt(null);
    fileHandleRef.current = null;
    setActiveDataset(null);
    setFilters(INITIAL_FILTERS);
    setPages([{ id: 'page_1', name: 'Page 1', widgets: [] }]);
    setHistoryPast([]);
    setHistoryFuture([]);
    setActiveTemplateId(null);
    setActivePageId('page_1');
    setSelectedWidgetId(null);
    setWorkspaceView('report');
  };

  const handleClearWorkspace = () => {
    handleNewReport();
    showToast('Workspace cleared.');
  };

  // File Management: Restore a MavennetProjectFile into workspace state
  const applyLoadedProject = (project: MavennetProjectFile) => {
    skipNextDirtyRef.current = true;
    const safePages =
      project.pages && project.pages.length > 0
        ? project.pages.map((p) => ({
            ...p,
            widgets: normalizeWidgetsLayout(p.widgets || [], DEFAULT_CANVAS_WIDTH),
          }))
        : [{ id: 'page_1', name: 'Page 1', widgets: [] }];
    const resolvedActivePageId = safePages.some((p) => p.id === project.activePageId)
      ? project.activePageId
      : safePages[0].id;
    const resolvedActivePage =
      safePages.find((p) => p.id === resolvedActivePageId) || safePages[0];

    setProjectId(project.id);
    setProjectName(project.projectName);
    setActiveDataset(project.dataset ?? null);
    setPages(safePages);
    setActivePageId(resolvedActivePageId);
    setFilters(project.filters || INITIAL_FILTERS);
    setShowGridlines(project.viewSettings?.showGridlines ?? false);
    setPageFit(project.viewSettings?.pageFit ?? 'fit');
    setPanesVisibility(
      project.viewSettings?.panesVisibility ?? {
        filters: true,
        visualizations: true,
        data: true,
      }
    );
    setSelectedWidgetId(resolvedActivePage.widgets[0]?.id || null);
    setHasBeenSaved(true);
    setHasUnsavedChanges(false);
    setLastSavedAt(project.savedAt);
    setWorkspaceView('report');
    setRecentProjects(listSavedProjects());
  };

  // File Management: Save (Ctrl+S)
  const handleSave = async () => {
    if (!hasBeenSaved && projectName === 'Untitled Report') {
      setIsSaveAsOpen(true);
      return;
    }

    const payload = buildProjectPayload({
      id: projectId,
      projectName,
      dataset: activeDataset,
      pages,
      activePageId: activePage.id,
      filters,
      viewSettings: {
        showGridlines,
        pageFit,
        panesVisibility,
      },
    });

    let wroteToDisk = false;
    if (fileHandleRef.current) {
      wroteToDisk = await writeToFileHandle(fileHandleRef.current, payload);
    }

    const savedToLib = saveProjectToLibrary(payload);
    setRecentProjects(listSavedProjects());
    setHasBeenSaved(true);
    setHasUnsavedChanges(false);
    setLastSavedAt(payload.savedAt);

    if (wroteToDisk) {
      showToast(`Saved "${payload.projectName}" to disk & Recent Reports.`);
    } else if (!hasBeenSaved) {
      downloadProjectFile(payload);
      showToast(`Saved "${payload.projectName}.mds.json".`);
    } else if (savedToLib) {
      showToast(`Saved changes to "${payload.projectName}".`);
    } else {
      downloadProjectFile(payload);
      showToast(`Saved "${payload.projectName}.mds.json".`);
    }
  };

  // File Management: Save As (Ctrl+Shift+S) — supports .pbit, .pbip.zip, and .mds.json
  const handleConfirmSaveAs = async (options: {
    projectName: string;
    format: SaveFileFormat;
    downloadFile: boolean;
    saveToLibrary: boolean;
  }) => {
    const trimmedName = options.projectName.trim() || 'Untitled Report';
    const isRenamingExisting = hasBeenSaved && trimmedName !== projectName;
    const targetId = isRenamingExisting ? `proj_${Date.now()}` : projectId;

    const payload = buildProjectPayload({
      id: targetId,
      projectName: trimmedName,
      dataset: activeDataset,
      pages,
      activePageId: activePage.id,
      filters,
      viewSettings: {
        showGridlines,
        pageFit,
        panesVisibility,
      },
    });

    let diskSaved = false;
    let savedExtLabel = '.mds.json';

    if (options.downloadFile) {
      if (options.format === 'pbit') {
        savedExtLabel = '.pbit';
        showToast('Building Power BI Template (.pbit)...', true);
        diskSaved = await downloadPowerBITemplate({
          projectName: trimmedName,
          dataset: activeDataset,
          pages,
        });
      } else if (options.format === 'pbip') {
        savedExtLabel = '.pbip.zip';
        showToast('Building Power BI Project (.pbip.zip)...', true);
        diskSaved = await downloadPowerBIProjectZip({
          projectName: trimmedName,
          dataset: activeDataset,
          pages,
        });
      } else {
        const { handle, cancelled } = await pickSaveFileHandle(trimmedName);
        if (cancelled) return;
        if (handle) {
          const ok = await writeToFileHandle(handle, payload);
          if (ok) {
            fileHandleRef.current = handle;
            diskSaved = true;
          } else {
            downloadProjectFile(payload);
            diskSaved = true;
          }
        } else {
          downloadProjectFile(payload);
          diskSaved = true;
        }
      }
    }

    let librarySaved = false;
    if (options.saveToLibrary) {
      librarySaved = saveProjectToLibrary(payload);
      setRecentProjects(listSavedProjects());
    }

    setProjectId(targetId);
    setProjectName(trimmedName);
    setHasBeenSaved(true);
    setHasUnsavedChanges(false);
    setLastSavedAt(payload.savedAt);

    if (diskSaved && options.format === 'pbit') {
      showToast(`Saved Power BI Template "${trimmedName}.pbit" — open directly in Power BI Desktop.`);
    } else if (diskSaved && options.format === 'pbip') {
      showToast(`Saved Power BI Project "${trimmedName}.pbip.zip" — extract & open .pbip in Power BI Desktop.`);
    } else if (diskSaved && librarySaved) {
      showToast(`Saved "${trimmedName}${savedExtLabel}" & added to Recent Reports.`);
    } else if (diskSaved) {
      showToast(`Saved "${trimmedName}${savedExtLabel}".`);
    } else if (librarySaved) {
      showToast(`Saved "${trimmedName}" to Recent Reports.`);
    }
  };

  // File Management: Open File (Ctrl+O) & Global Drag-and-Drop — supports .mds.json & Excel/CSV/JSON
  const handleTriggerOpenFile = () => {
    openFileInputRef.current?.click();
  };

  const handleOpenFileObject = async (file: File) => {
    const lower = file.name.toLowerCase();
    const baseName = file.name.replace(/\.(mds\.json|mds|json|xlsx|xls|csv|tsv)$/i, '');

    try {
      if (lower.endsWith('.pbit')) {
        const buffer = await file.arrayBuffer();
        const parsed = await parsePowerBITemplateFile(buffer, file.name);
        if (!parsed) {
          showToast('Could not parse Power BI Template (.pbit) file.');
          return;
        }
        skipNextDirtyRef.current = true;
        fileHandleRef.current = null;
        setProjectId(`proj_${Date.now()}`);
        setProjectName(parsed.projectName);
        setActiveDataset(parsed.dataset);
        setPages(parsed.pages);
        setActivePageId(parsed.pages[0]?.id || 'page_1');
        setSelectedWidgetId(parsed.pages[0]?.widgets[0]?.id || null);
        setFilters(INITIAL_FILTERS);
        setHistoryPast([]);
        setHistoryFuture([]);
        setHasBeenSaved(false);
        setHasUnsavedChanges(false);
        setLastSavedAt(null);
        setWorkspaceView('report');
        showToast(
          `Opened Power BI Template "${file.name}" (${parsed.dataset?.records.length || 0} rows, ${parsed.pages.length} ${parsed.pages.length === 1 ? 'page' : 'pages'}).`
        );
        return;
      }

      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const buffer = await file.arrayBuffer();
        const workbook = parseExcelWorkbook(buffer);
        const firstSheet = workbook.sheetNames[0];
        const records = firstSheet ? workbook.sheets[firstSheet] || [] : [];
        if (records.length === 0) {
          showToast('Excel workbook contained no readable rows.');
          return;
        }
        const columns = inferColumns(records);
        const newDataset: Dataset = {
          id: `excel_${Date.now()}`,
          name: baseName || 'Excel Workbook',
          category: 'Excel Import',
          description: `Imported from ${file.name} (${firstSheet})`,
          records,
          columns,
          calculatedFields: [],
          defaultDateColumn: columns.find((c) => c.type === 'date')?.key,
          defaultMetricColumn: columns.find((c) => c.type === 'number')?.key,
          defaultDimensionColumn: columns.find((c) => c.type === 'string')?.key,
        };
        fileHandleRef.current = null;
        setProjectId(`proj_${Date.now()}`);
        setProjectName(newDataset.name);
        setHasBeenSaved(false);
        setLastSavedAt(null);
        handleApplyCustomDataset(newDataset);
        showToast(`Opened Excel file "${file.name}" (${records.length} rows).`);
        return;
      }

      const text = await file.text();

      if (lower.endsWith('.mds.json') || lower.endsWith('.mds') || lower.endsWith('.json')) {
        const project = parseProjectFileText(text);
        if (project) {
          fileHandleRef.current = null;
          saveProjectToLibrary(project);
          applyLoadedProject(project);
          showToast(`Opened report "${project.projectName}".`);
          return;
        }

        if (lower.endsWith('.mds.json') || lower.endsWith('.mds')) {
          showToast('Unrecognized Mavennet project file.');
          return;
        }

        const records = parseJSON(text);
        if (records.length === 0) {
          showToast('JSON file contained no tabular records.');
          return;
        }
        const columns = inferColumns(records);
        const newDataset: Dataset = {
          id: `json_${Date.now()}`,
          name: baseName || 'JSON Dataset',
          category: 'JSON Import',
          description: `Imported from ${file.name}`,
          records,
          columns,
          calculatedFields: [],
          defaultDateColumn: columns.find((c) => c.type === 'date')?.key,
          defaultMetricColumn: columns.find((c) => c.type === 'number')?.key,
          defaultDimensionColumn: columns.find((c) => c.type === 'string')?.key,
        };
        fileHandleRef.current = null;
        setProjectId(`proj_${Date.now()}`);
        setProjectName(newDataset.name);
        setHasBeenSaved(false);
        setLastSavedAt(null);
        handleApplyCustomDataset(newDataset);
        showToast(`Opened JSON data "${file.name}" (${records.length} rows).`);
        return;
      }

      // CSV / TSV data file
      const records = parseCSV(text);
      if (records.length === 0) {
        showToast('File contained no parseable rows.');
        return;
      }
      const columns = inferColumns(records);
      const newDataset: Dataset = {
        id: `csv_${Date.now()}`,
        name: baseName || 'CSV Dataset',
        category: 'CSV Import',
        description: `Imported from ${file.name}`,
        records,
        columns,
        calculatedFields: [],
        defaultDateColumn: columns.find((c) => c.type === 'date')?.key,
        defaultMetricColumn: columns.find((c) => c.type === 'number')?.key,
        defaultDimensionColumn: columns.find((c) => c.type === 'string')?.key,
      };
      fileHandleRef.current = null;
      setProjectId(`proj_${Date.now()}`);
      setProjectName(newDataset.name);
      setHasBeenSaved(false);
      setLastSavedAt(null);
      handleApplyCustomDataset(newDataset);
      showToast(`Opened "${file.name}" (${records.length} rows).`);
    } catch {
      showToast(`Could not open "${file.name}". Please check the file format.`);
    }
  };

  const handleOpenFileInputChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await handleOpenFileObject(file);
  };

  // Global Window Drag-and-Drop Handlers (drop any file anywhere to open)
  const isFileDragEvent = (e: React.DragEvent) =>
    Array.from(e.dataTransfer?.types || []).includes('Files');

  const handleWindowDragEnter = (e: React.DragEvent) => {
    if (!isFileDragEvent(e)) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsGlobalFileDragOver(true);
  };

  const handleWindowDragOver = (e: React.DragEvent) => {
    if (!isFileDragEvent(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleWindowDragLeave = (e: React.DragEvent) => {
    if (!isFileDragEvent(e)) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsGlobalFileDragOver(false);
    }
  };

  const handleWindowDrop = async (e: React.DragEvent) => {
    if (!isFileDragEvent(e)) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsGlobalFileDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await handleOpenFileObject(file);
    }
  };

  // File Management: Recent Saved Reports
  const handleOpenRecentProject = (id: string) => {
    const project = loadProjectFromLibrary(id);
    if (!project) {
      showToast('Saved report could not be found.');
      setRecentProjects(listSavedProjects());
      return;
    }
    fileHandleRef.current = null;
    applyLoadedProject(project);
    showToast(`Opened "${project.projectName}".`);
  };

  const handleDeleteRecentProject = (id: string) => {
    deleteProjectFromLibrary(id);
    setRecentProjects(listSavedProjects());
    showToast('Removed report from Recent Saved Reports.');
  };

  // Keyboard shortcuts: Ctrl+S, Ctrl+Shift+S, Ctrl+O, Ctrl+Z (Undo), Ctrl+Y / Ctrl+Shift+Z (Redo)
  const saveShortcutRef = useRef<() => void>(() => {});
  saveShortcutRef.current = () => {
    void handleSave();
  };
  const undoShortcutRef = useRef<() => void>(() => {});
  undoShortcutRef.current = handleUndo;
  const redoShortcutRef = useRef<() => void>(() => {});
  redoShortcutRef.current = handleRedo;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      const target = e.target as HTMLElement | null;
      const isTextField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (key === 's') {
        e.preventDefault();
        if (e.shiftKey) {
          setIsSaveAsOpen(true);
        } else {
          saveShortcutRef.current();
        }
      } else if (key === 'o') {
        e.preventDefault();
        openFileInputRef.current?.click();
      } else if (key === 'z' && !isTextField) {
        e.preventDefault();
        if (e.shiftKey) {
          redoShortcutRef.current();
        } else {
          undoShortcutRef.current();
        }
      } else if (key === 'y' && !isTextField) {
        e.preventDefault();
        redoShortcutRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Update records (live table / spreadsheet)
  const handleUpdateActiveRecords = (updatedRecords: DataRecord[]) => {
    if (!activeDataset) return;
    const baseCols = activeDataset.columns.filter((c) => !c.isCalculated);
    const cleaned = cleanAndCoerceRecords(updatedRecords, baseCols, {
      trimWhitespace: false,
      removeDuplicates: false,
      fillEmptyNumbersWithZero: false,
    });
    const enriched = applyCalculatedFields(
      cleaned.records,
      cleaned.columns,
      activeDataset.calculatedFields || []
    );

    setActiveDataset({
      ...activeDataset,
      records: enriched.records,
      columns: enriched.columns,
    });
  };

  // Add a new column from Table View
  const handleAddColumn = (colLabel: string) => {
    if (!activeDataset) return;
    const baseKey = colLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const key = activeDataset.columns.some((c) => c.key === baseKey)
      ? `${baseKey}_${Date.now().toString().slice(-3)}`
      : baseKey || `col_${Date.now()}`;

    const newCol: ColumnMeta = {
      key,
      label: colLabel,
      type: 'string',
      uniqueValues: [],
    };
    const nextRecords = activeDataset.records.map((r) => ({ ...r, [key]: '' }));
    setActiveDataset({
      ...activeDataset,
      columns: [...activeDataset.columns, newCol],
      records: nextRecords,
    });
  };

  // Update column schema (Model view / Transform studio)
  const handleUpdateActiveSchema = (
    updatedColumns: ColumnMeta[],
    cleaning?: DataCleaningOptions
  ) => {
    if (!activeDataset) return;
    const baseCols = updatedColumns.filter((c) => !c.isCalculated);
    const cleaned = cleanAndCoerceRecords(
      activeDataset.records,
      baseCols,
      cleaning || {
        trimWhitespace: false,
        removeDuplicates: false,
        fillEmptyNumbersWithZero: false,
      }
    );

    const nextCalcFields = (activeDataset.calculatedFields || []).map((f) => {
      const colOverride = updatedColumns.find((c) => c.key === f.key);
      if (!colOverride) return f;
      return {
        ...f,
        label: colOverride.label,
        isCurrency: colOverride.isCurrency,
        isPercentage: colOverride.isPercentage,
      };
    });

    const enriched = applyCalculatedFields(
      cleaned.records,
      cleaned.columns,
      nextCalcFields
    );

    setActiveDataset({
      ...activeDataset,
      records: enriched.records,
      columns: enriched.columns,
      calculatedFields: nextCalcFields,
      defaultDateColumn:
        enriched.columns.find((c) => c.type === 'date')?.key ||
        activeDataset.defaultDateColumn,
    });
  };

  // Update calculated fields
  const handleUpdateCalculatedFields = (nextFields: CalculatedField[]) => {
    if (!activeDataset) return;
    const oldCalcKeys = new Set(
      (activeDataset.calculatedFields || []).map((f) => f.key)
    );
    const nextCalcKeys = new Set(nextFields.map((f) => f.key));

    const cleanedRecords = activeDataset.records.map((row) => {
      const copy = { ...row };
      oldCalcKeys.forEach((k) => {
        if (!nextCalcKeys.has(k)) delete copy[k];
      });
      return copy;
    });

    const baseCols = activeDataset.columns.filter((c) => !c.isCalculated);
    const enriched = applyCalculatedFields(cleanedRecords, baseCols, nextFields);

    setActiveDataset({
      ...activeDataset,
      records: enriched.records,
      columns: enriched.columns,
      calculatedFields: nextFields,
    });
  };

  // Update DAX Measures
  const handleUpdateMeasures = (nextMeasures: Measure[]) => {
    if (!activeDataset) return;
    setActiveDataset({
      ...activeDataset,
      measures: nextMeasures,
    });
    showToast(
      `Saved DAX measures (${nextMeasures.length} measure${nextMeasures.length === 1 ? '' : 's'} in model).`
    );
  };

  // Refresh / Incremental Refresh data model (re-executes Power Query + Calculated Columns)
  const handleRefreshModel = () => {
    if (!activeDataset) return;
    const baseSource =
      activeDataset.sourceRecords && activeDataset.sourceRecords.length > 0
        ? activeDataset.sourceRecords
        : activeDataset.records;
    const pqResult = runQueryPipeline(baseSource, activeDataset.querySteps || []);
    // Preserve column metadata flags (isHidden, defaultAggregation, label)
    const mergedCols = pqResult.columns.map((c) => {
      const prev = activeDataset.columns.find((p) => p.key === c.key);
      if (!prev) return c;
      return {
        ...c,
        label: prev.label,
        isHidden: prev.isHidden,
        defaultAggregation: prev.defaultAggregation,
      };
    });
    const enriched = applyCalculatedFields(
      pqResult.records,
      mergedCols,
      activeDataset.calculatedFields || []
    );
    setActiveDataset({
      ...activeDataset,
      records: enriched.records,
      columns: enriched.columns,
    });
    showToast(`Refreshed "${activeDataset.name}" (${enriched.records.length} rows).`);
  };

  // Manage default column aggregations (Data Pane -> Manage aggregations)
  const handleSaveAggregations = (updates: Record<string, AggregationType | 'none'>) => {
    if (!activeDataset) return;
    setActiveDataset({
      ...activeDataset,
      columns: activeDataset.columns.map((c) =>
        updates[c.key] ? { ...c, defaultAggregation: updates[c.key] } : c
      ),
    });
    showToast('Updated default column summarizations.');
  };

  // Calendar Options: auto-generate Date Hierarchy columns (Year, Quarter, Month, etc.)
  const handleGenerateCalendarColumns = (params: {
    dateColumnKey: string;
    parts: ('year' | 'quarter' | 'month_name' | 'month_number' | 'year_month' | 'day_of_week')[];
  }) => {
    if (!activeDataset || params.parts.length === 0) return;
    const { dateColumnKey, parts } = params;
    const monthNames = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
    const weekdayNames = [
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
    ];

    const partDefs: Record<
      'year' | 'quarter' | 'month_name' | 'month_number' | 'year_month' | 'day_of_week',
      { suffix: string; label: string; extract: (d: Date) => string | number }
    > = {
      year: { suffix: 'year', label: 'Year', extract: (d) => d.getFullYear() },
      quarter: {
        suffix: 'quarter',
        label: 'Quarter',
        extract: (d) => `Q${Math.floor(d.getMonth() / 3) + 1}`,
      },
      month_name: {
        suffix: 'month',
        label: 'Month',
        extract: (d) => monthNames[d.getMonth()],
      },
      month_number: {
        suffix: 'month_num',
        label: 'Month Number',
        extract: (d) => d.getMonth() + 1,
      },
      year_month: {
        suffix: 'year_month',
        label: 'Year-Month',
        extract: (d) =>
          `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      },
      day_of_week: {
        suffix: 'day_of_week',
        label: 'Day of Week',
        extract: (d) => weekdayNames[d.getDay()],
      },
    };

    const nextRecords = activeDataset.records.map((rec) => {
      const copy = { ...rec };
      const raw = rec[dateColumnKey];
      const dt = raw ? new Date(String(raw)) : null;
      const valid = dt && !isNaN(dt.getTime());
      parts.forEach((p) => {
        const def = partDefs[p];
        const colKey = `${dateColumnKey}_${def.suffix}`;
        copy[colKey] = valid ? def.extract(dt!) : '';
      });
      return copy;
    });

    const inferred = inferColumns(nextRecords, activeDataset.columns).map((col) => {
      const matchedPart = parts.find(
        (p) => col.key === `${dateColumnKey}_${partDefs[p].suffix}`
      );
      if (matchedPart) {
        return {
          ...col,
          label: partDefs[matchedPart].label,
          defaultAggregation:
            col.type === 'number' ? ('none' as const) : col.defaultAggregation,
        };
      }
      return col;
    });

    setActiveDataset({
      ...activeDataset,
      records: nextRecords,
      columns: inferred,
    });
    showToast(
      `Generated ${parts.length} calendar hierarchy column${parts.length === 1 ? '' : 's'} from "${dateColumnKey}".`
    );
  };

  // Rename Table, Column, or Measure from Data Pane context menu
  const handleRenameTarget = (params: {
    targetType: 'table' | 'column' | 'measure';
    targetId: string;
    newName: string;
  }) => {
    if (!activeDataset) return;
    const clean = params.newName.trim();
    if (!clean) return;

    if (params.targetType === 'table') {
      setActiveDataset({ ...activeDataset, name: clean });
      showToast(`Renamed table to "${clean}".`);
    } else if (params.targetType === 'column') {
      setActiveDataset({
        ...activeDataset,
        columns: activeDataset.columns.map((c) =>
          c.key === params.targetId ? { ...c, label: clean } : c
        ),
        calculatedFields: (activeDataset.calculatedFields || []).map((f) =>
          f.key === params.targetId ? { ...f, label: clean } : f
        ),
      });
      showToast(`Renamed column to "${clean}".`);
    } else if (params.targetType === 'measure') {
      setActiveDataset({
        ...activeDataset,
        measures: (activeDataset.measures || []).map((m) =>
          m.key === params.targetId ? { ...m, name: clean } : m
        ),
      });
      showToast(`Renamed measure to "${clean}".`);
    }
  };

  // Hide / Unhide individual column or measure
  const handleToggleHideItem = (targetType: 'column' | 'measure', key: string) => {
    if (!activeDataset) return;
    if (targetType === 'column') {
      setActiveDataset({
        ...activeDataset,
        columns: activeDataset.columns.map((c) =>
          c.key === key ? { ...c, isHidden: !c.isHidden } : c
        ),
      });
    } else {
      setActiveDataset({
        ...activeDataset,
        measures: (activeDataset.measures || []).map((m) =>
          m.key === key ? { ...m, isHidden: !m.isHidden } : m
        ),
      });
    }
  };

  // Unhide all hidden fields and measures
  const handleUnhideAll = () => {
    if (!activeDataset) return;
    setActiveDataset({
      ...activeDataset,
      columns: activeDataset.columns.map((c) => ({ ...c, isHidden: false })),
      measures: (activeDataset.measures || []).map((m) => ({ ...m, isHidden: false })),
    });
    showToast('All hidden fields and measures are now visible.');
  };

  // Delete Table, Column, Calculated Column, or Measure from Model
  const handleDeleteModelItem = (
    targetType: 'table' | 'column' | 'measure',
    key: string
  ) => {
    if (!activeDataset) return;
    if (targetType === 'table') {
      handleClearWorkspace();
      return;
    }
    if (targetType === 'measure') {
      setActiveDataset({
        ...activeDataset,
        measures: (activeDataset.measures || []).filter((m) => m.key !== key),
      });
      showToast('Deleted measure from model.');
      return;
    }
    // Delete column (either calculated or regular)
    const nextCalc = (activeDataset.calculatedFields || []).filter((f) => f.key !== key);
    const nextCols = activeDataset.columns.filter((c) => c.key !== key);
    const nextRecs = activeDataset.records.map((r) => {
      const copy = { ...r };
      delete copy[key];
      return copy;
    });
    setActiveDataset({
      ...activeDataset,
      columns: nextCols,
      records: nextRecs,
      calculatedFields: nextCalc,
    });
    showToast('Deleted column from model.');
  };

  // Apply non-destructive Power Query transformation pipeline
  const handleApplyPowerQueryTransformation = (payload: {
    queryName: string;
    queryDescription?: string;
    sourceRecords: DataRecord[];
    querySteps: QueryStep[];
    queryParameters: QueryParameter[];
    transformedRecords: DataRecord[];
    transformedColumns: ColumnMeta[];
  }) => {
    if (!activeDataset) return;
    const {
      queryName,
      queryDescription,
      sourceRecords,
      querySteps,
      queryParameters,
      transformedRecords,
      transformedColumns,
    } = payload;

    // Safely re-apply existing calculated fields if their referenced columns still exist
    const existingCalcFields = activeDataset.calculatedFields || [];
    let finalRecords = transformedRecords;
    let finalColumns = transformedColumns;
    let survivingCalcFields = existingCalcFields;

    if (existingCalcFields.length > 0) {
      const validColKeys = new Set(transformedColumns.map((c) => c.key));
      survivingCalcFields = existingCalcFields.filter((cf) => {
        const refs = cf.formula.match(/\[([^\]]+)\]/g) || [];
        return refs.every((ref) => validColKeys.has(ref.slice(1, -1)));
      });
      if (survivingCalcFields.length > 0) {
        const enriched = applyCalculatedFields(
          transformedRecords,
          transformedColumns,
          survivingCalcFields
        );
        finalRecords = enriched.records;
        finalColumns = enriched.columns;
      }
    }

    const nextDateCol = finalColumns.find((c) => c.type === 'date')?.key;
    const nextMetricCol = finalColumns.find((c) => c.type === 'number')?.key;
    const nextDimCol = finalColumns.find((c) => c.type === 'string')?.key;

    setActiveDataset({
      ...activeDataset,
      name: queryName || activeDataset.name,
      description: queryDescription ?? activeDataset.description,
      records: finalRecords,
      columns: finalColumns,
      sourceRecords,
      querySteps,
      queryParameters,
      calculatedFields: survivingCalcFields,
      defaultDateColumn: nextDateCol,
      defaultMetricColumn: nextMetricCol,
      defaultDimensionColumn: nextDimCol,
    });
    setFilters(INITIAL_FILTERS);
    showToast(
      `Applied ${querySteps.length} Power Query step${
        querySteps.length === 1 ? '' : 's'
      } (${finalRecords.length} rows, ${finalColumns.length} cols).`
    );
  };

  // Quick-insert a new visual from Ribbon or Visualizations gallery
  const handleQuickInsertVisual = (chartType: ChartType) => {
    if (!activeDataset) return;
    const numCols = activeDataset.columns.filter((c) => c.type === 'number');
    const catCols = activeDataset.columns.filter(
      (c) => c.type === 'string' || c.type === 'boolean'
    );
    const dateCol = activeDataset.columns.find((c) => c.type === 'date');

    const primaryMetric = numCols[0]?.key || '__count__';
    const secondMetric = numCols[1]?.key || primaryMetric;
    const isTrend = chartType === 'line' || chartType === 'area';
    const primaryDim =
      isTrend && dateCol
        ? dateCol.key
        : catCols[0]?.key || dateCol?.key || activeDataset.columns[0]?.key || '';
    const secondaryDim =
      chartType === 'stacked_bar' || chartType === 'heatmap'
        ? catCols.find((c) => c.key !== primaryDim)?.key
        : undefined;

    const metricLabel = numCols[0]?.label || 'Count';
    const dimLabel =
      activeDataset.columns.find((c) => c.key === primaryDim)?.label || primaryDim;

    const newWidget: WidgetConfig = {
      id: `widget_${Date.now()}`,
      title:
        chartType === 'kpi'
          ? `Total ${metricLabel}`
          : chartType === 'scatter'
          ? `${numCols[0]?.label || 'X'} vs ${numCols[1]?.label || 'Y'}`
          : `${metricLabel} by ${dimLabel}`,
      chartType,
      colSpan: chartType === 'kpi' ? 4 : chartType === 'table' ? 12 : 6,
      dimension: primaryDim,
      secondaryDimension: secondaryDim,
      metric: chartType === 'scatter' ? secondMetric : primaryMetric,
      xMetric: chartType === 'scatter' ? primaryMetric : undefined,
      zMetric: chartType === 'scatter' ? numCols[2]?.key : undefined,
      dateGranularity:
        isTrend && dateCol && primaryDim === dateCol.key ? 'month' : 'raw',
      aggregation: primaryMetric === '__count__' ? 'count' : 'sum',
      colorPalette: 'mavennet',
      limit: 10,
      sortBy: isTrend && dateCol ? 'label_asc' : 'value_desc',
      showGrid: true,
      showLegend: true,
      prefix: numCols[0]?.isCurrency ? '$' : '',
      suffix: numCols[0]?.isPercentage ? '%' : '',
    };

    updateActivePageWidgets((prev) => [
      ...prev,
      placeNewWidget(prev, newWidget, DEFAULT_CANVAS_WIDTH),
    ]);
    setSelectedWidgetId(newWidget.id);
    setWorkspaceView('report');
  };

  // Clicking a field or DAX Measure in the right-hand Data pane
  const handleFieldClick = (colKey: string) => {
    if (!activeDataset) return;

    // Handle clicking a DAX Measure
    if (isMeasureKey(colKey)) {
      const measure = findMeasureByKey(activeDataset.measures || [], colKey);
      if (!measure) return;

      if (selectedWidget) {
        handleUpdateWidget({
          ...selectedWidget,
          metric: measure.key,
          prefix: measure.format === 'currency' ? '$' : '',
          suffix: measure.format === 'percentage' ? '%' : '',
        });
        return;
      }

      const catCol = activeDataset.columns.find(
        (c) => c.type === 'string' || c.type === 'date'
      );
      const newKpi: WidgetConfig = {
        id: `widget_${Date.now()}`,
        title: measure.name,
        chartType: 'kpi',
        colSpan: 4,
        dimension: catCol?.key || activeDataset.columns[0]?.key || '',
        metric: measure.key,
        aggregation: 'sum',
        colorPalette: 'mavennet',
        prefix: measure.format === 'currency' ? '$' : '',
        suffix: measure.format === 'percentage' ? '%' : '',
      };
      updateActivePageWidgets((prev) => [
        ...prev,
        placeNewWidget(prev, newKpi, DEFAULT_CANVAS_WIDTH),
      ]);
      setSelectedWidgetId(newKpi.id);
      setWorkspaceView('report');
      return;
    }

    const col = activeDataset.columns.find((c) => c.key === colKey);
    if (!col) return;

    const resolvedAgg: AggregationType =
      col.defaultAggregation && col.defaultAggregation !== 'none'
        ? col.defaultAggregation
        : 'sum';

    if (selectedWidget) {
      if (col.type === 'number' && col.defaultAggregation !== 'none') {
        handleUpdateWidget({
          ...selectedWidget,
          metric: col.key,
          aggregation: resolvedAgg,
          prefix: col.isCurrency ? '$' : '',
          suffix: col.isPercentage ? '%' : '',
        });
      } else {
        handleUpdateWidget({
          ...selectedWidget,
          dimension: col.key,
          dateGranularity: col.type === 'date' ? 'month' : 'raw',
          sortBy: col.type === 'date' ? 'label_asc' : selectedWidget.sortBy,
        });
      }
      return;
    }

    // No visual selected -> quick-create one tailored to the field type
    const numCol = activeDataset.columns.find((c) => c.type === 'number');
    const catCol = activeDataset.columns.find((c) => c.type === 'string' || c.type === 'date');
    const newWidget: WidgetConfig =
      col.type === 'number' && col.defaultAggregation !== 'none'
        ? {
            id: `widget_${Date.now()}`,
            title: `${col.label}`,
            chartType: 'kpi',
            colSpan: 4,
            dimension: catCol?.key || col.key,
            metric: col.key,
            aggregation: resolvedAgg,
            colorPalette: 'mavennet',
            prefix: col.isCurrency ? '$' : '',
            suffix: col.isPercentage ? '%' : '',
          }
        : {
            id: `widget_${Date.now()}`,
            title: `${numCol?.label || 'Count'} by ${col.label}`,
            chartType: col.type === 'date' ? 'line' : 'bar',
            colSpan: 6,
            dimension: col.key,
            dateGranularity: col.type === 'date' ? 'month' : 'raw',
            metric: numCol?.key || '__count__',
            aggregation: numCol ? 'sum' : 'count',
            colorPalette: 'mavennet',
            sortBy: col.type === 'date' ? 'label_asc' : 'value_desc',
            showGrid: true,
            showLegend: true,
            prefix: numCol?.isCurrency ? '$' : '',
            suffix: numCol?.isPercentage ? '%' : '',
          };

    updateActivePageWidgets((prev) => [
      ...prev,
      placeNewWidget(prev, newWidget, DEFAULT_CANVAS_WIDTH),
    ]);
    setSelectedWidgetId(newWidget.id);
    setWorkspaceView('report');
  };

  // Widget CRUD
  const handleSaveWidget = (savedWidget: WidgetConfig) => {
    updateActivePageWidgets((prev) => {
      const exists = prev.some((w) => w.id === savedWidget.id);
      if (exists) {
        return prev.map((w) => (w.id === savedWidget.id ? savedWidget : w));
      }
      const positioned = hasExplicitGeometry(savedWidget)
        ? { ...savedWidget, zIndex: savedWidget.zIndex ?? getNextZIndex(prev) }
        : placeNewWidget(prev, savedWidget, DEFAULT_CANVAS_WIDTH);
      return [...prev, positioned];
    });
    setSelectedWidgetId(savedWidget.id);
    setWorkspaceView('report');
  };

  const handleUpdateWidget = (updatedWidget: WidgetConfig) => {
    updateActivePageWidgets((prev) =>
      prev.map((w) => (w.id === updatedWidget.id ? updatedWidget : w))
    );
  };

  const handleDeleteWidget = (widgetId: string) => {
    updateActivePageWidgets((prev) => prev.filter((w) => w.id !== widgetId));
    if (selectedWidgetId === widgetId) setSelectedWidgetId(null);
  };

  const handleDuplicateWidget = (widgetToDup: WidgetConfig) => {
    const dupId = `widget_${Date.now()}`;
    const dupBase: WidgetConfig = {
      ...widgetToDup,
      id: dupId,
      title: `${widgetToDup.title} (Copy)`,
    };
    updateActivePageWidgets((prev) => [
      ...prev,
      placeDuplicatedWidget(prev, widgetToDup, dupBase, DEFAULT_CANVAS_WIDTH),
    ]);
    setSelectedWidgetId(dupId);
  };

  const handleQuickChartTypeChange = (widgetId: string, newType: ChartType) => {
    updateActivePageWidgets((prev) =>
      prev.map((w) => (w.id === widgetId ? { ...w, chartType: newType } : w))
    );
  };

  const handleDateGranularityChange = (
    widgetId: string,
    granularity: DateGranularity
  ) => {
    updateActivePageWidgets((prev) =>
      prev.map((w) =>
        w.id === widgetId
          ? { ...w, dateGranularity: granularity, sortBy: 'label_asc' }
          : w
      )
    );
  };

  // Direct On-Canvas Editing: inline title rename, freeform move/resize, layering, and auto-tidy
  const handleRenameWidgetTitle = (widgetId: string, newTitle: string) => {
    updateActivePageWidgets((prev) =>
      prev.map((w) => (w.id === widgetId ? { ...w, title: newTitle } : w))
    );
  };

  const handleUpdateWidgetGeometry = (
    widgetId: string,
    patch: Partial<WidgetRect> & { lockAspectRatio?: boolean }
  ) => {
    updateActivePageWidgets((prev) => {
      const normalized = normalizeWidgetsLayout(prev, DEFAULT_CANVAS_WIDTH);
      const nextZ = getNextZIndex(normalized);
      return normalized.map((w) => {
        if (w.id !== widgetId) return w;
        const nextWidth = patch.width ?? w.width;
        return {
          ...w,
          ...patch,
          colSpan:
            typeof nextWidth === 'number'
              ? colSpanFromWidth(nextWidth, DEFAULT_CANVAS_WIDTH)
              : w.colSpan,
          zIndex:
            patch.x !== undefined ||
            patch.y !== undefined ||
            patch.width !== undefined ||
            patch.height !== undefined
              ? nextZ
              : w.zIndex,
        };
      });
    });
  };

  const handleAutoTidyLayout = (canvasWidth: number) => {
    updateActivePageWidgets((prev) => tidyWidgetsLayout(prev, canvasWidth));
    showToast('Auto-arranged visuals cleanly (Ctrl+Z to undo).');
  };

  const handleBringWidgetToFront = (widgetId: string) => {
    updateActivePageWidgets((prev) => {
      const nextZ = getNextZIndex(prev);
      return prev.map((w) => (w.id === widgetId ? { ...w, zIndex: nextZ } : w));
    });
  };

  const handleSendWidgetToBack = (widgetId: string) => {
    updateActivePageWidgets((prev) => {
      const minZ = getMinZIndex(prev);
      return prev.map((w) => (w.id === widgetId ? { ...w, zIndex: minZ } : w));
    });
  };

  // Interactive cross-filtering from chart clicks
  const handleInteractiveFilterSelect = (dimensionKey: string, value: string) => {
    const currentList = filters.categorical[dimensionKey] || [];
    const updated = currentList.includes(value)
      ? currentList.filter((item) => item !== value)
      : [...currentList, value];

    const nextCat = { ...filters.categorical };
    if (updated.length === 0) delete nextCat[dimensionKey];
    else nextCat[dimensionKey] = updated;

    setFilters({ ...filters, categorical: nextCat });
  };

  // Report Page Tabs handlers
  const handleAddPage = () => {
    const nextPage = createEmptyPage(pages.length + 1);
    setPages((prev) => [...prev, nextPage]);
    setActivePageId(nextPage.id);
    setSelectedWidgetId(null);
    setWorkspaceView('report');
  };

  const handleDeletePage = (pageId: string) => {
    if (pages.length <= 1) return;
    const remaining = pages.filter((p) => p.id !== pageId);
    setPages(remaining);
    if (activePageId === pageId) {
      setActivePageId(remaining[0].id);
      setSelectedWidgetId(null);
    }
  };

  const handleCommitRenamePage = () => {
    if (!renamingPageId) return;
    const cleaned = renameDraft.trim();
    if (cleaned) {
      setPages((prev) =>
        prev.map((p) => (p.id === renamingPageId ? { ...p, name: cleaned } : p))
      );
    }
    setRenamingPageId(null);
  };

  // Direct Ribbon / File Menu Export Handlers
  const ensureReportView = async (): Promise<void> => {
    if (workspaceView !== 'report') {
      setWorkspaceView('report');
      await new Promise((resolve) => setTimeout(resolve, 220));
    }
  };

  const resolvedReportTitle = activeDataset
    ? `${activeDataset.name} — ${activePage.name}`
    : `${projectName} — ${activePage.name}`;

  const handleDirectExportPBIT = async (): Promise<boolean> => {
    showToast('Building Power BI Template (.pbit)...', true);
    const ok = await downloadPowerBITemplate({
      projectName,
      dataset: activeDataset,
      pages,
    });
    showToast(
      ok
        ? `Power BI Template "${projectName}.pbit" saved — open directly in Power BI Desktop.`
        : 'Could not generate Power BI Template (.pbit).',
      false
    );
    return ok;
  };

  const handleDirectExportPBIP = async (): Promise<boolean> => {
    showToast('Building Power BI Project (.pbip.zip)...', true);
    const ok = await downloadPowerBIProjectZip({
      projectName,
      dataset: activeDataset,
      pages,
    });
    showToast(
      ok
        ? `Power BI Project "${projectName}.pbip.zip" saved — extract & open .pbip in Power BI Desktop.`
        : 'Could not generate Power BI Project (.pbip.zip).',
      false
    );
    return ok;
  };

  const handleDirectExportPDF = async () => {
    showToast('Generating offline PDF report...', true);
    await ensureReportView();
    const ok = await exportDashboardAsPDF({
      dashboardElementId: 'dashboard-content-area',
      datasetName: resolvedReportTitle,
      filters,
      columns: activeDataset?.columns || [],
      totalRecordsCount: activeDataset?.records.length || 0,
      filteredRecordsCount: filteredRecords.length,
    });
    showToast(ok ? 'PDF report exported.' : 'Could not export PDF.', false);
  };

  const handleDirectExportPNG = async () => {
    showToast('Capturing report canvas PNG...', true);
    await ensureReportView();
    const ok = await exportElementAsPNG(
      'dashboard-content-area',
      `${resolvedReportTitle}_report_page`
    );
    showToast(ok ? 'Report PNG exported.' : 'Could not export PNG.', false);
  };

  const handleDirectExportExcel = () => {
    if (filteredRecords.length === 0) {
      showToast('Load data with at least 1 row to export Excel (.xlsx).');
      return;
    }
    const ok = downloadExcel(
      filteredRecords,
      `${activeDataset?.name || projectName}_export.xlsx`,
      activePage.name
    );
    showToast(ok ? `Excel workbook exported (${filteredRecords.length} rows).` : 'Could not export Excel.');
  };

  const handleDirectExportCSV = () => {
    if (filteredRecords.length === 0) {
      showToast('Load data with at least 1 row to export CSV.');
      return;
    }
    const ok = downloadCSV(
      filteredRecords,
      `${activeDataset?.name || projectName}_export.csv`
    );
    showToast(ok ? `Filtered CSV exported (${filteredRecords.length} rows).` : 'Could not export CSV.');
  };

  const handleDirectExportJSON = () => {
    if (filteredRecords.length === 0) {
      showToast('Load data with at least 1 row to export JSON.');
      return;
    }
    const ok = downloadJSON(
      filteredRecords,
      `${activeDataset?.name || projectName}_export.json`
    );
    showToast(ok ? `Filtered JSON exported (${filteredRecords.length} rows).` : 'Could not export JSON.');
  };

  const handlePrintReport = async () => {
    await ensureReportView();
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const leftRailItems: { id: WorkspaceView; label: string; icon: React.ReactNode }[] = [
    { id: 'report', label: 'Report view', icon: <BarChart3 className="w-[18px] h-[18px]" /> },
    { id: 'table', label: 'Table view', icon: <TableIcon className="w-[18px] h-[18px]" /> },
    { id: 'model', label: 'Model view', icon: <GitFork className="w-[18px] h-[18px]" /> },
  ];

  return (
    <div
      onDragEnter={handleWindowDragEnter}
      onDragOver={handleWindowDragOver}
      onDragLeave={handleWindowDragLeave}
      onDrop={handleWindowDrop}
      className="studio-shell relative h-screen w-screen flex flex-col overflow-hidden bg-[#F3F2F1] text-[#252423] font-sans"
    >
      {/* Hidden native file input for Open File (.pbit, .mds.json projects & spreadsheets/CSV/JSON) */}
      <input
        ref={openFileInputRef}
        type="file"
        accept=".pbit,.mds.json,.mds,.json,.xlsx,.xls,.csv,.tsv"
        onChange={handleOpenFileInputChange}
        className="hidden"
      />

      {/* Global Drag-and-Drop Overlay */}
      {isGlobalFileDragOver && (
        <div className="fixed inset-0 z-[60] bg-[#252423]/55 backdrop-blur-[2px] flex items-center justify-center p-6 pointer-events-none no-export">
          <div className="bg-white border-2 border-dashed border-[#E05E10] rounded-xl shadow-2xl px-10 py-9 max-w-md w-full text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#FFF3EB] flex items-center justify-center text-[#E05E10]">
              <UploadCloud className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-[#252423]">
              Drop your file to open
            </h3>
            <p className="text-xs text-[#605E5C]">
              Supports Power BI Templates (.pbit), Excel (.xlsx, .xls), CSV, TSV, JSON data, and Mavennet reports (.mds.json)
            </p>
          </div>
        </div>
      )}

      {/* Top Navigation: Simple Mode Top Bar OR Full Studio Mode Ribbon */}
      {uiMode === 'simple' ? (
        <SimpleTopBar
          activeDataset={activeDataset}
          projectName={projectName}
          hasUnsavedChanges={hasUnsavedChanges}
          lastSavedAt={lastSavedAt}
          recentProjects={recentProjects}
          filters={filters}
          filteredCount={filteredRecords.length}
          activeFilterCount={activeFilterCount}
          showFilterDrawer={showSimpleFilters}
          canUndo={historyPast.length > 0}
          canRedo={historyFuture.length > 0}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onSwitchToStudio={() => setUiMode('studio')}
          onSearchChange={(q) => setFilters({ ...filters, searchQuery: q })}
          onToggleFilterDrawer={() => setShowSimpleFilters((prev) => !prev)}
          onNewReport={handleNewReport}
          onOpenFile={handleTriggerOpenFile}
          onSave={handleSave}
          onSaveAs={() => setIsSaveAsOpen(true)}
          onSavePowerBITemplate={() => {
            void handleDirectExportPBIT();
          }}
          onSavePowerBIProject={() => {
            void handleDirectExportPBIP();
          }}
          onOpenRecentProject={handleOpenRecentProject}
          onDeleteRecentProject={handleDeleteRecentProject}
          onOpenDataHub={handleOpenDataHub}
          onOpenWidgetEditor={() => {
            if (!activeDataset) return;
            setEditingWidget(null);
            setIsWidgetEditorOpen(true);
          }}
          onOpenPowerQuery={() => {
            if (activeDataset) setIsPowerQueryOpen(true);
          }}
          onOpenFormulaBuilder={() => {
            if (activeDataset) setIsFormulaBuilderOpen(true);
          }}
          onOpenMeasureEditor={(mode) => {
            if (activeDataset) {
              setMeasureModalState({ open: true, mode, editingMeasure: null });
            }
          }}
          onOpenExportModal={() => setIsExportOpen(true)}
        />
      ) : (
        <PowerBIRibbon
          activeDataset={activeDataset}
          projectName={projectName}
          hasUnsavedChanges={hasUnsavedChanges}
          lastSavedAt={lastSavedAt}
          recentProjects={recentProjects}
          activeTab={activeRibbonTab}
          onTabChange={setActiveRibbonTab}
          isCollapsed={isRibbonCollapsed}
          onToggleCollapse={() => setIsRibbonCollapsed(!isRibbonCollapsed)}
          filters={filters}
          filteredCount={filteredRecords.length}
          onSearchChange={(q) => setFilters({ ...filters, searchQuery: q })}
          onResetFilters={() => setFilters(INITIAL_FILTERS)}
          onNewReport={handleNewReport}
          onOpenFile={handleTriggerOpenFile}
          onSave={handleSave}
          onSaveAs={() => setIsSaveAsOpen(true)}
          onOpenRecentProject={handleOpenRecentProject}
          onDeleteRecentProject={handleDeleteRecentProject}
          onOpenDataHub={handleOpenDataHub}
          onCreateBlankTable={handleCreateBlankTable}
          onClearWorkspace={handleClearWorkspace}
          onOpenWidgetEditor={() => {
            if (!activeDataset) return;
            setEditingWidget(null);
            setIsWidgetEditorOpen(true);
          }}
          onQuickInsertVisual={handleQuickInsertVisual}
          onAddPage={handleAddPage}
          showGridlines={showGridlines}
          onToggleGridlines={() => setShowGridlines(!showGridlines)}
          pageFit={pageFit}
          onPageFitChange={setPageFit}
          panesVisibility={panesVisibility}
          onTogglePane={(pane) =>
            setPanesVisibility((prev) => ({ ...prev, [pane]: !prev[pane] }))
          }
          canUndo={historyPast.length > 0}
          canRedo={historyFuture.length > 0}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onSwitchToSimple={() => {
            setUiMode('simple');
            setWorkspaceView('report');
          }}
          onOpenPowerQuery={() => {
            if (activeDataset) setIsPowerQueryOpen(true);
          }}
          onOpenFormulaBuilder={() => {
            if (activeDataset) setIsFormulaBuilderOpen(true);
          }}
          onOpenMeasureEditor={(mode) => {
            if (activeDataset) {
              setMeasureModalState({ open: true, mode, editingMeasure: null });
            }
          }}
          onOpenExportModal={() => setIsExportOpen(true)}
          onDirectExportPBIT={() => {
            void handleDirectExportPBIT();
          }}
          onDirectExportPBIP={() => {
            void handleDirectExportPBIP();
          }}
          onDirectExportPDF={handleDirectExportPDF}
          onDirectExportPNG={handleDirectExportPNG}
          onDirectExportExcel={handleDirectExportExcel}
          onDirectExportCSV={handleDirectExportCSV}
          onDirectExportJSON={handleDirectExportJSON}
          onPrintReport={handlePrintReport}
        />
      )}

      {/* Export Feedback Banner (Transient) */}
      {exportStatus && (
        <div className="fixed bottom-12 right-6 z-50 flex items-center gap-2 px-3.5 py-2 bg-[#252423] text-white text-xs rounded-sm shadow-lg no-export">
          {exportStatus.busy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E05E10]" />
          ) : (
            <Check className="w-3.5 h-3.5 text-[#107C10]" />
          )}
          <span>{exportStatus.message}</span>
        </div>
      )}

      {/* Main Studio Body: Left View Rail (Studio Mode) + Center Canvas + Right Panes */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left View Rail (Shown in Studio Mode) */}
        {uiMode === 'studio' && (
          <nav
            aria-label="Workspace views"
            className="w-12 shrink-0 bg-[#F3F2F1] border-r border-[#E1DFDD] flex flex-col items-center py-1.5 gap-1 select-none no-export"
            data-no-export="true"
          >
            {leftRailItems.map((item) => {
              const isActive = workspaceView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  onClick={() => setWorkspaceView(item.id)}
                  className={`relative w-10 h-10 rounded-xs flex items-center justify-center transition-colors ${
                    isActive
                      ? 'bg-white text-[#E05E10] shadow-2xs'
                      : 'text-[#605E5C] hover:bg-[#E1DFDD] hover:text-[#252423]'
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] bg-[#E05E10] rounded-r" />
                  )}
                  {item.icon}
                </button>
              );
            })}
          </nav>
        )}

        {/* Center Workspace Column */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {workspaceView === 'report' && (
            <>
              {/* Scrollable Report Canvas Backdrop */}
              <main
                onClick={() => setSelectedWidgetId(null)}
                className="flex-1 overflow-auto bg-[#EDEBE9] p-4 sm:p-5"
              >
                <div
                  id="dashboard-content-area"
                  className={`mx-auto bg-white border border-[#D2D0CE] shadow-xs min-h-full p-5 sm:p-6 transition-all flex flex-col ${
                    pageFit === 'fit' ? 'max-w-[1280px]' : 'w-full'
                  } ${showGridlines ? 'pbi-canvas-grid' : ''}`}
                >
                  {!activeDataset ? (
                    <EmptyReportCanvas
                      onImportExcel={() => handleOpenDataHub('upload')}
                      onImportCSV={() => handleOpenDataHub('upload')}
                      onPasteData={() => handleOpenDataHub('paste')}
                      onEnterBlankData={handleCreateBlankTable}
                      onOpenFile={handleTriggerOpenFile}
                    />
                  ) : (
                    <WidgetGrid
                      widgets={activeWidgets}
                      records={filteredRecords}
                      columns={activeDataset.columns}
                      measures={activeDataset.measures || []}
                      selectedWidgetId={selectedWidgetId}
                      activeTemplateId={activeTemplateId}
                      onSelectWidget={setSelectedWidgetId}
                      onEditWidget={(w) => {
                        setEditingWidget(w);
                        setIsWidgetEditorOpen(true);
                      }}
                      onRenameWidgetTitle={handleRenameWidgetTitle}
                      onUpdateWidgetGeometry={handleUpdateWidgetGeometry}
                      onAutoTidyLayout={handleAutoTidyLayout}
                      onBringToFront={handleBringWidgetToFront}
                      onSendToBack={handleSendWidgetToBack}
                      onDeleteWidget={handleDeleteWidget}
                      onDuplicateWidget={handleDuplicateWidget}
                      onQuickChartTypeChange={handleQuickChartTypeChange}
                      onDateGranularityChange={handleDateGranularityChange}
                      onFilterSelect={handleInteractiveFilterSelect}
                      onApplyTemplate={handleApplyTemplate}
                      onAddWidget={() => {
                        setEditingWidget(null);
                        setIsWidgetEditorOpen(true);
                      }}
                    />
                  )}
                </div>
              </main>

              {/* Bottom Power BI Report Page Tabs Bar */}
              <div
                className="h-9 shrink-0 bg-[#F3F2F1] border-t border-[#E1DFDD] px-3 flex items-center justify-between gap-4 select-none no-export"
                data-no-export="true"
              >
                <div className="flex items-center h-full overflow-x-auto">
                  {pages.map((page) => {
                    const isActive = page.id === activePage.id;
                    const isRenaming = renamingPageId === page.id;

                    return (
                      <div
                        key={page.id}
                        className={`relative h-full flex items-center gap-1.5 px-3 text-xs border-r border-[#E1DFDD] transition-colors shrink-0 ${
                          isActive
                            ? 'bg-white text-[#252423] font-semibold'
                            : 'text-[#605E5C] hover:bg-[#E1DFDD]/60 hover:text-[#252423]'
                        }`}
                      >
                        {isActive && (
                          <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#E05E10]" />
                        )}

                        {isRenaming ? (
                          <input
                            type="text"
                            autoFocus
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onBlur={handleCommitRenamePage}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleCommitRenamePage();
                              if (e.key === 'Escape') setRenamingPageId(null);
                            }}
                            className="w-24 bg-[#FAF9F8] border border-[#E05E10] rounded-xs px-1 py-0.5 text-xs text-[#252423] focus:outline-hidden"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setActivePageId(page.id);
                              setSelectedWidgetId(null);
                            }}
                            onDoubleClick={() => {
                              setRenamingPageId(page.id);
                              setRenameDraft(page.name);
                            }}
                            title="Double-click to rename page"
                            className="whitespace-nowrap"
                          >
                            {page.name}
                          </button>
                        )}

                        {pages.length > 1 && !isRenaming && (
                          <button
                            type="button"
                            onClick={() => handleDeletePage(page.id)}
                            title={`Delete ${page.name}`}
                            className="p-0.5 rounded hover:bg-[#EDEBE9] text-[#8A8886] hover:text-[#252423]"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={handleAddPage}
                    title="Add new report page"
                    className="h-7 w-7 ml-1.5 rounded-xs bg-[#E05E10] hover:bg-[#C24D0A] text-white flex items-center justify-center transition-colors shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Right-aligned subtle status summary */}
                <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#605E5C] whitespace-nowrap">
                  {activeDataset ? (
                    <>
                      <span>
                        {filteredRecords.length} / {activeDataset.records.length} rows
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeDataset.columns.length} fields</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeWidgets.length} visuals</span>
                    </>
                  ) : (
                    <span>Empty workspace</span>
                  )}
                </div>
              </div>
            </>
          )}

          {workspaceView === 'table' && (
            <TableViewCanvas
              dataset={activeDataset}
              onUpdateRecords={handleUpdateActiveRecords}
              onAddColumn={handleAddColumn}
              onOpenDataHub={() => handleOpenDataHub('upload')}
              onEnterBlankData={handleCreateBlankTable}
            />
          )}

          {workspaceView === 'model' && (
            <ModelViewCanvas
              dataset={activeDataset}
              onUpdateSchema={handleUpdateActiveSchema}
              onUpdateCalculatedFields={handleUpdateCalculatedFields}
              onOpenDataHub={() => handleOpenDataHub('upload')}
            />
          )}
        </div>

        {/* Right Panes: Full 3-Pane Studio OR Slide-Over Filters Drawer in Simple Mode */}
        {workspaceView === 'report' && uiMode === 'studio' && (
          <PowerBIPanes
            dataset={activeDataset}
            filters={filters}
            onFilterChange={setFilters}
            onResetFilters={() => setFilters(INITIAL_FILTERS)}
            selectedWidget={selectedWidget}
            onUpdateWidget={handleUpdateWidget}
            onQuickInsertVisual={handleQuickInsertVisual}
            onOpenWidgetEditor={(w) => {
              if (!activeDataset) return;
              setEditingWidget(w);
              setIsWidgetEditorOpen(true);
            }}
            onFieldClick={handleFieldClick}
            onOpenDataHub={handleOpenDataHub}
            onCreateBlankTable={handleCreateBlankTable}
            panesVisibility={panesVisibility}
            onTogglePane={(pane) =>
              setPanesVisibility((prev) => ({ ...prev, [pane]: !prev[pane] }))
            }
            onNewMeasure={(editingMeasure = null) =>
              setMeasureModalState({ open: true, mode: 'measure', editingMeasure })
            }
            onNewQuickMeasure={() =>
              setMeasureModalState({
                open: true,
                mode: 'quick_measure',
                editingMeasure: null,
              })
            }
            onNewCalculatedColumn={() => {
              if (activeDataset) setIsFormulaBuilderOpen(true);
            }}
            onRefreshModel={handleRefreshModel}
            onEditQuery={() => {
              if (activeDataset) setIsPowerQueryOpen(true);
            }}
            onManageAggregations={() =>
              setModelToolDialog({ kind: 'manage_aggregations' })
            }
            onCalendarOptions={() =>
              setModelToolDialog({ kind: 'calendar_options' })
            }
            onRequestRename={(targetType, targetId, currentName) =>
              setModelToolDialog({
                kind: 'rename',
                targetType,
                targetId,
                currentName,
              })
            }
            onToggleHideItem={handleToggleHideItem}
            onUnhideAll={handleUnhideAll}
            onDeleteModelItem={handleDeleteModelItem}
          />
        )}

        {workspaceView === 'report' &&
          uiMode === 'simple' &&
          showSimpleFilters &&
          activeDataset && (
            <PowerBIPanes
              dataset={activeDataset}
              filters={filters}
              onFilterChange={setFilters}
              onResetFilters={() => setFilters(INITIAL_FILTERS)}
              selectedWidget={selectedWidget}
              onUpdateWidget={handleUpdateWidget}
              onQuickInsertVisual={handleQuickInsertVisual}
              onOpenWidgetEditor={(w) => {
                setEditingWidget(w);
                setIsWidgetEditorOpen(true);
              }}
              onFieldClick={handleFieldClick}
              onOpenDataHub={handleOpenDataHub}
              onCreateBlankTable={handleCreateBlankTable}
              panesVisibility={{ filters: true, visualizations: false, data: false }}
              onTogglePane={() => setShowSimpleFilters(false)}
              filtersOnly
            />
          )}
      </div>

      {/* Modals */}
      <DataManagerModal
        isOpen={isDataManagerOpen}
        initialTab={dataHubInitialTab}
        activeDataset={activeDataset}
        onApplyCustomDataset={handleApplyCustomDataset}
        onUpdateActiveRecords={handleUpdateActiveRecords}
        onUpdateActiveSchema={handleUpdateActiveSchema}
        onUpdateCalculatedFields={handleUpdateCalculatedFields}
        onClose={() => setIsDataManagerOpen(false)}
      />

      {activeDataset && (
        <WidgetEditorModal
          isOpen={isWidgetEditorOpen}
          widget={editingWidget}
          columns={activeDataset.columns}
          measures={activeDataset.measures || []}
          onSave={handleSaveWidget}
          onClose={() => {
            setIsWidgetEditorOpen(false);
            setEditingWidget(null);
          }}
        />
      )}

      <FormulaBuilderModal
        isOpen={isFormulaBuilderOpen}
        dataset={activeDataset}
        onUpdateCalculatedFields={handleUpdateCalculatedFields}
        onClose={() => setIsFormulaBuilderOpen(false)}
      />

      <MeasureEditorModal
        isOpen={measureModalState.open}
        initialMode={measureModalState.mode}
        editingMeasure={measureModalState.editingMeasure}
        dataset={activeDataset}
        onSaveMeasures={handleUpdateMeasures}
        onClose={() =>
          setMeasureModalState({ open: false, mode: 'measure', editingMeasure: null })
        }
      />

      <ModelToolsModal
        dialog={modelToolDialog}
        dataset={activeDataset}
        onSaveAggregations={handleSaveAggregations}
        onGenerateCalendarColumns={handleGenerateCalendarColumns}
        onRenameTarget={handleRenameTarget}
        onClose={() => setModelToolDialog(null)}
      />

      <PowerQueryEditorModal
        isOpen={isPowerQueryOpen}
        dataset={activeDataset}
        onApplyTransformation={handleApplyPowerQueryTransformation}
        onClose={() => setIsPowerQueryOpen(false)}
      />

      <ExportModal
        isOpen={isExportOpen}
        records={filteredRecords}
        columns={activeDataset?.columns || []}
        datasetName={resolvedReportTitle}
        filters={filters}
        totalRecordsCount={activeDataset?.records.length || 0}
        dashboardElementId="dashboard-content-area"
        onEnsureReportView={ensureReportView}
        onExportPBIT={handleDirectExportPBIT}
        onExportPBIP={handleDirectExportPBIP}
        onClose={() => setIsExportOpen(false)}
      />

      <SaveAsModal
        isOpen={isSaveAsOpen}
        currentProjectName={projectName}
        pageCount={pages.length}
        visualCount={totalVisualCount}
        rowCount={activeDataset?.records.length || 0}
        onConfirmSaveAs={handleConfirmSaveAs}
        onClose={() => setIsSaveAsOpen(false)}
      />
    </div>
  );
}
