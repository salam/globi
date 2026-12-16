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
 * (contrast 4.5). Black or white if the colour isn't given as hex.
 *
 * @param {string} color
 * @param {string} background - hex
 * @returns {string} hex
 */
export function readableColor(color, background) {
  const neutral = contrast('#000000', background) > contrast('#ffffff', background) ? '#000000' : '#ffffff';
  if (!/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color)) return neutral;
  const end = toRgb(neutral)[0];
  for (let share = 0; share < 1; share += 0.05) {
    const mixed = toRgb(color).map((value) => Math.round(value + (end - value) * share));
    const hex = `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
    if (contrast(hex, background) >= 4.5) return hex;
  }
  return neutral;
}
