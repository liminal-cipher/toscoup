global.IS_REACT_ACT_ENVIRONMENT = true;
jest.mock("react-native", () => ({
  View: "View", Text: "Text", TextInput: "TextInput", TouchableOpacity: "TouchableOpacity", ScrollView: "ScrollView",
  StyleSheet: { create: (value) => value },
}));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(), setItem: jest.fn() }));
const React = require("react");
const { create, act } = require("react-test-renderer");
const AsyncStorage = require("@react-native-async-storage/async-storage");
const { THEME_STORAGE_KEY, paletteFor } = require("../src/components/walletPalette");
const { useWalletTheme } = require("../src/components/WalletThemeContext");
const Provider = require("../src/components/WalletThemeProvider").default;
const Appearance = require("../src/screens/home/AppearanceScreen").default;
const { Button } = require("../src/components/WalletUi");
let renderer, navigation, observed, stored;
function Probe() {
  observed = useWalletTheme();
  return React.createElement(Button, {label:"다른 화면의 버튼"});
}
const mount = async () => act(async () => {
  renderer=create(React.createElement(Provider,null,React.createElement(Probe),React.createElement(Appearance,{navigation})));
  await new Promise(resolve=>setImmediate(resolve));
});
const remount = async () => { await act(async()=>renderer.unmount()); await mount(); };
const buttons = () => renderer.root.findAllByType("TouchableOpacity");
const button = (label) => buttons().find(node=>node.props.accessibilityLabel===label || node.findAllByType("Text").some(t=>t.children.join("")===label));
const field = () => renderer.root.findByProps({accessibilityLabel:"HEX 색상"});
beforeEach(() => {
  jest.clearAllMocks(); stored=null; navigation={goBack:jest.fn()};
  AsyncStorage.getItem.mockImplementation(async()=>stored);
  AsyncStorage.setItem.mockImplementation(async(k,v)=>{stored=v;});
});
afterEach(async()=>{if(renderer)await act(async()=>renderer.unmount());renderer=null;});
test("a preset previews without writing, then applies to other mounted UI and survives restart", async()=>{
  await mount();
  expect(observed.selection.id).toBe("azure");
  await act(async()=>button("Fresh mint 민트").props.onPress());
  expect(observed.selection.id).toBe("azure");
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  await act(async()=>button("적용").props.onPress());
  expect(AsyncStorage.setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY,JSON.stringify({id:"mint"}));
  expect(observed.selection.id).toBe("mint");
  expect(button("다른 화면의 버튼").props.style[0].backgroundColor).toBe(paletteFor({id:"mint"}).primary);
  expect(navigation.goBack).toHaveBeenCalledTimes(1);
  await remount();
  expect(observed.selection.id).toBe("mint");
});
test("HEX input rejects invalid values and saves the exact requested colour rather than the derived one", async()=>{
  await mount();
  await act(async()=>field().props.onChangeText("#GGGGGG"));
  expect(button("적용").props.disabled).toBe(true);
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  await act(async()=>field().props.onChangeText("#FDE047"));
  expect(button("적용").props.disabled).toBe(false);
  await act(async()=>button("적용").props.onPress());
  expect(AsyncStorage.setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY,JSON.stringify({id:"custom",hex:"#FDE047"}));
  expect(observed.palette.requested).toBe("#FDE047");
  expect(observed.palette.primary).not.toBe("#FDE047");
  await remount();
  expect(observed.selection).toEqual({id:"custom",hex:"#FDE047"});
});
test("failed preferences storage does not change the active theme or navigate away", async()=>{
  await mount();
  AsyncStorage.setItem.mockRejectedValueOnce(new Error("storage failure"));
  await act(async()=>button("Apricot 피치").props.onPress());
  await act(async()=>button("적용").props.onPress());
  expect(observed.selection.id).toBe("azure");
  expect(navigation.goBack).not.toHaveBeenCalled();
  expect(renderer.root.findAllByType("Text").some(node=>node.children.join("").includes("색상을 저장하지 못했어요"))).toBe(true);
});
test("unreadable or invalid saved preference does not block wallet startup", async()=>{
  AsyncStorage.getItem.mockRejectedValueOnce(new Error("blocked"));
  await mount(); expect(observed.ready).toBe(true); expect(observed.selection.id).toBe("azure");
  stored='{"id":"custom","hex":"bad hex"}'; await remount();
  expect(observed.ready).toBe(true); expect(observed.selection.id).toBe("azure");
});
