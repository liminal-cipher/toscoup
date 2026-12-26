import { paletteFor } from "./walletPalette";
import { automaticPassTitle, isAutomaticCatalogueTitle } from "../utils/couponTitle";

export const quiet = paletteFor();

// These are presentation accents, not official brand colours. Unknown and
// manually entered coupons share a neutral pass rather than guessing a brand.
const brandAccents = {
  starbucks: "#00865A", compose: "#CAA119", mega: "#F4C51B",
  daiso: "#D92A43", "paul-bassett": "#816453", hollys: "#D92A43",
  "mammoth-coffee": "#625A9E", "mammoth-express": "#625A9E", ediya: "#1868B8", paik: "#2893DE",
  gongcha: "#C43B54", "baskin-robbins": "#E85CAB", "paris-baguette": "#2684D7",
  "tous-les-jours": "#17866A", dunkin: "#E88435",
};

export function passAccent(coupon, palette = quiet) {
  if (coupon.isUsed) return "#53565D";
  return Object.prototype.hasOwnProperty.call(brandAccents, coupon.catalogue?.brandId)
    ? brandAccents[coupon.catalogue.brandId] : palette.primary;
}

// The persisted title stays intact for search, accessibility and editing. Only
// avoid repeating a catalogue brand in the pass when it is an exact prefix.
export function passIdentity(coupon) {
  const name = coupon.catalogue?.snapshot?.brandName || coupon.brand;
  if (isAutomaticCatalogueTitle(coupon.brand, coupon.catalogue)) return { name, title: automaticPassTitle(coupon.catalogue) };
  const prefix = `${name} · `;
  const title = coupon.brand === name ? "" : coupon.brand.startsWith(prefix)
    ? coupon.brand.slice(prefix.length) : coupon.brand;
  return { name, title };
}
