const { catalogueDetailRows, catalogueDetailLines } = require("../src/utils/catalogueDisplay");
test("native details avoid repeating identity already in the coupon heading", () => {
  const record = { brand: "다이소 · 10,000원 금액권", catalogue: {
    snapshot: { brandName: "다이소" }, money: { faceValue: 10000, remainingBalance: 7000, balanceMode: "manual" },
  } };
  expect(catalogueDetailRows(record, { identityVisible:true })).toEqual([
    {label:"액면금액",value:"10,000원"}, {label:"기록한 잔액",value:"7,000원"},
  ]);
  expect(catalogueDetailLines(record)).toContain("수동 기록 잔액 7,000원");
});
test("real extra metadata, a zero balance, and unknown balances are distinct", () => {
  const record = { brand:"친구 선물", catalogue:{snapshot:{brandName:"커피",productName:"아메리카노",variantName:"Tall"},money:{
    balanceMode:"manual",remainingBalance:0,referencePrice:4500,referenceCheckedOn:"2026-12-25",referenceSourceUrl:"https://example.test/menu",
  },issuer:"선물",purchaseChannel:"친구에게 받음"} };
  const rows = catalogueDetailRows(record,{identityVisible:true});
  expect(rows).toEqual(expect.arrayContaining([
    {label:"상품",value:"아메리카노"},{label:"옵션",value:"Tall"},{label:"기록한 잔액",value:"0원"},
    {label:"참고 가격",value:"4,500원 (2026-12-25 확인)"},{label:"가격 출처",value:"https://example.test/menu"},
    {label:"발행처",value:"선물"},{label:"구매 및 전달 경로",value:"친구에게 받음"},
  ]));
  expect(rows).not.toContainEqual({label:"브랜드",value:"커피"});
  expect(catalogueDetailRows(record)).toContainEqual({label:"브랜드",value:"커피"});
  record.catalogue.money.remainingBalance=null;
  expect(catalogueDetailRows(record)).toContainEqual({label:"기록한 잔액",value:"미확인"});
});
