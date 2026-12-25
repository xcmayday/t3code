// oxlint-disable-next-line effecttsgo/node-builtin-import -- DesktopEnvironment resolves packaged identity before FileSystem is available.
import * as NodeFS from "node:fs";

const SIDE_BY_SIDE_DIR_NAME = /^\.?[A-Za-z0-9._-]+$/u;
const SIDE_BY_SIDE_APP_USER_MODEL_ID = /^[A-Za-z0-9._-]+$/u;

export interface DesktopSideBySideIdentity {
  readonly displayName: string;
  readonly homeDirName: string;
  readonly userDataDirName: string;
  readonly appUserModelId: string;
}

const trimmedNonEmpty = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

export function parseDesktopSideBySideIdentity(
  value: unknown,
): DesktopSideBySideIdentity | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const identity = (value as { t3codeSideBySide?: unknown }).t3codeSideBySide;
  if (typeof identity !== "object" || identity === null) return undefined;
  const record = identity as Record<string, unknown>;
  const displayName = trimmedNonEmpty(record.displayName);
  const homeDirName = trimmedNonEmpty(record.homeDirName);
  const userDataDirName = trimmedNonEmpty(record.userDataDirName);
  const appUserModelId = trimmedNonEmpty(record.appUserModelId);
  if (
    displayName === undefined ||
    homeDirName === undefined ||
    userDataDirName === undefined ||
    appUserModelId === undefined
  ) {
    return undefined;
  }
  if (
    !SIDE_BY_SIDE_DIR_NAME.test(homeDirName) ||
    !SIDE_BY_SIDE_DIR_NAME.test(userDataDirName) ||
    !SIDE_BY_SIDE_APP_USER_MODEL_ID.test(appUserModelId)
  ) {
    return undefined;
  }
  return { displayName, homeDirName, userDataDirName, appUserModelId };
}

export function readPackagedDesktopSideBySideIdentity(input: {
  readonly isPackaged: boolean;
  readonly appPath: string;
  readonly joinPath: (first: string, ...segments: string[]) => string;
}): DesktopSideBySideIdentity | undefined {
  if (!input.isPackaged) return undefined;
  try {
    const raw = NodeFS.readFileSync(input.joinPath(input.appPath, "package.json"), "utf8");
    return parseDesktopSideBySideIdentity(JSON.parse(raw) as unknown);
  } catch {
    return undefined;
  }
}
