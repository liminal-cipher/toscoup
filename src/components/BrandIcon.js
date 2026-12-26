import React, { useEffect, useState } from "react";
import { Image, View } from "react-native";
import { WalletText as Text } from "./WalletTypography";
const icons = {
  starbucks: require("../../assets/brands/starbucks.png"), compose: require("../../assets/brands/compose.png"),
  mega: require("../../assets/brands/mega.png"), daiso: require("../../assets/brands/daiso.png"),
  "paul-bassett": require("../../assets/brands/paul-bassett.png"), hollys: require("../../assets/brands/hollys.png"),
  mammoth: require("../../assets/brands/mammoth.png"), "mammoth-express": require("../../assets/brands/mammoth-express.png"), ediya: require("../../assets/brands/ediya.png"),
  paik: require("../../assets/brands/paik.png"), gongcha: require("../../assets/brands/gongcha.png"),
  "baskin-robbins": require("../../assets/brands/baskin-robbins.png"), "paris-baguette": require("../../assets/brands/paris-baguette.png"),
  "tous-les-jours": require("../../assets/brands/tous-les-jours.png"), dunkin: require("../../assets/brands/dunkin.png"),
  oliveyoung: require("../../assets/brands/oliveyoung.png"), coffeebean: require("../../assets/brands/coffeebean.png"),
  "gs25": require("../../assets/brands/gs25.png"),
  "cu": require("../../assets/brands/cu.png"),
  "seven-eleven": require("../../assets/brands/seven-eleven.png"),
  "emart24": require("../../assets/brands/emart24.png"),
  emart: require("../../assets/brands/emart.png"),
  "emart-everyday": require("../../assets/brands/emart-everyday.png"),
  "twosome": require("../../assets/brands/twosome.png"),
  "artisee": require("../../assets/brands/artisee.png"),
  "bluebottle": require("../../assets/brands/bluebottle.png"),
  "theventi": require("../../assets/brands/theventi.png"),
  "oozy": require("../../assets/brands/oozy.png"),
  "hasamdong": require("../../assets/brands/hasamdong.png"),
  "mcdonalds": require("../../assets/brands/mcdonalds.png"),
  "burger-king": require("../../assets/brands/burger-king.png"),
  "kfc": require("../../assets/brands/kfc.png"),
  "momstouch": require("../../assets/brands/momstouch.png"),
  "bhc": require("../../assets/brands/bhc.png"),
  "bbq": require("../../assets/brands/bbq.png"),
  "kyochon": require("../../assets/brands/kyochon.png"),
  "shakeshack": require("../../assets/brands/shakeshack.png"),
  "pizza-hut": require("../../assets/brands/pizza-hut.png"),
  "dominos": require("../../assets/brands/dominos.png"),
  baemin: require("../../assets/brands/baemin.png"),
};
// Official assets that are white on transparency keep their original file and
// use the background their source page places behind them.
// Tous les Jours: #header background in https://www.tlj.co.kr/static/css/common.css.
export const ICON_BACKGROUNDS = { "tous-les-jours": "#153A25" };
// The official Mega emblem includes transparent margins in its identity sheet.
// Scale its view (not the original image) to fit the usable mark into the icon.
const ICON_SCALE = { mega: 2.1 };
export default function BrandIcon({ brand, size = 42 }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [brand?.iconId]);
  const source = icons[brand?.iconId];
  const showImage = source && !failed;
  const backgroundColor = (showImage && ICON_BACKGROUNDS[brand.iconId]) || "transparent";
  return <View style={{ width: size, height: size, padding: 2, backgroundColor, borderRadius: backgroundColor === "transparent" ? 0 : 8, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
    {showImage ? <Image accessible={false} source={source} resizeMode="contain" style={{ width: (size - 4) * (ICON_SCALE[brand?.iconId] || 1), height: (size - 4) * (ICON_SCALE[brand?.iconId] || 1), flexShrink: 0 }} onError={() => setFailed(true)} /> :
      <Text accessible={false} style={{ color: "#475569", fontWeight: "800", fontSize: 15 }}>{brand?.name?.slice(0, 2) || "쿠폰"}</Text>}
  </View>;
}
