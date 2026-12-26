const {
  DEFAULT_THEME, PRESET_THEMES, paletteFor, normaliseHex, contrastRatio, decodeThemeSelection, validateThemeSelection,
} = require("../src/components/walletPalette");

test("Azure is the default, exactly as reviewed", () => {
  expect(paletteFor()).toMatchObject({ primary: "#175BDD", canvas: "#F4F9FF", subtle: "#E2EEFF" });
  expect(paletteFor({ id: "mint" }).primary).toBe("#007D69");
  expect(paletteFor({ id: "apricot" }).primary).toBe("#B54824");
});
test.each([["fff", "#FFFFFF"], ["#a03", "#AA0033"], [" 00ff00 ", "#00FF00"], ["#12abCd", "#12ABCD"]])
("normalises HEX %s", (input, result) => expect(normaliseHex(input)).toBe(result));
test.each(["", "#1234", "#12345678", "rgb(0,0,0)", "#XYZXYZ", null, 42])
("rejects invalid HEX %p", (input) => expect(normaliseHex(input)).toBeNull());
test("invalid, old or malformed stored values fall back without interpreting arbitrary keys", () => {
  for (const value of [null, "broken json", "[]", '{"id":"constructor"}', '{"id":"__proto__"}', '{"id":"custom","hex":"#GGGGGG"}']) {
    expect(decodeThemeSelection(value)).toEqual(DEFAULT_THEME);
  }
  expect(decodeThemeSelection('{"id":"custom","hex":"#aab"}')).toEqual({ id: "custom", hex: "#AAAABB" });
  expect(validateThemeSelection({ id:"mint", unrelated:"ignored" })).toEqual({ id:"mint" });
});
function checkContrast(p) {
  for (const background of [p.white, p.canvas, p.subtle]) {
    for (const text of [p.primary,p.ink,p.muted,p.warning,p.danger]) expect(contrastRatio(text,background)).toBeGreaterThanOrEqual(4.5);
  }
}
test.each(PRESET_THEMES)("preset $name preserves readable text", (selection) => checkContrast(paletteFor(selection)));
test("custom HEX is retained, with contrast-safe derived colours across 729 hues including black and white", () => {
  const components = [0,32,64,96,128,160,192,224,255];
  for(const r of components) for(const g of components) for(const b of components) {
    const hex = "#" + [r,g,b].map(v=>v.toString(16).padStart(2,"0").toUpperCase()).join("");
    const p=paletteFor({ id:"custom",hex });
    expect(p.requested).toBe(hex);
    expect(p.border).not.toBe(p.surface);
    checkContrast(p);
  }
});
test("dark custom colours remain exact and bright colours are adjusted only in derived foreground", () => {
  expect(paletteFor({ id:"custom",hex:"#000000" }).primary).toBe("#000000");
  const p=paletteFor({ id:"custom",hex:"#FFFFFF" });
  expect(p.requested).toBe("#FFFFFF");
  expect(p.primary).not.toBe(p.requested);
});
