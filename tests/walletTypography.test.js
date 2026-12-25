global.IS_REACT_ACT_ENVIRONMENT = true;
jest.mock("react-native", () => ({
  Text: "Text", TextInput: "TextInput",
  StyleSheet: { flatten: (style) => Object.assign({}, ...[].concat(style).filter(Boolean)) },
}));
const React = require("react");
const { create, act } = require("react-test-renderer");
const { WalletText, WalletInput, WalletFontContext } = require("../src/components/WalletTypography");
test("uses static SUIT faces only after the font assets load", async () => {
  let root;
  const content = (ready) => React.createElement(WalletFontContext.Provider, { value: ready },
    React.createElement(WalletText, { style: { fontWeight: "600", color: "black" } }, "쿠폰함"),
    React.createElement(WalletText, { style: { fontWeight: "700" } }, "10,000원"),
    React.createElement(WalletInput, { style: { fontSize: 16 }, value: "DEMO" }));
  await act(async () => { root = create(content(false)); });
  expect(root.root.findAllByType("Text")[0].props.style).toEqual({ fontWeight: "600", color: "black" });
  await act(async () => { root.update(content(true)); });
  expect(root.root.findAllByType("Text")[0].props.style[1]).toEqual({ fontFamily: "SUIT-SemiBold", fontWeight: "normal" });
  expect(root.root.findAllByType("Text")[1].props.style[1].fontFamily).toBe("SUIT-Bold");
  expect(root.root.findByType("TextInput").props.style[1].fontFamily).toBe("SUIT-Regular");
  await act(async () => root.unmount());
});
