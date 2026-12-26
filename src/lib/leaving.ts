/** True once the page starts to close. Requests sent after that must be marked to outlive it. */
let leaving = false;

if (typeof window !== "undefined") {
  // Capture phase, so this runs before the editor sends its last save.
  window.addEventListener("pagehide", () => (leaving = true), { capture: true });
  window.addEventListener("pageshow", () => (leaving = false), { capture: true });
}

export const isLeaving = () => leaving;
