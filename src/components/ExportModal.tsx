import React, { useState } from 'react';
import { DataRecord, ColumnMeta, GlobalFilterState } from '../types/dashboard';
import { downloadCSV, downloadExcel, downloadJSON } from '../utils/dataEngine';
import { exportDashboardAsPDF, exportElementAsPNG } from '../utils/exportUtils';
import {
  X,
  Download,
  FileSpreadsheet,
  FileCode,
  FileText,
  Image,
  Printer,
  Check,
  AlertCircle,
  Loader2,
  Table as TableIcon,
  FileBarChart2,
  FolderArchive,
} from 'lucide-react';

interface ExportModalProps {
  isOpen: boolean;
  records: DataRecord[];
  columns: ColumnMeta[];
  datasetName: string;
  filters: GlobalFilterState;
  totalRecordsCount: number;
  dashboardElementId?: string;
  onEnsureReportView?: () => Promise<void>;
  onExportPBIT?: () => Promise<boolean>;
  onExportPBIP?: () => Promise<boolean>;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  records,
  columns,
  datasetName,
  filters,
  totalRecordsCount,
  dashboardElementId = 'dashboard-content-area',
  onEnsureReportView,
  onExportPBIT,
  onExportPBIP,
  onClose,
}) => {
  const [busyAction, setBusyAction] = useState<'pdf' | 'png' | 'pbit' | 'pbip' | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const hasRows = records.length > 0;

  const showSuccess = (msg: string, closeAfterMs?: number) => {
    setErrorMessage(null);
    setSuccessMessage(msg);
    if (closeAfterMs) {
      setTimeout(() => {
        setSuccessMessage(null);
        onClose();
      }, closeAfterMs);
    }
  };

  const showError = (msg: string) => {
    setSuccessMessage(null);
    setErrorMessage(msg);
  };

  const handleDownloadPDF = async () => {
    setBusyAction('pdf');
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      if (onEnsureReportView) {
        await onEnsureReportView();
      }
      const success = await exportDashboardAsPDF({
        dashboardElementId,
        datasetName,
        filters,
        columns,
        totalRecordsCount,
        filteredRecordsCount: records.length,
      });

      if (success) {
        showSuccess('Offline PDF Report generated successfully.', 1400);
      } else {
        showError('Unable to generate PDF report. Please ensure the report canvas is visible.');
      }
    } catch {
      showError('An unexpected error occurred while generating the PDF.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadDashboardPNG = async () => {
    setBusyAction('png');
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      if (onEnsureReportView) {
        await onEnsureReportView();
      }
      const success = await exportElementAsPNG(
        dashboardElementId,
        `${datasetName}_report_page`
      );

      if (success) {
        showSuccess('Report Canvas PNG exported successfully.', 1400);
      } else {
        showError('Unable to capture PNG snapshot. Please try again from Report view.');
      }
    } catch {
      showError('An unexpected error occurred while capturing the PNG snapshot.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadExcel = () => {
    if (!hasRows) {
      showError('No filtered rows available to export to Excel.');
      return;
    }
    const ok = downloadExcel(records, `${datasetName}_export.xlsx`, 'Report Data');
    if (ok) {
      showSuccess(`Excel workbook exported (${records.length} rows).`, 1200);
    } else {
      showError('Could not generate Excel workbook.');
    }
  };

  const handleDownloadCSV = () => {
    if (!hasRows) {
      showError('No filtered rows available to export to CSV.');
      return;
    }
    const ok = downloadCSV(records, `${datasetName}_export.csv`);
    if (ok) {
      showSuccess(`CSV spreadsheet exported (${records.length} rows).`, 1200);
    } else {
      showError('Could not generate CSV file.');
    }
  };

  const handleDownloadJSON = () => {
    if (!hasRows) {
      showError('No filtered rows available to export to JSON.');
      return;
    }
    const ok = downloadJSON(records, `${datasetName}_export.json`);
    if (ok) {
      showSuccess(`JSON document exported (${records.length} rows).`, 1200);
    } else {
      showError('Could not generate JSON file.');
    }
  };

  const handleDownloadPBIT = async () => {
    if (!onExportPBIT) return;
    setBusyAction('pbit');
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const ok = await onExportPBIT();
      if (ok) {
        showSuccess('Power BI Template (.pbit) downloaded — double-click to open in Power BI Desktop.', 1800);
      } else {
        showError('Could not generate Power BI Template (.pbit).');
      }
    } catch {
      showError('Unexpected error generating Power BI Template.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPBIP = async () => {
    if (!onExportPBIP) return;
    setBusyAction('pbip');
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const ok = await onExportPBIP();
      if (ok) {
        showSuccess('Power BI Project (.pbip.zip) downloaded — extract & open the .pbip file in Power BI Desktop.', 1800);
      } else {
        showError('Could not generate Power BI Project (.pbip.zip).');
      }
    } catch {
      showError('Unexpected error generating Power BI Project.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleBrowserPrint = async () => {
    if (onEnsureReportView) {
      await onEnsureReportView();
    }
    onClose();
    setTimeout(() => {
      window.print();
    }, 260);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-export" data-no-export="true">
      <div className="fixed inset-0 bg-black/45 backdrop-blur-[1px]" onClick={onClose} />

      <div className="relative w-full max-w-lg bg-white border border-[#D2D0CE] rounded-md shadow-2xl p-5 z-10 space-y-4 text-[#252423] max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#E1DFDD]">
          <div>
            <h3 className="text-sm font-semibold text-[#252423]">
              Export Report & Underlying Data
            </h3>
            <p className="text-[11px] text-[#605E5C] mt-0.5">
              Save offline executive PDF reports, high-DPI PNG images, or filtered data tables
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-sm text-[#605E5C] hover:text-[#252423] hover:bg-[#F3F2F1]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {successMessage && (
          <div className="flex items-center gap-2 p-2.5 bg-[#DFF6DD]/70 border border-[#107C10]/30 rounded-sm text-xs text-[#107C10]">
            <Check className="w-4 h-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="flex items-center gap-2 p-2.5 bg-[#FDE7E9] border border-[#A4262C]/30 rounded-sm text-xs text-[#A4262C]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="space-y-2">
          {/* Microsoft Power BI Template (.pbit) */}
          {onExportPBIT && (
            <button
              type="button"
              onClick={handleDownloadPBIT}
              disabled={busyAction !== null}
              className="w-full flex items-center justify-between p-3 bg-[#FFFBEB] hover:bg-white border border-[#F2C811]/70 hover:border-[#E05E10] rounded-sm text-left transition-colors group disabled:opacity-60 cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 bg-[#F2C811]/25 text-[#996B00] rounded-sm">
                  <FileBarChart2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#252423] flex items-center gap-2">
                    <span>Power BI Desktop Template (.pbit)</span>
                    <span className="text-[10px] font-semibold text-[#996B00]">
                      Power BI Compatible
                    </span>
                  </div>
                  <div className="text-[11px] text-[#605E5C]">
                    Opens natively in Microsoft Power BI Desktop with data, Power Query M, DAX formulas & charts
                  </div>
                </div>
              </div>
              {busyAction === 'pbit' ? (
                <Loader2 className="w-4 h-4 text-[#E05E10] animate-spin shrink-0" />
              ) : (
                <Download className="w-4 h-4 text-[#605E5C] group-hover:text-[#E05E10] shrink-0" />
              )}
            </button>
          )}

          {/* Microsoft Power BI Project (.pbip.zip) */}
          {onExportPBIP && (
            <button
              type="button"
              onClick={handleDownloadPBIP}
              disabled={busyAction !== null}
              className="w-full flex items-center justify-between p-3 bg-[#FAF9F8] hover:bg-white border border-[#E1DFDD] hover:border-[#E05E10] rounded-sm text-left transition-colors group disabled:opacity-60 cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 bg-[#EFF6FF] text-[#1D4ED8] rounded-sm">
                  <FolderArchive className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#252423]">
                    Power BI Project Bundle (.pbip.zip)
                  </div>
                  <div className="text-[11px] text-[#605E5C]">
                    Official .pbip folder structure (SemanticModel + Report + CSV) for Power BI Desktop & Git
                  </div>
                </div>
              </div>
              {busyAction === 'pbip' ? (
                <Loader2 className="w-4 h-4 text-[#E05E10] animate-spin shrink-0" />
              ) : (
                <Download className="w-4 h-4 text-[#605E5C] group-hover:text-[#E05E10] shrink-0" />
              )}
            </button>
          )}

          {/* Executive PDF Report */}
          <button
            type="button"
            onClick={handleDownloadPDF}
            disabled={busyAction !== null}
            className="w-full flex items-center justify-between p-3 bg-[#FAF9F8] hover:bg-white border border-[#E1DFDD] hover:border-[#E05E10] rounded-sm text-left transition-colors group disabled:opacity-60 cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-[#FFF3EB] text-[#E05E10] rounded-sm">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#252423]">
                  Executive PDF Report (.pdf)
                </div>
                <div className="text-[11px] text-[#605E5C]">
                  Offline report with active filters, KPIs, and high-res visual canvas
                </div>
              </div>
            </div>
            {busyAction === 'pdf' ? (
              <Loader2 className="w-4 h-4 text-[#E05E10] animate-spin shrink-0" />
            ) : (
              <Download className="w-4 h-4 text-[#605E5C] group-hover:text-[#E05E10] shrink-0" />
            )}
          </button>

          {/* Report Canvas Snapshot PNG */}
          <button
            type="button"
            onClick={handleDownloadDashboardPNG}
            disabled={busyAction !== null}
            className="w-full flex items-center justify-between p-3 bg-[#FAF9F8] hover:bg-white border border-[#E1DFDD] hover:border-[#E05E10] rounded-sm text-left transition-colors group disabled:opacity-60 cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-[#EFF6FF] text-[#1D4ED8] rounded-sm">
                <Image className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#252423]">
                  Report Canvas Snapshot (.png)
                </div>
                <div className="text-[11px] text-[#605E5C]">
                  2x resolution image ready for slide decks and presentations
                </div>
              </div>
            </div>
            {busyAction === 'png' ? (
              <Loader2 className="w-4 h-4 text-[#E05E10] animate-spin shrink-0" />
            ) : (
              <Download className="w-4 h-4 text-[#605E5C] group-hover:text-[#E05E10] shrink-0" />
            )}
          </button>

          {/* Excel Workbook (.xlsx) */}
          <button
            type="button"
            onClick={handleDownloadExcel}
            disabled={busyAction !== null}
            className="w-full flex items-center justify-between p-3 bg-[#FAF9F8] hover:bg-white border border-[#E1DFDD] hover:border-[#E05E10] rounded-sm text-left transition-colors group disabled:opacity-60 cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-[#DFF6DD] text-[#107C10] rounded-sm">
                <TableIcon className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#252423]">
                  Microsoft Excel Workbook (.xlsx)
                </div>
                <div className="text-[11px] text-[#605E5C] font-mono tabular-nums">
                  {records.length} rows · Auto-sized columns ready for Excel
                </div>
              </div>
            </div>
            <Download className="w-4 h-4 text-[#605E5C] group-hover:text-[#E05E10] shrink-0" />
          </button>

          {/* Filtered Data Spreadsheet (.csv) */}
          <button
            type="button"
            onClick={handleDownloadCSV}
            disabled={busyAction !== null}
            className="w-full flex items-center justify-between p-3 bg-[#FAF9F8] hover:bg-white border border-[#E1DFDD] hover:border-[#E05E10] rounded-sm text-left transition-colors group disabled:opacity-60 cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-[#DFF6DD] text-[#107C10] rounded-sm">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#252423]">
                  Filtered Data Spreadsheet (.csv)
                </div>
                <div className="text-[11px] text-[#605E5C] font-mono tabular-nums">
                  {records.length} rows · Compatible with Excel, Sheets, R, and Python
                </div>
              </div>
            </div>
            <Download className="w-4 h-4 text-[#605E5C] group-hover:text-[#E05E10] shrink-0" />
          </button>

          {/* Structured JSON Document (.json) */}
          <button
            type="button"
            onClick={handleDownloadJSON}
            disabled={busyAction !== null}
            className="w-full flex items-center justify-between p-3 bg-[#FAF9F8] hover:bg-white border border-[#E1DFDD] hover:border-[#E05E10] rounded-sm text-left transition-colors group disabled:opacity-60 cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-[#FFF3EB] text-[#E05E10] rounded-sm">
                <FileCode className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#252423]">
                  Structured JSON Document (.json)
                </div>
                <div className="text-[11px] text-[#605E5C]">
                  Filtered records array for APIs and downstream tooling
                </div>
              </div>
            </div>
            <Download className="w-4 h-4 text-[#605E5C] group-hover:text-[#E05E10] shrink-0" />
          </button>

          {/* Print Report Page */}
          <button
            type="button"
            onClick={handleBrowserPrint}
            disabled={busyAction !== null}
            className="w-full flex items-center justify-between p-3 bg-[#FAF9F8] hover:bg-white border border-[#E1DFDD] hover:border-[#E05E10] rounded-sm text-left transition-colors group disabled:opacity-60 cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-[#EDEBE9] text-[#3B3A39] rounded-sm">
                <Printer className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#252423]">
                  Print Report Page
                </div>
                <div className="text-[11px] text-[#605E5C]">
                  Opens system print dialog formatted for Letter / A4
                </div>
              </div>
            </div>
            <Printer className="w-4 h-4 text-[#605E5C] group-hover:text-[#E05E10] shrink-0" />
          </button>
        </div>

        <div className="pt-2 flex items-center justify-between border-t border-[#E1DFDD] text-[11px] text-[#605E5C]">
          <span className="font-mono tabular-nums">
            Targeting {records.length} of {totalRecordsCount} rows
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium text-[#252423] bg-[#F3F2F1] hover:bg-[#E1DFDD] rounded-sm transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
