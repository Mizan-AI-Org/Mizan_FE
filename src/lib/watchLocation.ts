/** Follow the device's position until `stop` is called.
 *
 * Location add-ons can answer while watchPosition is still running, before it has given its id back, so the id must
 * never be read from the callback directly (Sentry JAVASCRIPT-2B: "Cannot access 'watchId' before initialization"). */
export function watchLocation(
  onPosition: (position: GeolocationPosition, stop: () => void) => void,
  onError: (stop: () => void) => void = () => {},
  options?: PositionOptions,
): () => void {
  let id: number | null = null;
  let stopped = false;
  const stop = () => {
    stopped = true;
    if (id !== null) navigator.geolocation.clearWatch(id);
  };
  id = navigator.geolocation.watchPosition(
    (position) => { if (!stopped) onPosition(position, stop); },
    () => { if (!stopped) onError(stop); },
    options,
  );
  if (stopped) navigator.geolocation.clearWatch(id);
  return stop;
}
