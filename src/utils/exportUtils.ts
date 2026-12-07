import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  AggregatedDataPoint,
  WidgetConfig,
  GlobalFilterState,
  ColumnMeta,
} from '../types/dashboard';

function sanitizeFileSlug(name: string): string {
  const clean = name
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || 'mavennet_report';
}

function shouldIncludeNode(node: HTMLElement): boolean {
  if (!node || typeof node.getAttribute !== 'function') return true;
  if (node.classList?.contains('no-export')) return false;
  if (node.getAttribute('data-no-export') === 'true') return false;
  return true;
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

function loadImageDimensions(
  dataUrl: string
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = reject;
    img.src = dataUrl;
  });
}

/**
 * Captures a DOM element to a high-DPI PNG data URL using native browser SVG foreignObject
 * rendering (html-to-image), which natively supports Tailwind v4 oklch/oklab/color-mix CSS
 * and Recharts SVGs. Automatically retries with skipFonts if cross-origin font CSS blocks rules.
 */
export async function captureElementToPngDataUrl(
  element: HTMLElement,
  pixelRatio = 2
): Promise<string> {
  const width = Math.max(element.scrollWidth, element.offsetWidth, 1);
  const height = Math.max(element.scrollHeight, element.offsetHeight, 1);

  const baseOptions = {
    pixelRatio,
    backgroundColor: '#ffffff',
    cacheBust: true,
    width,
    height,
    style: {
      margin: '0',
      transform: 'none',
    },
    filter: shouldIncludeNode,
  };

  try {
    return await toPng(element, baseOptions);
  } catch {
    // Cross-origin stylesheet (e.g. Google Fonts) can block cssRules enumeration; retry with skipFonts
    return await toPng(element, {
      ...baseOptions,
      skipFonts: true,
      cacheBust: false,
    });
  }
}

/**
 * Downloads a DOM element (widget or entire report page) as a crisp high-DPI PNG image.
 */
export async function exportElementAsPNG(
  elementId: string,
  fileName: string
): Promise<boolean> {
  const element = document.getElementById(elementId);
  if (!element) {
    console.error(`Element with id ${elementId} not found.`);
    return false;
  }

  try {
    const dataUrl = await captureElementToPngDataUrl(element, 2);
    const blob = await dataUrlToBlob(dataUrl);
    const baseName = fileName.replace(/\.png$/i, '');
    triggerBlobDownload(blob, `${sanitizeFileSlug(baseName)}.png`);
    return true;
  } catch (err) {
    console.error('Failed to export element as PNG:', err);
    return false;
  }
}

/**
 * Exports widget aggregated data points as a clean UTF-8 CSV file.
 */
