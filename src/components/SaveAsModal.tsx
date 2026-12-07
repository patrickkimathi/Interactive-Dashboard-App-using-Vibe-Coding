import React, { useState, useEffect } from 'react';
import { sanitizeFileName } from '../utils/projectFileUtils';
import {
  X,
  Save,
  HardDrive,
  FolderCheck,
  FileBarChart2,
  FolderArchive,
  CheckCircle2,
} from 'lucide-react';

export type SaveFileFormat = 'pbit' | 'pbip' | 'mds';

interface SaveAsModalProps {
  isOpen: boolean;
  currentProjectName: string;
  pageCount: number;
  visualCount: number;
  rowCount: number;
  onConfirmSaveAs: (options: {
    projectName: string;
    format: SaveFileFormat;
    downloadFile: boolean;
    saveToLibrary: boolean;
  }) => void;
  onClose: () => void;
}

export const SaveAsModal: React.FC<SaveAsModalProps> = ({
  isOpen,
  currentProjectName,
  pageCount,
  visualCount,
  rowCount,
  onConfirmSaveAs,
  onClose,
}) => {
  const [nameDraft, setNameDraft] = useState(currentProjectName);
  const [format, setFormat] = useState<SaveFileFormat>('pbit');
  const [downloadFile, setDownloadFile] = useState(true);
  const [saveToLibrary, setSaveToLibrary] = useState(true);

  useEffect(() => {
    if (isOpen) {
      setNameDraft(
        currentProjectName === 'Untitled Report' ? '' : currentProjectName
      );
      setFormat('pbit');
      setDownloadFile(true);
      setSaveToLibrary(true);
    }
  }, [isOpen, currentProjectName]);

  if (!isOpen) return null;

  const resolvedName = nameDraft.trim() || 'Untitled Report';
  const ext =
    format === 'pbit' ? '.pbit' : format === 'pbip' ? '.pbip.zip' : '.mds.json';
  const fileNamePreview = `${sanitizeFileName(resolvedName)}${ext}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!downloadFile && !saveToLibrary) return;
    onConfirmSaveAs({
      projectName: resolvedName,
      format,
      downloadFile,
      saveToLibrary,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-export" data-no-export="true">
      <div className="fixed inset-0 bg-black/45 backdrop-blur-[1px]" onClick={onClose} />

      <div className="relative w-full max-w-lg bg-white border border-[#D2D0CE] rounded-md shadow-2xl overflow-hidden z-10 text-[#252423] max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E1DFDD] bg-[#FAF9F8] shrink-0">
          <div className="flex items-center gap-2">
            <Save className="w-4 h-4 text-[#E05E10]" />
            <h2 className="text-sm font-semibold text-[#252423]">Save Report As</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-sm text-[#605E5C] hover:text-[#252423] hover:bg-[#EDEBE9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {/* File Name Input */}
          <div>
            <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
              Report Name
            </label>
            <input
              type="text"
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="e.g. Q1 Regional Performance"
              className="w-full bg-white border border-[#D2D0CE] rounded-sm px-3 py-2 text-xs text-[#252423] placeholder-[#8A8886] focus:outline-hidden focus:border-[#E05E10]"
            />
            <div className="mt-1.5 text-[11px] text-[#605E5C] font-mono truncate">
              File: <span className="text-[#252423] font-medium">{fileNamePreview}</span>
            </div>
          </div>

          {/* Format Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#3B3A39]">
                File Format (Save as type)
              </span>
              <label className="flex items-center gap-1.5 text-[11px] text-[#605E5C] cursor-pointer">
                <input
                  type="checkbox"
                  checked={downloadFile}
                  onChange={(e) => setDownloadFile(e.target.checked)}
                  className="rounded-xs border-[#8A8886] accent-[#E05E10]"
                />
                <span>Download file</span>
              </label>
            </div>

            <div className={`space-y-2 ${!downloadFile ? 'opacity-45 pointer-events-none' : ''}`}>
              {/* Option 1: Power BI Template (.pbit) */}
              <button
                type="button"
                onClick={() => setFormat('pbit')}
                className={`w-full flex items-start gap-3 p-3 rounded-sm border text-left transition-colors ${
                  format === 'pbit'
                    ? 'bg-[#FFF3EB] border-[#E05E10] ring-1 ring-[#E05E10]/30'
                    : 'bg-[#FAF9F8] border-[#E1DFDD] hover:border-[#C8C6C4]'
                }`}
              >
                <div className="p-2 rounded-sm bg-[#F2C811]/20 text-[#996B00] shrink-0 mt-0.5">
                  <FileBarChart2 className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#252423]">
                      Power BI Template (.pbit)
                    </span>
                    <span className="text-[10px] font-semibold text-[#E05E10]">
                      Power BI Desktop Ready
                    </span>
                  </div>
                  <p className="text-[11px] text-[#605E5C] mt-0.5 leading-snug">
                    Opens directly in Microsoft Power BI Desktop with your embedded data, Power Query M script, DAX formulas, report pages, and charts. Press Ctrl+S in Power BI Desktop to save as .pbix.
                  </p>
                </div>
                {format === 'pbit' && (
                  <CheckCircle2 className="w-4 h-4 text-[#E05E10] shrink-0 mt-0.5" />
                )}
              </button>

              {/* Option 2: Power BI Project (.pbip.zip) */}
              <button
                type="button"
                onClick={() => setFormat('pbip')}
                className={`w-full flex items-start gap-3 p-3 rounded-sm border text-left transition-colors ${
                  format === 'pbip'
                    ? 'bg-[#FFF3EB] border-[#E05E10] ring-1 ring-[#E05E10]/30'
                    : 'bg-[#FAF9F8] border-[#E1DFDD] hover:border-[#C8C6C4]'
                }`}
              >
                <div className="p-2 rounded-sm bg-[#EFF6FF] text-[#1D4ED8] shrink-0 mt-0.5">
                  <FolderArchive className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#252423]">
                      Power BI Project (.pbip.zip)
                    </span>
                    <span className="text-[10px] font-medium text-[#1D4ED8]">
                      Git / Developer Format
                    </span>
                  </div>
                  <p className="text-[11px] text-[#605E5C] mt-0.5 leading-snug">
                    Official Microsoft Power BI Project folder (SemanticModel + Report + CSV backup). Extract and open the .pbip file in Power BI Desktop.
                  </p>
                </div>
                {format === 'pbip' && (
                  <CheckCircle2 className="w-4 h-4 text-[#E05E10] shrink-0 mt-0.5" />
                )}
              </button>

              {/* Option 3: Mavennet Data Studio Project (.mds.json) */}
              <button
                type="button"
                onClick={() => setFormat('mds')}
                className={`w-full flex items-start gap-3 p-3 rounded-sm border text-left transition-colors ${
                  format === 'mds'
                    ? 'bg-[#FFF3EB] border-[#E05E10] ring-1 ring-[#E05E10]/30'
                    : 'bg-[#FAF9F8] border-[#E1DFDD] hover:border-[#C8C6C4]'
                }`}
              >
                <div className="p-2 rounded-sm bg-[#FFF3EB] text-[#E05E10] shrink-0 mt-0.5">
                  <HardDrive className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#252423]">
                      Mavennet Data Studio Project (.mds.json)
                    </span>
                    <span className="text-[10px] font-medium text-[#605E5C]">
                      Native Backup
                    </span>
                  </div>
                  <p className="text-[11px] text-[#605E5C] mt-0.5 leading-snug">
                    Preserves every Mavennet setting, active filters, and editable Power Query Applied Steps for lossless reopening here.
                  </p>
                </div>
                {format === 'mds' && (
                  <CheckCircle2 className="w-4 h-4 text-[#E05E10] shrink-0 mt-0.5" />
                )}
              </button>
            </div>
          </div>

          {/* Library Option */}
          <label className="flex items-start gap-2.5 p-2.5 bg-[#FAF9F8] border border-[#E1DFDD] rounded-sm cursor-pointer hover:border-[#E05E10]/60">
            <input
              type="checkbox"
              checked={saveToLibrary}
              onChange={(e) => setSaveToLibrary(e.target.checked)}
              className="mt-0.5 rounded-xs border-[#8A8886] accent-[#E05E10] focus:ring-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[#252423] flex items-center gap-1.5">
                <FolderCheck className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>Also keep in Recent Saved Reports</span>
              </div>
              <p className="text-[11px] text-[#605E5C] mt-0.5">
                Saves a quick-access copy in your browser so you can reopen it with one click.
              </p>
            </div>
          </label>

          {/* Snapshot Summary */}
          <div className="px-3 py-2 bg-[#F3F2F1] border border-[#E1DFDD] rounded-sm text-[11px] font-mono tabular-nums text-[#605E5C] flex items-center justify-between">
            <span>
              {pageCount} {pageCount === 1 ? 'page' : 'pages'} · {visualCount}{' '}
              {visualCount === 1 ? 'visual' : 'visuals'}
            </span>
            <span>{rowCount} rows</span>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E1DFDD]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium text-[#605E5C] hover:text-[#252423]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!downloadFile && !saveToLibrary}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#E05E10] hover:bg-[#C24D0A] disabled:opacity-40 rounded-sm transition-colors flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {downloadFile
                  ? format === 'pbit'
                    ? 'Save as .pbit'
                    : format === 'pbip'
                    ? 'Save as .pbip.zip'
                    : 'Save as .mds.json'
                  : 'Save to Library'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
