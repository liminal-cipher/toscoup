export function catalogueDetailLines(record) {
  const c = record.catalogue;
  if (!c) return [];
  const m = c.money;
  const lines = [[...new Set([c.snapshot?.brandName, c.snapshot?.segmentName, c.snapshot?.productName, c.snapshot?.variantName].filter(Boolean))].join(" · ")];
  if (m) {
    if (m.faceValue != null) lines.push(`액면금액 ${m.faceValue.toLocaleString("ko-KR")}원`);
    if (m.purchasePrice != null) lines.push(`구매 가격 ${m.purchasePrice.toLocaleString("ko-KR")}원`);
    if (m.balanceMode === "manual") lines.push(`수동 기록 잔액 ${m.remainingBalance == null ? "미확인" : `${m.remainingBalance.toLocaleString("ko-KR")}원`}`);
    if (m.discountAmount != null) lines.push(`${m.discountAmount.toLocaleString("ko-KR")}원 할인`);
    if (m.discountPercent != null) lines.push(`${m.discountPercent}% 할인`);
    if (m.referencePrice != null) lines.push(`참고 가격 ${m.referencePrice.toLocaleString("ko-KR")}원 (${m.referenceCheckedOn} 확인)`);
    if (m.referencePrice != null && m.referenceSourceUrl) lines.push(`참고 가격 출처 ${m.referenceSourceUrl}`);
  }
  if (c.issuer) lines.push(`발행처 ${c.issuer}`);
  if (c.purchaseChannel) lines.push(`구매·전달 경로 ${c.purchaseChannel}`);
  return lines.filter((line) => line && line !== record.brand);
}

// Display-only rows for the native detail screen. Preserve the original
// catalogue line format for existing exports and stored records.
export function catalogueDetailRows(record, { identityVisible = false } = {}) {
  const c = record.catalogue;
  if (!c) return [];
  const snapshot = c.snapshot || {}, money = c.money, rows = [];
  const shown = new Set(identityVisible ? [snapshot.brandName] : []);
  const add = (label, value) => { if (value !== undefined && value !== null && value !== "") rows.push({ label, value: String(value) }); };
  if (identityVisible) add("쿠폰 유형", {product:"상품 교환권",monetary:"금액권",discount:"할인 혜택"}[c.benefitType]);
  for (const [label, value] of [["브랜드", snapshot.brandName], ["구분", snapshot.segmentName], ["상품", snapshot.productName], ["옵션", snapshot.variantName]]) {
    if (!value || shown.has(value) || record.brand?.includes(value)) continue;
    shown.add(value); add(label, value);
  }
  const won = (value) => `${value.toLocaleString("ko-KR")}원`;
  if (money) {
    if (money.faceValue != null) add("액면금액", won(money.faceValue));
    if (money.purchasePrice != null) add("구매 가격", won(money.purchasePrice));
    if (money.balanceMode === "manual") add("기록한 잔액", money.remainingBalance == null ? "미확인" : won(money.remainingBalance));
    if (money.discountAmount != null) add("할인 금액", won(money.discountAmount));
    if (money.discountPercent != null) add("할인율", `${money.discountPercent}%`);
    if (money.referencePrice != null) {
      add("참고 가격", `${won(money.referencePrice)}${money.referenceCheckedOn ? ` (${money.referenceCheckedOn} 확인)` : ""}`);
      add("가격 출처", money.referenceSourceUrl);
    }
  }
  add("발행처", c.issuer);
  add("구매 및 전달 경로", c.purchaseChannel);
  return rows;
}
