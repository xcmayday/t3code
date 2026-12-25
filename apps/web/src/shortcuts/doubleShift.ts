export interface DoubleShiftState {
  readonly lastShiftUpAt: number | null;
  readonly shiftHeld: boolean;
  readonly chordBroken: boolean;
}

export const INITIAL_DOUBLE_SHIFT_STATE: DoubleShiftState = {
  lastShiftUpAt: null,
  shiftHeld: false,
  chordBroken: false,
};

export const DOUBLE_SHIFT_WINDOW_MS = 400;

export function reduceDoubleShift(
  state: DoubleShiftState,
  event: {
    readonly type: "keydown" | "keyup";
    readonly key: string;
    readonly repeat: boolean;
    readonly time: number;
  },
): { readonly state: DoubleShiftState; readonly open: boolean } {
  if (event.key === "Shift") {
    if (event.type === "keydown") {
      if (event.repeat) return { state, open: false };
      return { state: { ...state, shiftHeld: true, chordBroken: false }, open: false };
    }
    if (!state.shiftHeld || state.chordBroken) {
      return {
        state: { lastShiftUpAt: null, shiftHeld: false, chordBroken: false },
        open: false,
      };
    }
    const open =
      state.lastShiftUpAt !== null && event.time - state.lastShiftUpAt <= DOUBLE_SHIFT_WINDOW_MS;
    return {
      state: {
        lastShiftUpAt: open ? null : event.time,
        shiftHeld: false,
        chordBroken: false,
      },
      open,
    };
  }
  if (event.type === "keydown" && state.shiftHeld) {
    return { state: { ...state, chordBroken: true }, open: false };
  }
  return { state, open: false };
}
