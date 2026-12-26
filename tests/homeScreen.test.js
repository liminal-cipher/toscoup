global.IS_REACT_ACT_ENVIRONMENT = true;
jest.mock("react-native", () => {
  const React = require("react");
  return { View: "View", Text: "Text", TextInput: "TextInput", TouchableOpacity: "TouchableOpacity", ScrollView: "ScrollView", Image: "Image",
    ActivityIndicator: "ActivityIndicator", StatusBar: "StatusBar", RefreshControl: "RefreshControl",
    FlatList: (props) => React.createElement("FlatList", props, props.data.map((item) => React.createElement("View", { key: item.id }, props.renderItem({ item })))),
    Modal: ({ visible, children, ...props }) => visible ? React.createElement("Modal", props, children) : null,
    useWindowDimensions: () => ({ width: 390, height: 844 }), StyleSheet: { create: (value) => value } };
});
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("@react-navigation/native", () => { const navigation = { navigate: jest.fn() }; return { useFocusEffect: (effect) => require("react").useEffect(effect, [effect]), useNavigation: () => navigation }; });
jest.mock("../src/services/firebase", () => ({ auth: { currentUser: { uid: "owner" } } }));
jest.mock("../src/services/firestoreService", () => ({ fetchCoupons: jest.fn(), subscribeCoupons: jest.fn(), updateCoupon: jest.fn(), deleteCoupon: jest.fn() }));
jest.mock("../src/services/localRecovery", () => ({ readLocal: jest.fn() }));
jest.mock("../src/services/authService", () => ({ logoutUser: jest.fn() }));
jest.mock("../src/services/imageService", () => ({ imageDataUri: jest.fn() }));
jest.mock("../src/services/providerLinks", () => ({ openOriginalProvider: jest.fn() }));
jest.mock("../src/components/WalletIcon", () => () => null);
jest.mock("../src/components/BarcodeRenderer", () => (props) => require("react").createElement("BarcodeRenderer", props));
jest.mock("../src/hooks/useCalendarClock", () => () => new Date(2026, 9, 27, 12));
jest.mock("../src/utils/feedback", () => ({ Alert: { alert: jest.fn() } }));
const React = require("react");
const { create, act } = require("react-test-renderer");
const Home = require("../src/screens/home/HomeScreen").default;
const server = require("../src/services/firestoreService");
const local = require("../src/services/localRecovery");
const { Alert } = require("../src/utils/feedback");
const { openOriginalProvider } = require("../src/services/providerLinks");
const { imageDataUri } = require("../src/services/imageService");
const navigation = require("@react-navigation/native").useNavigation();
const { setActiveWallet } = require("../src/services/walletSession");
const record = (id, extra = {}) => ({ id, userId: "owner", brand: id, barcodeNumber: id, expiryDay: "2026-11-01", ...extra });
const flush = () => new Promise((resolve) => setImmediate(resolve));
let renderer, receive, fail;
beforeEach(() => {
  setActiveWallet("owner");
  jest.clearAllMocks(); local.readLocal.mockResolvedValue([]);
  server.subscribeCoupons.mockImplementation((_uid, next, error) => { receive = next; fail = error; return jest.fn(); });
});
afterEach(async () => { if (renderer) await act(async () => renderer.unmount()); setActiveWallet(null); });
const mount = async () => act(async () => { renderer = create(React.createElement(Home)); await flush(); });
const accessibleButton = (label) => renderer.root.findAllByType("TouchableOpacity").find((node) => node.props.accessibilityLabel === label);
const button = (label) => renderer.root.findAllByType("TouchableOpacity").find((node) => node.findAllByType("Text").some((text) => text.children.join("") === label));
test("live data supersedes an older in-flight refresh, and connection recovery clears the error", async () => {
  await mount();
  await act(async () => receive([record("initial")], { fromCache: false }));
  let complete; server.fetchCoupons.mockReturnValue(new Promise((resolve) => { complete = resolve; }));
  await act(async () => { renderer.root.findByType("FlatList").props.refreshControl.props.onRefresh(); await flush(); });
  await act(async () => { fail(new Error("offline")); receive([record("latest")], { fromCache: false }); complete([record("old")]); await flush(); });
  expect(renderer.root.findByType("FlatList").props.data.map((r) => r.id)).toEqual(["latest"]);
  expect(renderer.root.findAllByType("Text").some((node) => node.children.join("").includes("목록을 불러오지 못했어요"))).toBe(false);
});
test("a late local snapshot cannot overwrite a successful manual refresh", async () => {
  let copy; local.readLocal.mockReturnValue(new Promise((resolve) => { copy = resolve; }));
  await mount();
  await act(async () => receive([], { fromCache: true }));
  server.fetchCoupons.mockResolvedValue([record("server")]);
  await act(async () => { await renderer.root.findByType("FlatList").props.refreshControl.props.onRefresh(); });
  await act(async () => { copy([{ records: [record("stale")] }]); await flush(); });
  expect(renderer.root.findByType("FlatList").props.data[0].id).toBe("server");
});
test("search and sorting are wired into the rendered wallet", async () => {
  await mount();
  await act(async () => receive([record("later", { expiryDay: "2026-12-01" }), record("soon", { conditions: "주말" })], { fromCache: false }));
  expect(renderer.root.findByType("FlatList").props.data.map((r) => r.id)).toEqual(["soon", "later"]);
  await act(async () => accessibleButton("검색 열기").props.onPress());
  await act(async () => renderer.root.findByType("TextInput").props.onChangeText("주말"));
  expect(renderer.root.findByType("FlatList").props.data.map((r) => r.id)).toEqual(["soon"]);
});
test("a native deletion confirmation left open cannot delete from another wallet", async () => {
  await mount(); await act(async () => receive([record("same-id")], { fromCache: false }));
  await act(async () => accessibleButton("same-id 바코드 보기").props.onPress());
  await act(async () => button("휴지통으로 이동").props.onPress());
  const confirm = Alert.alert.mock.calls[0][2].find((entry) => entry.style === "destructive");
  setActiveWallet("owner", { id: "shared", name: "Together", memberIds: ["owner"] });
  await act(async () => confirm.onPress());
  expect(server.deleteCoupon).not.toHaveBeenCalled();
  expect(Alert.alert).toHaveBeenLastCalledWith("이동 실패", expect.stringContaining("쿠폰함"));
});

