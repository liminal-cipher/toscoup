import React from "react";
import { View, TouchableOpacity, StyleSheet, useWindowDimensions } from "react-native";
import { WalletText as Text } from "./WalletTypography";
import { useThemedStyles } from "./WalletThemeContext";
import { Button, useWalletUi } from "./WalletUi";
import BrandIcon from "./BrandIcon";
import WalletIcon from "./WalletIcon";
import BarcodeRenderer from "./BarcodeRenderer";
import { passIdentity } from "./quietTheme";
import { brandPassPalette } from "./brandPassPalette";
import { findBrand } from "../utils/brandCatalogue";
import { displayCouponTitle } from "../utils/couponTitle";
import { formatBarcodeDisplay } from "../utils/barcodeDisplay";
import { getExpiryInfo, daysRemaining, toDate } from "../utils/dateUtils";
import { PROVIDERS } from "../utils/couponModel";

export function couponExpiryStatus(coupon, now) {
  const expiry = coupon.expiryDay || coupon.expiryDate;
  const info = getExpiryInfo(expiry, coupon.isUsed, now), days = daysRemaining(expiry, now);
  const urgent = !coupon.isUsed && days !== null && days <= 7;
  return { text: coupon.isUsed || days === null || days < 0 ? info.text : days === 0 ? "오늘까지" : `${days}일 남음`, urgent };
}
function formattedDate(expiry) {
  const date = toDate(expiry);
  return date ? date.toLocaleDateString("ko-KR", {year:"numeric",month:"long",day:"numeric"}) : "만료일 없음";
}

// Preview and saved detail deliberately use the same pass. Controls that
// redeem a saved benefit are supplied only by the detail screen.
export default function CouponPass({ coupon, now, onExpand, onOpenProvider }) {
  const {ui,quiet}=useWalletUi();
  const styles=useThemedStyles(makeStyles,quiet);
  const {width}=useWindowDimensions();
  const barcodeWidth=Math.max(120,Math.min(480,width-88));
  const identity=passIdentity(coupon),status=couponExpiryStatus(coupon,now),pass=brandPassPalette(coupon);
  return (
    <View testID="coupon-pass" style={[styles.detailPass,{borderColor:pass.border}]}>
      <View testID="coupon-pass-header" style={[styles.detailPassHeader,{backgroundColor:pass.background}]}>
        <View style={styles.detailIdentity}>
          <BrandIcon size={50} brand={findBrand(coupon.catalogue?.brandId) || {name:identity.name}} />
          <Text accessibilityRole={identity.title ? undefined : "header"} style={identity.title ? [styles.detailBrand,{color:pass.muted}] : [styles.detailTitle,{flex:1,color:pass.ink}]}>{identity.name}</Text>
        </View>
        {!!identity.title && <Text accessibilityRole="header" accessibilityLabel={displayCouponTitle(coupon)} style={[styles.detailTitle,{color:pass.ink}]}>{identity.title}</Text>}
        <View style={styles.detailExpiry}>
          <View style={styles.expiryGroup}>
            <Text style={[styles.summaryLabel,{color:pass.muted}]}>만료일</Text>
            <Text style={[styles.infoValue,{color:pass.ink}]}>{formattedDate(coupon.expiryDay || coupon.expiryDate)}</Text>
          </View>
          <Text style={[styles.detailStatus,{color:pass.ink},status.urgent && styles.statusUrgent]}>{status.text}</Text>
        </View>
      </View>
      {coupon.kind === "external" ? <View style={[styles.externalPanel,{borderColor:pass.border}]}>
        {onOpenProvider ? <>
          <Button label={coupon.provider === "kakaoPay" ? "카카오페이 열기" : "공식 안내 열기"} onPress={onOpenProvider} />
          <Text style={ui.note}>사용 여부는 자동으로 바뀌지 않아요.</Text>
        </> : <View style={styles.providerRow}>
          <Text style={ui.note}>사용할 앱</Text>
          <Text style={styles.infoValue}>{PROVIDERS[coupon.provider]?.label || "기타"}</Text>
        </View>}
      </View> : <View testID="coupon-pass-barcode" style={[styles.detailBarcode,{borderColor:pass.border}]}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="바코드 전체 화면" onPress={onExpand} disabled={!onExpand} style={styles.barcodeExpand}>
          <BarcodeRenderer value={coupon.barcodeNumber || ""} type={coupon.barcodeType || "code128"} height={110} maxContainerWidth={barcodeWidth} containerStyle={styles.barcodeRenderer} />
          {onExpand && <View style={styles.expandGlyph}><WalletIcon name="expand" size={20} color={quiet.muted}/></View>}
        </TouchableOpacity>
        <Text selectable style={styles.barcodeNumber}>{formatBarcodeDisplay(coupon.barcodeNumber, coupon.barcodeType, coupon.barcodeGrouping)}</Text>
      </View>}
    </View>
  );
}
const makeStyles = quiet => StyleSheet.create({
  detailPass:{borderRadius:20,backgroundColor:quiet.white,borderWidth:1,borderColor:"#DCDDE0",overflow:"hidden"},
  detailPassHeader:{padding:20,gap:20},
  detailIdentity:{flexDirection:"row",alignItems:"center",gap:12},
  detailExpiry:{flexDirection:"row",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:8,paddingTop:8},
  expiryGroup:{gap:3,flex:1,minWidth:130},
  detailStatus:{fontSize:14,fontWeight:"600",color:quiet.muted},
  externalPanel:{gap:8,padding:20,borderTopWidth:StyleSheet.hairlineWidth||1,backgroundColor:quiet.white},
  detailBrand: {color:quiet.muted,fontSize:16,fontWeight:"600",flex:1},
  detailTitle: {color:quiet.ink,fontSize:26,lineHeight:34,fontWeight:"700"},
  detailBarcode: {backgroundColor:quiet.white,padding:20,gap:10,alignItems:"center",borderTopWidth:StyleSheet.hairlineWidth||1},
  barcodeRenderer:{alignSelf:"stretch"},
  barcodeExpand:{width:"100%",alignItems:"center",position:"relative"},
  expandGlyph:{position:"absolute",right:0,top:0,padding:4},
  barcodeNumber: { width: "100%", textAlign: "center", color: quiet.ink, fontSize: 17, fontWeight: "600", fontVariant: ["tabular-nums"] },
  infoValue: { color: quiet.ink, fontSize: 15, fontWeight: "600" },
  summaryLabel: {fontSize:12,color:quiet.muted,lineHeight:18},
  statusUrgent: {color:quiet.warning,fontWeight:"700"},
  providerRow:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8},
});
