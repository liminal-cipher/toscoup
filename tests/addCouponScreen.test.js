global.IS_REACT_ACT_ENVIRONMENT = true;
jest.mock("react-native", () => {
  const React = require("react");
  return { View: "View", Text: "Text", TextInput: "TextInput", TouchableOpacity: "TouchableOpacity", ScrollView: "ScrollView", Image: "Image", ActivityIndicator: "ActivityIndicator", StatusBar: "StatusBar", useWindowDimensions: () => ({width:390,height:844}),
    Modal: ({ visible, children }) => visible ? React.createElement("Modal", null, children) : null,
    StyleSheet: { create: (value) => value, absoluteFill: {} }, Platform: { OS: "web" } };
});
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("expo-camera", () => ({ CameraView: "CameraView", useCameraPermissions: () => [{ granted: true }, jest.fn()] }));
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock("../src/services/firebase", () => ({ auth: { currentUser: { uid: "owner" } } }));
jest.mock("../src/services/firestoreService", () => ({ addCoupon: jest.fn(), updateCoupon: jest.fn(), getCoupon: jest.fn() }));
jest.mock("../src/services/localRecovery", () => ({ readLocal: jest.fn(), writeLocal: jest.fn() }));
jest.mock("../src/services/imageService", () => ({ retainImage: jest.fn(), imageDataUri: jest.fn(), uploadOriginal: jest.fn() }));
jest.mock("../src/services/ocrService", () => ({ recogniseImage: jest.fn() }));
jest.mock("../src/hooks/useCalendarClock", () => ({ __esModule: true, default: () => new Date(2026, 9, 17) }));
jest.mock("../src/components/WalletIcon", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/BarcodeRenderer", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/utils/feedback", () => ({ Alert: { alert: jest.fn() } }));
const React = require("react");
const { create, act } = require("react-test-renderer");
const Screen = require("../src/screens/home/AddCouponScreen").default;
const firestore = require("../src/services/firestoreService");
const local = require("../src/services/localRecovery");
const images = require("../src/services/imageService");
const { auth } = require("../src/services/firebase");
const { setActiveWallet } = require("../src/services/walletSession");
const { Alert } = require("../src/utils/feedback");
const { catalogue } = require("./catalogueFixtures");
const { normaliseCatalogueMetadata } = require("../src/utils/catalogueModel");
let renderer, navigation, localValues;
const flush = () => new Promise((resolve) => setImmediate(resolve));
const field = (label) => renderer.root.findAllByType("TextInput").find((node) => node.props.accessibilityLabel === label);
const button = (label) => renderer.root.findAllByType("TouchableOpacity").find((node) => node.findAllByType("Text").some((text) => text.children.join("") === label));
const infoStep = async () => { if (button("직접 입력") && !field("상품명")) await act(async () => button("직접 입력").props.onPress()); };
const reviewStep = async () => { await act(async () => button("다음").props.onPress()); };
const browse = async () => { await act(async () => button("브랜드 검색 (선택)").props.onPress()); };
const accessibleButton = (label) => renderer.root.findAllByType("TouchableOpacity").find((node) => node.props.accessibilityLabel === label);
beforeEach(() => {
  setActiveWallet("owner");
  jest.clearAllMocks(); navigation = { goBack: jest.fn() };
  auth.currentUser = { uid: "owner" }; localValues = new Map();
  local.readLocal.mockImplementation(async (_uid, section) => localValues.get(section) || null);
  local.writeLocal.mockImplementation(async (_uid, section, value) => localValues.set(section, value));
  images.uploadOriginal.mockResolvedValue({ image: null, localOnly: false });
});
afterEach(async () => { if (renderer) await act(async () => renderer.unmount()); renderer = null; setActiveWallet(null); });

test("a malformed draft is preserved and cannot be applied to crash the editor", async () => {
  localValues.set("draft:new", { form: null, revision: 0 });
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  expect(button("이어서 작성")).toBeUndefined();
  expect(button("직접 입력").props.disabled).toBe(true);
  expect(localValues.get("draft:new")).toEqual({ form: null, revision: 0 });
  expect(local.writeLocal).not.toHaveBeenCalled();
});

test.each([
  ["numeric timestamp", { savedAt: 123 }],
  ["invalid timestamp", { savedAt: "not-a-date" }],
  ["non-text brand", { form: { brand: {} } }],
  ["non-text OCR input", { form: { catalogueSuggestionText: {} } }],
  ["invalid catalogue", { form: { catalogue: { schemaVersion: 999 } } }],
  ["non-text amount buffer", { form: { catalogueMoneyInput: { faceValue: 123 } } }],
  ["invalid image reference", { form: { image: { id: "broken" } } }],
])("a draft with %s is rejected without a render failure or overwrite", async (_label, patch) => {
  const draft = { form: { brand: "" }, revision: 0, savedAt: "2026-11-03T00:00:00.000Z", ...patch };
  localValues.set("draft:new", draft);
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  expect(button("이어서 작성")).toBeUndefined();
  expect(button("직접 입력").props.disabled).toBe(true);
  expect(renderer.root.findAllByType("Text").some((node) => node.children.join("").includes("초안을 읽지 못했습니다"))).toBe(true);
  expect(localValues.get("draft:new")).toEqual(draft);
  expect(local.writeLocal).not.toHaveBeenCalled();
});

