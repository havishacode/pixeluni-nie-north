// Fullscreen helpers with the webkit fallbacks Chrome/older Safari still use.
const root = () => document.documentElement;

export function fullscreenOn() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

export function requestFullscreen() {
  if (fullscreenOn()) return;
  const node = root();
  const request = node.requestFullscreen || node.webkitRequestFullscreen;
  if (!request) return;
  try {
    const pending = request.call(node, { navigationUI: "hide" });
    if (pending && typeof pending.catch === "function") pending.catch(() => {});
  } catch {
    /* Not allowed without a direct tap, or blocked by the browser. */
  }
}

export function exitFullscreen() {
  const leave = document.exitFullscreen || document.webkitExitFullscreen;
  if (!fullscreenOn() || !leave) return;
  try {
    const pending = leave.call(document);
    if (pending && typeof pending.catch === "function") pending.catch(() => {});
  } catch {
    /* ignore */
  }
}

export function toggleFullscreen() {
  if (fullscreenOn()) exitFullscreen();
  else requestFullscreen();
}
