import React, { useState } from "react";
import { View, TouchableOpacity, StatusBar, StyleSheet, useWindowDimensions } from "react-native";
import { WalletText as Text } from "./WalletTypography";
import BarcodeRenderer from "./BarcodeRenderer";
import { formatBarcodeDisplay } from "../utils/barcodeDisplay";
import { displayCouponTitle } from "../utils/couponTitle";
import WalletIcon from "./WalletIcon";

// The surrounding app stays portrait. Lay out a landscape canvas inside the
// actual safe area, rotating it exactly 90° on portrait devices. Already
// landscape windows need no transform; this also works with rotation lock.
export default function BarcodeFullscreen({ coupon, onClose }) {
  const window = useWindowDimensions();
  const [layout,setLayout] = useState(null);
  const width = layout?.width || window.width;
  const height = layout?.height || window.height;
  const rotated = height > width;
  const w = rotated ? height : width;
  const h = rotated ? width : height;
  const type = coupon.barcodeType || "code128";
  const value = coupon.barcodeNumber || "";
  return <View testID="barcode-fullscreen" style={styles.root} onLayout={({nativeEvent:{layout:next}}) => {
    if (next.width > 0 && next.height > 0) setLayout(previous => previous?.width === next.width && previous?.height === next.height ? previous : next);
  }}>
    <StatusBar hidden />
    <View testID="barcode-landscape-canvas" style={[styles.canvas,{width:w,height:h,left:(width-w)/2,top:(height-h)/2,transform:[{rotate:rotated?"90deg":"0deg"}]}]}>
      <View style={styles.header}>
        <Text numberOfLines={1} style={styles.title}>{displayCouponTitle(coupon)}</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="전체 화면 닫기" onPress={onClose} style={styles.close}>
          <WalletIcon name="back" size={20} color="#202124"/><Text style={styles.closeText}>닫기</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.code}>
        <BarcodeRenderer value={value} type={type} viewportWidth={Math.max(1,w-48)} maxContainerWidth={Math.max(1,w-48)} height={Math.max(70,h-130)} containerStyle={styles.renderer}/>
        {type !== "qr" && <Text selectable numberOfLines={2} adjustsFontSizeToFit style={styles.number}>{formatBarcodeDisplay(value,type,coupon.barcodeGrouping)}</Text>}
      </View>
    </View>
  </View>;
}
const styles=StyleSheet.create({
  root:{flex:1,backgroundColor:"#FFFFFF",overflow:"hidden"},
  canvas:{position:"absolute",backgroundColor:"#FFFFFF",paddingHorizontal:24,paddingVertical:12},
  header:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:12,minHeight:44},
  title:{fontSize:18,fontWeight:"600",color:"#202124",flex:1},
  close:{flexDirection:"row",alignItems:"center",gap:5,minHeight:44,paddingHorizontal:8},
  closeText:{fontSize:15,fontWeight:"600",color:"#202124"},
  code:{flex:1,alignItems:"center",justifyContent:"center",gap:10,minHeight:0},
  renderer:{padding:8},
  number:{color:"#202124",fontSize:22,fontWeight:"600",textAlign:"center",fontVariant:["tabular-nums"],maxWidth:"100%"},
});
