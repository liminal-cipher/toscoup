import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { WalletThemeContext } from "./WalletThemeContext";
import { DEFAULT_THEME, THEME_STORAGE_KEY, decodeThemeSelection, paletteFor, validateThemeSelection } from "./walletPalette";

// A small device preference, deliberately outside account/wallet backup data.
export default function WalletThemeProvider({ children }) {
  const [selection, setSelection] = useState(DEFAULT_THEME);
  const [ready, setReady] = useState(false);
  const saving = useRef(false);
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => AsyncStorage.getItem(THEME_STORAGE_KEY))
      .then((stored) => { if (active) setSelection(decodeThemeSelection(stored)); })
      .catch(() => {}) // A missing/inaccessible preference must not prevent opening the wallet.
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);
  const applySelection = useCallback(async (value) => {
    const next = validateThemeSelection(value);
    if (!next || !ready || saving.current) throw new Error("색상 값을 확인하고 다시 시도해 주세요.");
    saving.current = true;
    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(next));
      setSelection(next);
    } finally { saving.current = false; }
  }, [ready]);
  const palette = useMemo(() => paletteFor(selection), [selection]);
  const value = useMemo(() => ({ selection, palette, ready, applySelection }), [selection, palette, ready, applySelection]);
  return <WalletThemeContext.Provider value={value}>{children}</WalletThemeContext.Provider>;
}
