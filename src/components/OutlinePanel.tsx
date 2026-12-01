import { useRef, useState, type PointerEvent } from "react";
import type { CSSProperties } from "react";
import { t } from "../settings/i18n";
import type { OutlinePosition } from "../workspace/model";
import { useWorkspace } from "../workspace/store";
import { closeOutline, navigateTo } from "../workbench/actions";
import { OutlineList } from "./DocumentPanes";
import Icon from "./Icon";
import ScrollArea from "./ScrollArea";
import styles from "./OutlinePanel.module.css";

/** Height kept inside the document area so the handle can be grabbed again. */
const MIN_VISIBLE_HEIGHT = 80;
/** Gap kept from the area's top, left and right edges; matches the CSS. */
const EDGE_GAP = 10;

const clamp = (value: number, max: number) =>
  Math.round(Math.min(Math.max(EDGE_GAP, value), Math.max(EDGE_GAP, max)));

/**
 * Floating outline over the document area (its parent element). The handle
 * moves it inside that area; the screen follows while dragging and the
 * position is saved on release. Double-clicking the handle returns it to the
 * top right corner.
 */
export default function OutlinePanel({ documentId }: { documentId: string }) {
  const saved = useWorkspace((state) => state.layout.outlinePosition);
  const [dragged, setDragged] = useState<OutlinePosition | null>(null);
  const panel = useRef<HTMLElement>(null);
  const position = dragged ?? saved;

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    const box = panel.current;
    const area = box?.parentElement;
    if (event.button !== 0 || !box || !area) return;
    event.preventDefault();
    const bounds = area.getBoundingClientRect();
    const rect = box.getBoundingClientRect();
    const origin = { x: event.clientX, y: event.clientY };
    const start = {
      right: bounds.right - rect.right,
      top: rect.top - bounds.top,
    };
    const handle = event.currentTarget;
    let last: OutlinePosition | null = null;
    const move = (moved: globalThis.PointerEvent) => {
      last = {
        right: clamp(
          start.right - (moved.clientX - origin.x),
          bounds.width - rect.width - EDGE_GAP,
        ),
        top: clamp(
          start.top + (moved.clientY - origin.y),
          bounds.height - MIN_VISIBLE_HEIGHT,
        ),
      };
      setDragged(last);
    };
    // A cancelled drag leaves the saved position as it was.
    const end = (finished: globalThis.PointerEvent) => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      if (last && finished.type === "pointerup")
        useWorkspace.getState().setLayout({ outlinePosition: last });
      setDragged(null);
    };
    handle.setPointerCapture?.(event.pointerId);
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  }

  return (
    <aside
      ref={panel}
      id="document-outline"
      className={styles.panel}
      aria-label={t("문서 개요")}
      data-dragging={dragged ? "" : undefined}
      style={
        position
          ? ({
              "--outline-right": `${position.right}px`,
              "--outline-top": `${position.top}px`,
            } as CSSProperties)
          : undefined
      }
    >
      <div className={styles.header}>
        <div
          className={styles.handle}
          aria-hidden="true"
          title={t("끌어서 옮기기 · 더블클릭하면 원래 자리")}
          onPointerDown={startDrag}
          onDoubleClick={() =>
            useWorkspace.getState().setLayout({ outlinePosition: null })
          }
        />
        <button
          type="button"
          className={styles.close}
          aria-label={t("문서 개요 닫기")}
          title={`${t("문서 개요 닫기")} (Esc)`}
          onClick={closeOutline}
        >
          <Icon name="close" size={14} />
        </button>
      </div>
      <ScrollArea className={styles.scroll} viewportClassName={styles.list}>
        <OutlineList
          documentId={documentId}
          onSelect={(line) => navigateTo(documentId, line)}
        />
      </ScrollArea>
    </aside>
  );
}
