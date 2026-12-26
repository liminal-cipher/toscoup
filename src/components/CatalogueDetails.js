import React from "react";
import { View, StyleSheet } from "react-native";
import { WalletText as Text } from "./WalletTypography";
import { useWalletPalette, useThemedStyles } from "./WalletThemeContext";
import { catalogueDetailRows } from "../utils/catalogueDisplay";

export default function CatalogueDetails({ record, identityVisible = false }) {
  const palette = useWalletPalette();
  const styles = useThemedStyles(makeStyles, palette);
  const rows = catalogueDetailRows(record, { identityVisible });
  if (!rows.length) return null;
  return <View>{rows.map(({ label, value }, i) =>
    <View key={label} style={[styles.row, i > 0 && styles.divider]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>)}</View>;
}
const makeStyles = (palette) => StyleSheet.create({
  row:{flexDirection:"row",alignItems:"flex-start",justifyContent:"space-between",gap:16,paddingVertical:11,paddingHorizontal:4},
  divider:{borderTopWidth:StyleSheet.hairlineWidth||1,borderTopColor:"#E3E5E8"},
  label:{color:palette.muted,fontSize:14,flexShrink:0,maxWidth:"45%"},
  value:{color:palette.ink,fontSize:15,fontWeight:"600",flex:1,minWidth:0,textAlign:"right"},
});
