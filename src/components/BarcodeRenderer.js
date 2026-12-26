import React, { useMemo } from "react";
import { View, Text, StyleSheet, useWindowDimensions } from "react-native";
import { SvgXml } from "react-native-svg";
import { barcodeSvg } from "../utils/barcodes";
export { encodeCode128B } from "../utils/barcodeEncoder";

export default function BarcodeRenderer({ value = "", type = "code128", height = 70, maxContainerWidth = 300, viewportWidth, containerStyle }) {
  const { width: windowWidth } = useWindowDimensions();
  const available = Math.max(1, Math.min(maxContainerWidth, viewportWidth ?? windowWidth - 72) - 16);
  const result = useMemo(() => {
    if (!value) return {};
    try {
      const xml = barcodeSvg(value, type);
      const bounds = xml.match(/viewBox="0 0 (\d+) (\d+)"/);
      const ratio = bounds ? Number(bounds[1]) / Number(bounds[2]) : 3;
      // Fit the *entire* code, including the encoder's quiet zone, on screen.
      // A horizontal scrolling viewport could clip a valid barcode at scan time.
      const displayHeight = type === "qr" ? Math.min(available, Math.max(160, height)) : height;
      const width = Math.min(available, Math.max(displayHeight * ratio, type === "qr" ? 160 : 180));
      return { xml, height: Math.min(displayHeight, width / ratio), width };
    } catch (error) { return { error: error.message }; }
  }, [value, type, height, available]);
  if (!value) return null;
  return <View style={[styles.wrapper, containerStyle]}>
    {result.error ? <Text accessibilityRole="alert" style={styles.error}>{result.error}</Text> :
      <SvgXml xml={result.xml} width={result.width} height={result.height} />}
  </View>;
}
const styles = StyleSheet.create({
  wrapper: { backgroundColor: "white", padding: 8, alignItems: "center", borderRadius: 8 },
  error: { color: "#BE123C", padding: 8 },
});