test("a draft's save time is shown in local time rather than as a UTC timestamp", async () => {
  const savedAt = "2026-11-16T10:17:00.000Z";
  localValues.set("draft:new", { form: { brand: "Coffee" }, revision: 0, savedAt });
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  const notice = renderer.root.findAllByType("Text").map((node) => node.children.join("")).find((text) => text.endsWith(" 저장"));
  expect(notice).toBe(`${new Date(savedAt).toLocaleString("ko-KR")} 저장`);
  expect(notice).not.toContain("T10:17");
});
test("unfinished text and amount buffers remain recoverable, including older drafts without a timestamp", async () => {
  const draft = { revision: 0, form: { brand: "", barcodeNumber: "", expiryDay: "2026-", sourceUrl: "https://", catalogueMoneyInput: { faceValue: "10x" } } };
  localValues.set("draft:new", draft);
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  expect(renderer.root.findAllByType("Text").some((node) => node.children.join("") === "작성 중이던 쿠폰이 있어요.")).toBe(true);
  await act(async () => button("이어서 작성").props.onPress());
  expect(field("만료일").props.value).toBe("2026-");
  expect(field("상품명").props.value).toBe("");
  expect(localValues.get("draft:new").form.catalogueMoneyInput.faceValue).toBe("10x");
});
test("a new coupon starts without an expiry date and cannot be saved until one is entered", async () => {
  firestore.addCoupon.mockResolvedValue({ id: "new" });
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  await infoStep();
  expect(field("만료일").props.value).toBe("");
  await act(async () => {
    field("상품명").props.onChangeText("Coffee");
    field("바코드 번호").props.onChangeText("AB-12 34");
  });
  await reviewStep();
  expect(button("쿠폰 등록")).toBeUndefined();
  expect(firestore.addCoupon).not.toHaveBeenCalled();
  expect(renderer.root.findAllByType("Text").some((node) => node.props.accessibilityRole === "alert" && node.children.join("").includes("만료일"))).toBe(true);
  await act(async () => { button("7일 후").props.onPress(); });
  expect(field("만료일").props.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await reviewStep();
  await act(async () => { await button("쿠폰 등록").props.onPress(); });
  expect(firestore.addCoupon).toHaveBeenCalledTimes(1);
});
test("rapid save taps submit once, and a network failure leaves the draft and input intact", async () => {
  let rejectSave;
  firestore.addCoupon.mockReturnValue(new Promise((_resolve, reject) => { rejectSave = reject; }));
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  await infoStep();
  await act(async () => {
    field("상품명").props.onChangeText("Coffee");
    field("바코드 번호").props.onChangeText("AB-12 34");
    field("만료일").props.onChangeText("2027-01-01");
  });
  await reviewStep();
  const save = button("쿠폰 등록").props.onPress;
  await act(async () => { save(); save(); await flush(); });
  expect(firestore.addCoupon).toHaveBeenCalledTimes(1);
  expect(firestore.addCoupon).toHaveBeenCalledWith(expect.objectContaining({ barcodeNumber: "AB-12 34" }));
  await act(async () => { rejectSave(new Error("Network unavailable")); await flush(); });
  expect(renderer.root.findAllByType("Text").some(node => node.children.join("") === "AB-12 34")).toBe(true);
  expect(local.writeLocal).toHaveBeenLastCalledWith("owner", "draft:new", expect.objectContaining({ form: expect.objectContaining({ barcodeNumber: "AB-12 34" }) }), expect.objectContaining({ walletId: null }));
  expect(navigation.goBack).not.toHaveBeenCalled(); expect(button("쿠폰 등록").props.disabled).toBe(false);
});
test("switching wallets while saving cannot submit a private form into the shared wallet", async () => {
  let complete;
  images.uploadOriginal.mockImplementationOnce(() => new Promise((resolve) => { complete = resolve; }));
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  await infoStep();
  await act(async () => {
    field("상품명").props.onChangeText("Private coffee");
    field("바코드 번호").props.onChangeText("private-123");
    field("만료일").props.onChangeText("2027-01-01");
  });
  await reviewStep();
  await act(async () => { button("쿠폰 등록").props.onPress(); await flush(); });
  setActiveWallet("owner", { id: "shared", name: "Together", memberIds: ["owner"] });
  await act(async () => { complete({ image: null, localOnly: false }); await flush(); });
  expect(firestore.addCoupon).not.toHaveBeenCalled();
  expect(localValues.get("draft:new").form.brand).toBe("Private coffee");
  expect(navigation.goBack).not.toHaveBeenCalled();
});
test("editing submits the observed revision and clears its own draft only after success", async () => {
  firestore.getCoupon.mockResolvedValue({ id: "coupon-1", brand: "Coffee", barcodeNumber: "AB-12 34", expiryDay: "2027-01-01", revision: 3 });
  firestore.updateCoupon.mockResolvedValue();
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: { params: { id: "coupon-1" } } })); await flush(); });
  await act(async () => { field("상품명").props.onChangeText("Bakery"); });
  await reviewStep();
  await act(async () => { await button("변경 저장").props.onPress(); });
  expect(firestore.updateCoupon).toHaveBeenCalledWith("coupon-1", expect.objectContaining({ brand: "Bakery", barcodeNumber: "AB-12 34" }), 3);
  expect(local.writeLocal).toHaveBeenLastCalledWith("owner", "draft:coupon-1", null, expect.objectContaining({ walletId: null }));
  expect(navigation.goBack).toHaveBeenCalledTimes(1);
});
test("a save conflict is announced beside the save button and keeps the edit", async () => {
  firestore.getCoupon.mockResolvedValue({ id: "coupon-1", brand: "Coffee", barcodeNumber: "AB-12 34", expiryDay: "2027-01-01", revision: 3 });
  const message = "다른 기기에서 변경된 쿠폰입니다. 최신 목록에서 다시 열어 확인해 주세요. 입력 초안은 유지됩니다.";
  firestore.updateCoupon.mockRejectedValue(Object.assign(new Error(message), { code: "coupon/conflict" }));
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: { params: { id: "coupon-1" } } })); await flush(); });
  await reviewStep();
  await act(async () => button("추가 정보 (선택)").props.onPress());
  await act(async () => { field("메모 및 사용 방법").props.onChangeText("Stale note"); });
  await act(async () => { await button("변경 저장").props.onPress(); });
  const nodes = renderer.root.findAll((node) => node.type === "Text" || node.type === "TouchableOpacity" || node.type === "TextInput");
  const alerts = nodes.filter((node) => node.type === "Text" && node.props.accessibilityRole === "alert");
  expect(alerts.map((node) => node.children.join(""))).toEqual([message]);
  const position = (node) => nodes.indexOf(node);
  expect(position(alerts[0])).toBeGreaterThan(position(field("공식 안내 링크")));
  expect(position(alerts[0])).toBeLessThan(position(button("변경 저장")));
  expect(field("메모 및 사용 방법").props.value).toBe("Stale note");
  expect(navigation.goBack).not.toHaveBeenCalled();
});
test("editing the other member's coupon preserves its image without claiming a local copy exists", async () => {
  const image = { id: "12345678-1234-4234-8234-123456789abc", ownerId: "guest", walletId: "shared", mime: "image/png", cloudPath: null };
  setActiveWallet("owner", { id: "shared", name: "Together", memberIds: ["owner", "guest"] });
  firestore.getCoupon.mockResolvedValue({ id: "shared-coupon", brand: "Coffee", barcodeNumber: "AB-12 34", expiryDay: "2027-01-01", revision: 1, image });
  firestore.updateCoupon.mockResolvedValue(); images.imageDataUri.mockRejectedValueOnce(new Error("No local image"));
  images.uploadOriginal.mockResolvedValueOnce({ image, localOnly: true });
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: { params: { id: "shared-coupon" } } })); await flush(); });
  await reviewStep();
  await act(async () => button("변경 저장").props.onPress());
  expect(firestore.updateCoupon).toHaveBeenCalledWith("shared-coupon", expect.objectContaining({ image }), 1);
  expect(Alert.alert).toHaveBeenCalledWith("사진 원본은 별도 보관", expect.stringContaining("등록한 기기"));
});
test("the unchanged editor and its recovery draft preserve catalogue metadata on ordinary edits", async () => {
  const metadata = normaliseCatalogueMetadata(catalogue());
  firestore.getCoupon.mockResolvedValue({ id: "catalogue-coupon", brand: "Custom title", barcodeNumber: "AB-12 34", expiryDay: "2027-01-01", revision: 3, catalogue: metadata });
  firestore.updateCoupon.mockRejectedValue(new Error("Offline"));
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: { params: { id: "catalogue-coupon" } } })); await flush(); });
  await reviewStep();
  await act(async () => button("추가 정보 (선택)").props.onPress());
  expect(field("쿠폰 이름 (선택)").props.value).toBe("Custom title");
  await act(async () => { field("쿠폰 이름 (선택)").props.onChangeText("My own title"); });
  await act(async () => { await button("변경 저장").props.onPress(); });
  expect(firestore.updateCoupon).toHaveBeenCalledWith("catalogue-coupon", expect.objectContaining({ brand: "My own title", catalogue: metadata }), 3);
  expect(local.writeLocal).toHaveBeenLastCalledWith("owner", "draft:catalogue-coupon", expect.objectContaining({ form: expect.objectContaining({ catalogue: metadata }) }), expect.objectContaining({ walletId: null }));
  const draft = local.writeLocal.mock.calls.at(-1)[2];
  await act(async () => { renderer.unmount(); });
  local.readLocal.mockImplementation(async (_uid, section) => section === "draft:catalogue-coupon" ? draft : null);
  firestore.updateCoupon.mockResolvedValue();
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: { params: { id: "catalogue-coupon" } } })); await flush(); });
  await act(async () => { button("이어서 작성").props.onPress(); });
  await reviewStep();
  await act(async () => { await button("변경 저장").props.onPress(); });
  expect(firestore.updateCoupon).toHaveBeenLastCalledWith("catalogue-coupon", expect.objectContaining({ catalogue: metadata }), 3);
});
test("brand and product search registers a generated title without typing one", async () => {
  firestore.addCoupon.mockResolvedValue({ id: "new" });
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  await infoStep();
  await browse();
  await act(async () => { field("브랜드 또는 메뉴 검색").props.onChangeText("폴바셋룽고"); });
  await act(async () => { accessibleButton("폴 바셋 룽고 선택").props.onPress(); });
  expect(field("상품명").props.value).toBe("룽고");
  expect(localValues.get("draft:new").form.brand).toBe("폴 바셋 룽고");
  await act(async () => { field("바코드 번호").props.onChangeText("00-12 34"); field("만료일").props.onChangeText("2027-01-01"); });
  await reviewStep();
  await act(async () => { await button("쿠폰 등록").props.onPress(); });
  expect(firestore.addCoupon).toHaveBeenCalledWith(expect.objectContaining({ brand: "폴 바셋 룽고", barcodeNumber: "00-12 34",
    catalogue: expect.objectContaining({ brandId: "paul-bassett", productId: "lungo", variantId: null }) }));
  expect(localValues.get("brand-preferences").recent).toEqual(["paul-bassett"]);
  expect(localValues.get("draft:new")).toBeNull();
});
test("favourite selection survives reopening the picker and is available before registration", async () => {
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  await infoStep();
  await browse();
  await act(async () => { await accessibleButton("폴 바셋 즐겨찾기 추가").props.onPress(); });
  await act(async () => { button("즐겨찾기").props.onPress(); });
  expect(accessibleButton("폴 바셋 선택")).toBeTruthy();
  expect(accessibleButton("메가MGC커피 선택")).toBeUndefined();
  await act(async () => { renderer.unmount(); });
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  await infoStep();
  await browse();
  await act(async () => { button("즐겨찾기").props.onPress(); });
  expect(accessibleButton("폴 바셋 즐겨찾기 제거").props.accessibilityState.selected).toBe(true);
});
test("a retail amount voucher needs no menu and preserves zero separately from unknown", async () => {
  firestore.addCoupon.mockResolvedValue({ id: "value" });
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  await infoStep();
  await browse();
  await act(async () => { accessibleButton("다이소 선택").props.onPress(); });
  expect(field("메뉴 검색")).toBeUndefined();
  await act(async () => { field("쿠폰 금액 (원)").props.onChangeText("10000"); });
  await act(async () => button("추가 정보 (선택)").props.onPress());
  await act(async () => { field("남은 금액 (원)").props.onChangeText("0"); });
  await act(async () => { field("바코드 번호").props.onChangeText("V-00 123"); field("만료일").props.onChangeText("2027-01-01"); });
  await reviewStep();
  await act(async () => { await button("쿠폰 등록").props.onPress(); });
  expect(firestore.addCoupon.mock.calls.at(-1)[0]).toMatchObject({ brand: "다이소 10,000원 금액권", catalogue: { productId: null, money: { faceValue: 10000, remainingBalance: 0, balanceMode: "manual", purchasePrice: null } } });
});
test("invalid amount buffers block saving and remain in the recovery draft", async () => {
  firestore.addCoupon.mockReset();
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  await infoStep();
  await browse();
  await act(async () => { accessibleButton("다이소 선택").props.onPress(); });
  await act(async () => { field("쿠폰 금액 (원)").props.onChangeText("10x"); });
  await act(async () => { field("바코드 번호").props.onChangeText("AB-1234"); field("만료일").props.onChangeText("2027-01-01"); });
  await reviewStep();
  expect(button("쿠폰 등록")).toBeUndefined();
  expect(firestore.addCoupon).not.toHaveBeenCalled();
  expect(localValues.get("draft:new").form.catalogueMoneyInput.faceValue).toBe("10x");
  expect(navigation.goBack).not.toHaveBeenCalled();
});
test("changing brands clears incompatible product and size selections without changing the barcode", async () => {
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  await infoStep();
  await browse();
  await act(async () => { accessibleButton("폴 바셋 선택").props.onPress(); });
  await act(async () => { button("메뉴 찾기").props.onPress(); });
  await act(async () => { button("아이스 카페라떼").props.onPress(); });
  await act(async () => button("추가 정보 (선택)").props.onPress());
  await act(async () => { button("Grand").props.onPress(); });
  await act(async () => { field("바코드 번호").props.onChangeText("00-12 34"); accessibleButton("브랜드 변경").props.onPress(); });
  await act(async () => { accessibleButton("다이소 선택").props.onPress(); });
  expect(localValues.get("draft:new").form.catalogue).toMatchObject({ brandId: "daiso", productId: null, variantId: null });
  expect(field("바코드 번호").props.value).toBe("00-12 34");
});
test("OCR proposes a new brand without silently replacing an existing selection", async () => {
  const { chooseCatalogue } = require("../src/utils/catalogueForm");
  firestore.getCoupon.mockResolvedValue({ ...chooseCatalogue({ brand: "", barcodeNumber: "AB-1234", expiryDay: "2027-01-01" }, "paul-bassett", "lungo"), id: "old", revision: 1 });
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: { params: { id: "old" } } })); await flush(); });
  await act(async () => button("이전").props.onPress());
  require("expo-image-picker").launchImageLibraryAsync.mockResolvedValueOnce({canceled:false,assets:[{uri:"fixture://photo"}]});
  images.retainImage.mockResolvedValueOnce(null);
  require("../src/services/ocrService").recogniseImage.mockResolvedValueOnce("메가커피 아메리카노");
  await act(async () => { await button("사진에서 읽기").props.onPress(); await flush(); });
  expect(field("상품명").props.value).toBe("룽고");
  expect(localValues.get("draft:old").form.brand).toBe("폴 바셋 룽고");
  expect(button("후보: 메가MGC커피 아메리카노")).toBeUndefined();
  await act(async () => accessibleButton("브랜드 변경").props.onPress());
  expect(button("메가MGC커피 아메리카노")).toBeTruthy();
});
test("failure to remember a saved brand does not resubmit or report the coupon as unsaved", async () => {
  firestore.addCoupon.mockResolvedValue({ id: "saved" });
  local.writeLocal.mockImplementation(async (_uid, section, value) => {
    if (section === "brand-preferences") throw new Error("Storage full"); localValues.set(section, value);
  });
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  await infoStep();
  await browse();
  await act(async () => { accessibleButton("폴 바셋 선택").props.onPress(); });
  await act(async () => { button("메뉴 찾기").props.onPress(); });
  await act(async () => { button("룽고").props.onPress(); field("바코드 번호").props.onChangeText("AB-1234"); field("만료일").props.onChangeText("2027-01-01"); });
  await reviewStep();
  await act(async () => { await button("쿠폰 등록").props.onPress(); });
  expect(firestore.addCoupon).toHaveBeenCalledTimes(1);
  expect(navigation.goBack).toHaveBeenCalledTimes(1);
  expect(Alert.alert).toHaveBeenCalledWith("저장 완료", expect.stringContaining("최근 선택"));
});

