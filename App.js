import React, { useState, useEffect } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { useFonts } from "expo-font";
import { WalletFontContext } from "./src/components/WalletTypography";
import { quiet } from "./src/components/quietTheme";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "./src/services/firebase";
import { startCouponNotificationSync } from "./src/services/couponNotificationSync";
import { getWalletScope, observeWalletScope, setActiveWallet } from "./src/services/walletSession";
import { startWalletSession } from "./src/services/sharedWalletService";
import SharedWalletScreen from "./src/screens/home/SharedWalletScreen";
import DriveScreen from "./src/screens/home/DriveScreen";

import LoginScreen from "./src/screens/auth/LoginScreen";
import RegisterScreen from "./src/screens/auth/RegisterScreen";
import HomeScreen from "./src/screens/home/HomeScreen";
import AddCouponScreen from "./src/screens/home/AddCouponScreen";
import WalletToolsScreen from "./src/screens/home/WalletToolsScreen";
import CouponHistoryScreen from "./src/screens/home/CouponHistoryScreen";
import ResetPasswordScreen from "./src/screens/auth/ResetPasswordScreen";

const Stack = createNativeStackNavigator();

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    "SUIT-Regular": require("./assets/fonts/SUIT-Regular.ttf"),
    "SUIT-SemiBold": require("./assets/fonts/SUIT-SemiBold.ttf"),
    "SUIT-Bold": require("./assets/fonts/SUIT-Bold.ttf"),
  });
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const [scope, setScope] = useState(() => getWalletScope(null));

  useEffect(() => {
    const stopNotificationSync = startCouponNotificationSync();
    const stopScope = observeWalletScope(setScope);
    let stopWallet = () => {};
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      stopWallet();
      setInitializing(true);
      setUser(currentUser);
      if (currentUser) stopWallet = startWalletSession(currentUser.uid, () => setInitializing(false));
      else { setActiveWallet(null); setInitializing(false); }
    });
    return () => {
      unsubscribe();
      stopWallet(); stopScope();
      stopNotificationSync();
    };
  }, []);

  if (initializing || (!fontsLoaded && !fontError)) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={quiet.primary} />
      </View>
    );
  }

  return (
    <WalletFontContext.Provider value={fontsLoaded}>
    <NavigationContainer>
      {user ? (
        <Stack.Navigator key={`${user.uid}:${scope.walletId || "personal"}:${scope.generation}`}>
          <Stack.Screen
            name="Home"
            component={HomeScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="AddCoupon"
            component={AddCouponScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen name="WalletTools" component={WalletToolsScreen} options={{ headerShown: false }} />
          <Stack.Screen name="CouponHistory" component={CouponHistoryScreen} options={{ headerShown: false }} />
          <Stack.Screen name="SharedWallet" component={SharedWalletScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Drive" component={DriveScreen} options={{ headerShown: false }} />
        </Stack.Navigator>
      ) : (
        <Stack.Navigator>
          <Stack.Screen
            name="Login"
            component={LoginScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="Register"
            component={RegisterScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} options={{ headerShown: false }} />
        </Stack.Navigator>
      )}
    </NavigationContainer>
    </WalletFontContext.Provider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: quiet.canvas,
    justifyContent: "center",
    alignItems: "center",
  },
});
