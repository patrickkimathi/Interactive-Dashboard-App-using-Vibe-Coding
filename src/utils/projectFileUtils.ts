import {
  Dataset,
  ReportPage,
  GlobalFilterState,
} from '../types/dashboard';

export const PROJECT_FORMAT = 'mavennet-data-studio-project' as const;
export const PROJECT_VERSION = 1 as const;
const LIBRARY_STORAGE_KEY = 'mavennet_data_studio_saved_projects_v1';

export interface ProjectViewSettings {
  showGridlines: boolean;
  pageFit: 'fit' | 'wide';
  panesVisibility: {
    filters: boolean;
    visualizations: boolean;
    data: boolean;
  };
}

export interface MavennetProjectFile {
  format: typeof PROJECT_FORMAT;
  version: typeof PROJECT_VERSION;
  id: string;
  projectName: string;
  savedAt: string;
  dataset: Dataset | null;
  pages: ReportPage[];
  activePageId: string;
  filters: GlobalFilterState;
  viewSettings: ProjectViewSettings;
}

export interface SavedProjectSummary {
  id: string;
  projectName: string;
  savedAt: string;
  datasetName: string | null;
  rowCount: number;
  pageCount: number;
  visualCount: number;
}

export function sanitizeFileName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[<>:"/\\|?*]+/g, '')
    .replace(/\s+/g, '_');
  return cleaned || 'Untitled_Report';
}

export function buildProjectPayload(params: {
  id: string;
  projectName: string;
  dataset: Dataset | null;
  pages: ReportPage[];
  activePageId: string;
  filters: GlobalFilterState;
  viewSettings: ProjectViewSettings;
}): MavennetProjectFile {
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    id: params.id,
    projectName: params.projectName.trim() || 'Untitled Report',
    savedAt: new Date().toISOString(),
    dataset: params.dataset,
    pages: params.pages,
    activePageId: params.activePageId,
    filters: params.filters,
    viewSettings: params.viewSettings,
  };
}

/**
 * Triggers browser download of a portable Mavennet Data Studio project file (.mds.json).
 */
export function downloadProjectFile(project: MavennetProjectFile): void {
  const json = JSON.stringify(project, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const fileName = `${sanitizeFileName(project.projectName)}.mds.json`;
  link.setAttribute('href', url);
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Attempts to write directly to an already-acquired File System Access API handle.
 */
export async function writeToFileHandle(
  handle: any,
  project: MavennetProjectFile
): Promise<boolean> {
  if (!handle || typeof handle.createWritable !== 'function') return false;
  try {
    const writable = await handle.createWritable();
    await writable.write(JSON.stringify(project, null, 2));
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

/**
 * Attempts to open the native OS Save File Picker when supported & permitted.
 * Returns null if unsupported, blocked (e.g. iframe), or cancelled.
 */
export async function pickSaveFileHandle(
  suggestedName: string
): Promise<{ handle: any | null; cancelled: boolean }> {
  const win = window as any;
  if (typeof win.showSaveFilePicker !== 'function') {
    return { handle: null, cancelled: false };
  }
  try {
    const handle = await win.showSaveFilePicker({
      suggestedName: `${sanitizeFileName(suggestedName)}.mds.json`,
      types: [
        {
          description: 'Mavennet Data Studio Project',
          accept: { 'application/json': ['.mds.json', '.mds'] },
        },
      ],
    });
    return { handle, cancelled: false };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { handle: null, cancelled: true };
    }
    // SecurityError or cross-origin iframe restriction -> fall back gracefully
    return { handle: null, cancelled: false };
  }
}

/**
 * Parses raw text and returns a validated MavennetProjectFile if it matches our format,
 * or null if the JSON is a plain data array/object rather than a saved project.
 */
export function parseProjectFileText(rawText: string): MavennetProjectFile | null {
  try {
    const parsed = JSON.parse(rawText);
    if (
      parsed &&
      typeof parsed === 'object' &&
      parsed.format === PROJECT_FORMAT &&
      Array.isArray(parsed.pages)
    ) {
      return {
        format: PROJECT_FORMAT,
        version: PROJECT_VERSION,
        id: typeof parsed.id === 'string' ? parsed.id : `proj_${Date.now()}`,
        projectName:
          typeof parsed.projectName === 'string' && parsed.projectName.trim()
            ? parsed.projectName.trim()
            : 'Opened Report',
        savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
        dataset: parsed.dataset ?? null,
        pages:
          parsed.pages.length > 0
            ? parsed.pages
            : [{ id: 'page_1', name: 'Page 1', widgets: [] }],
        activePageId:
          typeof parsed.activePageId === 'string'
            ? parsed.activePageId
            : parsed.pages[0]?.id || 'page_1',
        filters: parsed.filters || {
          dateRange: { preset: 'all' },
          categorical: {},
          metricRanges: {},
          searchQuery: '',
        },
        viewSettings: parsed.viewSettings || {
          showGridlines: false,
          pageFit: 'fit',
          panesVisibility: { filters: true, visualizations: true, data: true },
        },
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Local Workspace Library (localStorage persistence for instant Save & Recent Reports).
 */
function readLibraryMap(): Record<string, MavennetProjectFile> {
  try {
    const raw = localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function listSavedProjects(): SavedProjectSummary[] {
  const map = readLibraryMap();
  return Object.values(map)
    .map((proj) => ({
      id: proj.id,
      projectName: proj.projectName,
      savedAt: proj.savedAt,
      datasetName: proj.dataset?.name || null,
      rowCount: proj.dataset?.records?.length || 0,
      pageCount: proj.pages?.length || 1,
      visualCount: (proj.pages || []).reduce((sum, p) => sum + (p.widgets?.length || 0), 0),
    }))
    .sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
}

export function saveProjectToLibrary(project: MavennetProjectFile): boolean {
  try {
    const map = readLibraryMap();
    map[project.id] = project;
    // Keep up to 12 most recent projects to stay well within localStorage quota
    const sortedEntries = Object.entries(map)
      .sort(
        (a, b) =>
          new Date(b[1].savedAt).getTime() - new Date(a[1].savedAt).getTime()
      )
      .slice(0, 12);
    localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(Object.fromEntries(sortedEntries)));
    return true;
  } catch {
    return false;
  }
}

export function loadProjectFromLibrary(id: string): MavennetProjectFile | null {
  const map = readLibraryMap();
  return map[id] || null;
}

export function deleteProjectFromLibrary(id: string): void {
  try {
    const map = readLibraryMap();
    delete map[id];
    localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}
