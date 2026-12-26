import React, { useRef, useState } from "react";
import { View, TouchableOpacity, StyleSheet } from "react-native";
import { WalletText as Text, WalletInput as TextInput } from "../../components/WalletTypography";
import { Button, Page, useWalletUi } from "../../components/WalletUi";
import { useWalletTheme, useThemedStyles } from "../../components/WalletThemeContext";
import { PRESET_THEMES, normaliseHex, paletteFor } from "../../components/walletPalette";

export default function AppearanceScreen({ navigation }) {
  const { selection, palette, ready, applySelection } = useWalletTheme();
  const { ui } = useWalletUi();
  const styles = useThemedStyles(makeStyles, palette);
  const [selected, setSelected] = useState(selection.id);
  const [hexInput, setHexInput] = useState(selection.id === "custom" ? selection.hex : palette.requested);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const hex = normaliseHex(hexInput);
  const valid = selected !== "custom" || !!hex;
  const next = selected === "custom" ? { id: "custom", hex } : { id: selected };
  const preview = valid ? paletteFor(next) : palette;
  const preset = (id) => { setSelected(id); setHexInput(paletteFor({ id }).requested); setError(""); };
  const custom = (value) => { setSelected("custom"); setHexInput(value); setError(""); };
  const save = async () => {
    if (pending.current || !ready || !valid) return;
    pending.current = true; setBusy(true); setError("");
    try {
      await applySelection(next);
      navigation.goBack();
    } catch {
      setError("색상을 저장하지 못했어요. 다시 시도해 주세요.");
    } finally { pending.current = false; setBusy(false); }
  };
  return <Page title="색상 설정" navigation={navigation}>
    <View style={styles.grid}>
      {PRESET_THEMES.map((item) => {
        const active = selected === item.id;
        return <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityLabel={item.name + " " + item.label}
          accessibilityState={{ selected: active, disabled: busy }} disabled={busy} onPress={() => preset(item.id)}
          style={[styles.tile, active && styles.active]}>
          <View style={[styles.swatch, { backgroundColor: item.hex }]} />
          <View style={styles.tileText}><Text style={styles.presetName}>{item.name}</Text><Text style={styles.presetLabel}>{item.id === "azure" ? "기본" : item.label}</Text></View>
          {active && <Text accessible={false} style={styles.check}>✓</Text>}
        </TouchableOpacity>;
      })}
    </View>
    <View style={ui.group}>
      <Text style={ui.label}>HEX 색상 직접 입력</Text>
      <View style={[styles.customRow, selected === "custom" && styles.active]}>
        <View style={[styles.swatch, { backgroundColor: hex || palette.surface, borderWidth: 1, borderColor: palette.border }]} />
        <TextInput accessibilityLabel="HEX 색상" value={hexInput} onChangeText={custom}
          placeholder="#RRGGBB" placeholderTextColor={palette.muted} style={styles.hexInput}
          maxLength={7} selectTextOnFocus autoCorrect={false} autoCapitalize="characters" editable={!busy} />
      </View>
      {selected === "custom" && !valid && <Text accessibilityRole="alert" style={ui.error}>예: #FFAA33</Text>}
    </View>
    <Text accessibilityRole="header" style={ui.heading}>미리보기</Text>
    <View style={[styles.preview, { backgroundColor: preview.surface, borderColor: preview.border }]}>
      <Text style={[styles.previewTitle, { color: preview.ink }]}>내 쿠폰함</Text>
      <View style={[styles.previewSummary, { backgroundColor: preview.subtle }]}>
        <Text style={[styles.presetLabel, { color: preview.muted }]}>사용 가능</Text>
        <Text style={[styles.previewNumber, { color: preview.primary }]}>4개</Text>
      </View>
      <View style={[styles.previewButton, { backgroundColor: preview.primary }]}>
        <Text style={styles.previewButtonText}>쿠폰 추가</Text>
      </View>
      {valid && selected === "custom" && preview.requested !== preview.primary &&
        <Text style={[styles.presetLabel, { color: preview.muted }]}>읽기 편하도록 버튼 색상을 {preview.primary}로 조정했어요.</Text>}
    </View>
    <Text style={ui.note}>이 기기에만 적용돼요.</Text>
    {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
    <Button label={busy ? "저장 중…" : "적용"} disabled={!ready || !valid || busy} onPress={save} />
  </Page>;
}
const makeStyles = (palette) => StyleSheet.create({
  grid:{flexDirection:"row",flexWrap:"wrap",gap:10},
  tile:{flexBasis:"46%",flexGrow:1,flexDirection:"row",alignItems:"center",minHeight:68,gap:8,padding:10,borderWidth:1,borderColor:palette.border,borderRadius:14,backgroundColor:palette.surface},
  active:{borderColor:palette.primary,backgroundColor:palette.subtle},
  swatch:{width:32,height:32,borderRadius:10},
  tileText:{flex:1,minWidth:0,gap:2},
  presetName:{fontSize:14,fontWeight:"700",color:palette.ink},
  presetLabel:{fontSize:12,color:palette.muted,lineHeight:17},
  check:{color:palette.primary,fontSize:15,fontWeight:"700"},
  customRow:{flexDirection:"row",alignItems:"center",paddingHorizontal:12,gap:10,minHeight:52,borderWidth:1,borderColor:palette.border,borderRadius:12,backgroundColor:palette.surface},
  hexInput:{flex:1,minWidth:0,paddingVertical:12,fontSize:16,fontWeight:"600",color:palette.ink},
  preview:{borderWidth:1,borderRadius:18,padding:16,gap:10},
  previewTitle:{fontSize:22,fontWeight:"700"},
  previewSummary:{borderRadius:12,padding:12,gap:3},
  previewNumber:{fontSize:24,fontWeight:"700"},
  previewButton:{minHeight:44,borderRadius:12,justifyContent:"center",alignItems:"center"},
  previewButtonText:{color:"#FFFFFF",fontWeight:"600",fontSize:14},
});
