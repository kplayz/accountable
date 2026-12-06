import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { queryClient } from "@/api/client";
import { resetSession } from "@/api/session";

// The app retries a failed request once, after a second. Tests still see both tries fail, but
// without the wait, so a test of a failed load stays under a second (Q11).
queryClient.setDefaultOptions({
  ...queryClient.getDefaultOptions(),
  queries: { ...queryClient.getDefaultOptions().queries, retryDelay: 0 },
});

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
  // Each test starts in light mode, signed out, with nothing saved, as a new browser would.
  resetSession();
  localStorage.clear();
  document.documentElement.classList.remove("dark");
});
