// Palette choices are presentation only. Coupon details, identity and backups
// do not depend on the selected colour.
export const DEFAULT_THEME = Object.freeze({ id: "azure" });
export const THEME_STORAGE_KEY = "wallet-sync:appearance:v1";
const semantic = Object.freeze({
  surface: "#FFFFFF", white: "#FFFFFF", warning: "#A64012", danger: "#B51C39",
});
const colours = {
  azure: { name: "Azure", label: "블루", canvas: "#F4F9FF", ink: "#111D32", muted: "#52647D", primary: "#175BDD", subtle: "#E2EEFF", border: "#D3E4F7" },
  mint: { name: "Fresh mint", label: "민트", canvas: "#F2FCF8", ink: "#10362C", muted: "#466C60", primary: "#007D69", subtle: "#E0F9EF", border: "#C7E9DD" },
  apricot: { name: "Apricot", label: "피치", canvas: "#FFF8F1", ink: "#351E19", muted: "#725A50", primary: "#B54824", subtle: "#FFEAD9", border: "#F4D8C8" },
  lavender: { name: "Lavender", label: "라벤더", canvas: "#F8F5FF", ink: "#231837", muted: "#675977", primary: "#6643C4", subtle: "#EDE5FF", border: "#DDD2F3" },
  rose: { name: "Rose", label: "로즈", canvas: "#FFF5F8", ink: "#37182A", muted: "#78536A", primary: "#B3326A", subtle: "#FCE5EF", border: "#F0D1DF" },
  amber: { name: "Sunshine", label: "앰버", canvas: "#FFFBF0", ink: "#30230F", muted: "#6E6044", primary: "#986000", subtle: "#FFF0CC", border: "#EEDBAD" },
};
export const PRESET_THEMES = Object.freeze(Object.entries(colours).map(([id, values]) =>
  Object.freeze({ id, name: values.name, label: values.label, hex: values.primary })));

export function normaliseHex(input) {
  if (typeof input !== "string") return null;
  const value = input.trim().replace(/^#/, "");
  if (/^[\da-fA-F]{3}$/.test(value)) return "#" + [...value.toUpperCase()].map((v) => v + v).join("");
  return /^[\da-fA-F]{6}$/.test(value) ? "#" + value.toUpperCase() : null;
}
const rgb = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
const toHex = (channels) => "#" + channels.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("").toUpperCase();
function mix(a, b, ratio) {
  const start = rgb(a), end = rgb(b);
  return toHex(start.map((c, i) => c * (1 - ratio) + end[i] * ratio));
}
function luminance(hex) {
  const channels = rgb(hex).map((n) => n / 255).map((n) => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4);
  return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
}
export function contrastRatio(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}
// An exact input is retained as the requested hue. Only the interactive
// foreground is darkened if white button labels or link text need more contrast.
function accessiblePrimary(hex, backgrounds) {
  for (let i = 0; i <= 100; i++) {
    const candidate = mix(hex, "#000000", i / 100);
    if (backgrounds.every((background) => contrastRatio(candidate, background) >= 4.5)) return candidate;
  }
  return "#000000";
}
export function validateThemeSelection(selection) {
  if (!selection || typeof selection !== "object" || Array.isArray(selection) || typeof selection.id !== "string") return null;
  if (selection.id === "custom") {
    const hex = normaliseHex(selection.hex);
    return hex ? { id: "custom", hex } : null;
  }
  return Object.prototype.hasOwnProperty.call(colours, selection.id) ? { id: selection.id } : null;
}
export function decodeThemeSelection(value) {
  if (typeof value !== "string") return DEFAULT_THEME;
  try { return validateThemeSelection(JSON.parse(value)) || DEFAULT_THEME; }
  catch { return DEFAULT_THEME; }
}
export function paletteFor(selection = DEFAULT_THEME) {
  const choice = validateThemeSelection(selection) || DEFAULT_THEME;
  if (choice.id !== "custom") {
    const {name, label, ...preset} = colours[choice.id];
    return { ...semantic, ...preset, requested: preset.primary };
  }
  const requested = choice.hex;
  const canvas = mix("#F8FAFC", requested, .04);
  const subtle = mix("#F6F8FB", requested, .09);
  const border = mix("#D6DCE5", requested, .15);
  const primary = accessiblePrimary(requested, [semantic.white, canvas, subtle]);
  const ink = "#182032", muted = "#4E5C70";
  return { ...semantic, canvas, subtle, border, ink, muted, primary, requested };
}
