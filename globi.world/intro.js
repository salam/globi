const DELAY_MS = 1000;
const DURATION_MS = 3000;
const LAST_FRAMES_MS = 300; // the camera arrives with the first frame after the end

/** Starts with a wide view of a place and then moves the camera closer. skip() jumps to the end. */
export function startIntro(viewer, center, { fromZoom, toZoom }) {
  viewer.flyTo(center, { zoom: fromZoom, durationMs: 0 });

  // Counted from the real start, as a busy page can start the timer late
  let endsAt = Infinity;
  const timer = setTimeout(() => {
    endsAt = performance.now() + DURATION_MS + LAST_FRAMES_MS;
    viewer.flyTo(center, { zoom: toZoom, durationMs: DURATION_MS });
  }, DELAY_MS);

  return {
    skip() {
      if (performance.now() >= endsAt) return; // the reader may have moved the globe since
      clearTimeout(timer);
      viewer.flyTo(center, { zoom: toZoom, durationMs: 0 });
      endsAt = 0;
    },
  };
}
