/**
 * Voucher & Gifticon Smart Parser
 * Automatically extracts brand name, barcode number, and expiry date from text/OCR output.
 */

// Popular Korean gifticon / coupon brands and retailers
const KNOWN_BRANDS = [
  "스타벅스",
  "투썸플레이스",
  "투썸",
  "이디야커피",
  "이디야",
  "메가커피",
  "빽다방",
  "컴포즈커피",
  "폴바셋",
  "할리스",
  "배스킨라빈스",
  "베스킨라빈스",
  "설빙",
  "던킨",
  "던킨도너츠",
  "크리스피크림",
  "파리바게뜨",
  "파리바게트",
  "뚜레쥬르",
  "올리브영",
  "CU",
  "GS25",
  "세븐일레븐",
  "이마트24",
  "미니스톱",
  "이마트",
  "신세계백화점",
  "롯데백화점",
  "현대백화점",
  "교촌치킨",
  "BHC",
  "bbq",
  "BBQ",
  "굽네치킨",
  "푸라닭",
  "맘스터치",
  "버거킹",
  "맥도날드",
  "롯데리아",
  "KFC",
  "서브웨이",
  "도미노피자",
  "피자헛",
  "미스터피자",
  "아웃백",
  "빕스",
  "CGV",
  "메가박스",
  "롯데시네마",
  "요기요",
  "배달의민족",
  "배민",
  "다이소",
  "블루보틀",
  "아티제",
  "더벤티",
  "우지커피",
  "하삼동커피",
  "커피빈",
  "매머드커피",
  "매머드 익스프레스",
  "매머드익스프레스",
  "쉐이크쉑",
  "이마트 에브리데이",
  "이마트에브리데이",
  "쿠팡이츠",
  "문화상품권",
  "해피머니",
  "도서문화상품권",
];

function createExpiryDate(year, month, day) {
  const date = new Date(year, month, day, 23, 59, 59, 999);
  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day
    ? date
    : null;
}

/**
 * Extracts a valid expiry Date from YYYY.MM.DD, YYYY-MM-DD, YYYY/MM/DD,
 * Korean year/month/day text or a two-digit year (assumed to be in the 2000s).
 * @param {string} text
 * @returns {Date|null}
 */
