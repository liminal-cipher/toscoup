import React, { useEffect, useRef, useState } from "react";
import { Modal, View, ScrollView, TouchableOpacity, StyleSheet } from "react-native";
import { WalletText as Text } from "./WalletTypography";
import { useWalletPalette, useThemedStyles } from "./WalletThemeContext";
import { registerFeedbackPresenter } from "../utils/feedback";

// A single queue survives navigation, including a save that returns to Home.
export default function WalletDialogProvider({ children }) {
  const palette = useWalletPalette();
  const styles = useThemedStyles(makeStyles, palette);
  const [queue, setQueue] = useState([]);
  const handled = useRef(new WeakSet());
  useEffect(() => registerFeedbackPresenter(entry => setQueue(previous => [...previous, entry])), []);
  const entry = queue[0];
  const buttons = entry?.buttons?.length ? entry.buttons : [{ text: "확인" }];
  const close = (button) => {
    if (!entry || handled.current.has(entry)) return;
    handled.current.add(entry);
    setQueue(previous => previous.filter(item => item !== entry));
    button?.onPress?.();
  };
  const back = () => {
    const cancel = buttons.find(button => button.style === "cancel");
    if (cancel) close(cancel);
    else if (buttons.length === 1 && buttons[0].style !== "destructive") close(buttons[0]);
  };
  return <>
    {children}
    {entry && <Modal transparent animationType="fade" visible onRequestClose={back}>
      <View style={styles.scrim}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={styles.title}>{entry.title}</Text>
          {!!entry.message && <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}><Text style={styles.message}>{entry.message}</Text></ScrollView>}
          <View style={styles.buttons}>{buttons.map((button, i) => {
            const cancel = button.style === "cancel", destructive = button.style === "destructive";
            return <TouchableOpacity key={i} accessibilityRole="button" accessibilityLabel={button.text} onPress={() => close(button)}
              style={[styles.button, cancel ? styles.cancel : destructive ? styles.destructive : styles.primary]}>
              <Text style={[styles.buttonText, cancel ? styles.cancelText : styles.whiteText]}>{button.text || "확인"}</Text>
            </TouchableOpacity>;
          })}</View>
        </View>
      </View>
    </Modal>}
  </>;
}
const makeStyles = p => StyleSheet.create({
  scrim: { flex: 1, backgroundColor: "rgba(17,29,50,0.45)", alignItems: "center", justifyContent: "center", padding: 24 },
  card: { width: "100%", maxWidth: 360, maxHeight: "85%", backgroundColor: p.surface, borderRadius: 22, padding: 22, gap: 14 },
  title: { color: p.ink, fontSize: 20, fontWeight: "700", lineHeight: 28 },
  body: { flexGrow: 0, flexShrink: 1 }, bodyContent: { paddingBottom: 2 },
  message: { color: p.muted, fontSize: 15, lineHeight: 23 },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  button: { minHeight: 48, flexGrow: 1, flexBasis: 100, alignItems: "center", justifyContent: "center", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  cancel: { backgroundColor: p.canvas, borderWidth: 1, borderColor: p.border },
  primary: { backgroundColor: p.primary }, destructive: { backgroundColor: p.danger },
  buttonText: { fontSize: 15, fontWeight: "600", textAlign: "center" },
  whiteText: { color: p.white }, cancelText: { color: p.ink },
});
