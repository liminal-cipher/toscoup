import React, { createContext, useContext, useMemo } from "react";
import { DEFAULT_THEME, paletteFor } from "./walletPalette";

export const WalletThemeContext = createContext({
  selection: DEFAULT_THEME, palette: paletteFor(), ready: true,
  applySelection: async () => { throw new Error("색상 설정을 사용할 수 없어요."); },
});

export function useWalletTheme() { return useContext(WalletThemeContext); }
export function useWalletPalette() { return useWalletTheme().palette; }
export function useThemedStyles(factory, palette) {
  return useMemo(() => factory(palette), [factory, palette]);
}
