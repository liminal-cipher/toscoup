const {formatBarcodeDisplay,supportsBarcodeGrouping} = require("../src/utils/barcodeDisplay");
test.each([
  ["001234567890","code128",true,"0012-3456-7890"],
  ["1234567890123","ean13",true,"1234-5678-9012-3"],
  ["123456789012","code128",false,"123456789012"],
  ["1234-5678-9012","code128",true,"1234-5678-9012"],
  ["12 34 56 78","code128",true,"12 34 56 78"],
  ["AB-1234","code128",true,"AB-1234"],
  ["001234567890","qr",true,"001234567890"],
  ["","code128",true,""],
])("display formatting preserves the exact source %s (%s)",(value,type,on,expected)=>{
  expect(formatBarcodeDisplay(value,type,on)).toBe(expected);
});
test("only short digit-only non-QR values expose the grouping toggle",()=>{
  expect(supportsBarcodeGrouping("001234567890","code128")).toBe(true);
  expect(supportsBarcodeGrouping("1234-5678","code128")).toBe(false);
  expect(supportsBarcodeGrouping("001234567890","qr")).toBe(false);
  expect(supportsBarcodeGrouping("1".repeat(25),"code128")).toBe(false);
});
