import { contrastRatio } from "./walletPalette";

// Presentation hues chosen to complement each bundled brand mark. These are
// UI accents, not claimed official CI colour specifications.
const hues = Object.freeze({
  starbucks:"#1E4536", compose:"#E1B300", mega:"#FAD000", daiso:"#E60012",
  oliveyoung:"#48554B", "paul-bassett":"#B81746", hollys:"#B72738",
  "mammoth-coffee":"#4F4D68", "mammoth-express":"#B48B60", ediya:"#1E477D",
  paik:"#2B79A8", coffeebean:"#503565", gongcha:"#A31D35",
  "baskin-robbins":"#C63B88", "paris-baguette":"#18488E", "tous-les-jours":"#235637", dunkin:"#D96F27",
  gs25:"#287C91", cu:"#7953AB", "seven-eleven":"#23875E", emart24:"#D9A528",
  twosome:"#B52C41", artisee:"#8B6655", bluebottle:"#00A8E0",
  theventi:"#704391", oozy:"#438555", hasamdong:"#B63537",
  mcdonalds:"#E2B014", "burger-king":"#C25726", kfc:"#C72139",
  momstouch:"#E09E31", bhc:"#D5A216", bbq:"#C52D37", kyochon:"#B88728",
  shakeshack:"#69A23D", "pizza-hut":"#BE273B", dominos:"#216B9E",
  emart:"#E0A928", "emart-everyday":"#DBA525", baemin:"#0BEFD3",
});
const preferred = Object.freeze({
  starbucks:{background:"#E9F3ED",ink:"#173F32",muted:"#49675B",border:"#D1E6D9"},
  daiso:{background:"#FDEDEF",ink:"#591729",muted:"#813B48",border:"#F0D0D6"},
  mega:{background:"#FFF7DF",ink:"#493A12",muted:"#6B591F",border:"#F3E4AB"},
});
const neutral = Object.freeze({background:"#FFFFFF",ink:"#18232B",muted:"#52606B",border:"#DCDDE0"});
const used = Object.freeze({background:"#F0F2F3",ink:"#29343B",muted:"#53616C",border:"#D9DDE0"});
function blend(base, hue, amount) {
  const components = [1,3,5].map(start => {
    const a = parseInt(base.slice(start,start+2),16), b = parseInt(hue.slice(start,start+2),16);
    return Math.round(a+(b-a)*amount).toString(16).padStart(2,"0");
  });
  return "#" + components.join("").toUpperCase();
}
function readable(foreground, background, fallback) {
  return contrastRatio(foreground,background)>=4.5 ? foreground : fallback;
}
export function brandPassPalette(coupon) {
  if (coupon?.isUsed) return {...used};
  const id = coupon?.catalogue?.brandId;
  if (!Object.prototype.hasOwnProperty.call(hues,id)) return {...neutral};
  if (Object.prototype.hasOwnProperty.call(preferred,id)) return {...preferred[id]};
  const hue = hues[id], background = blend("#FFFFFF",hue,.10);
  return {background,
    border:blend("#FFFFFF",hue,.21),
    ink:readable(blend("#18232B",hue,.13),background,neutral.ink),
    muted:readable(blend("#46535C",hue,.18),background,neutral.muted),
  };
}
