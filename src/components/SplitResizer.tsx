import {
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { t } from "../settings/i18n";
import { clampSplitRatio, SPLIT_RATIO, useWorkspace } from "../workspace/store";
import { SPLIT_VARIABLE, splitStyle } from "./splitLayout";
import styles from "./SplitResizer.module.css";

const KEY_STEP = 0.05;
/** Width at which the split view stacks the panes; same as DocumentView.module.css. */
const STACKED_QUERY = "(max-width: 760px)";

function subscribeStacked(onChange: () => void) {
  const media = window.matchMedia?.(STACKED_QUERY);
  media?.addEventListener("change", onChange);
  return () => media?.removeEventListener("change", onChange);
}
const isStacked = () => window.matchMedia?.(STACKED_QUERY).matches ?? false;

/**
 * Drag handle on the border between the editor and preview panes of the split
 * view. Like the sidebar handle, dragging only updates a CSS variable on the
 * document area and the ratio is stored once the pointer is released. It works
 * across the width, or the height when the narrow layout stacks the panes.
 */
export default function SplitResizer() {
  const ratio = useWorkspace((state) => state.layout.splitRatio);
  const stacked = useSyncExternalStore(subscribeStacked, isStacked);
  const drag = useRef<DOMRect | null>(null);
  const [dragging, setDragging] = useState(false);

  const commit = (value: number) =>
    useWorkspace.getState().setLayout({ splitRatio: clampSplitRatio(value) });
  const area = (element: HTMLElement) => element.parentElement;
  const preview = (element: HTMLElement, value: number) =>
    area(element)?.style.setProperty(SPLIT_VARIABLE, splitStyle(value));

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    const bounds = area(event.currentTarget)?.getBoundingClientRect();
    if (event.button !== 0 || !bounds) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = bounds;
    setDragging(true);
    document.body.classList.add(
      stacked ? styles.resizingRows : styles.resizing,
    );
  }
  function target(event: PointerEvent<HTMLDivElement>) {
    const bounds = drag.current!;
    const size = stacked ? bounds.height : bounds.width;
    if (size <= 0) return ratio;
    const offset = stacked
      ? event.clientY - bounds.top
      : event.clientX - bounds.left;
    return clampSplitRatio(offset / size);
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (drag.current) preview(event.currentTarget, target(event));
  }
  function finish(event: PointerEvent<HTMLDivElement>, cancelled: boolean) {
    if (!drag.current) return;
    const next = cancelled ? ratio : target(event);
    drag.current = null;
    setDragging(false);
    document.body.classList.remove(styles.resizing, styles.resizingRows);
    // Match the stored ratio even when React has nothing new to render.
    preview(event.currentTarget, next);
    commit(next);
  }
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const [back, forward] = stacked
      ? ["ArrowUp", "ArrowDown"]
      : ["ArrowLeft", "ArrowRight"];
    const changes: Record<string, number> = {
      [back]: ratio - KEY_STEP,
      [forward]: ratio + KEY_STEP,
      Home: SPLIT_RATIO.min,
      End: SPLIT_RATIO.max,
    };
    if (!(event.key in changes)) return;
    event.preventDefault();
    commit(changes[event.key]);
  }

  return (
    <div
      className={`${styles.resizer} ${stacked ? styles.stacked : ""} ${dragging ? styles.dragging : ""}`}
      role="separator"
      aria-orientation={stacked ? "horizontal" : "vertical"}
      aria-label={t("편집·미리보기 비율")}
      aria-valuemin={SPLIT_RATIO.min * 100}
      aria-valuemax={SPLIT_RATIO.max * 100}
      aria-valuenow={Math.round(ratio * 100)}
      title={t("끌어서 편집·미리보기 비율 조절 (더블클릭: 반반)")}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => finish(event, false)}
      onPointerCancel={(event) => finish(event, true)}
      onDoubleClick={() => commit(SPLIT_RATIO.default)}
      onKeyDown={onKeyDown}
    />
  );
}
