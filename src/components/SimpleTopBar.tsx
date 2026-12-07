import React, { useState } from 'react';
import { Dataset, GlobalFilterState } from '../types/dashboard';
import { SavedProjectSummary } from '../utils/projectFileUtils';
import {
  FolderOpen,
  Upload,
  Plus,
  Calculator,
  Filter,
  Save,
  SaveAll,
  Download,
  Undo2,
  Redo2,
  SlidersHorizontal,
  Sparkles,
  ChevronDown,
  FilePlus2,
  Clock,
  Trash2,
  Table as TableIcon,
  Search,
  X,
  Sliders,
  FileBarChart2,
  FolderArchive,
} from 'lucide-react';

interface SimpleTopBarProps {
  activeDataset: Dataset | null;
  projectName: string;
  hasUnsavedChanges: boolean;
  lastSavedAt: string | null;
  recentProjects: SavedProjectSummary[];
  filters: GlobalFilterState;
  filteredCount: number;
  activeFilterCount: number;
  showFilterDrawer: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSwitchToStudio: () => void;
  onSearchChange: (q: string) => void;
  onToggleFilterDrawer: () => void;
  onNewReport: () => void;
  onOpenFile: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onSavePowerBITemplate: () => void;
  onSavePowerBIProject: () => void;
  onOpenRecentProject: (id: string) => void;
  onDeleteRecentProject: (id: string) => void;
  onOpenDataHub: (tab: 'paste' | 'upload' | 'schema' | 'table') => void;
  onOpenWidgetEditor: () => void;
  onOpenPowerQuery: () => void;
  onOpenFormulaBuilder: () => void;
  onOpenMeasureEditor: (mode: 'measure' | 'quick_measure') => void;
  onOpenExportModal: () => void;
}

