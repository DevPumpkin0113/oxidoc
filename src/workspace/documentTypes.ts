import type { Entry } from "./api";
/** Markdown sources; same list as `MARKDOWN_EXTENSIONS` in index.rs. */
export const MARKDOWN_EXTENSIONS = [
  "md",
  "markdown",
  "mdown",
  "mkd",
  "mkdn",
  "mdwn",
  "mdx",
  "qmd",
  "rmd",
] as const;
const markdownPattern = new RegExp(
  `\\.(${MARKDOWN_EXTENSIONS.join("|")})$`,
  "i",
);
export const isMarkdownFile = (name: string) => markdownPattern.test(name);
export const isMermaidFile = (name: string) => /\.(mmd|mermaid)$/i.test(name);
export const isDocumentFile = (name: string) =>
  isMarkdownFile(name) || isMermaidFile(name);
/**
 * Raster images opened read-only in an image tab (the formats `read_image`
 * serves). SVG stays excluded, as in the preview.
 */
export const isImageFile = (name: string) =>
  /\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(name);

/**
 * Plain text: listed in the document view, edited without Markdown tools and
 * shown without a preview, whatever view the layout asks for.
 */
export const isPlainTextFile = (name: string) =>
  /\.(txt|log|csv|tsv)$/i.test(name);
/** HTML pages, run in a sandboxed preview frame (see `HtmlPreview`). */
export const isHtmlFile = (name: string) => /\.html?$/i.test(name);
/** Documents with headings to outline and a preview to scroll in sync. */
export const hasOutline = (name: string) =>
  !isPlainTextFile(name) && !isHtmlFile(name);
/** The view a document actually shows; plain text has only the editor. */
export const documentView = <View extends string>(view: View, id: string) =>
  isPlainTextFile(id) ? "edit" : view;

/** Files the document view lists (see `visibility.rs`). */
export const isViewableFile = (name: string) =>
  isDocumentFile(name) ||
  isPlainTextFile(name) ||
  isHtmlFile(name) ||
  isImageFile(name);

export function visibleEntries(
  entries: Entry[],
  tree: Record<string, Entry[]>,
  view: "documents" | "all",
) {
  if (view === "all") return entries;
  const hasDocuments = (entry: Entry, visited = new Set<string>()): boolean => {
    if (!entry.isDirectory) return isViewableFile(entry.name);
    if (typeof entry.hasDocuments === "boolean") return entry.hasDocuments;
    if (visited.has(entry.path)) return false;
    const children = tree[entry.path];
    if (!children) return true;
    const next = new Set(visited).add(entry.path);
    return children.some((child) => hasDocuments(child, next));
  };
  return entries.filter((entry) => hasDocuments(entry));
}
