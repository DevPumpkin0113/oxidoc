//! Marks the dev build so it can be told apart from the installed app running
//! next to it: "(dev)" in the window title and a grayscale taskbar icon.

use tauri::Manager;
use tauri::image::Image;

const DEV_TITLE: &str = "Oxidoc (dev)";

pub fn mark_window(app: &tauri::App) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let _ = window.set_title(DEV_TITLE);
    if let Some(icon) = app.default_window_icon() {
        let gray = grayscale(icon.rgba());
        let _ = window.set_icon(Image::new_owned(gray, icon.width(), icon.height()));
    }
}

/// Replaces RGB with its luminance (0.299R + 0.587G + 0.114B), keeping alpha.
fn grayscale(rgba: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(rgba.len());
    for pixel in rgba.chunks_exact(4) {
        let luma = (0.299 * f32::from(pixel[0])
            + 0.587 * f32::from(pixel[1])
            + 0.114 * f32::from(pixel[2]))
        .round() as u8;
        out.extend_from_slice(&[luma, luma, luma, pixel[3]]);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::grayscale;

    #[test]
    fn grayscale_uses_luminance_and_keeps_alpha() {
        let pixels = [255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 0];
        assert_eq!(
            grayscale(&pixels),
            vec![76, 76, 76, 255, 150, 150, 150, 128, 29, 29, 29, 0]
        );
    }
}