test("wizard back and next preserve an unfinished coupon without committing it", async () => {
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  expect(field("상품명")).toBeUndefined();
  await infoStep();
  await act(async () => { field("상품명").props.onChangeText("Coffee"); field("바코드 번호").props.onChangeText("AB-12 34"); field("만료일").props.onChangeText("2027-01-01"); });
  await act(async () => button("이전").props.onPress());
  await infoStep();
  expect(field("바코드 번호").props.value).toBe("AB-12 34");
  expect(field("만료일").props.value).toBe("2027-01-01");
  await reviewStep();
  expect(firestore.addCoupon).not.toHaveBeenCalled();
  await act(async () => button("이전").props.onPress());
  expect(field("상품명").props.value).toBe("Coffee");
  expect(localValues.get("draft:new").form.barcodeNumber).toBe("AB-12 34");
});
test("external benefit path skips barcode and only stores on explicit final save", async () => {
  firestore.addCoupon.mockResolvedValue({id:"external"});
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  expect(button("문자 붙여넣기")).toBeUndefined();
  expect(button("바코드 스캔")).toBeDefined();
  await act(async () => button("앱 전용 혜택").props.onPress());
  expect(button("바코드 스캔")).toBeUndefined();
  expect(renderer.root.findAllByType("Text").some(t=>t.children.join("") === "바코드 없이 해당 앱에서 사용하는 혜택")).toBe(true);
  await act(async () => button("직접 입력").props.onPress());
  expect(field("바코드 번호")).toBeUndefined();
  await act(async () => { field("혜택 이름").props.onChangeText("이벤트"); field("만료일").props.onChangeText("2027-01-01"); });
  await reviewStep();
  expect(firestore.addCoupon).not.toHaveBeenCalled();
  await act(async () => button("쿠폰 등록").props.onPress());
  expect(firestore.addCoupon).toHaveBeenCalledWith(expect.objectContaining({kind:"external",barcodeNumber:""}));
});
test("attaching a photo at final review does not reopen OCR or change the validated fields", async () => {
  const picker = require("expo-image-picker");
  const ocr = require("../src/services/ocrService");
  const image = {id:"12345678-1234-4234-8234-123456789abc",ownerId:"owner",mime:"image/png",cloudPath:null};
  picker.launchImageLibraryAsync.mockResolvedValueOnce({canceled:false,assets:[{uri:"fixture://photo",mimeType:"image/png"}]});
  images.retainImage.mockResolvedValueOnce(image);
  images.imageDataUri.mockResolvedValueOnce("data:image/png;base64,DEMO");
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  await infoStep();
  await act(async () => { field("상품명").props.onChangeText("Coffee"); field("바코드 번호").props.onChangeText("AB-12 34"); field("만료일").props.onChangeText("2027-01-01"); });
  await reviewStep();
  await act(async () => button("추가 정보 (선택)").props.onPress());
  await act(async () => { await button("사진 첨부").props.onPress(); await flush(); });
  expect(ocr.recogniseImage).not.toHaveBeenCalled();
  expect(button("쿠폰 등록")).toBeDefined();
  expect(localValues.get("draft:new").form).toMatchObject({barcodeNumber:"AB-12 34",image});
  expect(firestore.addCoupon).not.toHaveBeenCalled();
});

