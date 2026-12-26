/** Colour helpers that keep any brand colour a user picks readable on their quotation. */
function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  return Number.isNaN(n) ? [14, 95, 86] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Mixes `hex` towards `target` by `amount` (0 to 1). */
export function mix(hex: string, target: string, amount: number) {
  const a = rgb(hex);
  const b = rgb(target);
  return "#" + a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, "0")).join("");
}

/** Text colour to use on top of `bg`. */
export const textOn = (bg: string) => (contrast(bg, "#ffffff") >= 4.5 ? "#ffffff" : "#16211f");

/** Darkens a colour only as far as needed to be readable as text on white. */
export function asText(hex: string) {
  let c = hex;
  for (let i = 0; i < 12 && contrast(c, "#ffffff") < 4.8; i++) c = mix(c, "#000000", 0.12);
  return c;
}

export const isHex = (v: string) => /^#[0-9a-f]{6}$/i.test(v);
