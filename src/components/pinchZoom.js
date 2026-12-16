// Pure maths behind pinch zoom, without any DOM access.

const PIXELS_PER_LINE = 16;
const PIXELS_PER_PAGE = 800;
// Largest step one event may make, so ctrl + a mouse wheel notch doesn't jump
const MAX_WHEEL_DELTA = 25;

/**
 * Zoom factor of one trackpad pinch step, which browsers report as a wheel
 * event with ctrlKey set. exp() makes the globe follow the fingers.
 */
export function wheelPinchFactor({ deltaY, deltaMode }) {
  const unit = [1, PIXELS_PER_LINE, PIXELS_PER_PAGE][deltaMode] ?? 1;
  const delta = Math.max(-MAX_WHEEL_DELTA, Math.min(MAX_WHEEL_DELTA, deltaY * unit));
  return Math.exp(-delta * 0.01);
}

/**
 * Middle of the first two fingers and the distance between them. A single
 * finger is its own middle, with distance 0.
 */
export function pinchFrame([a, b = a]) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
}