test("photo OCR fills the editable details immediately without a raw-text confirmation dialog", async () => {
  const picker = require("expo-image-picker");
  const ocr = require("../src/services/ocrService");
  const image = {id:"12345678-1234-4234-8234-123456789abc",ownerId:"owner",mime:"image/png",cloudPath:null};
  picker.launchImageLibraryAsync.mockResolvedValueOnce({canceled:false,assets:[{uri:"fixture://photo",mimeType:"image/png"}]});
  images.retainImage.mockResolvedValueOnce(image);
  images.imageDataUri.mockResolvedValueOnce("data:image/png;base64,DEMO");
  ocr.recogniseImage.mockResolvedValueOnce("스타벅스 카페 아메리카노\n쿠폰번호: 1234-5678-9012\n유효기간: 2027.01.10");
  await act(async () => { renderer = create(React.createElement(Screen,{navigation,route:{}})); await flush(); });
  await act(async () => { await button("사진에서 읽기").props.onPress(); await flush(); });
  expect(field("쿠폰 내용")).toBeUndefined();
  expect(field("쿠폰 이름")).toBeUndefined();
  expect(field("쿠폰 이름 (선택)")).toBeUndefined();
  expect(localValues.get("draft:new").form.brand).toBe("스타벅스 카페 아메리카노");
  expect(accessibleButton("브랜드 변경")).toBeDefined();
  expect(localValues.get("draft:new").form.catalogue).toMatchObject({brandId:"starbucks",productId:"americano",variantId:null});
  expect(button("후보: 스타벅스 카페 아메리카노")).toBeUndefined();
  expect(field("상품명").props.value).toBe("카페 아메리카노");
  expect(field("쿠폰 금액 (원)")).toBeUndefined();
  expect(button("상품 및 금액 수정")).toBeUndefined();
  await act(async()=>button("메뉴 교환권").props.onPress());
  expect(field("상품명").props.value).toBe("카페 아메리카노");
  const orderedFields = renderer.root.findAllByType("TextInput");
  expect(orderedFields.indexOf(field("상품명"))).toBeLessThan(orderedFields.indexOf(field("바코드 번호")));
  expect(field("바코드 번호").props.value).toBe("123456789012");
  expect(field("만료일").props.value).toBe("2027-01-10");
  expect(button("원본 보기")).toBeDefined();
  await act(async () => button("원본 보기").props.onPress());
  expect(renderer.root.findAllByType("Image").some(i => i.props.source.uri === "data:image/png;base64,DEMO")).toBe(true);
  await act(async () => button("닫기").props.onPress());
  await act(async () => field("상품명").props.onChangeText("커피"));
  expect(localValues.get("draft:new").form).toMatchObject({brand:"스타벅스 커피",image});
  expect(firestore.addCoupon).not.toHaveBeenCalled();
});

