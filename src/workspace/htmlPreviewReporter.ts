/**
 * Error reporter added to a previewed HTML page. It runs inside the same
 * sandbox as the page (no messages to the app) and listens for script errors,
 * failed loads and CSP blocks. A page left empty gets a full error screen,
 * otherwise a small bar at the bottom lists the problems. Its UI lives in a
 * shadow root so page styles cannot reach it.
 */

interface ReporterTexts {
  title: string;
  empty: string;
  script: string;
  failed: string;
  blocked: string;
  line: string;
  count: string;
  details: string;
  close: string;
}

const TEXTS: Record<"ko" | "en", ReporterTexts> = {
  ko: {
    title: "미리보기 페이지에서 오류가 났습니다",
    empty: "페이지가 비어 있습니다. 아래 오류 때문일 수 있습니다.",
    script: "스크립트 오류",
    failed: "불러오지 못한 파일",
    blocked: "차단됨(미리보기는 네트워크·외부 파일을 막음)",
    line: "{0}번째 줄",
    count: "오류 {0}건",
    details: "자세히",
    close: "닫기",
  },
  en: {
    title: "The preview page has errors",
    empty: "The page is empty, possibly because of the errors below.",
    script: "Script error",
    failed: "Failed to load",
    blocked: "Blocked (the preview allows no network or external files)",
    line: "line {0}",
    count: "{0} errors",
    details: "Details",
    close: "Close",
  },
};

/* The script is joined onto one line and placed on the page's first line, so
   line numbers in the page's own error messages stay the same. It must not
   contain `//` comments or rely on line breaks. */
const REPORTER = `
(function (T) {
  var problems = [];
  var host = null;
  var expanded = false;
  var loaded = false;
  var fill = function (text, value) { return text.replace("{0}", String(value)); };
  var add = function (kind, text) {
    if (problems.length >= 50) return;
    var entry = kind + ": " + text;
    if (problems.indexOf(entry) < 0) { problems.push(entry); if (loaded) render(); }
  };
  var isEmpty = function () {
    var body = document.body;
    if (!body) return true;
    var text = typeof body.innerText === "string" ? body.innerText : body.textContent;
    if ((text || "").trim()) return false;
    return !body.querySelector("img,canvas,svg,video,iframe,input,button");
  };
  var render = function () {
    if (!problems.length) return;
    if (!host) {
      host = document.createElement("div");
      host.setAttribute("data-oxidoc-preview-errors", "");
      document.documentElement.appendChild(host);
      host.attachShadow({ mode: "open" });
    }
    var full = isEmpty();
    var css = ":host{all:initial}*{box-sizing:border-box;font-family:system-ui,sans-serif}" +
      ".full{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:24px;background:#f6f8fa;color:#1f2328}" +
      ".card{max-width:640px;width:100%;background:#fff;border:1px solid #d0d7de;border-radius:8px;padding:20px 22px}" +
      "h1{margin:0 0 6px;font-size:16px;color:#cf222e}p{margin:0 0 12px;font-size:13px;color:#59636e}" +
      "ul{margin:0;padding-left:18px;font-size:12.5px;line-height:1.7;max-height:50vh;overflow:auto}" +
      ".bar{position:fixed;left:0;right:0;bottom:0;z-index:2147483647;background:#fff8f8;border-top:1px solid #ffcecb;color:#1f2328;font-size:12.5px}" +
      ".row{display:flex;align-items:center;gap:10px;padding:6px 12px}.row b{color:#cf222e;flex:1}" +
      "button{font:inherit;font-size:12px;border:1px solid #d0d7de;background:#fff;border-radius:6px;padding:2px 10px;cursor:pointer}" +
      ".bar ul{padding:0 12px 8px 30px;max-height:40vh}";
    var list = "<ul>" + problems.map(function (problem) {
      var item = document.createElement("li");
      item.textContent = problem;
      return item.outerHTML;
    }).join("") + "</ul>";
    host.shadowRoot.innerHTML = "<style>" + css + "</style>" + (full
      ? "<div class=full><div class=card><h1></h1><p></p>" + list + "</div></div>"
      : "<div class=bar><div class=row><b></b><button data-details></button><button data-close></button></div>" + (expanded ? list : "") + "</div>");
    var root = host.shadowRoot;
    if (full) {
      root.querySelector("h1").textContent = T.title;
      root.querySelector("p").textContent = T.empty;
      return;
    }
    root.querySelector("b").textContent = fill(T.count, problems.length);
    root.querySelector("[data-details]").textContent = T.details;
    root.querySelector("[data-close]").textContent = T.close;
    root.querySelector("[data-details]").onclick = function () { expanded = !expanded; render(); };
    root.querySelector("[data-close]").onclick = function () { host.remove(); host = null; problems = []; };
  };
  addEventListener("error", function (event) {
    var target = event.target;
    if (target && target !== window && target.tagName) {
      add(T.failed, target.tagName.toLowerCase() + " " + (target.src || target.href || ""));
      return;
    }
    add(T.script, (event.message || "") + (event.lineno ? " (" + fill(T.line, event.lineno) + ")" : ""));
  }, true);
  addEventListener("unhandledrejection", function (event) {
    var reason = event.reason;
    add(T.script, String(reason && reason.message ? reason.message : reason));
  });
  document.addEventListener("securitypolicyviolation", function (event) {
    add(T.blocked, (event.blockedURI || event.violatedDirective || "") + "");
  });
  addEventListener("load", function () {
    setTimeout(function () { loaded = true; render(); }, 300);
  });
})`;

const DOCTYPE = /^\uFEFF?\s*<!doctype[^>]*>/i;

/** `html` with the reporter on its first line (after any doctype). */
export function withErrorReporter(html: string, language: string) {
  const texts = language.startsWith("en") ? TEXTS.en : TEXTS.ko;
  const script = `<script>${REPORTER.replace(/\s*\n\s*/g, " ").trim()}(${JSON.stringify(texts).replace(/</g, "\\u003c")});</script>`;
  const doctype = DOCTYPE.exec(html)?.[0] ?? "";
  return doctype + script + html.slice(doctype.length);
}