test("compact card opens the full barcode modal and keeps the exact payload", async () => {
  await mount();
  const coupon = record("coupon", { brand: "테스트 쿠폰", barcodeNumber: "DEMO-01 234", barcodeType: "code128" });
  await act(async () => receive([coupon], { fromCache: false }));
  const open = renderer.root.findAllByType("TouchableOpacity").find((node) => node.props.accessibilityLabel === "테스트 쿠폰 바코드 보기");
  expect(open).toBeDefined();
  expect(renderer.root.findAllByType("Modal")).toHaveLength(0);
  await act(async () => { open.props.onPress(); });
  const modal = renderer.root.findByType("Modal");
  expect(modal.findAllByType("Text").some((node) => node.children.join("") === coupon.barcodeNumber)).toBe(true);
  expect(modal.findByType("BarcodeRenderer").props).toMatchObject({ value: coupon.barcodeNumber, type: coupon.barcodeType });
  const close = accessibleButton("닫기");
  await act(async () => { close.props.onPress(); });
  expect(renderer.root.findAllByType("Modal")).toHaveLength(0);
});

test("filter and sort controls expose selection and change the displayed coupons", async () => {
  await mount();
  await act(async () => receive([record("later", { expiryDay: "2026-12-01" }), record("used", { isUsed: true })], { fromCache: false }));
  const control = (label) => renderer.root.findAllByType("TouchableOpacity").find((node) =>
    node.props.accessibilityState?.selected !== undefined && node.findAllByType("Text").some((text) => text.children.join("") === label));
  await act(async () => accessibleButton("쿠폰 상태 필터").props.onPress());
  expect(control("사용 가능").props.accessibilityState.selected).toBe(true);
  await act(async () => { control("사용 완료").props.onPress(); });
  await act(async () => accessibleButton("쿠폰 상태 필터").props.onPress());
  expect(control("사용 완료").props.accessibilityState.selected).toBe(true);
  expect(renderer.root.findByType("FlatList").props.data.map((r) => r.id)).toEqual(["used"]);
  await act(async () => accessibleButton("쿠폰 정렬").props.onPress());
  await act(async () => { control("이름순").props.onPress(); });
  await act(async () => accessibleButton("쿠폰 정렬").props.onPress());
  expect(control("이름순").props.accessibilityState.selected).toBe(true);
});