test("partial OCR leaves uncertain expiry blank and permits manual correction", async () => {
  const picker = require("expo-image-picker");
  const ocr = require("../src/services/ocrService");
  picker.launchImageLibraryAsync.mockResolvedValueOnce({canceled:false,assets:[{uri:"fixture://partial"}]});
  images.retainImage.mockResolvedValueOnce(null);
  ocr.recogniseImage.mockResolvedValueOnce("메가커피\n쿠폰번호 123456789012\n2027-01-10 2027-02-15");
  await act(async () => { renderer = create(React.createElement(Screen,{navigation,route:{}})); await flush(); });
  await act(async () => { await button("사진에서 읽기").props.onPress(); });
  expect(field("상품명").props.value).toBe("");
  expect(localValues.get("draft:new").form.brand).toBe("메가MGC커피");
  expect(field("만료일").props.value).toBe("");
  await reviewStep();
  expect(button("쿠폰 등록")).toBeUndefined();
});

test("OCR failure keeps the original and goes to manual fields instead of trapping the user", async () => {
  const picker = require("expo-image-picker");
  const ocr = require("../src/services/ocrService");
  const image = {id:"12345678-1234-4234-8234-123456789abc",ownerId:"owner",mime:"image/png",cloudPath:null};
  picker.launchImageLibraryAsync.mockResolvedValueOnce({canceled:false,assets:[{uri:"fixture://failure"}]});
  images.retainImage.mockResolvedValueOnce(image);
  images.imageDataUri.mockResolvedValueOnce("data:image/png;base64,DEMO");
  ocr.recogniseImage.mockRejectedValueOnce(new Error("OCR unavailable"));
  await act(async () => { renderer = create(React.createElement(Screen,{navigation,route:{}})); await flush(); });
  await act(async () => { await button("사진에서 읽기").props.onPress(); await flush(); });
  expect(field("상품명").props.value).toBe("");
  expect(localValues.get("draft:new").form.image).toEqual(image);
  expect(renderer.root.findAllByType("Text").some(t=>t.children.join("").includes("인식 실패: 직접 입력"))).toBe(true);
  expect(firestore.addCoupon).not.toHaveBeenCalled();
});

