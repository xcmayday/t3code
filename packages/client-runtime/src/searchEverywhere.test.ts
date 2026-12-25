import { describe, expect, it } from "vite-plus/test";

import {
  filterSearchEverywherePaths,
  isSearchEverywhereClassPath,
  nextSearchEverywhereTab,
  searchEverywherePreviewWindow,
  searchEverywhereSymbolName,
} from "./searchEverywhere.ts";

describe("searchEverywhere", () => {
  it("keeps class-like source files and drops other paths", () => {
    expect(isSearchEverywhereClassPath("Source/SNCharacterMovement.cpp")).toBe(true);
    expect(isSearchEverywhereClassPath("Source/UIBP_PuzzleLock_C.lua")).toBe(true);
    expect(isSearchEverywhereClassPath("readme.md")).toBe(false);
    expect(
      filterSearchEverywherePaths(
        ["Source/SNCharacterMovement.cpp", "readme.md", "src/util.ts"],
        "classes",
      ),
    ).toEqual(["Source/SNCharacterMovement.cpp"]);
    expect(searchEverywhereSymbolName("Source/SNSkillDemoFuncLib.h")).toBe("SNSkillDemoFuncLib");
  });

  it("cycles tabs and windows preview lines around the focused line", () => {
    expect(nextSearchEverywhereTab("all", 1)).toBe("classes");
    expect(nextSearchEverywhereTab("all", -1)).toBe("text");
    expect(searchEverywherePreviewWindow("a\nb\nc\nd\ne", 3, 1)).toEqual({
      startLine: 2,
      lines: ["b", "c", "d"],
    });
  });
});
