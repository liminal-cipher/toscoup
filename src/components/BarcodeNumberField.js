import React, { useRef, useState } from "react";
import { View, TouchableOpacity, StyleSheet } from "react-native";
import { WalletText as Text, WalletInput } from "./WalletTypography";
import { useWalletUi } from "./WalletUi";
import { useThemedStyles } from "./WalletThemeContext";
import { formatBarcodeDisplay, supportsBarcodeGrouping } from "../utils/barcodeDisplay";

export default function BarcodeNumberField({ value, type, grouping, onToggleGrouping, onChange, labelAccessory, disabled }) {
  const { ui, quiet } = useWalletUi();
  const styles = useThemedStyles(makeStyles, quiet);
  const input = useRef(null);
  const [focused, setFocused] = useState(false);
  const canGroup = supportsBarcodeGrouping(value, type);
  const qr = type === "qr";
  const label = qr ? "QR 내용" : "바코드 번호";
  // Editing is always the exact original payload, including typed separators.
  // Grouping never runs on user input or feeds back into the saved coupon.
  const shown = focused ? value : formatBarcodeDisplay(value, type, grouping);
  return <View style={ui.group}>
    <View style={styles.header}><Text style={ui.label}>{label}</Text>{labelAccessory}</View>
    <View style={[styles.container, focused && styles.focused, qr && styles.multi]}>
      <WalletInput ref={input} accessibilityLabel={label} value={shown}
        placeholder={qr ? "QR에 담긴 내용" : "쿠폰에 적힌 번호"} placeholderTextColor={quiet.muted}
        style={[styles.input, qr && styles.multiInput]} onChangeText={onChange}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        autoCapitalize="none" autoCorrect={false} maxLength={4096} multiline={qr} editable={!disabled} />
      {canGroup && <TouchableOpacity accessibilityRole="switch" accessibilityLabel="표시용 하이픈" accessibilityHint="실제 바코드 번호는 변경되지 않습니다."
        accessibilityState={{checked:grouping,disabled:!!disabled}} disabled={disabled}
        onPress={() => { input.current?.blur?.(); setFocused(false); onToggleGrouping(!grouping); }}
        style={styles.toggle}>
        <View style={[styles.formatGlyph, grouping && styles.formatGlyphOn]}>
          <Text style={[styles.formatGlyphText, grouping && styles.formatGlyphTextOn]}>12-34</Text>
        </View>
      </TouchableOpacity>}
    </View>
    <Text style={ui.note}>{canGroup ? "표시용 하이픈은 저장되지 않아요." : "원본 내용을 그대로 입력해 주세요."}</Text>
  </View>;
}
const makeStyles = quiet => StyleSheet.create({
  header:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8},
  container:{flexDirection:"row",alignItems:"center",minHeight:48,borderRadius:12,borderWidth:1,borderColor:quiet.border,backgroundColor:quiet.surface,paddingLeft:13,paddingRight:8},
  focused:{borderColor:quiet.primary},
  input:{flex:1,minWidth:0,minHeight:48,paddingVertical:10,paddingRight:6,fontSize:16,color:quiet.ink},
  multi:{alignItems:"stretch"},
  multiInput:{minHeight:95,textAlignVertical:"top"},
  toggle:{minHeight:44,minWidth:52,flexShrink:0,alignItems:"center",justifyContent:"center"},
  formatGlyph:{minWidth:46,minHeight:28,paddingHorizontal:5,alignItems:"center",justifyContent:"center",borderRadius:7,borderWidth:1,borderColor:"#D5DAE0",backgroundColor:"transparent"},
  formatGlyphOn:{backgroundColor:quiet.subtle,borderColor:"transparent"},
  formatGlyphText:{fontSize:13,fontWeight:"600",color:quiet.muted},
  formatGlyphTextOn:{color:quiet.primary,fontWeight:"700"},
});
