import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { queryClient } from "@/api/client";

// jsdom lacks these, and Radix's popovers and selects call them.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};

afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
  // Each test starts in light mode with nothing saved, as a new browser would.
  localStorage.clear();
  document.documentElement.classList.remove("dark");
});
