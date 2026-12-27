import { afterEach, describe, expect, it, vi } from "vitest";
import { watchLocation } from "./watchLocation";

const at = (accuracy: number) => ({ coords: { accuracy } }) as GeolocationPosition;
function fake(watchPosition: (ok: PositionCallback, bad: PositionErrorCallback) => number) {
  const clearWatch = vi.fn();
  vi.stubGlobal("navigator", { geolocation: { watchPosition, clearWatch } });
  return clearWatch;
}
afterEach(() => vi.unstubAllGlobals());

describe("watchLocation", () => {
  it("survives an add-on that answers before the watch has an id, and still stops the watch", () => {
    const clear = fake((ok) => { ok(at(5)); return 42; });
    const got: number[] = [];
    watchLocation((p, stop) => { got.push(p.coords.accuracy); stop(); });
    expect(got).toEqual([5]);
    expect(clear).toHaveBeenCalledWith(42);
  });

  it("survives an early refusal", () => {
    const clear = fake((_ok, bad) => { bad({} as GeolocationPositionError); return 0; });
    const refused = vi.fn((stop: () => void) => stop());
    watchLocation(() => {}, refused);
    expect(refused).toHaveBeenCalledOnce();
    expect(clear).toHaveBeenCalledWith(0);
  });

  it("says nothing more once stopped", () => {
    let send: PositionCallback = () => {};
    const clear = fake((ok) => { send = ok; return 7; });
    const seen = vi.fn();
    const stop = watchLocation(seen);
    send(at(30));
    stop();
    send(at(10));
    expect(seen).toHaveBeenCalledOnce();
    expect(clear).toHaveBeenCalledWith(7);
  });
});
