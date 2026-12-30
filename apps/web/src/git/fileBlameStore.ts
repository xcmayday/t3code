import { create } from "zustand";

interface FileBlameStoreState {
  readonly pathByThreadKey: Record<string, string>;
  readonly enable: (threadKey: string, path: string) => void;
  readonly disable: (threadKey: string) => void;
  readonly toggle: (threadKey: string, path: string) => void;
}

export const useFileBlameStore = create<FileBlameStoreState>((set, get) => ({
  pathByThreadKey: {},
  /**
   * 打开指定文件的 Blame。
   * @param threadKey 线程键
   * @param path 文件相对路径
   */
  enable: (threadKey, path) =>
    set((state) => ({
      pathByThreadKey: { ...state.pathByThreadKey, [threadKey]: path },
    })),
  /**
   * 关闭当前线程的 Blame。
   * @param threadKey 线程键
   */
  disable: (threadKey) =>
    set((state) => {
      if (state.pathByThreadKey[threadKey] === undefined) return state;
      const next = { ...state.pathByThreadKey };
      delete next[threadKey];
      return { pathByThreadKey: next };
    }),
  /**
   * 同一文件再点一次就关闭，否则切到新文件。
   * @param threadKey 线程键
   * @param path 文件相对路径
   */
  toggle: (threadKey, path) => {
    if (get().pathByThreadKey[threadKey] === path) {
      get().disable(threadKey);
      return;
    }
    get().enable(threadKey, path);
  },
}));
