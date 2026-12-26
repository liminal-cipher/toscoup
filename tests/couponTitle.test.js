const {displayCouponTitle, catalogueTitle, legacyCatalogueTitle, automaticPassTitle} = require("../src/utils/couponTitle");
const {chooseCatalogue, changeMoneyInput} = require("../src/utils/catalogueForm");
test("legacy generated vouchers display naturally without changing the stored record",()=>{
 const catalogue={benefitType:"product",snapshot:{brandName:"스타벅스",productName:"카페 아메리카노",variantName:"Tall"}};
 const legacy={catalogue,brand:legacyCatalogueTitle(catalogue)};
 expect(displayCouponTitle(legacy)).toBe("스타벅스 카페 아메리카노 (Tall)");
 expect(automaticPassTitle(catalogue)).toBe("카페 아메리카노 (Tall)");
 expect(legacy.brand).toBe("스타벅스 · 카페 아메리카노 · Tall");
 expect(displayCouponTitle({...legacy,brand:"친구 · 선물"})).toBe("친구 · 선물");
 expect(catalogueTitle({...catalogue,benefitType:"discount",money:null,snapshot:{brandName:"스타벅스"}})).toBe("스타벅스 할인 혜택");
});
test("old generated monetary names continue updating, user names are preserved",()=>{
 const form=changeMoneyInput(chooseCatalogue({brand:""}, "emart"),"faceValue","10000");
 const old={...form,brand:legacyCatalogueTitle(form.catalogue)};
 expect(changeMoneyInput(old,"faceValue","20000").brand).toBe("이마트 20,000원 금액권");
 expect(changeMoneyInput({...old,brand:"이마트 · 선물"},"faceValue","20000").brand).toBe("이마트 · 선물");
});

test("custom titles are retained when changing catalogue selections or benefit types",()=>{
 const { chooseBenefit } = require("../src/utils/catalogueForm");
 const selected=chooseCatalogue({brand:""},"paul-bassett","lungo");
 const custom={...selected,brand:"친구 선물"};
 expect(chooseCatalogue(custom,"daiso").brand).toBe("친구 선물");
 expect(chooseBenefit(custom,"monetary").brand).toBe("친구 선물");
 expect(chooseCatalogue(selected,"daiso").brand).toBe("다이소 금액권");
});