test("cancelling image selection stays on the method list and does not invoke OCR", async () => {
  const picker = require("expo-image-picker");
  const ocr = require("../src/services/ocrService");
  picker.launchImageLibraryAsync.mockResolvedValueOnce({canceled:true});
  await act(async () => { renderer = create(React.createElement(Screen,{navigation,route:{}})); await flush(); });
  await act(async () => { await button("사진에서 읽기").props.onPress(); });
  expect(field("상품명")).toBeUndefined();
  expect(button("직접 입력")).toBeDefined();
  expect(ocr.recogniseImage).not.toHaveBeenCalled();
});

test("display-only barcode grouping never changes the actual draft or saved payload", async () => {
  firestore.addCoupon.mockResolvedValue({id:"grouping-test"});
  await act(async () => { renderer = create(React.createElement(Screen,{navigation,route:{}})); await flush(); });
  await infoStep();
  await act(async () => { field("상품명").props.onChangeText("Coffee"); field("바코드 번호").props.onFocus(); field("바코드 번호").props.onChangeText("001234567890"); field("만료일").props.onChangeText("2027-01-10"); });
  expect(field("바코드 번호").props.value).toBe("001234567890");
  await act(async () => field("바코드 번호").props.onBlur());
  expect(field("바코드 번호").props.value).toBe("001234567890");
  expect(localValues.get("draft:new").form.barcodeNumber).toBe("001234567890");
  const toggle = () => accessibleButton("표시용 하이픈");
  expect(toggle().props.accessibilityState.checked).toBe(false);
  await act(async () => toggle().props.onPress());
  expect(field("바코드 번호").props.value).toBe("0012-3456-7890");
  await act(async () => toggle().props.onPress());
  expect(field("바코드 번호").props.value).toBe("001234567890");
  await act(async () => toggle().props.onPress());
  expect(field("바코드 번호").props.value).toBe("0012-3456-7890");
  await reviewStep();
  expect(renderer.root.findAllByType("Text").some(t=>t.children.join("") === "0012-3456-7890")).toBe(true);
  await act(async () => button("쿠폰 등록").props.onPress());
  expect(firestore.addCoupon).toHaveBeenCalledWith(expect.objectContaining({barcodeNumber:"001234567890",barcodeGrouping:true}));
});

test("original hyphens, spaces, alphanumeric values and QR contents remain literal", async () => {
  await act(async () => { renderer = create(React.createElement(Screen,{navigation,route:{}})); await flush(); });
  await infoStep();
  await act(async () => field("바코드 번호").props.onChangeText("AB-1234 5678"));
  expect(field("바코드 번호").props.value).toBe("AB-1234 5678");
  expect(accessibleButton("표시용 하이픈")).toBeUndefined();
  await act(async () => button("바코드 형식 변경").props.onPress());
  await act(async () => button("QR").props.onPress());
  await act(async () => field("QR 내용").props.onChangeText("001234567890"));
  expect(field("QR 내용").props.value).toBe("001234567890");
  expect(accessibleButton("표시용 하이픈")).toBeUndefined();
});

