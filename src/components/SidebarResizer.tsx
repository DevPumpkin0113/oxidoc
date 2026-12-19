import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { t } from "../settings/i18n";
import {
  clampSidebarWidth,
  SIDEBAR_WIDTH,
  useWorkspace,
} from "../workspace/store";
import styles from "./SidebarResizer.module.css";

const KEY_STEP = 16;
/**
 * Dragging this far past the minimum width closes the sidebar, as in VS Code;
 * from the closed edge handle, dragging past the same point opens it.
 */
const COLLAPSE_DISTANCE = 60;
const WIDTH_VARIABLE = "--sidebar-width";
const COLLAPSING_ATTRIBUTE = "data-sidebar-collapsing";

const isOpen = () => useWorkspace.getState().layout.sidebar;
const setOpen = (sidebar: boolean) =>
  useWorkspace.getState().setLayout({ sidebar });

interface Drag {
  startX: number;
  /** Width the drag starts from: 0 when it starts at the closed edge. */
  startWidth: number;
  wasOpen: boolean;
}

/**
 * Drag handle between the sidebar and the content panel. While dragging it
 * only updates a CSS variable on the workbench; the width is stored once the
 * pointer is released so the session is not saved on every move. Dragging
 * well past the minimum previews and then closes the sidebar, keeping the
 * last width for when it opens again. While the sidebar is closed the handle
 * stays at the window's left edge, and dragging it right opens the sidebar.
 */
export default function SidebarResizer() {
  const open = useWorkspace((state) => state.layout.sidebar);
  const width = useWorkspace((state) => state.layout.sidebarWidth);
  const drag = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState(false);

  const commit = (value: number) =>
    useWorkspace
      .getState()
      .setLayout({ sidebarWidth: clampSidebarWidth(value) });
  const workbench = (element: HTMLElement) => element.parentElement;

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      startX: event.clientX,
      startWidth: open ? width : 0,
      wasOpen: open,
    };
    setDragging(true);
    document.body.classList.add(styles.resizing);
  }
  /** The width under the pointer, or `null` when the sidebar would be closed. */
  function target(event: PointerEvent<HTMLDivElement>) {
    const raw = drag.current!.startWidth + event.clientX - drag.current!.startX;
    return raw < SIDEBAR_WIDTH.min - COLLAPSE_DISTANCE
      ? null
      : clampSidebarWidth(raw);
  }
  function preview(element: HTMLElement, next: number | null) {
    const parent = workbench(element);
    if (!parent) return;
    // The collapsing layout only applies while the sidebar is rendered.
    parent.toggleAttribute(COLLAPSING_ATTRIBUTE, next === null && isOpen());
    if (next !== null) parent.style.setProperty(WIDTH_VARIABLE, `${next}px`);
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const next = target(event);
    // Opening from the edge shows the sidebar during the drag; this element
    // stays mounted, so it keeps the captured pointer.
    if (next !== null && !isOpen()) setOpen(true);
    preview(event.currentTarget, next);
  }
  function finish(event: PointerEvent<HTMLDivElement>, cancelled: boolean) {
    if (!drag.current) return;
    const { wasOpen } = drag.current;
    const next = cancelled ? (wasOpen ? width : null) : target(event);
    drag.current = null;
    setDragging(false);
    document.body.classList.remove(styles.resizing);
    workbench(event.currentTarget)?.removeAttribute(COLLAPSING_ATTRIBUTE);
    // Match the stored width even when React has nothing new to render.
    workbench(event.currentTarget)?.style.setProperty(
      WIDTH_VARIABLE,
      `${next ?? width}px`,
    );
    if (next === null) {
      if (isOpen()) setOpen(false);
    } else {
      if (!isOpen()) setOpen(true);
      commit(next);
    }
  }
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!open) {
      if (["ArrowRight", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }
    const changes: Record<string, number> = {
      ArrowLeft: width - KEY_STEP,
      ArrowRight: width + KEY_STEP,
      Home: SIDEBAR_WIDTH.min,
      End: SIDEBAR_WIDTH.max,
    };
    if (!(event.key in changes)) return;
    event.preventDefault();
    commit(changes[event.key]);
  }
  function onDoubleClick() {
    commit(SIDEBAR_WIDTH.default);
    if (!open) setOpen(true);
  }

  return (
    <div
      className={`${styles.resizer} ${open ? "" : styles.closed} ${dragging ? styles.dragging : ""}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={t("사이드바 너비")}
      aria-valuemin={0}
      aria-valuemax={SIDEBAR_WIDTH.max}
      aria-valuenow={open ? width : 0}
      title={
        open
          ? t(
              "끌어서 사이드바 너비 조절, 왼쪽 끝까지 끌면 닫기 (더블클릭: 기본값)",
            )
          : t("오른쪽으로 끌어서 사이드바 열기 (더블클릭: 기본 너비로 열기)")
      }
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => finish(event, false)}
      onPointerCancel={(event) => finish(event, true)}
      onDoubleClick={onDoubleClick}
      onKeyDown={onKeyDown}
    />
  );
}
