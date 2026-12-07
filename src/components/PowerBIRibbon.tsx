import React, { useState } from 'react';
import {
  Dataset,
  RibbonTab,
  ChartType,
  GlobalFilterState,
} from '../types/dashboard';
import { SavedProjectSummary } from '../utils/projectFileUtils';
import {
  Database,
  FileSpreadsheet,
  FileText,
  Table as TableIcon,
  Sliders,
  Plus,
  Calculator,
  Download,
  Image,
  FileCode,
  Printer,
  BarChart3,
  BarChartHorizontal,
  Layers,
  LineChart,
  AreaChart,
  PieChart,
  ScatterChart,
  Radar,
  Filter,
  Grid3X3,
  Hash,
  ChevronUp,
  ChevronDown,
  Search,
  X,
  PanelRight,
  LayoutGrid,
  Trash2,
  FilePlus2,
  FolderOpen,
  RotateCcw,
  Save,
  SaveAll,
  Clock,
  Undo2,
  Redo2,
  Sparkles,
  SlidersHorizontal,
  FileBarChart2,
  FolderArchive,
} from 'lucide-react';

interface PowerBIRibbonProps {
  activeDataset: Dataset | null;
  projectName: string;
  hasUnsavedChanges: boolean;
  lastSavedAt: string | null;
  recentProjects: SavedProjectSummary[];
  activeTab: RibbonTab;
  onTabChange: (tab: RibbonTab) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  filters: GlobalFilterState;
  filteredCount: number;
  onSearchChange: (q: string) => void;
  onResetFilters: () => void;
  // File management actions
  onNewReport: () => void;
  onOpenFile: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onOpenRecentProject: (projectId: string) => void;
  onDeleteRecentProject: (projectId: string) => void;
  // Data actions
  onOpenDataHub: (tab: 'paste' | 'upload' | 'schema' | 'table') => void;
  onCreateBlankTable: () => void;
  onClearWorkspace: () => void;
  // Visual & page actions
  onOpenWidgetEditor: () => void;
  onQuickInsertVisual: (chartType: ChartType) => void;
  onAddPage: () => void;
  // View toggles
  showGridlines: boolean;
  onToggleGridlines: () => void;
  pageFit: 'fit' | 'wide';
  onPageFitChange: (fit: 'fit' | 'wide') => void;
  panesVisibility: { filters: boolean; visualizations: boolean; data: boolean };
  onTogglePane: (pane: 'filters' | 'visualizations' | 'data') => void;
  // Undo / Redo & Mode switch
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSwitchToSimple: () => void;
  onOpenPowerQuery: () => void;
  onOpenFormulaBuilder: () => void;
  onOpenMeasureEditor: (mode: 'measure' | 'quick_measure') => void;
  // Export actions
  onOpenExportModal: () => void;
  onDirectExportPBIT: () => void;
  onDirectExportPBIP: () => void;
  onDirectExportPDF: () => void;
  onDirectExportPNG: () => void;
  onDirectExportExcel: () => void;
  onDirectExportCSV: () => void;
  onDirectExportJSON: () => void;
  onPrintReport: () => void;
}