test("recognising a brand without a known product fills the brand but never guesses the benefit type", async () => {
  const picker = require("expo-image-picker");
  const ocr = require("../src/services/ocrService");
  picker.launchImageLibraryAsync.mockResolvedValueOnce({canceled:false,assets:[{uri:"fixture://photo"}]});
  images.retainImage.mockResolvedValueOnce(null);
  ocr.recogniseImage.mockResolvedValueOnce("배민\n쿠폰번호 123456789012\n유효기간: 2027.01.10");
  await act(async () => { renderer = create(React.createElement(Screen,{navigation,route:{}})); await flush(); });
  await act(async () => { await button("사진에서 읽기").props.onPress(); await flush(); });
  expect(field("상품명").props.value).toBe("");
  expect(localValues.get("draft:new").form.brand).toBe("배달의민족");
  expect(localValues.get("draft:new").form.catalogue).toMatchObject({brandId:"baemin",productId:null,benefitType:null,money:null});
  await reviewStep();
  expect(button("쿠폰 등록")).toBeDefined();
  expect(firestore.addCoupon).not.toHaveBeenCalled();
});

test("two recognised brands require a choice instead of assigning one automatically", async () => {
  const picker = require("expo-image-picker");
  const ocr = require("../src/services/ocrService");
  picker.launchImageLibraryAsync.mockResolvedValueOnce({canceled:false,assets:[{uri:"fixture://photo"}]});
  images.retainImage.mockResolvedValueOnce(null);
  ocr.recogniseImage.mockResolvedValueOnce("스타벅스 메가커피\n쿠폰번호 123456789012\n유효기간: 2027.01.10");
  await act(async () => { renderer = create(React.createElement(Screen,{navigation,route:{}})); await flush(); });
  await act(async () => { await button("사진에서 읽기").props.onPress(); await flush(); });
  expect(localValues.get("draft:new").form.catalogue).toBeUndefined();
  expect(field("상품명").props.value).toBe("");
  expect(button("브랜드 검색 (선택)")).toBeDefined();
  await browse();
  expect(renderer.root.findAllByType("Text").some(t=>t.children.join("")==="사진에서 찾은 항목")).toBe(true);
});

test("explicit OCR face value is shown directly, editable, and saved without guessing the balance", async () => {
  const picker = require("expo-image-picker");
  const ocr = require("../src/services/ocrService");
  picker.launchImageLibraryAsync.mockResolvedValueOnce({canceled:false,assets:[{uri:"fixture://photo"}]});
  images.retainImage.mockResolvedValueOnce(null);
  ocr.recogniseImage.mockResolvedValueOnce("다이소 10,000원권\n쿠폰번호 123456789012\n유효기간: 2027.01.10");
  firestore.addCoupon.mockResolvedValue({id:"value"});
  await act(async () => { renderer = create(React.createElement(Screen,{navigation,route:{}})); await flush(); });
  await act(async () => { await button("사진에서 읽기").props.onPress(); await flush(); });
  expect(localValues.get("draft:new").form.brand).toBe("다이소 10,000원 금액권");
  expect(field("쿠폰 금액 (원)").props.value).toBe("10000");
  expect(field("남은 금액 (원)")).toBeUndefined();
  await act(async () => button("추가 정보 (선택)").props.onPress());
  expect(field("남은 금액 (원)").props.value).toBe("");
  await act(async () => button("추가 정보 접기").props.onPress());
  expect(field("상품명")).toBeUndefined();
  const orderedFields = renderer.root.findAllByType("TextInput");
  expect(orderedFields.indexOf(field("쿠폰 금액 (원)"))).toBeLessThan(orderedFields.indexOf(field("바코드 번호")));
  await act(async () => field("쿠폰 금액 (원)").props.onChangeText("15000"));
  await reviewStep();
  await act(async () => button("쿠폰 등록").props.onPress());
  expect(firestore.addCoupon.mock.calls.at(-1)[0]).toMatchObject({ brand:"다이소 15,000원 금액권", catalogue:{benefitType:"monetary",money:{faceValue:15000,remainingBalance:null}} });
});

test("manual product name alone saves a coupon without a catalogue brand", async () => {
  firestore.addCoupon.mockResolvedValue({ id: "manual" });
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  await infoStep();
  await act(async () => { field("상품명").props.onChangeText("독립 서점 상품권"); field("바코드 번호").props.onChangeText("AB-1234"); field("만료일").props.onChangeText("2027-01-10"); });
  await reviewStep();
  expect(field("쿠폰 이름 (선택)")).toBeUndefined();
  await act(async () => button("쿠폰 등록").props.onPress());
  expect(firestore.addCoupon.mock.calls.at(-1)[0]).toMatchObject({brand:"독립 서점 상품권",catalogue:null});
});
test("a generated title is visible at review and a custom title can be reset", async () => {
  await act(async () => { renderer = create(React.createElement(Screen, { navigation, route: {} })); await flush(); });
  await infoStep();
  await browse();
  await act(async () => accessibleButton("폴 바셋 선택").props.onPress());
  await act(async () => { field("상품명").props.onChangeText("특별 커피"); field("바코드 번호").props.onChangeText("AB-1234"); field("만료일").props.onChangeText("2027-01-10"); });
  expect(localValues.get("draft:new").form.brand).toBe("폴 바셋 특별 커피");
  expect(field("쿠폰 이름 (선택)")).toBeUndefined();
  await reviewStep();
  expect(renderer.root.findAllByType("Text").some(n=>n.props.accessibilityLabel==="폴 바셋 특별 커피")).toBe(true);
  expect(renderer.root.findByProps({testID:"coupon-pass"})).toBeTruthy();
  expect(renderer.root.findByProps({testID:"coupon-pass-barcode"})).toBeTruthy();
  await act(async () => accessibleButton("바코드 전체 화면").props.onPress());
  expect(renderer.root.findByProps({testID:"barcode-fullscreen"})).toBeTruthy();
  await act(async () => accessibleButton("전체 화면 닫기").props.onPress());
  expect(firestore.addCoupon).not.toHaveBeenCalled();
  await act(async () => button("추가 정보 (선택)").props.onPress());
  await act(async () => field("쿠폰 이름 (선택)").props.onChangeText("내 커피"));
  expect(localValues.get("draft:new").form.brand).toBe("내 커피");
  await act(async () => button("자동 이름 사용").props.onPress());
  expect(localValues.get("draft:new").form.brand).toBe("폴 바셋 특별 커피");
});

