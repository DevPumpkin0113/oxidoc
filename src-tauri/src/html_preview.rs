//! HTML file preview. The frontend hands over the editor's HTML under a random
//! token, and the `oxidoc-html` scheme serves it to a sandboxed iframe. The
//! response's own CSP lets inline scripts and styles run but blocks every
//! network and file request, and its `sandbox` directive gives the page an
//! opaque origin, so it cannot reach the app's IPC, storage or files even when
//! the iframe's own sandbox attribute is missing.
use std::borrow::Cow;
use std::collections::{HashMap, VecDeque};
use std::sync::Mutex;
use tauri::State;
use tauri::http::{Request, Response, StatusCode, header};

pub const SCHEME: &str = "oxidoc-html";
/// Largest HTML kept for one preview.
const MAX_HTML_BYTES: usize = 10 * 1024 * 1024;
/// Previews kept at once; the oldest is dropped beyond this.
const MAX_PREVIEWS: usize = 16;
const MAX_TOKEN_LENGTH: usize = 64;
const PAGE_CSP: &str = "default-src 'none'; script-src 'unsafe-inline'; \
     style-src 'unsafe-inline'; img-src data: blob:; font-src data:; \
     media-src data: blob:; sandbox allow-scripts";

#[derive(Default)]
pub struct HtmlPreviews(Mutex<Previews>);

#[derive(Default)]
struct Previews {
    pages: HashMap<String, Vec<u8>>,
    order: VecDeque<String>,
}

impl Previews {
    fn set(&mut self, token: String, html: String) {
        self.order.retain(|known| known != &token);
        self.order.push_back(token.clone());
        self.pages.insert(token, html.into_bytes());
        while self.order.len() > MAX_PREVIEWS {
            if let Some(oldest) = self.order.pop_front() {
                self.pages.remove(&oldest);
            }
        }
    }
    fn clear(&mut self, token: &str) {
        self.order.retain(|known| known != token);
        self.pages.remove(token);
    }
}

fn valid_token(token: &str) -> bool {
    !token.is_empty()
        && token.len() <= MAX_TOKEN_LENGTH
        && token
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
}

fn checked_token(token: &str) -> Result<(), String> {
    if valid_token(token) {
        Ok(())
    } else {
        Err("미리보기 식별자가 올바르지 않습니다.".into())
    }
}

#[tauri::command]
pub fn set_html_preview(
    previews: State<HtmlPreviews>,
    token: String,
    html: String,
) -> Result<(), String> {
    checked_token(&token)?;
    if html.len() > MAX_HTML_BYTES {
        return Err("HTML이 너무 커서 미리보기할 수 없습니다(최대 10MB).".into());
    }
    previews
        .0
        .lock()
        .map_err(|error| error.to_string())?
        .set(token, html);
    Ok(())
}

#[tauri::command]
pub fn clear_html_preview(previews: State<HtmlPreviews>, token: String) -> Result<(), String> {
    checked_token(&token)?;
    previews
        .0
        .lock()
        .map_err(|error| error.to_string())?
        .clear(&token);
    Ok(())
}

/// Shown for an unknown token or any other path, such as a link inside the
/// page; `?lang=en` (set by the frontend) picks English.
fn not_found(query: Option<&str>) -> Response<Cow<'static, [u8]>> {
    let english = query.is_some_and(|query| query.split('&').any(|pair| pair == "lang=en"));
    let (title, detail) = if english {
        (
            "This preview page is not available",
            "Links to other files and pages do not open in the preview. Edit the document or reopen it to load the preview again.",
        )
    } else {
        (
            "미리보기 페이지를 찾을 수 없습니다",
            "미리보기에서는 다른 파일·페이지로 가는 링크가 열리지 않습니다. 문서를 고치거나 다시 열면 미리보기를 다시 불러옵니다.",
        )
    };
    let page = format!(
        "<!doctype html><meta charset=utf-8><style>body{{margin:0;min-height:100vh;display:grid;         place-items:center;font:14px system-ui,sans-serif;background:#f6f8fa;color:#1f2328}}         div{{max-width:520px;padding:24px;text-align:center}}h1{{font-size:16px;margin:0 0 8px}}         p{{margin:0;color:#59636e;line-height:1.6}}</style><div><h1>{title}</h1><p>{detail}</p></div>"
    );
    Response::builder()
        .status(StatusCode::NOT_FOUND)
        .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
        .header(header::CONTENT_SECURITY_POLICY, PAGE_CSP)
        .header(header::CACHE_CONTROL, "no-store")
        .body(Cow::Owned(page.into_bytes()))
        .unwrap_or_default()
}