function extractSingleExpiryDate(text) {
  if (!text || typeof text !== "string") return null;

  // 1. YYYY년 MM월 DD일
  const koreanDateRegex = /(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일?/;
  const koreanMatch = text.match(koreanDateRegex);
  if (koreanMatch) {
    const year = parseInt(koreanMatch[1], 10);
    const month = parseInt(koreanMatch[2], 10) - 1;
    const day = parseInt(koreanMatch[3], 10);
    return createExpiryDate(year, month, day);
  }

  // 2. YYYY.MM.DD, YYYY-MM-DD, YYYY/MM/DD
  const fullDateRegex = /(\d{4})[.\-\/]\s*(\d{1,2})[.\-\/]\s*(\d{1,2})/;
  const fullMatch = text.match(fullDateRegex);
  if (fullMatch) {
    const year = parseInt(fullMatch[1], 10);
    const month = parseInt(fullMatch[2], 10) - 1;
    const day = parseInt(fullMatch[3], 10);
    return createExpiryDate(year, month, day);
  }

  // 3. YY.MM.DD, YY-MM-DD, YY/MM/DD (assuming 2000s)
  const shortDateRegex = /(?:^|[^\d])(\d{2})[.\-\/]\s*(\d{1,2})[.\-\/]\s*(\d{1,2})/;
  const shortMatch = text.match(shortDateRegex);
  if (shortMatch) {
    const year = 2000 + parseInt(shortMatch[1], 10);
    const month = parseInt(shortMatch[2], 10) - 1;
    const day = parseInt(shortMatch[3], 10);
    return createExpiryDate(year, month, day);
  }

  return null;
}

function extractExpiryDate(text) {
  if (typeof text !== "string" || !text) return null;
  const dates = (value) => [...value.matchAll(/(?<!\d)(?:\d{4}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일?|(?:\d{4}|\d{2})[.\-/]\s*\d{1,2}[.\-/]\s*\d{1,2})(?!\d)/g)];
  const labelled = /(?:만료일|유효기간|유효일자|사용기한|교환기한)[ \t:：]*([^\r\n]+)/.exec(text);
  const candidates = dates(labelled ? labelled[1] : text);
  if (!candidates.length) return null;
  if (candidates.length === 2) {
    const between = (labelled ? labelled[1] : text).slice(candidates[0].index + candidates[0][0].length, candidates[1].index);
    if (/^\s*(?:~|～|–|—|부터|-)\s*$/.test(between)) {
      const start = extractSingleExpiryDate(candidates[0][0]);
      const end = extractSingleExpiryDate(candidates[1][0]);
      return start && end && end >= start ? end : null;
    }
  }
  const parsed = candidates.map((match) => extractSingleExpiryDate(match[0]));
  if (parsed.some((date) => !date)) return null;
  return new Set(parsed.map((date) => date.getTime())).size === 1 ? parsed[0] : null;
}

/**
 * Extracts a barcode or coupon pin number from text.
 * Prioritises labelled barcode numbers (쿠폰번호, 바코드, 바코드번호, etc.)
 * or finds 8-24 digit numeric sequences (including hyphens/spaces).
 * 
 * @param {string} text 
 * @returns {string|null}
 */
function extractBarcodeNumber(text) {
  if (!text || typeof text !== "string") return null;

  // 1. Explicit keyword match
  const labeledRegex = /(?:바코드(?:[ \t]*번호)?|쿠폰[ \t]*번호|인증[ \t]*번호|PIN(?:[ \t]*번호)?)[ \t:：]+([0-9][0-9 \t-]*)(?!\d)/i;
  const labeledMatch = text.match(labeledRegex);
  if (labeledMatch) {
    const cleaned = labeledMatch[1].replace(/[ \t-]/g, "");
    return /^\d{8,24}$/.test(cleaned) ? cleaned : null;
  }

  // 2. Standalone formatted numeric chunks like 1234-5678-9012 or 9912 3456 7890
  const formattedPattern = /\b\d{3,6}[ \t-]\d{3,6}[ \t-]\d{3,6}(?:[ \t-]\d{3,6})?\b/g;
  const formattedMatches = text.match(formattedPattern);
  if (formattedMatches && formattedMatches.length > 0) {
    for (const m of formattedMatches) {
      const cleaned = m.replace(/[\s\-]/g, "");
      if (cleaned.length >= 8 && cleaned.length <= 24) {
        return cleaned;
      }
    }
  }

  // 3. Raw consecutive digit sequence (8 to 24 digits), excluding dates like 20261231
  const rawDigitsRegex = /\b\d{8,24}\b/g;
  const rawMatches = text.match(rawDigitsRegex);
  if (rawMatches) {
    for (const match of rawMatches) {
      // Ignore 8-digit strings that are obviously dates (e.g. 20250101 ~ 20351231)
      if (match.length === 8 && /^(20[2-3]\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(match)) {
        continue;
      }
      return match;
    }
  }

  return null;
}

/**
 * Extracts a brand or exchange place name from text.
 * 
 * @param {string} text 
 * @returns {string|null}
 */
function extractBrand(text) {
  if (!text || typeof text !== "string") return null;

  // 1. Check for labelled brand keywords (교환처, 사용처, 가맹점, 브랜드)
  const labeledBrandRegex = /(?:교환처|사용처|가맹점|브랜드|매장)[\s:：]+([^\n\r,]+)/;
  const labeledMatch = text.match(labeledBrandRegex);
  if (labeledMatch) {
    const rawBrand = labeledMatch[1].trim();
    // Match against known brands
    for (const known of [...KNOWN_BRANDS].sort((a,b) => b.length - a.length)) {
      if (rawBrand.toLowerCase().includes(known.toLowerCase())) {
        return known;
      }
    }
    if (rawBrand.length > 0 && rawBrand.length <= 30) {
      return rawBrand;
    }
  }

  // 2. Scan text for known brand dictionary
  for (const known of [...KNOWN_BRANDS].sort((a,b) => b.length - a.length)) {
    const regex = new RegExp(`(^|[^가-힣a-zA-Z0-9])${known}([^가-힣a-zA-Z0-9]|$)`, "i");
    if (regex.test(text) || text.includes(known)) {
      return known;
    }
  }

  // 3. Check for bracketed header like [스타벅스], [올리브영]
  const bracketMatch = text.match(/\[([^\]]{2,20})\]/);
  if (bracketMatch) {
    const candidate = bracketMatch[1].trim();
    if (!["카카오톡 선물하기", "기프티쇼", "기프티콘", "아이엠도넛", "스마트콘", "쿠폰", "모바일상품권"].includes(candidate)) {
      return candidate;
    }
  }

  return null;
}

// Labels offer stronger evidence than guessing a product from nearby prose.
function extractVoucherName(text) {
  if (typeof text !== "string") return null;
  const values = [...text.matchAll(/^[ \t]*(?:상품명|제품명|메뉴명|쿠폰명|쿠폰[ \t]*이름)[ \t]*[:：][ \t]*([^\r\n]+)$/gm)]
    .map(match => match[1].trim()).filter(value => value && value.length <= 200);
  return new Set(values).size === 1 ? values[0] : null;
}

// A text-only OCR result cannot determine a symbology from its digit count.
function extractBarcodeType(text) {
  if (typeof text !== "string") return null;
  const types = {"CODE128":"code128","CODE39":"code39","EAN13":"ean13","EAN8":"ean8","QR":"qr","QRCODE":"qr","UPCA":"upc_a","UPCE":"upc_e"};
  const values = [...text.matchAll(/^[ \t]*(?:바코드[ \t]*(?:형식|종류)|barcode[ \t]*(?:format|type))[ \t]*[:：][ \t]*(CODE[ -]?128|CODE[ -]?39|EAN[ -]?13|EAN[ -]?8|QR(?:[ -]?CODE)?|UPC[ -]?A|UPC[ -]?E)[ \t]*$/gim)]
    .map(match => types[match[1].toUpperCase().replace(/[ -]/g, "")]);
  return new Set(values).size === 1 ? values[0] : null;
}

// Only explicit face values; purchase prices, reference prices and discount
// amounts are not coupon balances. Conflicting printed values require review.
function extractVoucherFaceValue(text) {
  if (typeof text !== "string") return null;
  const amounts = [];
  const value = "(\\d{1,3}(?:,\\d{3})+|\\d{1,12})";
  for (const line of text.split(/\r?\n/)) {
    if (/할인|구매\s*가격|결제\s*금액|판매\s*가격|정가|잔액|남은\s*금액/.test(line)) continue;
    for (const pattern of [
      new RegExp("(?:권면\\s*금액|쿠폰\\s*금액|상품권\\s*금액|금액권\\s*금액)[ \t:：]*" + value + "\\s*원(?:\\s*권)?(?:\\s|$)", "g"),
      new RegExp("(?<![\\d,])" + value + "\\s*원\\s*(?:금액권|상품권|권)(?![가-힣])", "g"),
    ]) {
      for (const match of line.matchAll(pattern)) amounts.push(Number(match[1].replace(/,/g, "")));
    }
  }
  const unique = [...new Set(amounts)];
  return unique.length === 1 && Number.isSafeInteger(unique[0]) && unique[0] > 0 ? unique[0] : null;
}

/**
 * Parses full gifticon/coupon text into structured metadata.
 * 
 * @param {string} text 
 * @returns {{ brand: string|null, barcodeNumber: string|null, expiryDate: Date|null }}
 */
function parseVoucherText(text) {
  if (!text || typeof text !== "string") {
    return { brand: null, barcodeNumber: null, expiryDate: null };
  }

  return {
    brand: extractBrand(text),
    barcodeNumber: extractBarcodeNumber(text),
    expiryDate: extractExpiryDate(text),
  };
}

module.exports = {
  KNOWN_BRANDS,
  extractExpiryDate,
  extractBarcodeNumber,
  extractBrand,
  parseVoucherText,
  extractVoucherFaceValue,
  extractVoucherName,
  extractBarcodeType,
};