export const PowerBIRibbon: React.FC<PowerBIRibbonProps> = ({
  activeDataset,
  projectName,
  hasUnsavedChanges,
  lastSavedAt,
  recentProjects,
  activeTab,
  onTabChange,
  isCollapsed,
  onToggleCollapse,
  filters,
  filteredCount,
  onSearchChange,
  onResetFilters,
  onNewReport,
  onOpenFile,
  onSave,
  onSaveAs,
  onOpenRecentProject,
  onDeleteRecentProject,
  onOpenDataHub,
  onCreateBlankTable,
  onClearWorkspace,
  onOpenWidgetEditor,
  onQuickInsertVisual,
  onAddPage,
  showGridlines,
  onToggleGridlines,
  pageFit,
  onPageFitChange,
  panesVisibility,
  onTogglePane,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSwitchToSimple,
  onOpenPowerQuery,
  onOpenFormulaBuilder,
  onOpenMeasureEditor,
  onOpenExportModal,
  onDirectExportPBIT,
  onDirectExportPBIP,
  onDirectExportPDF,
  onDirectExportPNG,
  onDirectExportExcel,
  onDirectExportCSV,
  onDirectExportJSON,
  onPrintReport,
}) => {
  const [showFileMenu, setShowFileMenu] = useState(false);

  const hasData = Boolean(activeDataset);

  const ribbonTabs: { id: RibbonTab; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'insert', label: 'Insert' },
    { id: 'modeling', label: 'Modeling' },
    { id: 'view', label: 'View' },
    { id: 'export', label: 'Export' },
  ];

  return (
    <header className="shrink-0 bg-[#F3F2F1] border-b border-[#E1DFDD] select-none z-40">
      {/* Row 1: Power BI Style Title Bar & Quick Access */}
      <div className="h-9 px-3 flex items-center justify-between gap-4 border-b border-[#E1DFDD]/80 bg-[#F3F2F1]">
        <div className="flex items-center gap-2.5 min-w-0">
          {/* Mavennet Technologies Brand Logo */}
          <img
            src="/assets/aistudio/Mavennet_Technologies_Logo_3f3ec65f.png"
            alt="Mavennet Data Studio"
            className="w-6 h-6 object-contain shrink-0"
          />

          <span className="text-xs font-bold tracking-tight text-[#252423] whitespace-nowrap shrink-0">
            Mavennet Data Studio
          </span>

          <span className="text-[#C8C6C4]" aria-hidden="true">|</span>

          {/* Quick Access Toolbar Icons */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onSave}
              title="Save (Ctrl+S)"
              className="p-1 rounded hover:bg-[#E1DFDD] text-[#3B3A39] transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onSaveAs}
              title="Save As (Ctrl+Shift+S)"
              className="p-1 rounded hover:bg-[#E1DFDD] text-[#3B3A39] transition-colors"
            >
              <SaveAll className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenFile}
              title="Open File (Ctrl+O)"
              className="p-1 rounded hover:bg-[#E1DFDD] text-[#3B3A39] transition-colors"
            >
              <FolderOpen className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDirectExportPDF}
              title="Export PDF Report"
              className="p-1 rounded hover:bg-[#E1DFDD] text-[#3B3A39] transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              title="Undo (Ctrl+Z)"
              className="p-1 rounded hover:bg-[#E1DFDD] text-[#3B3A39] transition-colors disabled:opacity-30"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              title="Redo (Ctrl+Y)"
              className="p-1 rounded hover:bg-[#E1DFDD] text-[#3B3A39] transition-colors disabled:opacity-30"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!hasData}
              onClick={onResetFilters}
              title="Reset Filters"
              className="p-1 rounded hover:bg-[#E1DFDD] text-[#3B3A39] transition-colors disabled:opacity-35"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 min-w-0 ml-2">
            <span className="text-xs font-medium text-[#3B3A39] truncate">
              {projectName}
            </span>
            {hasUnsavedChanges ? (
              <span className="text-[11px] text-[#E05E10] font-semibold shrink-0" title="Unsaved changes">
                *
              </span>
            ) : lastSavedAt ? (
              <span className="text-[10px] text-[#8A8886] whitespace-nowrap shrink-0">
                · Saved
              </span>
            ) : null}
          </div>
        </div>

        {/* Center/Right: Global Search Box + Simple/Studio Mode Switch */}
        <div className="flex items-center gap-2.5">
          <div className="relative hidden md:block w-56">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#605E5C]" />
            <input
              type="text"
              disabled={!hasData}
              value={filters.searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={hasData ? 'Search records across report...' : 'Load data to search...'}
              className="w-full bg-white border border-[#D2D0CE] rounded-sm pl-8 pr-7 py-1 text-xs text-[#252423] placeholder-[#8A8886] focus:outline-hidden focus:border-[#E05E10] disabled:bg-[#FAF9F8] disabled:text-[#A19F9D]"
            />
            {filters.searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#605E5C] hover:text-[#252423]"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {activeDataset && (
            <span className="hidden xl:inline text-[11px] font-mono tabular-nums text-[#605E5C] whitespace-nowrap">
              {filteredCount} / {activeDataset.records.length} rows
            </span>
          )}

          {/* Simple / Studio Mode Toggle */}
          <div
            className="flex items-center bg-[#E1DFDD]/70 border border-[#D2D0CE] rounded-sm p-0.5 text-[11px]"
            title="Switch between Simple Mode and full Studio Mode"
          >
            <button
              type="button"
              onClick={onSwitchToSimple}
              className="px-2 py-0.5 rounded-xs text-[#605E5C] hover:text-[#252423] font-medium flex items-center gap-1 transition-colors"
            >
              <Sparkles className="w-3 h-3" />
              <span>Simple</span>
            </button>
            <span className="px-2 py-0.5 rounded-xs bg-white text-[#E05E10] font-semibold shadow-2xs flex items-center gap-1">
              <SlidersHorizontal className="w-3 h-3" />
              <span>Studio</span>
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: Menu Bar Strip (File + Ribbon Tabs) */}
      <div className="h-8 px-2 flex items-center justify-between bg-[#F3F2F1]">
        <div className="flex items-center h-full">
          {/* File Menu Dropdown Trigger */}
          <div className="relative h-full flex items-center">
            <button
              type="button"
              onClick={() => setShowFileMenu(!showFileMenu)}
              className={`h-full px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                showFileMenu
                  ? 'bg-[#C24D0A] text-white'
                  : 'bg-[#E05E10] text-white hover:bg-[#C24D0A]'
              }`}
            >
              File
            </button>

            {showFileMenu && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowFileMenu(false)}
                />
                <div className="absolute left-0 top-full mt-px w-72 bg-white border border-[#D2D0CE] shadow-xl py-1.5 z-50 text-xs text-[#252423] max-h-[80vh] overflow-y-auto">
                  <div className="px-3 py-1 text-[10px] font-semibold text-[#605E5C]">
                    File
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onNewReport();
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-[#F3F2F1]"
                  >
                    <span className="flex items-center gap-2.5">
                      <FilePlus2 className="w-4 h-4 text-[#E05E10]" />
                      <span>New Report</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onOpenFile();
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-[#F3F2F1]"
                  >
                    <span className="flex items-center gap-2.5">
                      <FolderOpen className="w-4 h-4 text-[#E05E10]" />
                      <span>Open File...</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#8A8886]">Ctrl+O</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onSave();
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-[#F3F2F1]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Save className="w-4 h-4 text-[#1D4ED8]" />
                      <span>Save</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#8A8886]">Ctrl+S</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onSaveAs();
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-[#F3F2F1]"
                  >
                    <span className="flex items-center gap-2.5">
                      <SaveAll className="w-4 h-4 text-[#1D4ED8]" />
                      <span>Save As...</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#8A8886]">Ctrl+Shift+S</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onDirectExportPBIT();
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-[#FFFBEB]"
                  >
                    <span className="flex items-center gap-2.5">
                      <FileBarChart2 className="w-4 h-4 text-[#C28700]" />
                      <span className="font-medium">Save for Power BI (.pbit)</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onDirectExportPBIP();
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-[#F3F2F1]"
                  >
                    <span className="flex items-center gap-2.5">
                      <FolderArchive className="w-4 h-4 text-[#1D4ED8]" />
                      <span>Power BI Project (.pbip.zip)</span>
                    </span>
                  </button>

                  {recentProjects.length > 0 && (
                    <>
                      <div className="my-1 border-t border-[#EDEBE9]" />
                      <div className="px-3 py-1 text-[10px] font-semibold text-[#605E5C] flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>Recent Saved Reports</span>
                      </div>
                      <div className="max-h-36 overflow-y-auto">
                        {recentProjects.slice(0, 5).map((proj) => (
                          <div
                            key={proj.id}
                            className="flex items-center justify-between px-3 py-1.5 hover:bg-[#F3F2F1] group"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setShowFileMenu(false);
                                onOpenRecentProject(proj.id);
                              }}
                              className="flex-1 min-w-0 text-left pr-2"
                            >
                              <div className="font-medium text-[#252423] truncate">
                                {proj.projectName}
                              </div>
                              <div className="text-[10px] text-[#605E5C] font-mono tabular-nums truncate">
                                {proj.pageCount}p · {proj.visualCount}v · {proj.rowCount} rows
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteRecentProject(proj.id);
                              }}
                              title="Remove from recent list"
                              className="p-1 text-[#8A8886] hover:text-[#A4262C] opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  <div className="my-1 border-t border-[#EDEBE9]" />
                  <div className="px-3 py-1 text-[10px] font-semibold text-[#605E5C]">
                    Import Data
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onOpenDataHub('upload');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[#F3F2F1]"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-[#107C10]" />
                    <span>Import Excel / CSV / JSON...</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onOpenDataHub('paste');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[#F3F2F1]"
                  >
                    <FileText className="w-4 h-4 text-[#1D4ED8]" />
                    <span>Paste Data from Clipboard...</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onCreateBlankTable();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[#F3F2F1]"
                  >
                    <TableIcon className="w-4 h-4 text-[#E05E10]" />
                    <span>New Blank Table (Enter Data)</span>
                  </button>

                  <div className="my-1 border-t border-[#EDEBE9]" />
                  <div className="px-3 py-1 text-[10px] font-semibold text-[#605E5C]">
                    Export & Offline Reports
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onDirectExportPDF();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[#F3F2F1]"
                  >
                    <FileText className="w-4 h-4 text-[#E05E10]" />
                    <span>Export to PDF Report (.pdf)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onDirectExportPNG();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[#F3F2F1]"
                  >
                    <Image className="w-4 h-4 text-[#1D4ED8]" />
                    <span>Export Report Page as PNG (.png)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onDirectExportExcel();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[#F3F2F1]"
                  >
                    <TableIcon className="w-4 h-4 text-[#107C10]" />
                    <span>Export Excel Workbook (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onDirectExportCSV();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[#F3F2F1]"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-[#107C10]" />
                    <span>Export Filtered Data (.csv)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onDirectExportJSON();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[#F3F2F1]"
                  >
                    <FileCode className="w-4 h-4 text-[#E05E10]" />
                    <span>Export Structured JSON (.json)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onPrintReport();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[#F3F2F1]"
                  >
                    <Printer className="w-4 h-4 text-[#3B3A39]" />
                    <span>Print Report Page...</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onOpenExportModal();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[#F3F2F1]"
                  >
                    <Download className="w-4 h-4 text-[#605E5C]" />
                    <span>All Export Options...</span>
                  </button>

                  <div className="my-1 border-t border-[#EDEBE9]" />
                  <button
                    type="button"
                    disabled={!hasData}
                    onClick={() => {
                      setShowFileMenu(false);
                      onClearWorkspace();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[#A4262C] hover:bg-[#FDE7E9] disabled:opacity-40"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Close & Clear Workspace</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Ribbon Tabs */}
          <nav className="flex items-center h-full ml-1" aria-label="Ribbon tabs">
            {ribbonTabs.map((tab) => {
              const isActive = activeTab === tab.id && !isCollapsed;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    onTabChange(tab.id);
                    if (isCollapsed) onToggleCollapse();
                  }}
                  className={`relative h-full px-3.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-white text-[#252423] font-semibold border-t border-x border-[#E1DFDD] -mb-px z-10'
                      : 'text-[#3B3A39] hover:bg-[#E1DFDD]/70 font-medium'
                  }`}
                >
                  {tab.label}
                  {isActive && (
                    <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-[#E05E10]" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Ribbon Collapse Toggle */}
        <button
          type="button"
          onClick={onToggleCollapse}
          title={isCollapsed ? 'Expand ribbon' : 'Collapse ribbon'}
          className="p-1 rounded hover:bg-[#E1DFDD] text-[#605E5C] hover:text-[#252423] transition-colors"
        >
          {isCollapsed ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Row 3: Contextual Power BI Ribbon Command Surface */}
      {!isCollapsed && (
        <div className="bg-white border-t border-[#E1DFDD] px-3 py-1.5 overflow-x-auto">
          <div className="flex items-stretch gap-1 min-w-max h-[74px]">
            {/* ===== HOME RIBBON ===== */}
            {activeTab === 'home' && (
              <>
                <RibbonGroup label="File">
                  <RibbonLargeButton
                    icon={<FolderOpen className="w-5 h-5 text-[#E05E10]" />}
                    label="Open file"
                    onClick={onOpenFile}
                  />
                  <div className="flex flex-col justify-center gap-0.5">
                    <RibbonSmallButton
                      icon={<Save className="w-3.5 h-3.5 text-[#1D4ED8]" />}
                      label="Save"
                      onClick={onSave}
                    />
                    <RibbonSmallButton
                      icon={<SaveAll className="w-3.5 h-3.5 text-[#1D4ED8]" />}
                      label="Save as..."
                      onClick={onSaveAs}
                    />
                    <RibbonSmallButton
                      icon={<FilePlus2 className="w-3.5 h-3.5 text-[#605E5C]" />}
                      label="New report"
                      onClick={onNewReport}
                    />
                  </div>
                </RibbonGroup>

                <RibbonDivider />

                <RibbonGroup label="Data">
                  <RibbonLargeButton
                    icon={<Database className="w-5 h-5 text-[#E05E10]" />}
                    label="Get data"
                    onClick={() => onOpenDataHub('upload')}
                  />
                  <RibbonLargeButton
                    icon={<FileSpreadsheet className="w-5 h-5 text-[#107C10]" />}
                    label="Excel workbook"
                    onClick={() => onOpenDataHub('upload')}
                  />
                  <RibbonLargeButton
                    icon={<FileText className="w-5 h-5 text-[#1D4ED8]" />}
                    label="CSV / Paste"
                    onClick={() => onOpenDataHub('paste')}
                  />
                  <RibbonLargeButton
                    icon={<TableIcon className="w-5 h-5 text-[#3B3A39]" />}
                    label="Enter data"
                    onClick={onCreateBlankTable}
                  />
                </RibbonGroup>

                <RibbonDivider />

                <RibbonGroup label="Queries">
                  <RibbonLargeButton
                    icon={<Sliders className="w-5 h-5 text-[#E05E10]" />}
                    label={
                      (activeDataset?.querySteps?.length || 0) > 0
                        ? `Transform (${activeDataset?.querySteps?.length})`
                        : 'Transform data'
                    }
                    active={(activeDataset?.querySteps?.length || 0) > 0}
                    disabled={!hasData}
                    onClick={onOpenPowerQuery}
                  />
                </RibbonGroup>

                <RibbonDivider />

                <RibbonGroup label="Insert">
                  <RibbonLargeButton
                    icon={<Plus className="w-5 h-5 text-[#E05E10]" />}
                    label="New visual"
                    disabled={!hasData}
                    onClick={onOpenWidgetEditor}
                  />
                  <div className="flex flex-col justify-center gap-0.5">
                    <RibbonSmallButton
                      icon={<Hash className="w-3.5 h-3.5 text-[#E05E10]" />}
                      label="KPI Card"
                      disabled={!hasData}
                      onClick={() => onQuickInsertVisual('kpi')}
                    />
                    <RibbonSmallButton
                      icon={<BarChart3 className="w-3.5 h-3.5 text-[#1D4ED8]" />}
                      label="Bar Chart"
                      disabled={!hasData}
                      onClick={() => onQuickInsertVisual('bar')}
                    />
                    <RibbonSmallButton
                      icon={<TableIcon className="w-3.5 h-3.5 text-[#3B3A39]" />}
                      label="Matrix Table"
                      disabled={!hasData}
                      onClick={() => onQuickInsertVisual('table')}
                    />
                  </div>
                </RibbonGroup>

                <RibbonDivider />

                <RibbonGroup label="Calculations">
                  <RibbonLargeButton
                    icon={<Calculator className="w-5 h-5 text-[#1D4ED8]" />}
                    label={
                      (activeDataset?.measures?.length || 0) > 0
                        ? `New measure (${activeDataset?.measures?.length})`
                        : 'New measure'
                    }
                    active={(activeDataset?.measures?.length || 0) > 0}
                    disabled={!hasData}
                    onClick={() => onOpenMeasureEditor('measure')}
                  />
                  <RibbonLargeButton
                    icon={<Sparkles className="w-5 h-5 text-[#E05E10]" />}
                    label="Quick measure"
                    disabled={!hasData}
                    onClick={() => onOpenMeasureEditor('quick_measure')}
                  />
                  <RibbonLargeButton
                    icon={<TableIcon className="w-5 h-5 text-[#107C10]" />}
                    label="New column"
                    disabled={!hasData}
                    onClick={onOpenFormulaBuilder}
                  />
                </RibbonGroup>

                <RibbonDivider />

                <RibbonGroup label="Share & Report">
                  <RibbonLargeButton
                    icon={<FileText className="w-5 h-5 text-[#E05E10]" />}
                    label="Export PDF"
                    onClick={onDirectExportPDF}
                  />
                  <RibbonLargeButton
                    icon={<Image className="w-5 h-5 text-[#1D4ED8]" />}
                    label="Export PNG"
                    onClick={onDirectExportPNG}
                  />
                  <RibbonLargeButton
                    icon={<Download className="w-5 h-5 text-[#3B3A39]" />}
                    label="Export..."
                    onClick={onOpenExportModal}
                  />
                </RibbonGroup>
              </>
            )}

            {/* ===== INSERT RIBBON ===== */}
            {activeTab === 'insert' && (
              <>
                <RibbonGroup label="Pages">
                  <RibbonLargeButton
                    icon={<FilePlus2 className="w-5 h-5 text-[#E05E10]" />}
                    label="New page"
                    onClick={onAddPage}
                  />
                </RibbonGroup>

                <RibbonDivider />

                <RibbonGroup label="Visuals">
                  <RibbonLargeButton
                    icon={<BarChart3 className="w-5 h-5 text-[#E05E10]" />}
                    label="Column"
                    disabled={!hasData}
                    onClick={() => onQuickInsertVisual('bar')}
                  />
                  <RibbonLargeButton
                    icon={<Layers className="w-5 h-5 text-[#E05E10]" />}
                    label="Stacked"
                    disabled={!hasData}
                    onClick={() => onQuickInsertVisual('stacked_bar')}
                  />
                  <RibbonLargeButton
                    icon={<BarChartHorizontal className="w-5 h-5 text-[#1D4ED8]" />}
                    label="Bar"
                    disabled={!hasData}
                    onClick={() => onQuickInsertVisual('horizontal_bar')}
                  />
                  <RibbonLargeButton
                    icon={<LineChart className="w-5 h-5 text-[#1D4ED8]" />}
                    label="Line"
                    disabled={!hasData}
                    onClick={() => onQuickInsertVisual('line')}
                  />
                  <RibbonLargeButton
                    icon={<AreaChart className="w-5 h-5 text-[#107C10]" />}
                    label="Area"
                    disabled={!hasData}
                    onClick={() => onQuickInsertVisual('area')}
                  />
                  <RibbonLargeButton
                    icon={<PieChart className="w-5 h-5 text-[#E05E10]" />}
                    label="Donut"
                    disabled={!hasData}
                    onClick={() => onQuickInsertVisual('donut')}
                  />
                  <RibbonLargeButton
                    icon={<ScatterChart className="w-5 h-5 text-[#1D4ED8]" />}
                    label="Scatter"
                    disabled={!hasData}
                    onClick={() => onQuickInsertVisual('scatter')}
                  />
                  <div className="flex flex-col justify-center gap-0.5">
                    <RibbonSmallButton
                      icon={<Radar className="w-3.5 h-3.5 text-[#E05E10]" />}
                      label="Radar"
                      disabled={!hasData}
                      onClick={() => onQuickInsertVisual('radar')}
                    />
                    <RibbonSmallButton
                      icon={<Filter className="w-3.5 h-3.5 text-[#1D4ED8]" />}
                      label="Funnel"
                      disabled={!hasData}
                      onClick={() => onQuickInsertVisual('funnel')}
                    />
                    <RibbonSmallButton
                      icon={<Grid3X3 className="w-3.5 h-3.5 text-[#107C10]" />}
                      label="Heatmap"
                      disabled={!hasData}
                      onClick={() => onQuickInsertVisual('heatmap')}
                    />
                  </div>
                  <div className="flex flex-col justify-center gap-0.5">
                    <RibbonSmallButton
                      icon={<Hash className="w-3.5 h-3.5 text-[#E05E10]" />}
                      label="KPI Card"
                      disabled={!hasData}
                      onClick={() => onQuickInsertVisual('kpi')}
                    />
                    <RibbonSmallButton
                      icon={<TableIcon className="w-3.5 h-3.5 text-[#3B3A39]" />}
                      label="Summary Table"
                      disabled={!hasData}
                      onClick={() => onQuickInsertVisual('table')}
                    />
                    <RibbonSmallButton
                      icon={<Plus className="w-3.5 h-3.5 text-[#1D4ED8]" />}
                      label="Custom Visual..."
                      disabled={!hasData}
                      onClick={onOpenWidgetEditor}
                    />
                  </div>
                </RibbonGroup>
              </>
            )}

            {/* ===== MODELING RIBBON ===== */}
            {activeTab === 'modeling' && (
              <>
                <RibbonGroup label="Calculations">
                  <RibbonLargeButton
                    icon={<Calculator className="w-5 h-5 text-[#1D4ED8]" />}
                    label={
                      (activeDataset?.measures?.length || 0) > 0
                        ? `New measure (${activeDataset?.measures?.length})`
                        : 'New measure'
                    }
                    active={(activeDataset?.measures?.length || 0) > 0}
                    disabled={!hasData}
                    onClick={() => onOpenMeasureEditor('measure')}
                  />
                  <RibbonLargeButton
                    icon={<Sparkles className="w-5 h-5 text-[#E05E10]" />}
                    label="Quick measure"
                    disabled={!hasData}
                    onClick={() => onOpenMeasureEditor('quick_measure')}
                  />
                  <RibbonLargeButton
                    icon={<TableIcon className="w-5 h-5 text-[#107C10]" />}
                    label="New column"
                    disabled={!hasData}
                    onClick={onOpenFormulaBuilder}
                  />
                </RibbonGroup>

                <RibbonDivider />

                <RibbonGroup label="Power Query & Schema">
                  <RibbonLargeButton
                    icon={<Sliders className="w-5 h-5 text-[#E05E10]" />}
                    label="Power Query"
                    active={(activeDataset?.querySteps?.length || 0) > 0}
                    disabled={!hasData}
                    onClick={onOpenPowerQuery}
                  />
                  <RibbonLargeButton
                    icon={<SlidersHorizontal className="w-5 h-5 text-[#1D4ED8]" />}
                    label="Column types"
                    disabled={!hasData}
                    onClick={() => onOpenDataHub('schema')}
                  />
                  <RibbonLargeButton
                    icon={<TableIcon className="w-5 h-5 text-[#107C10]" />}
                    label="Edit table"
                    disabled={!hasData}
                    onClick={() => onOpenDataHub('table')}
                  />
                </RibbonGroup>

                <RibbonDivider />

                <RibbonGroup label="Filters">
                  <RibbonLargeButton
                    icon={<RotateCcw className="w-5 h-5 text-[#605E5C]" />}
                    label="Reset filters"
                    disabled={!hasData}
                    onClick={onResetFilters}
                  />
                </RibbonGroup>
              </>
            )}

            {/* ===== VIEW RIBBON ===== */}
            {activeTab === 'view' && (
              <>
                <RibbonGroup label="Page View">
                  <RibbonLargeButton
                    icon={<LayoutGrid className="w-5 h-5 text-[#E05E10]" />}
                    label="Fit to page"
                    active={pageFit === 'fit'}
                    onClick={() => onPageFitChange('fit')}
                  />
                  <RibbonLargeButton
                    icon={<Grid3X3 className="w-5 h-5 text-[#1D4ED8]" />}
                    label="Wide canvas"
                    active={pageFit === 'wide'}
                    onClick={() => onPageFitChange('wide')}
                  />
                  <RibbonLargeButton
                    icon={<Grid3X3 className="w-5 h-5 text-[#605E5C]" />}
                    label="Gridlines"
                    active={showGridlines}
                    onClick={onToggleGridlines}
                  />
                </RibbonGroup>

                <RibbonDivider />

                <RibbonGroup label="Show Panes">
                  <RibbonLargeButton
                    icon={<Filter className="w-5 h-5 text-[#E05E10]" />}
                    label="Filters"
                    active={panesVisibility.filters}
                    onClick={() => onTogglePane('filters')}
                  />
                  <RibbonLargeButton
                    icon={<BarChart3 className="w-5 h-5 text-[#1D4ED8]" />}
                    label="Visualizations"
                    active={panesVisibility.visualizations}
                    onClick={() => onTogglePane('visualizations')}
                  />
                  <RibbonLargeButton
                    icon={<PanelRight className="w-5 h-5 text-[#107C10]" />}
                    label="Data"
                    active={panesVisibility.data}
                    onClick={() => onTogglePane('data')}
                  />
                </RibbonGroup>
              </>
            )}

            {/* ===== EXPORT RIBBON ===== */}
            {activeTab === 'export' && (
              <>
                <RibbonGroup label="Power BI Desktop">
                  <RibbonLargeButton
                    icon={<FileBarChart2 className="w-5 h-5 text-[#C28700]" />}
                    label="Power BI (.pbit)"
                    onClick={onDirectExportPBIT}
                  />
                  <RibbonLargeButton
                    icon={<FolderArchive className="w-5 h-5 text-[#1D4ED8]" />}
                    label="PBI Project (.pbip)"
                    onClick={onDirectExportPBIP}
                  />
                </RibbonGroup>

                <RibbonDivider />

                <RibbonGroup label="Offline Reports">
                  <RibbonLargeButton
                    icon={<FileText className="w-5 h-5 text-[#E05E10]" />}
                    label="Export PDF"
                    onClick={onDirectExportPDF}
                  />
                  <RibbonLargeButton
                    icon={<Image className="w-5 h-5 text-[#1D4ED8]" />}
                    label="Export PNG"
                    onClick={onDirectExportPNG}
                  />
                  <RibbonLargeButton
                    icon={<Printer className="w-5 h-5 text-[#3B3A39]" />}
                    label="Print page"
                    onClick={onPrintReport}
                  />
                </RibbonGroup>

                <RibbonDivider />

                <RibbonGroup label="Raw Data">
                  <RibbonLargeButton
                    icon={<TableIcon className="w-5 h-5 text-[#107C10]" />}
                    label="Export Excel"
                    onClick={onDirectExportExcel}
                  />
                  <RibbonLargeButton
                    icon={<FileSpreadsheet className="w-5 h-5 text-[#107C10]" />}
                    label="Export CSV"
                    onClick={onDirectExportCSV}
                  />
                  <RibbonLargeButton
                    icon={<FileCode className="w-5 h-5 text-[#E05E10]" />}
                    label="Export JSON"
                    onClick={onDirectExportJSON}
                  />
                  <RibbonLargeButton
                    icon={<Download className="w-5 h-5 text-[#605E5C]" />}
                    label="Export dialog"
                    onClick={onOpenExportModal}
                  />
                </RibbonGroup>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

const RibbonGroup: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div className="flex flex-col justify-between px-1.5">
    <div className="flex items-center gap-0.5 flex-1">{children}</div>
    <div className="text-[10px] text-[#605E5C] text-center leading-none pt-1">
      {label}
    </div>
  </div>
);

const RibbonDivider: React.FC = () => (
  <div className="w-px bg-[#E1DFDD] my-1 mx-0.5 shrink-0" />
);

const RibbonLargeButton: React.FC<{
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
}> = ({ icon, label, onClick, disabled, active }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`flex flex-col items-center justify-center gap-1 px-2.5 py-1.5 rounded-sm min-w-[54px] h-[56px] transition-colors whitespace-nowrap shrink-0 ${
      active
        ? 'bg-[#FFF3EB] ring-1 ring-[#E05E10]/60 text-[#252423]'
        : 'text-[#252423] hover:bg-[#F3F2F1]'
    } disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed`}
  >
    {icon}
    <span className="text-[11px] leading-tight font-medium">{label}</span>
  </button>
);

const RibbonSmallButton: React.FC<{
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}> = ({ icon, label, onClick, disabled }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className="flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[11px] font-medium text-[#252423] hover:bg-[#F3F2F1] transition-colors whitespace-nowrap shrink-0 disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed"
  >
    {icon}
    <span>{label}</span>
  </button>
);
