const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const hexByColor = new Map();
let pen = null;

const asHex = (rgb) => `#${rgb.map((value) => value.toString(16).padStart(2, '0')).join('')}`;

/** Paints one dot in the colour, as only the browser knows them all. Null if it can't be seen. */
function paintedHex(color) {
  // A pen ignores what is no colour and keeps the one it had
  const [onBlack, onWhite] = ['#000', '#fff'].map((before) => {
    pen.fillStyle = before;
    pen.fillStyle = color;
    return pen.fillStyle;
  });
  if (onBlack !== onWhite) return null;
  pen.clearRect(0, 0, 1, 1);
  pen.fillRect(0, 0, 1, 1);
  const [r, g, b, alpha] = pen.getImageData(0, 0, 1, 1).data;
  return alpha === 0 ? null : asHex([r, g, b]);
}

/** Any CSS colour as hex, e.g. "red" or "rgb(255, 0, 0)". Null for others, and without a canvas. */
function toHex(color) {
  if (!color || HEX.test(color)) return color || null;
  if (!hexByColor.has(color)) {
    pen ??= globalThis.document?.createElement('canvas').getContext('2d', { willReadFrequently: true });
    if (!pen) return null;
    hexByColor.set(color, paintedHex(color));
  }
  return hexByColor.get(color);
}

function toRgb(hex) {
  const digits = hex.slice(1);
  const pairs = digits.length < 6 ? [...digits].map((digit) => digit + digit) : digits.match(/../g);
  return pairs.slice(0, 3).map((pair) => Number.parseInt(pair, 16));
}

function luminance(hex) {
  const [r, g, b] = toRgb(hex).map((value) => {
    const share = value / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast of two hex colours as in WCAG, from 1 (the same) to 21 (black on white). */
export function contrast(a, b) {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * The colour, darkened or lightened until text in it is readable on the background
 * (contrast 4.5). Black or white if it is no colour, or can't be converted.
 *
 * @param {string} color - any CSS colour
 * @param {string} background - hex
 * @returns {string} hex
 */
export function readableColor(color, background) {
  const neutral = contrast('#000000', background) > contrast('#ffffff', background) ? '#000000' : '#ffffff';
  const given = toHex(color);
  if (!given) return neutral;
  const end = toRgb(neutral)[0];
  for (let share = 0; share < 1; share += 0.05) {
    const mixed = toRgb(given).map((value) => Math.round(value + (end - value) * share));
    const hex = asHex(mixed);
    if (contrast(hex, background) >= 4.5) return hex;
  }
  return neutral;
}
