// A display formatter must never change the coupon's encoded payload.
export function supportsBarcodeGrouping(value, type) {
  return type !== "qr" && typeof value === "string" && /^\d{0,24}$/.test(value);
}

export function formatBarcodeDisplay(value, type, enabled = true) {
  if (!enabled || !supportsBarcodeGrouping(value, type) || value.length <= 4) return value;
  return value.match(/\d{1,4}/g).join("-");
}
