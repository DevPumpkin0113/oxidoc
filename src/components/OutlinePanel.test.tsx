import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import OutlinePanel from "./OutlinePanel";
import { defaultLayout, useWorkspace } from "../workspace/store";

const HANDLE_TITLE = "끌어서 옮기기 · 더블클릭하면 원래 자리";
const position = () => useWorkspace.getState().layout.outlinePosition;

beforeEach(() => {
  useWorkspace.setState(useWorkspace.getInitialState(), true);
  useWorkspace.setState({ layout: { ...defaultLayout, outline: true } });
});

const rect = (left: number, top: number, width: number, height: number) =>
  ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  }) as DOMRect;

/** Document area 1000x600 with the panel (280x200) in the top right corner. */
function setup() {
  const area = document.createElement("div");
  document.body.append(area);
  render(<OutlinePanel documentId="a.md" />, { container: area });
  const panel = screen.getByRole("complementary", { name: "문서 개요" });
  area.getBoundingClientRect = () => rect(0, 0, 1000, 600);
  panel.getBoundingClientRect = () => rect(708, 10, 280, 200);
  const handle = screen.getByTitle(HANDLE_TITLE);
  handle.setPointerCapture = () => {};
  return { panel, handle };
}

it("끄는 동안 화면만 옮기고 놓을 때 문서 영역 안의 위치로 저장", () => {
  const { panel, handle } = setup();
  fireEvent.pointerDown(handle, { button: 0, clientX: 800, clientY: 20 });
  fireEvent.pointerMove(handle, { clientX: 600, clientY: 120 });
  expect(panel.style.getPropertyValue("--outline-right")).toBe("212px");
  expect(panel.style.getPropertyValue("--outline-top")).toBe("110px");
  expect(position()).toBeNull();
  // Past the right and top edges: the panel keeps a 10px gap.
  fireEvent.pointerMove(handle, { clientX: 2000, clientY: -500 });
  expect(panel.style.getPropertyValue("--outline-right")).toBe("10px");
  expect(panel.style.getPropertyValue("--outline-top")).toBe("10px");
  // Past the left and bottom edges: 10px from the left, 80px still visible.
  fireEvent.pointerMove(handle, { clientX: -500, clientY: 2000 });
  fireEvent.pointerUp(handle);
  expect(position()).toEqual({ right: 710, top: 520 });
  expect(panel.style.getPropertyValue("--outline-right")).toBe("710px");
});

it("끄는 중 취소되면 저장하지 않고, 더블클릭하면 원래 자리로", () => {
  useWorkspace
    .getState()
    .setLayout({ outlinePosition: { right: 50, top: 60 } });
  const { panel, handle } = setup();
  fireEvent.pointerDown(handle, { button: 0, clientX: 800, clientY: 20 });
  fireEvent.pointerMove(handle, { clientX: 700, clientY: 20 });
  fireEvent.pointerCancel(handle);
  expect(position()).toEqual({ right: 50, top: 60 });
  expect(panel.style.getPropertyValue("--outline-right")).toBe("50px");
  fireEvent.doubleClick(handle);
  expect(position()).toBeNull();
  expect(panel.style.getPropertyValue("--outline-right")).toBe("");
});

it("닫기 버튼은 핸들 옆에 항상 있고 누르면 개요를 닫음", () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "문서 개요 닫기" }));
  expect(useWorkspace.getState().layout.outline).toBe(false);
});
