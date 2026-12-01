import { useEffect, useMemo, useRef, useState } from "react";
import { t, translateError } from "../settings/i18n";
import { effectiveLanguage, useSettings } from "../settings/store";
import { htmlPreviewApi } from "../workspace/htmlPreview";
import { withErrorReporter } from "../workspace/htmlPreviewReporter";
import Icon from "./Icon";
import styles from "./HtmlPreview.module.css";

/** Typing pause before the page reloads with the edited HTML. */
const UPDATE_DELAY_MS = 400;

/**
 * An HTML document run in a sandboxed frame: scripts work, but the page has an
 * opaque origin and no network, file, form, popup or top-level navigation
 * access. The desktop app serves the page with its own CSP; the browser
 * preview (no app CSP) uses `srcdoc` with the same sandbox. Errors inside the
 * page are shown by the page's own reporter; failing to hand the page to the
 * app shows an error screen here instead of a blank frame.
 */
export default function HtmlPreview({
  content,
  desktop,
}: {
  content: string;
  desktop: boolean;
}) {
  const language = useSettings(effectiveLanguage);
  const page = useMemo(
    () => withErrorReporter(content, language),
    [content, language],
  );
  const token = useMemo(() => crypto.randomUUID(), []);
  const [source, setSource] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const loaded = useRef(false);
  useEffect(() => {
    if (!desktop) return;
    let current = true;
    const timer = setTimeout(
      () => {
        htmlPreviewApi
          .set(token, page)
          .then(() => {
            if (!current) return;
            loaded.current = true;
            setError(null);
            setSource(htmlPreviewApi.url(token, Date.now(), language));
          })
          .catch((reason) => {
            if (current) setError(String(reason));
          });
      },
      loaded.current ? UPDATE_DELAY_MS : 0,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [page, desktop, token, attempt, language]);
  useEffect(
    () => () => {
      if (desktop) void htmlPreviewApi.clear(token).catch(() => {});
    },
    [desktop, token],
  );
  if (error)
    return (
      <div className={styles.failure} role="alert">
        <Icon name="warning" size={22} />
        <strong>{t("미리보기를 불러오지 못했습니다.")}</strong>
        <p>{translateError(error)}</p>
        <button type="button" onClick={() => setAttempt((count) => count + 1)}>
          {t("다시 시도")}
        </button>
      </div>
    );
  return (
    <div className={styles.htmlPreview}>
      <iframe
        className={styles.frame}
        title={t("HTML 미리보기")}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        {...(desktop ? (source ? { src: source } : {}) : { srcDoc: page })}
      />
    </div>
  );
}
