// Only known generated titles are reformatted. Never alter an independently
// entered coupon name, a barcode, or the original stored record.
function titleParts(metadata, legacy = false) {
  if (!metadata?.snapshot) return [];
  const { brandName, productName, variantName } = metadata.snapshot;
  const money = metadata.money;
  let benefit = productName;
  if (metadata.benefitType === "monetary") benefit = `${money?.faceValue == null ? "" : `${money.faceValue.toLocaleString("ko-KR")}원 `}금액권`;
  if (metadata.benefitType === "discount") benefit = money?.discountPercent != null ? `${money.discountPercent}% 할인` : money?.discountAmount != null ? `${money.discountAmount.toLocaleString("ko-KR")}원 할인` : legacy ? "할인·이벤트" : "할인 혜택";
  return [brandName, benefit, variantName];
}
export function catalogueTitle(metadata) {
  const [brand, benefit, variant] = titleParts(metadata);
  return [brand, benefit, variant && `(${variant})`].filter(Boolean).join(" ");
}
export function legacyCatalogueTitle(metadata) {
  return titleParts(metadata, true).filter(Boolean).join(" · ");
}
export function isAutomaticCatalogueTitle(title, metadata) {
  return !!metadata?.snapshot?.brandName && (title === catalogueTitle(metadata) || title === legacyCatalogueTitle(metadata));
}
export function displayCouponTitle(record) {
  return isAutomaticCatalogueTitle(record?.brand, record?.catalogue) ? catalogueTitle(record.catalogue) : record?.brand || "";
}
export function automaticPassTitle(metadata) {
  const [, benefit, variant] = titleParts(metadata);
  return [benefit, variant && `(${variant})`].filter(Boolean).join(" ");
}
