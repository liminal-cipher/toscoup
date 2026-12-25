import React from "react";
import { View } from "react-native";
import { WalletText as Text } from "./WalletTypography";
import { ui } from "./WalletUi";
import { catalogueDetailLines } from "../utils/catalogueDisplay";
export default function CatalogueDetails({ record }) {
  return <View>{catalogueDetailLines(record).map((line, i) => <Text key={i} style={ui.note}>{line}</Text>)}</View>;
}
