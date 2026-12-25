import { describe, expect, it } from "vite-plus/test";

import { INITIAL_DOUBLE_SHIFT_STATE, reduceDoubleShift } from "./doubleShift";

describe("reduceDoubleShift", () => {
  it("opens only after two clean Shift taps inside the window", () => {
    let state = INITIAL_DOUBLE_SHIFT_STATE;
    state = reduceDoubleShift(state, {
      type: "keydown",
      key: "Shift",
      repeat: false,
      time: 0,
    }).state;
    let step = reduceDoubleShift(state, {
      type: "keyup",
      key: "Shift",
      repeat: false,
      time: 10,
    });
    expect(step.open).toBe(false);
    state = reduceDoubleShift(step.state, {
      type: "keydown",
      key: "Shift",
      repeat: false,
      time: 20,
    }).state;
    step = reduceDoubleShift(state, { type: "keyup", key: "Shift", repeat: false, time: 30 });
    expect(step.open).toBe(true);
  });

  it("still opens when both Shift taps report time 0", () => {
    let state = INITIAL_DOUBLE_SHIFT_STATE;
    state = reduceDoubleShift(state, {
      type: "keydown",
      key: "Shift",
      repeat: false,
      time: 0,
    }).state;
    state = reduceDoubleShift(state, {
      type: "keyup",
      key: "Shift",
      repeat: false,
      time: 0,
    }).state;
    state = reduceDoubleShift(state, {
      type: "keydown",
      key: "Shift",
      repeat: false,
      time: 0,
    }).state;
    const step = reduceDoubleShift(state, {
      type: "keyup",
      key: "Shift",
      repeat: false,
      time: 0,
    });
    expect(step.open).toBe(true);
  });

  it("ignores Shift used as a modifier", () => {
    let state = INITIAL_DOUBLE_SHIFT_STATE;
    state = reduceDoubleShift(state, {
      type: "keydown",
      key: "Shift",
      repeat: false,
      time: 0,
    }).state;
    state = reduceDoubleShift(state, {
      type: "keydown",
      key: "A",
      repeat: false,
      time: 5,
    }).state;
    const step = reduceDoubleShift(state, {
      type: "keyup",
      key: "Shift",
      repeat: false,
      time: 10,
    });
    expect(step.open).toBe(false);
    expect(step.state.lastShiftUpAt).toBeNull();
  });
});
