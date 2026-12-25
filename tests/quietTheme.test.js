const { passAccent, passIdentity, quiet } = require("../src/components/quietTheme");
test("pass identity removes an exact repeated brand prefix only for display", () => {
  const metadata = { snapshot: { brandName: "스타벅스" } };
  const record = { brand: "스타벅스 · 아메리카노 Tall", catalogue: metadata };
  expect(passIdentity(record)).toEqual({ name: "스타벅스", title: "아메리카노 Tall" });
  expect(record.brand).toBe("스타벅스 · 아메리카노 Tall");
  expect(passIdentity({ brand: "Personal gift", catalogue: metadata })).toEqual({ name: "스타벅스", title: "Personal gift" });
  expect(passIdentity({ brand: "Manual coupon" })).toEqual({ name: "Manual coupon", title: "" });
});
test("brand accents are neutral for unknown or used coupons", () => {
  expect(passAccent({ catalogue: { brandId: "constructor" } })).toBe(quiet.primary);
  expect(passAccent({ catalogue: { brandId: "starbucks" } })).not.toBe(quiet.primary);
  expect(passAccent({ isUsed: true, catalogue: { brandId: "starbucks" } })).toBe(passAccent({ isUsed: true }));
});
