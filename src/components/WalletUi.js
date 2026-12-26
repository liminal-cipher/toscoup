import React from "react";
import { View, TouchableOpacity, ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WalletText as Text, WalletInput as TextInput } from "./WalletTypography";
import { useWalletPalette, useThemedStyles } from "./WalletThemeContext";

export function Page({ title, navigation, children }) {
  const { ui } = useWalletUi();
  return <SafeAreaView style={ui.page}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.content}>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="뒤로" style={ui.back} onPress={() => navigation.goBack()}>
      <Text style={ui.backText}>‹  뒤로</Text>
    </TouchableOpacity>
    <Text accessibilityRole="header" style={ui.title}>{title}</Text>
    {children}
  </ScrollView></SafeAreaView>;
}
export function Button({ label, onPress, disabled, secondary, danger, selected }) {
  const { ui } = useWalletUi();
  return <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !!disabled, ...(selected === undefined ? {} : { selected }) }} disabled={disabled} onPress={onPress}
    style={[ui.button, secondary && ui.secondary, danger && ui.danger, disabled && { opacity: 0.45 }]}>
    <Text style={[ui.buttonText, secondary && !danger && ui.secondaryText]}>{label}</Text>
  </TouchableOpacity>;
}
export function Field({ label, labelAccessory, ...props }) {
  const { ui, quiet } = useWalletUi();
  return <View style={ui.group}>{labelAccessory ? <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8}}><Text style={ui.label}>{label}</Text>{labelAccessory}</View> : <Text style={ui.label}>{label}</Text>}<TextInput accessibilityLabel={label}
    placeholderTextColor={quiet.muted} style={[ui.input, props.multiline && { minHeight: 95, textAlignVertical: "top" }]} {...props} /></View>;
}
export function Choices({ options, value, onChange, disabled }) {
  const { ui } = useWalletUi();
  return <View style={ui.row}>{options.map(([key, label]) => <Button key={key} label={label} secondary={value !== key}
    selected={value === key} disabled={disabled} onPress={() => onChange(key)} />)}</View>;
}
export function Section({ title, children }) {
  const { ui } = useWalletUi();
  return <View style={ui.section}><Text accessibilityRole="header" style={ui.heading}>{title}</Text>{children}</View>;
}
export function useWalletUi() {
  const quiet = useWalletPalette();
  return { quiet, ui: useThemedStyles(makeUi, quiet) };
}

const makeUi = (quiet) => StyleSheet.create({
  page: { flex: 1, backgroundColor: "#F7F8FA" }, content: { padding: 20, gap: 16, paddingBottom: 45, maxWidth: 760, width: "100%", alignSelf: "center" },
  back: { minHeight: 48, alignSelf: "flex-start", justifyContent: "center" },
  backText: { color: quiet.primary, fontSize: 16, fontWeight: "600" },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }, title: { color: quiet.ink, fontSize: 30, fontWeight: "600", flexShrink: 1, marginBottom: 4 },
  card: { padding: 16, borderRadius: 12, backgroundColor: quiet.surface, borderColor: "#E1E3E6", borderWidth: StyleSheet.hairlineWidth || 1, gap: 12 },
  section: { gap: 12, borderTopWidth: 1, borderTopColor: quiet.border, paddingTop: 18 },
  group: { gap: 7 }, label: { color: quiet.ink, fontWeight: "600", fontSize: 15 },
  input: { backgroundColor: quiet.surface, borderRadius: 12, borderWidth: 1, borderColor: quiet.border, padding: 13, minHeight: 48, color: quiet.ink, fontSize: 16 },
  button: { minHeight: 48, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: quiet.primary, borderRadius: 12, alignItems: "center", justifyContent: "center", flexShrink: 1 },
  secondary: { backgroundColor: quiet.subtle }, secondaryText: { color: quiet.primary }, danger: { backgroundColor: quiet.danger }, buttonText: { color: quiet.white, fontWeight: "600", fontSize: 14, textAlign: "center" },
  note: { color: quiet.muted, fontSize: 14, lineHeight: 21 }, error: { color: quiet.danger, fontSize: 14, lineHeight: 21 }, heading: { fontSize: 19, fontWeight: "600", color: quiet.ink },
});