test("detail reflects current revision and closes when its coupon is deleted", async () => {
  await mount();
  const item = record("live", { revision: 2, barcodeNumber: "ORIGINAL-01" });
  await act(async () => receive([item], { fromCache: false }));
  await act(async () => accessibleButton("live 바코드 보기").props.onPress());
  await act(async () => receive([{ ...item, revision: 3, barcodeNumber: "NEW 02" }], { fromCache: false }));
  expect(renderer.root.findByType("BarcodeRenderer").props.value).toBe("NEW 02");
  await act(async () => renderer.root.findByType("Modal").findAllByType("TouchableOpacity").find(node=>node.findAllByType("Text").some(text=>text.children.join("")==="사용 완료")).props.onPress());
  expect(server.updateCoupon).toHaveBeenCalledWith("live", { isUsed: true }, 3);
  await act(async () => receive([{ ...item, deletedAt: new Date() }], { fromCache: false }));
  expect(renderer.root.findAllByType("Modal")).toHaveLength(0);
  await act(async () => receive([item], { fromCache: false }));
  expect(renderer.root.findAllByType("Modal")).toHaveLength(0);
});

test("external events open their provider, never manufacture a barcode", async () => {
  await mount();
  const external = record("external", { kind: "external", provider: "kakaoPay", conditions: "매장 이벤트" });
  openOriginalProvider.mockResolvedValue();
  await act(async () => receive([external], { fromCache: false }));
  await act(async () => accessibleButton("external 상세 보기").props.onPress());
  expect(renderer.root.findAllByType("BarcodeRenderer")).toHaveLength(0);
  await act(async () => button("카카오페이 열기").props.onPress());
  expect(openOriginalProvider).toHaveBeenCalledWith(external);
  expect(server.updateCoupon).not.toHaveBeenCalled();
});

test("the original image closes back to coupon details and edit preserves the coupon id", async () => {
  await mount();
  const item = record("photo", { image: { id: "fake", cloudPath: "stored" } });
  imageDataUri.mockResolvedValue("data:image/png;base64,DEMO");
  await act(async () => receive([item], { fromCache: false }));
  await act(async () => accessibleButton("photo 바코드 보기").props.onPress());
  await act(async () => button("원본 보기").props.onPress());
  expect(renderer.root.findByType("Image").props.source.uri).toBe("data:image/png;base64,DEMO");
  await act(async () => button("원본 닫기").props.onPress());
  expect(renderer.root.findByType("BarcodeRenderer").props.value).toBe(item.barcodeNumber);
  await act(async () => button("수정").props.onPress());
  expect(navigation.navigate).toHaveBeenCalledWith("AddCoupon", { id: "photo" });
  expect(renderer.root.findAllByType("Modal")).toHaveLength(0);
});

test("wallet management remains accessible from the quieter toolbar", async () => {
  await mount(); await act(async () => receive([], { fromCache: false }));
  expect(button("쿠폰함 관리")).toBeUndefined();
  await act(async () => accessibleButton("쿠폰함 관리").props.onPress());
  await act(async () => button("쿠폰함 관리").props.onPress());
  expect(navigation.navigate).toHaveBeenCalledWith("WalletTools");
  expect(button("로그아웃")).toBeDefined();
});

