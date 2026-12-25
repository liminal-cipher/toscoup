export const quiet = {
  canvas: "#F5F5F7", surface: "#FFFFFF", ink: "#18181B", muted: "#505963",
  primary: "#193B59", subtle: "#E7EDF2", border: "#DADDE1",
  warning: "#A33916", danger: "#9F1239", white: "#FFFFFF",
};

// These are presentation accents, not official brand colours. Unknown and
// manually entered coupons share a neutral pass rather than guessing a brand.
const brandAccents = {
  starbucks: "#214D42", compose: "#65501C", mega: "#65501C",
  daiso: "#8F3D49", "paul-bassett": "#453C38", hollys: "#8F3D49",
  "mammoth-coffee": "#43404C", "mammoth-express": "#43404C", ediya: "#274B6B", paik: "#465E74",
  gongcha: "#763846", "baskin-robbins": "#713D66", "paris-baguette": "#274B6B",
  "tous-les-jours": "#214D42", dunkin: "#765131",
};

export function passAccent(coupon) {
  if (coupon.isUsed) return "#53565D";
  return Object.prototype.hasOwnProperty.call(brandAccents, coupon.catalogue?.brandId)
    ? brandAccents[coupon.catalogue.brandId] : quiet.primary;
}

// The persisted title stays intact for search, accessibility and editing. Only
// avoid repeating a catalogue brand in the pass when it is an exact prefix.
export function passIdentity(coupon) {
  const name = coupon.catalogue?.snapshot?.brandName || coupon.brand;
  const prefix = `${name} · `;
  const title = coupon.brand === name ? "" : coupon.brand.startsWith(prefix)
    ? coupon.brand.slice(prefix.length) : coupon.brand;
  return { name, title };
}
