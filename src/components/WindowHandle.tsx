import { useEffect, useState, type PointerEvent } from "react";
import styles from "./WindowHandle.module.css";

/**
 * Window drag strip above the workbench with a visible bar. The OS takes the
 * pointer while the window moves, so the drag state ends on the first pointer
 * event without a pressed button, or when the window loses focus.
 */
export default function WindowHandle() {
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!dragging) return;
    const stop = () => setDragging(false);
    const move = (event: globalThis.PointerEvent) => {
      if (event.buttons === 0) stop();
    };
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointermove", move);
    window.addEventListener("blur", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("blur", stop);
    };
  }, [dragging]);
  return (
    <div
      className={styles.handle}
      data-dragging={dragging || undefined}
      data-tauri-drag-region
      aria-hidden="true"
      onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
        if (event.button === 0) setDragging(true);
      }}
    />
  );
}