/// Serves `/<token>`; any other path, including links inside the page, is 404.
fn respond(
    previews: &HtmlPreviews,
    path: &str,
    query: Option<&str>,
) -> Response<Cow<'static, [u8]>> {
    let not_found = || not_found(query);
    let token = path.trim_start_matches('/');
    if !valid_token(token) {
        return not_found();
    }
    let Some(page) = previews
        .0
        .lock()
        .ok()
        .and_then(|previews| previews.pages.get(token).cloned())
    else {
        return not_found();
    };
    Response::builder()
        .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
        .header(header::CONTENT_SECURITY_POLICY, PAGE_CSP)
        .header(header::CACHE_CONTROL, "no-store")
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .header(header::REFERRER_POLICY, "no-referrer")
        .body(Cow::Owned(page))
        .unwrap_or_else(|_| not_found())
}

pub fn handle<R: tauri::Runtime>(
    context: tauri::UriSchemeContext<'_, R>,
    request: Request<Vec<u8>>,
) -> Response<Cow<'static, [u8]>> {
    use tauri::Manager;
    match context.app_handle().try_state::<HtmlPreviews>() {
        Some(previews) => respond(&previews, request.uri().path(), request.uri().query()),
        None => not_found(request.uri().query()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn previews_with(token: &str, html: &str) -> HtmlPreviews {
        let previews = HtmlPreviews::default();
        previews
            .0
            .lock()
            .unwrap()
            .set(token.to_string(), html.to_string());
        previews
    }

    #[test]
    fn serves_only_known_tokens_with_a_locked_down_policy() {
        let previews = previews_with("abc-123", "<p>hi</p>");
        let page = respond(&previews, "/abc-123", Some("v=1"));
        assert_eq!(page.status(), StatusCode::OK);
        assert_eq!(page.body().as_ref(), b"<p>hi</p>");
        let policy = page.headers()[header::CONTENT_SECURITY_POLICY]
            .to_str()
            .unwrap();
        assert!(policy.starts_with("default-src 'none';"));
        assert!(policy.ends_with("sandbox allow-scripts"));
        assert!(!policy.contains("allow-same-origin"));
        for path in ["/missing", "/abc-123/other.html", "/../abc-123", "/"] {
            assert_eq!(
                respond(&previews, path, None).status(),
                StatusCode::NOT_FOUND
            );
        }
        let english = respond(&previews, "/missing", Some("v=1&lang=en"));
        assert!(String::from_utf8_lossy(english.body()).contains("not available"));
        let korean = respond(&previews, "/missing", None);
        assert!(String::from_utf8_lossy(korean.body()).contains("찾을 수 없습니다"));
    }

    #[test]
    fn tokens_are_validated_and_old_previews_are_dropped() {
        assert!(valid_token("0f8e-AB"));
        assert!(!valid_token(""));
        assert!(!valid_token("a/b"));
        assert!(!valid_token(&"a".repeat(MAX_TOKEN_LENGTH + 1)));
        let previews = HtmlPreviews::default();
        let mut state = previews.0.lock().unwrap();
        for index in 0..=MAX_PREVIEWS {
            state.set(format!("t{index}"), String::new());
        }
        assert!(!state.pages.contains_key("t0"));
        assert_eq!(state.pages.len(), MAX_PREVIEWS);
        state.set("t1".into(), "new".into());
        state.clear("t1");
        assert!(!state.pages.contains_key("t1"));
        assert_eq!(state.order.len(), MAX_PREVIEWS - 1);
    }
}
