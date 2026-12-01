import type { Project } from "./api";
import { isImageFile } from "./documentTypes";

/**
 * Workspace of files opened through the OS outside every project. Its document
 * ids are absolute `/`-separated paths; project-wide features are off.
 */
export const EXTERNAL_PROJECT: Project = {
  name: "External",
  path: "external:",
  kind: "external",
};
export const isExternal = (project: Project | null | undefined) =>
  project?.kind === "external";

/** Windows path without the `\\?\` prefix Rust canonicalization adds. */
const displayPath = (path: string) =>
  path.replace(/^\\\\\?\\UNC\\/, "\\\\").replace(/^\\\\\?\\/, "");

/** Drive (or share) and the last two folders, e.g. `C:\…\docs\notes`. */
export function shortPath(path: string) {
  const display = displayPath(path);
  const parts = display.split(/[\\/]/).filter(Boolean);
  if (parts.length <= 3) return display;
  const head = display.startsWith("\\\\") ? `\\\\${parts[0]}` : parts[0];
  return [head, "…", ...parts.slice(-2)].join("\\");
}
export interface Document {
  id: string;
  name: string;
  folder: string;
  content: string;
  savedContent: string;
  diskContent?: string | null;
}
export interface Layout {
  explorerView: "documents" | "all";
  sidebar: boolean;
  activity: "files" | "search" | "projects";
  view: "edit" | "split" | "preview";
  outline: boolean;
  sync: boolean;
  /** Sidebar width in CSS pixels; shared by every project tab. */
  sidebarWidth: number;
  /** Outline panel moved by its handle; `null` keeps the top right corner. */
  outlinePosition: OutlinePosition | null;
  /** Editor's share of the split view width (or height when stacked). */
  splitRatio: number;
}
/** Distances in CSS pixels from the document area's right and top edges. */
export interface OutlinePosition {
  right: number;
  top: number;
}
export const SIDEBAR_WIDTH = { min: 180, max: 600, default: 240 } as const;
export const clampSidebarWidth = (width: number) =>
  Math.round(Math.min(SIDEBAR_WIDTH.max, Math.max(SIDEBAR_WIDTH.min, width)));
export const SPLIT_RATIO = { min: 0.2, max: 0.8, default: 0.5 } as const;
export const clampSplitRatio = (ratio: number) =>
  Math.round(
    Math.min(SPLIT_RATIO.max, Math.max(SPLIT_RATIO.min, ratio)) * 1000,
  ) / 1000;
/** Upper bound for a stored offset; the view clamps it to the real area. */
const MAX_OUTLINE_OFFSET = 10_000;
const outlineOffset = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.round(Math.min(MAX_OUTLINE_OFFSET, Math.max(0, value)))
    : null;
function parseOutlinePosition(value: unknown): OutlinePosition | null {
  const data = record(value);
  const right = outlineOffset(data.right);
  const top = outlineOffset(data.top);
  return right === null || top === null ? null : { right, top };
}
export const defaultLayout: Layout = {
  explorerView: "documents",
  sidebar: true,
  activity: "files",
  view: "split",
  outline: false,
  sync: true,
  sidebarWidth: SIDEBAR_WIDTH.default,
  outlinePosition: null,
  splitRatio: SPLIT_RATIO.default,
};
export interface Session {
  paths: string[];
  activeId: string | null;
  layout: Layout;
}

const MAX_SESSION_DOCUMENTS = 100;
const MAX_PATH_LENGTH = 4096;

export const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

export function parseLayout(value: unknown): Layout {
  const data = record(value);
  return {
    sidebar: typeof data.sidebar === "boolean" ? data.sidebar : true,
    explorerView: data.explorerView === "all" ? "all" : "documents",
    activity: ["files", "search", "projects"].includes(String(data.activity))
      ? (data.activity as Layout["activity"])
      : "files",
    view: ["edit", "split", "preview"].includes(String(data.view))
      ? (data.view as Layout["view"])
      : "split",
    outline: data.outline === true,
    sync: data.sync !== false,
    sidebarWidth:
      typeof data.sidebarWidth === "number" &&
      Number.isFinite(data.sidebarWidth)
        ? clampSidebarWidth(data.sidebarWidth)
        : SIDEBAR_WIDTH.default,
    outlinePosition: parseOutlinePosition(data.outlinePosition),
    splitRatio:
      typeof data.splitRatio === "number" && Number.isFinite(data.splitRatio)
        ? clampSplitRatio(data.splitRatio)
        : SPLIT_RATIO.default,
  };
}

export function parseSession(value: unknown, layout: Layout): Session {
  const data = record(value);
  return {
    paths: Array.isArray(data.paths)
      ? data.paths
          .filter(
            (path): path is string =>
              typeof path === "string" && path.length < MAX_PATH_LENGTH,
          )
          .filter(
            (path, index, all) =>
              all.findIndex((candidate) =>
                sameDocumentPath(candidate, path),
              ) === index,
          )
          .slice(0, MAX_SESSION_DOCUMENTS)
      : [],
    activeId: typeof data.activeId === "string" ? data.activeId : null,
    layout: data.layout ? parseLayout(data.layout) : layout,
  };
}

// Image tabs have no text: `content`/`savedContent` hold the file stamp that
// reloads the view, and they are never dirty, saved or recovered.
export const isDirty = (document: Document) =>
  !isImageFile(document.id) &&
  (document.content !== document.savedContent || document.diskContent === null);

// Windows is the supported desktop target; use the same identity for links,
// explorer paths, save targets and descendant operations.
const pathKey = (path: string) => path.replace(/\\/g, "/").toLowerCase();
export const sameDocumentPath = (a: string, b: string) =>
  pathKey(a) === pathKey(b);
export const isDocumentUnder = (id: string, path: string) =>
  sameDocumentPath(id, path) || pathKey(id).startsWith(pathKey(path) + "/");

export const documentFrom = (path: string, content: string): Document => ({
  id: path,
  name: path.split("/").pop() ?? path,
  folder: path.split("/").slice(0, -1).join("/"),
  content,
  savedContent: content,
});
