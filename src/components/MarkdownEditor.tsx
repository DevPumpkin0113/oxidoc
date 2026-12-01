import {
  useSettings,
  effectiveTheme,
  effectiveLanguage,
  editorFontStack,
} from "../settings/store";
import {
  setMonacoLanguage,
  localizeFindWidget,
} from "../settings/monacoLocale";
import { t } from "../settings/i18n";
import { useEffect, useRef } from "react";
import * as monaco from "monaco-editor/editor/editor.api.js";
import "monaco-editor/languages/definitions/markdown/register.js";
import "monaco-editor/languages/definitions/html/register.js";
import "monaco-editor/languages/definitions/css/register.js";
import "monaco-editor/languages/definitions/javascript/register.js";
import "monaco-editor/editor/contrib/find/browser/findController.js";
import "monaco-editor/editor/contrib/suggest/browser/suggestController.js";
import "monaco-editor/editor/contrib/hover/browser/hoverContribution.js";
import "../styles/monaco-icons.css";
import "../workspace/monacoEnvironment";
import { applyMonacoTheme } from "../settings/monacoTheme";
import type { ScrollTarget, Navigation } from "./MarkdownPreview";
import { scrollEdge, type ScrollEdge } from "../workspace/scroll";
import { editorTextAction } from "../workspace/editorTextActions";
import { pasteEditorImage } from "../workspace/editorImages";
import { attachMarkdownLinks } from "../workspace/editorLinks";
import { attachFrontMatter } from "../workspace/editorFrontMatter";
import {
  isHtmlFile,
  isMermaidFile,
  isPlainTextFile,
} from "../workspace/documentTypes";
import type { TextAction } from "../workspace/textContext";
import { useWorkspace } from "../workspace/store";
interface CachedModel {
  model: monaco.editor.ITextModel;
  view: monaco.editor.ICodeEditorViewState | null;
}
const models = new Map<string, CachedModel>();
export interface EditorCommand {
  id: "find" | "replace" | "undo" | "redo" | TextAction;
  token: number;
}
export interface EditorContext {
  x: number;
  y: number;
  hasSelection: boolean;
  readOnly: boolean;
}
interface Props {
  documentId: string;
  projectPath?: string;
  value: string;
  onChange: (value: string) => void;
  onCursor: (line: number, column: number) => void;
  /** Selected text of all selections, `""` when nothing is selected. */
  onSelection?: (text: string) => void;
  readOnly?: boolean;
  onScrollLine?: (line: number, edge?: ScrollEdge) => void;
  syncTarget?: ScrollTarget;
  navigation?: Navigation;
  command?: EditorCommand;
  onCommandHandled?: () => void;
  onContextMenu?: (context: EditorContext) => void;
}
export default function MarkdownEditor({
  documentId,
  projectPath = "sample",
  value,
  onChange,
  onCursor,
  onSelection,
  readOnly = false,
  onScrollLine,
  syncTarget,
  navigation,
  command,
  onCommandHandled,
  onContextMenu,
}: Props) {
  const theme = useSettings(effectiveTheme);
  const language = useSettings(effectiveLanguage);
  const fontSize = useSettings((state) => state.settings.editorFontSize);
  const fontFamily = useSettings((state) =>
    editorFontStack(state.settings.editorFontFamily),
  );
  const wordWrap = useSettings((state) =>
    state.settings.editorWordWrap ? "on" : "off",
  );
  const container = useRef<HTMLDivElement>(null);
  const editor = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const suppress = useRef(false);
  const updatingModel = useRef(false);
  // Last content sent through onChange; skips copying the model when the
  // prop is just that edit coming back.
  const emitted = useRef<string | null>(null);
  const imagePasting = useRef(false);
  const frame = useRef(0);
  const callbacks = useRef({
    onChange,
    onCursor,
    onSelection,
    onScrollLine,
    onContextMenu,
  });
  useEffect(() => {
    setMonacoLanguage(language);
  }, [language]);
  useEffect(() => {
    applyMonacoTheme(monaco, theme);
    // Options change on the live editor so the model and its undo stack stay.
    editor.current?.updateOptions({
      fontSize,
      fontFamily,
      lineHeight: Math.round(fontSize * 1.9),
      wordWrap,
    });
  }, [theme, fontSize, fontFamily, wordWrap]);
  useEffect(() => {
    callbacks.current = {
      onChange,
      onCursor,
      onSelection,
      onScrollLine,
      onContextMenu,
    };
  }, [onChange, onCursor, onSelection, onScrollLine, onContextMenu]);
  useEffect(() => {
    editor.current?.updateOptions({ readOnly });
  }, [readOnly]);
  useEffect(() => {
    if (!container.current) return;
    const key = `${projectPath}\0${documentId}`;
    const html = isHtmlFile(documentId);
    const markdownTools =
      !html && !isMermaidFile(documentId) && !isPlainTextFile(documentId);
    let cached = models.get(key);
    if (!cached || cached.model.isDisposed()) {
      cached = {
        model: monaco.editor.createModel(
          value,
          markdownTools ? "markdown" : html ? "html" : "plaintext",
        ),
        view: null,
      };
      models.set(key, cached);
    } else if (cached.model.getValue() !== value) {
      cached.model.setValue(value);
      cached.view = null;
    }
    cached.model.updateOptions({ tabSize: 2, insertSpaces: true });
    const instance = monaco.editor.create(container.current, {
      model: cached.model,
      readOnly,
      contextmenu: false,
      theme: "oxidoc",
      automaticLayout: true,
      fontFamily,
      fontSize,
      lineHeight: Math.round(fontSize * 1.9),
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      find: { addExtraSpaceOnTop: false },
      wordWrap,
      padding: { top: 25, bottom: 32 },
      lineNumbersMinChars: 3,
      glyphMargin: false,
      folding: false,
      renderLineHighlight: "gutter",
      overviewRulerLanes: 0,
      hideCursorInOverviewRuler: true,
      scrollbar: { verticalScrollbarSize: 7, horizontalScrollbarSize: 7 },
    });
    editor.current = instance;
    const stopLinkTools = markdownTools
      ? attachMarkdownLinks(monaco, instance, projectPath, documentId)
      : () => {};
    const stopFrontMatter = markdownTools
      ? attachFrontMatter(instance)
      : () => {};
    const pasteImage = (event: ClipboardEvent) => {
      // Pasted images become Markdown image links, which only Markdown shows.
      if (!markdownTools) return;
      if (event.target instanceof HTMLInputElement) return;
      const item = Array.from(event.clipboardData?.items ?? []).find(
        (item) => item.kind === "file" && item.type.startsWith("image/"),
      );
      if (!item) return;
      event.preventDefault();
      event.stopPropagation();
      if (
        imagePasting.current ||
        instance.getOption(monaco.editor.EditorOption.readOnly)
      )
        return;
      const file = item.getAsFile();
      if (!file) return;
      imagePasting.current = true;
      void pasteEditorImage(instance, file, projectPath, documentId)
        .catch((error) => useWorkspace.setState({ error: String(error) }))
        .finally(() => {
          imagePasting.current = false;
        });
    };
    const pasteContainer = container.current;
    pasteContainer.addEventListener("paste", pasteImage, true);
    const contextMenu = instance.onContextMenu((event) => {
      if (!callbacks.current.onContextMenu) return;
      const target = event.event.browserEvent.target;
      if (target instanceof HTMLInputElement && target.selectionStart !== null)
        return;
      event.event.preventDefault();
      event.event.stopPropagation();
      callbacks.current.onContextMenu({
        x: event.event.posx,
        y: event.event.posy,
        hasSelection:
          instance.getSelections()?.some((selection) => !selection.isEmpty()) ??
          false,
        readOnly: instance.getOption(monaco.editor.EditorOption.readOnly),
      });
    });
    const stopLocalizing = localizeFindWidget(container.current, language);
    if (cached.view) instance.restoreViewState(cached.view);
    emitted.current = null;
    const changes = instance.onDidChangeModelContent(() => {
      if (updatingModel.current) return;
      const content = instance.getValue();
      emitted.current = content;
      callbacks.current.onChange(content);
    });
    const cursor = instance.onDidChangeCursorPosition((event) =>
      callbacks.current.onCursor(
        event.position.lineNumber,
        event.position.column,
      ),
    );
    const reportSelection = () => {
      const model = instance.getModel();
      const ranges = (instance.getSelections() ?? []).filter(
        (selection) => !selection.isEmpty(),
      );
      callbacks.current.onSelection?.(
        model
          ? ranges.map((range) => model.getValueInRange(range)).join("\n")
          : "",
      );
    };
    const selection = instance.onDidChangeCursorSelection(reportSelection);
    reportSelection();
    const scrolling = instance.onDidScrollChange(() => {
      if (suppress.current) return;
      const line = instance.getVisibleRanges()[0]?.startLineNumber ?? 1;
      callbacks.current.onScrollLine?.(
        line +
          Math.max(
            0,
            (instance.getScrollTop() - instance.getTopForLineNumber(line)) /
              instance.getOption(monaco.editor.EditorOption.lineHeight),
          ),
        scrollEdge(
          instance.getScrollTop(),
          instance.getScrollHeight(),
          instance.getLayoutInfo().height,
        ),
      );
    });
    return () => {
      cached.view = instance.saveViewState();
      stopLocalizing();
      changes.dispose();
      stopLinkTools();
      stopFrontMatter();
      cursor.dispose();
      selection.dispose();
      scrolling.dispose();
      contextMenu.dispose();
      pasteContainer.removeEventListener("paste", pasteImage, true);
      cancelAnimationFrame(frame.current);
      suppress.current = false;
      instance.dispose();
      editor.current = null;
      while (models.size > 30) {
        const oldest = models.keys().next().value;
        if (!oldest || oldest === key) break;
        models.get(oldest)?.model.dispose();
        models.delete(oldest);
      }
    };
    // Monaco retains per-document models and undo history across tab/view changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, projectPath, language]);
  useEffect(() => {
    if (value === emitted.current) return;
    const model = editor.current?.getModel();
    if (model && model.getValue() !== value) {
      // Monaco normalizes mixed line endings; loading props is not a user edit.
      updatingModel.current = true;
      try {
        model.setValue(value);
        emitted.current = value;
      } finally {
        updatingModel.current = false;
      }
    }
  }, [value]);
  useEffect(() => {
    const instance = editor.current;
    if (!instance || syncTarget?.source !== "preview") return;
    suppress.current = true;
    const line = Math.max(
      1,
      Math.min(instance.getModel()?.getLineCount() ?? 1, syncTarget.line),
    );
    instance.setScrollTop(
      syncTarget.edge === "end"
        ? Math.max(
            0,
            instance.getScrollHeight() - instance.getLayoutInfo().height,
          )
        : syncTarget.edge === "start"
          ? 0
          : instance.getTopForLineNumber(Math.floor(line)) +
            (line % 1) *
              instance.getOption(monaco.editor.EditorOption.lineHeight),
    );
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = requestAnimationFrame(() => {
        suppress.current = false;
      });
    });
  }, [syncTarget]);
  useEffect(() => {
    const instance = editor.current;
    if (!instance || !navigation) return;
    instance.setPosition({
      lineNumber: navigation.line,
      column: navigation.column ?? 1,
    });
    instance.revealLineInCenter(navigation.line);
    instance.focus();
  }, [navigation, documentId]);
  useEffect(() => {
    const instance = editor.current;
    if (!instance || !command) return;
    instance.focus();
    if (command.id === "find") void instance.getAction("actions.find")?.run();
    else if (command.id === "replace")
      void instance.getAction("editor.action.startFindReplaceAction")?.run();
    else if (["cut", "copy", "paste", "selectAll"].includes(command.id))
      void editorTextAction(instance, command.id as TextAction, () =>
        instance.getOption(monaco.editor.EditorOption.readOnly),
      ).catch((error) => useWorkspace.setState({ error: String(error) }));
    else instance.trigger("toolbar", command.id, null);
    onCommandHandled?.();
  }, [command, onCommandHandled]);
  return (
    <div
      ref={container}
      style={{ height: "100%", width: "100%" }}
      aria-label={t("Markdown 편집기")}
    />
  );
}