test("new header opens both registration and wallet switch", async () => {
  await mount(); await act(async () => receive([], {fromCache:false}));
  await act(async () => accessibleButton("쿠폰 추가").props.onPress());
  expect(navigation.navigate).toHaveBeenCalledWith("AddCoupon");
  await act(async () => accessibleButton("쿠폰함 전환").props.onPress());
  expect(navigation.navigate).toHaveBeenCalledWith("SharedWallet");
});
test("unrecorded balances remain unknown and custom names retain their punctuation", async () => {
  await mount();
  const c = record("unknown", {brand:"A · B", catalogue:{benefitType:"monetary",money:{remainingBalance:null,balanceMode:"manual",currency:"KRW"}}});
  await act(async () => receive([c],{fromCache:false}));
  expect(accessibleButton("A · B 바코드 보기")).toBeDefined();
  await act(async () => accessibleButton("쿠폰함 관리").props.onPress());
  await act(async () => button("쿠폰함 현황").props.onPress());
  const texts = renderer.root.findAllByType("Text").map(n=>n.children.join(""));
  expect(texts).toContain("미확인");
  expect(texts).not.toContain("0원");
});

test("appearance settings can be opened from the wallet menu", async () => {
  await mount(); await act(async () => receive([], { fromCache: false }));
  await act(async () => accessibleButton("쿠폰함 관리").props.onPress());
  await act(async () => button("색상 설정").props.onPress());
  expect(navigation.navigate).toHaveBeenCalledWith("Appearance");
});

test("expiry headings appear only for expiry sort and preserve the original item order", async () => {
  await mount(); await act(async () => receive([record("far", {expiryDay:"2026-12-01"}), record("soon"), record("unknown",{expiryDay:null})], {fromCache:false}));
  const headers = () => renderer.root.findAllByType("Text").filter(n=>n.props.accessibilityRole==="header").map(n=>n.children.join(""));
  expect(headers()).toEqual(expect.arrayContaining(["7일 이내 만료","그 이후","만료일 미정"]));
  await act(async () => accessibleButton("쿠폰 정렬").props.onPress());
  await act(async () => button("이름순").props.onPress());
  expect(headers()).not.toContain("7일 이내 만료");
  expect(renderer.root.findByType("FlatList").props.data.map(r=>r.id)).toEqual(["far","soon","unknown"]);
});

test("fullscreen rotates only the presentation and respects the saved grouping toggle", async () => {
  await mount();
  const coupon=record("grouped",{brand:"테스트 금액권",barcodeNumber:"001234567890",barcodeType:"code128",barcodeGrouping:true});
  await act(async () => receive([coupon],{fromCache:false}));
  await act(async () => accessibleButton("테스트 금액권 바코드 보기").props.onPress());
  expect(renderer.root.findAllByType("Text").some(n=>n.children.join("")==="0012-3456-7890")).toBe(true);
  await act(async () => accessibleButton("바코드 전체 화면").props.onPress());
  const canvas=renderer.root.findByProps({testID:"barcode-landscape-canvas"});
  expect(canvas.props.style[1]).toMatchObject({width:844,height:390,transform:[{rotate:"90deg"}]});
  const barcode=renderer.root.findByType("BarcodeRenderer");
  expect(barcode.props).toMatchObject({value:"001234567890",type:"code128",viewportWidth:796});
  expect(renderer.root.findAllByType("Text").some(n=>n.children.join("")==="0012-3456-7890")).toBe(true);
  await act(async () => accessibleButton("전체 화면 닫기").props.onPress());
  expect(accessibleButton("바코드 전체 화면")).toBeDefined();
  await act(async () => receive([{...coupon,barcodeGrouping:false}],{fromCache:false}));
  await act(async () => accessibleButton("바코드 전체 화면").props.onPress());
  expect(renderer.root.findAllByType("Text").some(n=>n.children.join("")==="001234567890")).toBe(true);
  await act(async () => renderer.root.findByType("Modal").props.onRequestClose());
  expect(accessibleButton("바코드 전체 화면")).toBeDefined();
});