export function exportWidgetAsCSV(
  data: AggregatedDataPoint[],
  config: WidgetConfig,
  fileName?: string
): boolean {
  if (!data || data.length === 0) return false;

  const dimHeader = config.dimension || 'Category';
  const metricHeader = `${config.aggregation.toUpperCase()} of ${config.metric || 'Value'}`;

  const headers = [dimHeader, metricHeader, 'Record Count'];
  const rows = data.map((item) => {
    const label = `"${String(item.label).replace(/"/g, '""')}"`;
    const val = item.value;
    const count = item.count;
    return `${label},${val},${count}`;
  });

  const csvContent =
    '\uFEFF' +
    [headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const baseName = (fileName || `${config.title}_data`).replace(/\.csv$/i, '');
  triggerBlobDownload(blob, `${sanitizeFileSlug(baseName)}.csv`);
  return true;
}

/**
 * Generates and downloads a crisp light-mode PDF executive report for offline distribution.
 */
export async function exportDashboardAsPDF(options: {
  dashboardElementId: string;
  datasetName: string;
  filters: GlobalFilterState;
  columns: ColumnMeta[];
  totalRecordsCount: number;
  filteredRecordsCount: number;
}): Promise<boolean> {
  const {
    dashboardElementId,
    datasetName,
    filters,
    columns,
    totalRecordsCount,
    filteredRecordsCount,
  } = options;

  try {
    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'pt',
      format: 'a4',
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 30;

    const drawHeader = (pageNum: number, totalPages: number) => {
      // Crisp White Page Background
      pdf.setFillColor(255, 255, 255);
      pdf.rect(0, 0, pageWidth, pageHeight, 'F');

      // Mavennet Brand top accent bar (#E05E10)
      pdf.setFillColor(224, 94, 16);
      pdf.rect(0, 0, pageWidth, 6, 'F');

      // Header Title
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(15);
      pdf.setTextColor(37, 36, 35);
      pdf.text(`Mavennet Data Studio — ${datasetName}`, margin, 34);

      // Metadata Subtitle
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(96, 94, 92);

      const dateStr = new Date().toLocaleString();
      const activePeriod = filters.dateRange.preset.toUpperCase();
      const activeSearch = filters.searchQuery ? `"${filters.searchQuery}"` : 'None';
      const activeCatCount = Object.keys(filters.categorical || {}).length;
      const filterInfo = `Generated: ${dateStr}  |  Period: ${activePeriod}  |  Filters: ${activeCatCount}  |  Search: ${activeSearch}  |  Records: ${filteredRecordsCount} of ${totalRecordsCount}`;
      pdf.text(filterInfo, margin, 50);

      // Hairline divider
      pdf.setDrawColor(225, 223, 221);
      pdf.setLineWidth(1);
      pdf.line(margin, 60, pageWidth - margin, 60);

      // Footer
      pdf.setFontSize(8);
      pdf.setTextColor(121, 119, 117);
      pdf.text('Mavennet Data Studio — Offline Executive Report', margin, pageHeight - 14);
      pdf.text(`Page ${pageNum} of ${totalPages}`, pageWidth - margin - 52, pageHeight - 14);
    };

    const element = document.getElementById(dashboardElementId);
    let imgData: string | null = null;
    let imgDims: { width: number; height: number } | null = null;

    if (element) {
      try {
        imgData = await captureElementToPngDataUrl(element, 2);
        imgDims = await loadImageDimensions(imgData);
      } catch (captureErr) {
        console.warn('Canvas snapshot unavailable for PDF, using structured summary fallback:', captureErr);
      }
    }

    if (imgData && imgDims && imgDims.width > 0 && imgDims.height > 0) {
      const availableWidth = pageWidth - margin * 2;
      const availableHeight = pageHeight - 96;
      const imgRatio = imgDims.width / imgDims.height;

      let renderWidth = availableWidth;
      let renderHeight = renderWidth / imgRatio;

      if (renderHeight > availableHeight) {
        renderHeight = availableHeight;
        renderWidth = renderHeight * imgRatio;
      }

      drawHeader(1, 1);
      const xOffset = margin + (availableWidth - renderWidth) / 2;
      const yOffset = 72;
      pdf.addImage(imgData, 'PNG', xOffset, yOffset, renderWidth, renderHeight);
    } else {
      drawHeader(1, 1);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(12);
      pdf.setTextColor(37, 36, 35);
      pdf.text('Dataset Schema Summary', margin, 90);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9.5);
      pdf.setTextColor(96, 94, 92);
      if (columns.length === 0) {
        pdf.text('No dataset columns loaded in the current workspace.', margin, 112);
      } else {
        columns.slice(0, 22).forEach((col, idx) => {
          const y = 114 + idx * 18;
          pdf.text(
            `${idx + 1}. ${col.label} (${col.type})${col.isCalculated ? ' [Calculated]' : ''}`,
            margin + 8,
            y
          );
        });
      }
    }

    const pdfBlob = pdf.output('blob');
    triggerBlobDownload(pdfBlob, `${sanitizeFileSlug(datasetName)}_report.pdf`);
    return true;
  } catch (err) {
    console.error('Failed to generate PDF report:', err);
    return false;
  }
}
