import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import HtmlPreview from "./HtmlPreview";
import { htmlPreviewApi } from "../workspace/htmlPreview";

afterEach(() => vi.restoreAllMocks());

const page = "<button onclick=\"this.textContent='ok'\">go</button>";

it("브라우저 미리보기는 스크립트만 허용한 sandbox srcdoc으로 표시", () => {
  const set = vi.spyOn(htmlPreviewApi, "set");
  render(<HtmlPreview content={page} desktop={false} />);
  const frame = screen.getByTitle("HTML 미리보기");
  expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
  // The page gets the error reporter in front, the HTML itself unchanged.
  expect(frame.getAttribute("srcdoc")).toMatch(/^<script>.*<\/script>/);
  expect(frame.getAttribute("srcdoc")!.endsWith(page)).toBe(true);
  expect(frame.hasAttribute("src")).toBe(false);
  expect(set).not.toHaveBeenCalled();
});

it("데스크톱은 편집 내용을 토큰으로 넘겨 전용 스킴 주소로 불러오고, 닫으면 지움", async () => {
  const set = vi.spyOn(htmlPreviewApi, "set").mockResolvedValue();
  const clear = vi.spyOn(htmlPreviewApi, "clear").mockResolvedValue();
  vi.spyOn(htmlPreviewApi, "url").mockImplementation(
    (token, version, language) =>
      `http://oxidoc-html.localhost/${token}?v=${version}&lang=${language}`,
  );
  const view = render(<HtmlPreview content={page} desktop />);
  const frame = screen.getByTitle("HTML 미리보기");
  expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
  expect(frame.hasAttribute("srcdoc")).toBe(false);
  await waitFor(() =>
    expect(frame.getAttribute("src")).toMatch(
      /^http:\/\/oxidoc-html\.localhost\/[\w-]+\?v=\d+&lang=ko$/,
    ),
  );
  const token = set.mock.calls[0][0];
  expect(set.mock.calls[0][1].endsWith(page)).toBe(true);
  view.unmount();
  expect(clear).toHaveBeenCalledWith(token);
});

it("넘기기에 실패하면 빈 화면 대신 오류 화면을 보여 주고 다시 시도할 수 있음", async () => {
  const set = vi
    .spyOn(htmlPreviewApi, "set")
    .mockRejectedValueOnce("너무 큼")
    .mockResolvedValue();
  vi.spyOn(htmlPreviewApi, "clear").mockResolvedValue();
  vi.spyOn(htmlPreviewApi, "url").mockReturnValue("about:blank");
  render(<HtmlPreview content={page} desktop />);
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("미리보기를 불러오지 못했습니다.");
  expect(alert).toHaveTextContent("너무 큼");
  expect(screen.queryByTitle("HTML 미리보기")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
  expect(await screen.findByTitle("HTML 미리보기")).toBeInTheDocument();
  expect(set).toHaveBeenCalledTimes(2);
});
