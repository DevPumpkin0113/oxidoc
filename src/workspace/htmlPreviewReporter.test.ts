import { afterEach, expect, it, vi } from "vitest";
import { withErrorReporter } from "./htmlPreviewReporter";

const scriptOf = (html: string) =>
  /^(?:<!doctype[^>]*>)?<script>(.*?)<\/script>/i.exec(html)![1];

afterEach(() => {
  vi.useRealTimers();
  document.querySelector("[data-oxidoc-preview-errors]")?.remove();
  document.body.innerHTML = "";
});

it("doctype 뒤 첫 줄에 붙여 원래 줄 번호와 표준 모드를 유지", () => {
  const page = "<!DOCTYPE html>\n<html><body>\n<p>hi</p>";
  const result = withErrorReporter(page, "ko");
  expect(result.startsWith("<!DOCTYPE html><script>")).toBe(true);
  expect(result.split("\n").length).toBe(page.split("\n").length);
  expect(result.endsWith("\n<html><body>\n<p>hi</p>")).toBe(true);
  const plain = withErrorReporter("<p>x</p>", "en");
  expect(plain.startsWith("<script>")).toBe(true);
  expect(plain).toContain('"title":"The preview page has errors"');
  expect(scriptOf(plain)).not.toMatch(/<\/script|\n/i);
});

/** Runs the reporter in the test window, then simulates the page. */
function runReporter(body: string) {
  vi.useFakeTimers();
  document.body.innerHTML = body;
  new Function(scriptOf(withErrorReporter("", "ko")))();
}
const panel = () =>
  document.querySelector("[data-oxidoc-preview-errors]")?.shadowRoot;

it("빈 페이지에 스크립트 오류가 나면 전체 오류 화면", () => {
  runReporter("");
  window.dispatchEvent(
    new ErrorEvent("error", { message: "x is not defined", lineno: 12 }),
  );
  window.dispatchEvent(new Event("load"));
  vi.advanceTimersByTime(300);
  expect(panel()?.querySelector("h1")?.textContent).toBe(
    "미리보기 페이지에서 오류가 났습니다",
  );
  expect(panel()?.textContent).toContain(
    "스크립트 오류: x is not defined (12번째 줄)",
  );
});

it("내용이 있는 페이지는 아래 띠에 건수만 보이고 자세히·닫기", () => {
  runReporter("<p>내용</p>");
  window.dispatchEvent(new Event("load"));
  vi.advanceTimersByTime(300);
  expect(panel()).toBeUndefined();
  const blocked = new Event("securitypolicyviolation");
  Object.assign(blocked, { blockedURI: "https://cdn.example/app.js" });
  document.dispatchEvent(blocked);
  expect(panel()?.querySelector("b")?.textContent).toBe("오류 1건");
  (panel()?.querySelector("[data-details]") as HTMLButtonElement).click();
  expect(panel()?.textContent).toContain("https://cdn.example/app.js");
  (panel()?.querySelector("[data-close]") as HTMLButtonElement).click();
  expect(panel()).toBeUndefined();
});
