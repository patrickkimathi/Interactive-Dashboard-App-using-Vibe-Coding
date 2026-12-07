import React from 'react';
import {
  FileSpreadsheet,
  FileText,
  ClipboardPaste,
  Table as TableIcon,
  FolderOpen,
  UploadCloud,
} from 'lucide-react';

interface EmptyReportCanvasProps {
  onImportExcel: () => void;
  onImportCSV: () => void;
  onPasteData: () => void;
  onEnterBlankData: () => void;
  onOpenFile: () => void;
}

export const EmptyReportCanvas: React.FC<EmptyReportCanvasProps> = ({
  onImportExcel,
  onImportCSV,
  onPasteData,
  onEnterBlankData,
  onOpenFile,
}) => {
  const starterCards = [
    {
      title: 'Import from Excel',
      subtitle: 'Drop or pick .xlsx / .xls files with multi-sheet support',
      icon: <FileSpreadsheet className="w-7 h-7 text-[#107C10]" />,
      accentBg: 'bg-[#DFF6DD]/60',
      onClick: onImportExcel,
    },
    {
      title: 'Import CSV or JSON',
      subtitle: 'Automatically detects columns, dates, and numbers',
      icon: <FileText className="w-7 h-7 text-[#1D4ED8]" />,
      accentBg: 'bg-[#EFF6FF]',
      onClick: onImportCSV,
    },
    {
      title: 'Paste from Clipboard',
      subtitle: 'Copy straight from Excel, Google Sheets, or tables',
      icon: <ClipboardPaste className="w-7 h-7 text-[#E05E10]" />,
      accentBg: 'bg-[#FFF3EB]',
      onClick: onPasteData,
    },
    {
      title: 'Start a Blank Table',
      subtitle: 'Type your own rows and watch charts update live',
      icon: <TableIcon className="w-7 h-7 text-[#605E5C]" />,
      accentBg: 'bg-[#EDEBE9]/80',
      onClick: onEnterBlankData,
    },
  ];

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 py-10 text-center min-h-[480px]">
      <div className="max-w-2xl w-full space-y-6">
        <div className="flex flex-col items-center space-y-2">
          <img
            src="/assets/aistudio/Mavennet_Technologies_Logo_3f3ec65f.png"
            alt="Mavennet Data Studio"
            className="w-16 h-16 object-contain mb-1"
          />
          <h2 className="text-xl font-semibold text-[#252423] tracking-tight">
            Drop your data to build a dashboard in seconds
          </h2>
          <p className="text-xs text-[#605E5C] max-w-md leading-relaxed">
            Choose a source below—or drag any Excel, CSV, JSON, or saved report file anywhere onto this window. Charts and summary layouts generate automatically.
          </p>
        </div>

        {/* Guided Drop Zone Cue */}
        <button
          type="button"
          onClick={onOpenFile}
          className="w-full py-3.5 px-4 border-2 border-dashed border-[#D2D0CE] hover:border-[#E05E10] bg-[#FAF9F8] hover:bg-[#FFF3EB]/40 rounded-lg transition-colors flex items-center justify-center gap-2.5 text-xs text-[#3B3A39] cursor-pointer"
        >
          <UploadCloud className="w-4 h-4 text-[#E05E10] shrink-0" />
          <span>
            <strong className="font-semibold text-[#252423]">Drag & drop a file anywhere</strong> or click to browse (.xlsx, .csv, .json, .mds.json)
          </span>
        </button>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {starterCards.map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={card.onClick}
              className="group flex flex-col items-center text-center p-4 bg-[#FAF9F8] hover:bg-white border border-[#E1DFDD] hover:border-[#E05E10] rounded-lg transition-all hover:shadow-sm cursor-pointer"
            >
              <div
                className={`w-13 h-13 rounded-lg ${card.accentBg} flex items-center justify-center mb-3 transition-transform group-hover:scale-105`}
              >
                {card.icon}
              </div>
              <span className="text-xs font-semibold text-[#252423] leading-snug">
                {card.title}
              </span>
              <span className="text-[11px] text-[#605E5C] mt-1 leading-relaxed">
                {card.subtitle}
              </span>
            </button>
          ))}
        </div>

        <div className="pt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-[#605E5C]">
          <button
            type="button"
            onClick={onOpenFile}
            className="inline-flex items-center gap-1.5 font-medium text-[#1D4ED8] hover:text-[#E05E10] transition-colors"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Open saved report (.mds.json)</span>
          </button>
          <span aria-hidden="true" className="text-[#D2D0CE]">·</span>
          <span>1-click templates & guided formulas ready once loaded</span>
        </div>
      </div>
    </div>
  );
};
