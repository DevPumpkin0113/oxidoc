import { convertFileSrc, invoke } from "@tauri-apps/api/core";

/** Scheme served by `html_preview.rs`; it must also be in the app CSP `frame-src`. */
export const HTML_PREVIEW_SCHEME = "oxidoc-html";

/**
 * Editor HTML handed to the desktop app for the sandboxed preview frame. The
 * frame loads the page from the scheme, so the page gets its own CSP rather
 * than the app's (a `srcdoc` frame would inherit the app's and block scripts).
 */
export const htmlPreviewApi = {
  set: (token: string, html: string) =>
    invoke<void>("set_html_preview", { token, html }),
  clear: (token: string) => invoke<void>("clear_html_preview", { token }),
  /**
   * `version` makes each update a new address so the frame reloads; `lang`
   * picks the language of the scheme's own "not found" page.
   */
  url: (token: string, version: number, language: string) =>
    `${convertFileSrc(token, HTML_PREVIEW_SCHEME)}?v=${version}&lang=${language.startsWith("en") ? "en" : "ko"}`,
};
