const {brandPassPalette} = require("../src/components/brandPassPalette");
const {contrastRatio, paletteFor} = require("../src/components/walletPalette");
const {brands} = require("../src/data/brandCatalogue");
test("every catalogue brand has a pale pass and readable ink, labels and urgency",()=>{
  expect(brands).toHaveLength(40);
  for(const b of brands){
    const p=brandPassPalette({catalogue:{brandId:b.id}});
    expect(p.background).not.toBe("#FFFFFF");
    expect(contrastRatio(p.ink,p.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.muted,p.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(paletteFor().warning,p.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#000000",p.background)).toBeGreaterThan(12);
  }
});
test("manual, unknown, retired and used passes have safe neutral colours",()=>{
  expect(brandPassPalette({}).background).toBe("#FFFFFF");
  expect(brandPassPalette({catalogue:{brandId:"constructor"}}).background).toBe("#FFFFFF");
  expect(brandPassPalette({catalogue:{brandId:"retired"}}).background).toBe("#FFFFFF");
  expect(brandPassPalette({isUsed:true,catalogue:{brandId:"starbucks"}}).background).toBe("#F0F2F3");
});
test("chosen preview colours match implementation",()=>{
  expect(brandPassPalette({catalogue:{brandId:"starbucks"}}).background).toBe("#E9F3ED");
  expect(brandPassPalette({catalogue:{brandId:"daiso"}}).background).toBe("#FDEDEF");
  expect(brandPassPalette({catalogue:{brandId:"mega"}}).background).toBe("#FFF7DF");
});
