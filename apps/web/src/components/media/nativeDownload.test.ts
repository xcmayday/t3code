import { describe, expect, it } from "vite-plus/test";

import { canDownloadNatively, startNativeDownload } from "./nativeDownload";

describe("nativeDownload", () => {
  it("accepts blob urls without a window", () => {
    expect(canDownloadNatively("blob:https://example.test/1")).toBe(true);
  });

  it("rejects unsafe protocols", () => {
    expect(startNativeDownload("javascript:alert(1)", "x.txt")).toBe(false);
    expect(startNativeDownload("file:///tmp/x.txt", "x.txt")).toBe(false);
  });
});