test("barcode display setting survives draft and editing saved records without changing encoded data", async () => {
  firestore.getCoupon.mockResolvedValue({id:"format",brand:"Coffee",barcodeNumber:"001234567890",barcodeType:"code128",barcodeGrouping:false,expiryDay:"2027-01-10",revision:3});
  firestore.updateCoupon.mockResolvedValue();
  await act(async () => { renderer = create(React.createElement(Screen,{navigation,route:{params:{id:"format"}}})); await flush(); });
  expect(field("바코드 번호").props.value).toBe("001234567890");
  expect(accessibleButton("표시용 하이픈").props.accessibilityState.checked).toBe(false);
  await act(async () => accessibleButton("표시용 하이픈").props.onPress());
  expect(field("바코드 번호").props.value).toBe("0012-3456-7890");
  await act(async () => accessibleButton("표시용 하이픈").props.onPress());
  expect(localValues.get("draft:format").form).toMatchObject({barcodeNumber:"001234567890",barcodeGrouping:false});
  await reviewStep();
  expect(renderer.root.findAllByType("Text").some(t=>t.children.join("") === "001234567890")).toBe(true);
  await act(async () => button("변경 저장").props.onPress());
  expect(firestore.updateCoupon).toHaveBeenCalledWith("format",expect.objectContaining({barcodeNumber:"001234567890",barcodeGrouping:false}),3);
});


test("a labelled unlisted product and recognised brand are filled as editable values", async () => {
  const picker = require("expo-image-picker");
  const ocr = require("../src/services/ocrService");
  picker.launchImageLibraryAsync.mockResolvedValueOnce({canceled:false,assets:[{uri:"fixture://photo"}]});
  images.retainImage.mockResolvedValueOnce(null);
  ocr.recogniseImage.mockResolvedValueOnce("브랜드: 스타벅스\n상품명: 시즌 특별 음료\n쿠폰번호: 123456789012\n유효기간: 2027.01.10");
  await act(async () => { renderer = create(React.createElement(Screen,{navigation,route:{}})); await flush(); });
  await act(async () => { await button("사진에서 읽기").props.onPress(); await flush(); });
  expect(field("상품명").props.value).toBe("시즌 특별 음료");
  expect(localValues.get("draft:new").form.brand).toBe("스타벅스 시즌 특별 음료");
  expect(localValues.get("draft:new").form.catalogue).toMatchObject({brandId:"starbucks",productId:null});
  expect(field("바코드 번호").props.value).toBe("123456789012");
  expect(button("바코드 형식 변경")).toBeTruthy();
  expect(button("Code 128 (기본)")).toBeUndefined();
});

test("an explicit unlisted brand and product are kept in separate editable catalogue fields", async () => {
  const picker = require("expo-image-picker");
  const ocr = require("../src/services/ocrService");
  picker.launchImageLibraryAsync.mockResolvedValueOnce({canceled:false,assets:[{uri:"fixture://photo"}]});
  images.retainImage.mockResolvedValueOnce(null);
  ocr.recogniseImage.mockResolvedValueOnce("교환처: 독립서점\n상품명: 책 교환권\n쿠폰번호: 123456789012\n유효기간: 2027.01.10");
  await act(async () => { renderer = create(React.createElement(Screen,{navigation,route:{}})); await flush(); });
  await act(async () => { await button("사진에서 읽기").props.onPress(); await flush(); });
  expect(accessibleButton("브랜드 변경")).toBeTruthy();
  expect(field("상품명").props.value).toBe("책 교환권");
  expect(localValues.get("draft:new").form.brand).toBe("독립서점 책 교환권");
  await reviewStep();
  expect(button("쿠폰 등록")).toBeTruthy();
});

test("resume prompt is only shown before writing, and discarding is explicitly confirmed", async () => {
  const draft = { form:{brand:"Old coupon",barcodeNumber:"12345678"}, revision:0 };
  localValues.set("draft:new",draft);
  await act(async () => { renderer = create(React.createElement(Screen,{navigation,route:{}})); await flush(); });
  expect(button("이어서 작성")).toBeTruthy();
  expect(button("직접 입력")).toBeUndefined();
  await act(async () => button("초안 삭제").props.onPress());
  expect(localValues.get("draft:new")).toEqual(draft);
  const actions = Alert.alert.mock.calls.at(-1)[2];
  expect(actions.find(a=>a.style==="cancel")).toBeTruthy();
  await act(async () => { await actions.find(a=>a.style==="destructive").onPress(); });
  expect(localValues.get("draft:new")).toBeNull();
  expect(button("이어서 작성")).toBeUndefined();
  await infoStep();
  expect(field("상품명").props.value).toBe("");
  expect(button("초안 삭제")).toBeUndefined();
});
test("resuming an existing draft does not show its prompt during later steps", async () => {
  localValues.set("draft:new",{form:{brand:"Existing",barcodeNumber:"12345678",expiryDay:"2027-01-10"},revision:0});
  await act(async () => { renderer = create(React.createElement(Screen,{navigation,route:{}})); await flush(); });
  await act(async () => button("이어서 작성").props.onPress());
  expect(field("상품명").props.value).toBe("Existing");
  expect(button("이어서 작성")).toBeUndefined();
  await reviewStep();
  expect(button("이어서 작성")).toBeUndefined();
  expect(button("쿠폰 등록")).toBeTruthy();
});
