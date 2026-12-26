global.IS_REACT_ACT_ENVIRONMENT = true;
jest.mock("react-native", () => ({Modal:"Modal",View:"View",ScrollView:"ScrollView",Text:"Text",TouchableOpacity:"TouchableOpacity",TextInput:"TextInput",StyleSheet:{create:x=>x},Platform:{OS:"android"},Alert:{alert:jest.fn()}}));
const React = require("react");
const {act,create}=require("react-test-renderer");
const Provider=require("../src/components/WalletDialogProvider").default;
const {Alert}=require("../src/utils/feedback");
test("ToScoup dialogs replace native alerts, preserve queue order, and cancel safely",async()=>{
  let r; const action=jest.fn(), cancel=jest.fn();
  await act(async()=>{r=create(React.createElement(Provider,null,React.createElement("View")));});
  await act(async()=>{ Alert.alert("First","Body",[{text:"취소",style:"cancel",onPress:cancel},{text:"삭제",style:"destructive",onPress:action}]); Alert.alert("Second","Body"); });
  expect(require("react-native").Alert.alert).not.toHaveBeenCalled();
  expect(r.root.findAllByType("Text").some(n=>n.children.join("")==="First")).toBe(true);
  await act(async()=>r.root.findByType("Modal").props.onRequestClose());
  expect(cancel).toHaveBeenCalledTimes(1);expect(action).not.toHaveBeenCalled();
  expect(r.root.findAllByType("Text").some(n=>n.children.join("")==="Second")).toBe(true);
  await act(async()=>r.root.findAllByType("TouchableOpacity").find(n=>n.props.accessibilityLabel==="확인").props.onPress());
  expect(r.root.findAllByType("Modal")).toHaveLength(0);
  await act(async()=>r.unmount());
});
