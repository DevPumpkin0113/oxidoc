import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import SplitResizer from "./SplitResizer";
import { defaultLayout, useWorkspace } from "../workspace/store";

const ratio = () => useWorkspace.getState().layout.splitRatio;

beforeEach(() => {
  useWorkspace.setState(useWorkspace.getInitialState(), true);
  useWorkspace.setState({ layout: { ...defaultLayout, splitRatio: 0.5 } });
});
afterEach(() => vi.unstubAllGlobals());

function setup() {
  const area = document.createElement("div");
  area.getBoundingClientRect = () =>
    ({ left: 100, top: 50, width: 1000, height: 400 }) as DOMRect;
  document.body.append(area);
  render(<SplitResizer />, { container: area });
  const handle = screen.getByRole("separator", { name: "편집·미리보기 비율" });
  handle.setPointerCapture = () => {};
  return { area, handle };
}

it("끄는 동안 화면만 바꾸고 놓을 때 20~80% 안의 비율로 저장", () => {
  const { area, handle } = setup();
  fireEvent.pointerDown(handle, { button: 0, clientX: 600, pointerId: 1 });
  fireEvent.pointerMove(handle, { clientX: 400, pointerId: 1 });
  expect(area.style.getPropertyValue("--split-editor")).toBe("30%");
  expect(ratio()).toBe(0.5);
  fireEvent.pointerUp(handle, { clientX: 1090, pointerId: 1 });
  expect(ratio()).toBe(0.8);
  expect(area.style.getPropertyValue("--split-editor")).toBe("80%");
});

it("끄는 중 취소되면 원래 비율로 되돌림", () => {
  const { area, handle } = setup();
  fireEvent.pointerDown(handle, { button: 0, clientX: 600, pointerId: 1 });
  fireEvent.pointerMove(handle, { clientX: 300, pointerId: 1 });
  fireEvent.pointerCancel(handle, { clientX: 300, pointerId: 1 });
  expect(ratio()).toBe(0.5);
  expect(area.style.getPropertyValue("--split-editor")).toBe("50%");
});

it("방향키·Home·End로 조절하고 더블클릭하면 반반", () => {
  const { handle } = setup();
  expect(handle).toHaveAttribute("aria-orientation", "vertical");
  fireEvent.keyDown(handle, { key: "ArrowRight" });
  expect(ratio()).toBe(0.55);
  fireEvent.keyDown(handle, { key: "Home" });
  expect(ratio()).toBe(0.2);
  fireEvent.keyDown(handle, { key: "End" });
  expect(ratio()).toBe(0.8);
  fireEvent.doubleClick(handle);
  expect(ratio()).toBe(0.5);
  expect(handle).toHaveAttribute("aria-valuenow", "50");
});

it("좁은 창에서 위아래로 쌓이면 세로 위치로 조절", () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  const { handle } = setup();
  expect(handle).toHaveAttribute("aria-orientation", "horizontal");
  fireEvent.pointerDown(handle, { button: 0, clientY: 250, pointerId: 1 });
  fireEvent.pointerUp(handle, { clientX: 0, clientY: 210, pointerId: 1 });
  expect(ratio()).toBe(0.4);
  fireEvent.keyDown(handle, { key: "ArrowDown" });
  expect(ratio()).toBe(0.45);
});
