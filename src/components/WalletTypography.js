import React, { createContext, useContext, forwardRef } from "react";
import { Text, TextInput, StyleSheet } from "react-native";

export const WalletFontContext = createContext(false);

function suitStyle(style) {
  const weight = StyleSheet.flatten(style)?.fontWeight;
  const family = weight === "bold" || Number(weight) >= 700 ? "SUIT-Bold"
    : Number(weight) >= 500 ? "SUIT-SemiBold" : "SUIT-Regular";
  // Each static face has its own registered name on native platforms.
  return { fontFamily: family, fontWeight: "normal" };
}

export function WalletText({ style, ...props }) {
  const ready = useContext(WalletFontContext);
  return <Text {...props} style={ready ? [style, suitStyle(style)] : style} />;
}

export const WalletInput = forwardRef(function WalletInput({ style, ...props }, ref) {
  const ready = useContext(WalletFontContext);
  return <TextInput ref={ref} {...props} style={ready ? [style, suitStyle(style)] : style} />;
});
