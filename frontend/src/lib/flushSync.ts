import { flushSync } from "react-dom";

/**
 * ReactDOM.flushSync in the shape RouterProvider's flushSync prop takes, so a navigation can show
 * at once when asked to, as useStatusParam does. react-router/dom's RouterProvider passes the same,
 * but in Vitest that entry loads React Router's CommonJS build next to the ESM one, and the two
 * copies' router contexts don't see each other.
 */
export function routerFlushSync(fn: () => unknown): undefined {
  flushSync(fn);
}
