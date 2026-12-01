import { expect, it } from "vitest";
import {
  documentView,
  hasOutline,
  isDocumentFile,
  isHtmlFile,
  isPlainTextFile,
  isImageFile,
  isMarkdownFile,
  isMermaidFile,
  visibleEntries,
} from "./documentTypes";
import { defaultLayout, parseLayout } from "./store";
it("document extensions and persisted view defaults", () => {
  expect(["notes.MD", "a.mmd", "a.MERMAID"].every(isDocumentFile)).toBe(true);
  expect(isDocumentFile("README.txt")).toBe(false);
  const markdown = ["a.markdown", "b.MDOWN", "c.mkd", "d.mkdn", "e.mdwn"];
  expect([...markdown, "g.qmd", "h.Rmd"].every(isMarkdownFile)).toBe(true);
  expect(["xmd", "a.md.txt", "a.mmd"].some(isMarkdownFile)).toBe(false);
  // MDX opens as plain Markdown; its JSX and ESM are not interpreted.
  expect(isMarkdownFile("page.MDX")).toBe(true);
  expect(["a.txt", "b.LOG", "c.csv", "d.tsv"].every(isPlainTextFile)).toBe(
    true,
  );
  expect(["a.md", "a.json", "txt"].some(isPlainTextFile)).toBe(false);
  expect(documentView("preview", "notes.txt")).toBe("edit");
  expect(documentView("split", "notes.md")).toBe("split");
  expect(["a.html", "b.HTM"].every(isHtmlFile)).toBe(true);
  expect(isHtmlFile("a.xhtml")).toBe(false);
  expect(documentView("preview", "page.html")).toBe("preview");
  expect(["page.html", "a.txt"].some(hasOutline)).toBe(false);
  expect(["a.md", "a.mmd"].every(hasOutline)).toBe(true);
  expect(isMermaidFile("a.mmd")).toBe(true);
  expect(["a.PNG", "b.jpeg", "c.webp"].every(isImageFile)).toBe(true);
  expect(isImageFile("d.svg")).toBe(false);
  expect(parseLayout({}).explorerView).toBe("documents");
  expect(parseLayout({ explorerView: "all" }).explorerView).toBe("all");
  expect(parseLayout({ explorerView: "invalid" }).explorerView).toBe(
    defaultLayout.explorerView,
  );
});
it("default view prunes nested non-document/empty folders, all view preserves them", () => {
  const entries = [
    {
      path: "empty",
      name: "empty",
      isDirectory: true,
      hasChildren: false,
      hasDocuments: false,
    },
    { path: "chain", name: "chain", isDirectory: true },
    { path: "docs", name: "docs", isDirectory: true },
    { path: "notes.MD", name: "notes.MD", isDirectory: false },
    { path: "image.png", name: "image.png", isDirectory: false },
    { path: "vector.svg", name: "vector.svg", isDirectory: false },
    { path: "notes.txt", name: "notes.txt", isDirectory: false },
    { path: "server.log", name: "server.log", isDirectory: false },
    { path: "data.json", name: "data.json", isDirectory: false },
    { path: "page.html", name: "page.html", isDirectory: false },
  ];
  const tree = {
    chain: [{ path: "chain/child", name: "child", isDirectory: true }],
    "chain/child": [],
    docs: [{ path: "docs/flow.mmd", name: "flow.mmd", isDirectory: false }],
  };
  expect(
    visibleEntries(entries, tree, "documents").map((entry) => entry.path),
  ).toEqual([
    "docs",
    "notes.MD",
    "image.png",
    "notes.txt",
    "server.log",
    "page.html",
  ]);
  expect(visibleEntries(entries, tree, "all")).toEqual(entries);
});