export const SimpleTopBar: React.FC<SimpleTopBarProps> = ({
  activeDataset,
  projectName,
  hasUnsavedChanges,
  lastSavedAt,
  recentProjects,
  filters,
  filteredCount,
  activeFilterCount,
  showFilterDrawer,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSwitchToStudio,
  onSearchChange,
  onToggleFilterDrawer,
  onNewReport,
  onOpenFile,
  onSave,
  onSaveAs,
  onSavePowerBITemplate,
  onSavePowerBIProject,
  onOpenRecentProject,
  onDeleteRecentProject,
  onOpenDataHub,
  onOpenWidgetEditor,
  onOpenPowerQuery,
  onOpenFormulaBuilder,
  onOpenMeasureEditor,
  onOpenExportModal,
}) => {
  const [showProjectMenu, setShowProjectMenu] = useState(false);
  const hasData = Boolean(activeDataset);

  return (
    <header className="shrink-0 h-13 bg-white border-b border-[#E1DFDD] px-3 sm:px-4 flex items-center justify-between gap-3 select-none z-40 no-export" data-no-export="true">
      {/* Left: Brand + Report File Dropdown */}
      <div className="flex items-center gap-2.5 min-w-0">
        <img
          src="/assets/aistudio/Mavennet_Technologies_Logo_3f3ec65f.png"
          alt="Mavennet Data Studio"
          className="w-7 h-7 object-contain shrink-0"
        />

        <div className="relative min-w-0">
          <button
            type="button"
            onClick={() => setShowProjectMenu(!showProjectMenu)}
            className="flex items-center gap-1.5 px-2 py-1 rounded-sm hover:bg-[#F3F2F1] transition-colors max-w-[220px]"
            title="Report file options"
          >
            <div className="text-left min-w-0">
              <div className="text-xs font-bold text-[#252423] leading-tight truncate flex items-center gap-1">
                <span className="truncate">{projectName}</span>
                {hasUnsavedChanges && (
                  <span className="text-[#E05E10]" title="Unsaved changes">
                    *
                  </span>
                )}
              </div>
              <div className="text-[10px] text-[#605E5C] leading-tight truncate">
                Mavennet Data Studio{lastSavedAt && !hasUnsavedChanges ? ' · Saved' : ''}
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-[#605E5C] shrink-0" />
          </button>

          {showProjectMenu && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowProjectMenu(false)}
              />
              <div className="absolute left-0 top-full mt-1 w-68 bg-white border border-[#D2D0CE] rounded-sm shadow-xl py-1.5 z-50 text-xs text-[#252423]">
                <button
                  type="button"
                  onClick={() => {
                    setShowProjectMenu(false);
                    onNewReport();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[#F3F2F1]"
                >
                  <FilePlus2 className="w-4 h-4 text-[#E05E10]" />
                  <span>New Blank Report</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowProjectMenu(false);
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
                    setShowProjectMenu(false);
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
                    setShowProjectMenu(false);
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

                <div className="my-1 border-t border-[#EDEBE9]" />
                <div className="px-3 py-1 text-[10px] font-semibold text-[#605E5C]">
                  Microsoft Power BI Compatible
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowProjectMenu(false);
                    onSavePowerBITemplate();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-[#FFFBEB]"
                >
                  <span className="flex items-center gap-2.5">
                    <FileBarChart2 className="w-4 h-4 text-[#C28700]" />
                    <span className="font-medium">Power BI Template (.pbit)</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowProjectMenu(false);
                    onSavePowerBIProject();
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
                      <span>Recent Reports</span>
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
                              setShowProjectMenu(false);
                              onOpenRecentProject(proj.id);
                            }}
                            className="flex-1 min-w-0 text-left pr-2"
                          >
                            <div className="font-medium text-[#252423] truncate">
                              {proj.projectName}
                            </div>
                            <div className="text-[10px] text-[#605E5C] font-mono tabular-nums">
                              {proj.pageCount}p · {proj.visualCount}v · {proj.rowCount} rows
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteRecentProject(proj.id);
                            }}
                            className="p-1 text-[#8A8886] hover:text-[#A4262C] opacity-0 group-hover:opacity-100"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>

        <span className="hidden lg:inline-block h-5 w-px bg-[#E1DFDD]" />

        {/* Core Simple Actions */}
        <div className="hidden md:flex items-center gap-1">
          <button
            type="button"
            onClick={() => onOpenDataHub('upload')}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-xs font-medium text-[#252423] hover:bg-[#F3F2F1] transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-[#E05E10]" />
            <span>Import Data</span>
          </button>

          {hasData && (
            <>
              <button
                type="button"
                onClick={onOpenWidgetEditor}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-xs font-medium text-[#252423] hover:bg-[#F3F2F1] transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>Add Chart</span>
              </button>

              <button
                type="button"
                onClick={onOpenPowerQuery}
                title="Open Power Query Data Transformation Editor"
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-xs font-medium transition-colors whitespace-nowrap ${
                  (activeDataset?.querySteps?.length || 0) > 0
                    ? 'bg-[#FFF3EB] text-[#E05E10] border border-[#E05E10]/40'
                    : 'text-[#252423] hover:bg-[#F3F2F1]'
                }`}
              >
                <Sliders className="w-3.5 h-3.5 text-[#E05E10]" />
                <span>
                  Transform
                  {(activeDataset?.querySteps?.length || 0) > 0
                    ? ` (${activeDataset?.querySteps?.length})`
                    : ''}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenMeasureEditor('measure')}
                title="Create DAX Measures & Quick Measures"
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-xs font-medium transition-colors whitespace-nowrap ${
                  (activeDataset?.measures?.length || 0) > 0
                    ? 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#1D4ED8]/30'
                    : 'text-[#252423] hover:bg-[#F3F2F1]'
                }`}
              >
                <Calculator className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>
                  Measures
                  {(activeDataset?.measures?.length || 0) > 0
                    ? ` (${activeDataset?.measures?.length})`
                    : ''}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenFormulaBuilder}
                title="Create Calculated Columns"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-xs font-medium text-[#252423] hover:bg-[#F3F2F1] transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#107C10]" />
                <span>Columns</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenDataHub('table')}
                className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-xs font-medium text-[#252423] hover:bg-[#F3F2F1] transition-colors whitespace-nowrap"
              >
                <TableIcon className="w-3.5 h-3.5 text-[#605E5C]" />
                <span>Edit Data</span>
              </button>

              <button
                type="button"
                onClick={onToggleFilterDrawer}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-xs font-medium transition-colors whitespace-nowrap ${
                  showFilterDrawer || activeFilterCount > 0
                    ? 'bg-[#FFF3EB] text-[#E05E10] border border-[#E05E10]/40'
                    : 'text-[#252423] hover:bg-[#F3F2F1]'
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
                <span>
                  Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Right: Search + Undo/Redo + Mode Switch + Save + Export */}
      <div className="flex items-center gap-2">
        {hasData && (
          <div className="relative hidden xl:block w-48">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#605E5C]" />
            <input
              type="text"
              value={filters.searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={`Search ${filteredCount} rows...`}
              className="w-full bg-[#FAF9F8] border border-[#D2D0CE] rounded-sm pl-8 pr-6 py-1 text-xs text-[#252423] placeholder-[#8A8886] focus:outline-hidden focus:bg-white focus:border-[#E05E10]"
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
        )}

        {/* Undo / Redo */}
        <div className="flex items-center gap-0.5 border border-[#E1DFDD] rounded-sm p-0.5 bg-[#FAF9F8]">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo (Ctrl+Z)"
            className="p-1 rounded-xs text-[#3B3A39] hover:bg-white disabled:opacity-30 transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo (Ctrl+Y)"
            className="p-1 rounded-xs text-[#3B3A39] hover:bg-white disabled:opacity-30 transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Simple / Studio Mode Toggle */}
        <div
          className="flex items-center bg-[#F3F2F1] border border-[#E1DFDD] rounded-sm p-0.5 text-[11px]"
          title="Switch between Simple Mode and full Power BI Studio Mode"
        >
          <span className="px-2 py-0.5 rounded-xs bg-white text-[#E05E10] font-semibold shadow-2xs flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            <span>Simple</span>
          </span>
          <button
            type="button"
            onClick={onSwitchToStudio}
            className="px-2 py-0.5 rounded-xs text-[#605E5C] hover:text-[#252423] font-medium flex items-center gap-1 transition-colors"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>Studio</span>
          </button>
        </div>

        {/* Save */}
        <button
          type="button"
          onClick={onSave}
          title="Save Report (Ctrl+S)"
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-[#D2D0CE] bg-white hover:bg-[#FAF9F8] text-xs font-medium text-[#252423] transition-colors"
        >
          <Save className="w-3.5 h-3.5 text-[#1D4ED8]" />
          <span>Save</span>
        </button>

        {/* Export CTA */}
        <button
          type="button"
          onClick={onOpenExportModal}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#E05E10] hover:bg-[#C24D0A] text-white text-xs font-semibold transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
};
