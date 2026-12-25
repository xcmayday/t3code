const DOWNLOAD_FRAME_TTL_MS = 60_000;
const LOCAL_DOWNLOAD_URL = /^(?:blob|data):/i;
let nextFrameId = 0;

type DownloadTarget = "local" | "same-origin" | "cross-origin";

function downloadTarget(url: string): DownloadTarget | null {
  const value = url.trim();
  if (value.length === 0) return null;
  if (LOCAL_DOWNLOAD_URL.test(value)) return "local";
  if (typeof window === "undefined") return null;
  try {
    const parsed = new URL(value, window.location.href);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin === window.location.origin ? "same-origin" : "cross-origin";
  } catch {
    return null;
  }
}

function clickDownloadAnchor(url: string, fileName: string, target?: string): void {
  const container = document.body ?? document.documentElement;
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = "none";
  if (target !== undefined) anchor.target = target;
  container.append(anchor);
  anchor.click();
  anchor.remove();
}

/**
 * Hands a URL to the browser download pipeline. Returns false when the caller
 * should keep the Blob fallback, such as Electron cross-origin network URLs.
 */
export function startNativeDownload(url: string, fileName: string): boolean {
  if (typeof document === "undefined") return false;
  const target = downloadTarget(url);
  if (target === null) return false;
  if (target === "cross-origin" && window.desktopBridge !== undefined) return false;
  if (target !== "cross-origin") {
    clickDownloadAnchor(url, fileName);
    return true;
  }
  const container = document.body ?? document.documentElement;
  const frame = document.createElement("iframe");
  frame.name = `t3-download-${++nextFrameId}`;
  frame.hidden = true;
  frame.tabIndex = -1;
  frame.setAttribute("aria-hidden", "true");
  frame.setAttribute("sandbox", "allow-downloads");
  container.append(frame);
  clickDownloadAnchor(url, fileName, frame.name);
  window.setTimeout(() => frame.remove(), DOWNLOAD_FRAME_TTL_MS);
  return true;
}

export function canDownloadNatively(url: string): boolean {
  const target = downloadTarget(url);
  return target === "local" || target === "same-origin";
}
