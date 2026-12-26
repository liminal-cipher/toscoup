import { useThemedStyles, useWalletPalette } from "../../components/WalletThemeContext";
import React, { useRef, useState } from "react";
import {
  View,
  Image,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { signUpUser, getAuthErrorMessage } from "../../services/authService";
import { Alert } from "../../utils/feedback";
import { WalletText as Text, WalletInput as TextInput } from "../../components/WalletTypography";

export default function RegisterScreen({ navigation }) {
  const quiet = useWalletPalette();
  const styles = useThemedStyles(makeStyles, quiet);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const pending = useRef(false);

  const handleSignUp = async () => {
    if (pending.current) return;
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      Alert.alert("입력 오류", "이메일과 비밀번호를 모두 입력해 주세요.");
      return;
    }

    if (password.length < 6) {
      Alert.alert("입력 오류", "비밀번호는 최소 6자 이상이어야 합니다.");
      return;
    }

    if (password !== passwordConfirm) {
      Alert.alert("비밀번호 불일치", "비밀번호 확인이 일치하지 않습니다.");
      return;
    }

    try {
      pending.current = true;
      setLoading(true);
      await signUpUser(trimmedEmail, password);
    } catch (error) {
      const message = getAuthErrorMessage(error);
      Alert.alert("회원가입 실패", message);
    } finally {
      pending.current = false;
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <StatusBar barStyle="dark-content" backgroundColor={quiet.canvas} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollContent}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Image accessibilityIgnoresInvertColors accessible={false} source={require("../../../assets/splash-icon.png")} style={styles.brandIcon} />
          <Text style={styles.logoBadge}>ToScoup</Text>
          <Text style={styles.title}>회원가입</Text>
        </View>

        <View style={styles.form}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>이메일</Text>
            <TextInput
              style={styles.input}
              placeholder="example@email.com"
              placeholderTextColor={quiet.muted}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>비밀번호</Text>
            <TextInput
              style={styles.input}
              placeholder="6자 이상 입력"
              placeholderTextColor={quiet.muted}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>비밀번호 확인</Text>
            <TextInput
              style={styles.input}
              placeholder="비밀번호 재입력"
              placeholderTextColor={quiet.muted}
              value={passwordConfirm}
              onChangeText={setPasswordConfirm}
              secureTextEntry
            />
          </View>

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleSignUp}
            disabled={loading}
          >
            <Text style={styles.buttonText}>
              {loading ? "가입 처리 중..." : "회원가입 완료"}
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.linkContainer}
          onPress={() => navigation.navigate("Login")}
        >
          <Text style={styles.linkText}>
            이미 계정이 있으신가요? <Text style={styles.linkHighlight}>로그인</Text>
          </Text>
        </TouchableOpacity>
      </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (quiet) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: quiet.canvas,
  },
  scrollContent: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 24, paddingVertical: 24 },
  content: {
    width: "100%",
    maxWidth: 420, alignSelf: "center",
  },
  header: {
    alignItems: "center",
    marginBottom: 32,
  },
  brandIcon: { width: 68, height: 68, borderRadius: 15, marginBottom: 10 },
  logoBadge: {
    fontSize: 25,
    fontWeight: "700",
    color: quiet.ink,
    letterSpacing: 0,
    marginBottom: 6,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: quiet.ink,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: quiet.muted,
    textAlign: "center",
  },
  form: {
    backgroundColor: quiet.surface,
    padding: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: quiet.border,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: "700",
    color: quiet.ink,
    marginBottom: 6,
  },
  input: {
    backgroundColor: quiet.canvas,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 10,
    fontSize: 15,
    borderWidth: 1,
    borderColor: quiet.border,
    color: quiet.ink,
  },
  button: {
    backgroundColor: quiet.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: quiet.surface,
    fontSize: 15,
    fontWeight: "700",
  },
  linkContainer: {
    marginTop: 24,
    alignItems: "center",
  },
  linkText: {
    color: quiet.muted,
    fontSize: 14,
  },
  linkHighlight: {
    color: quiet.primary,
    fontWeight: "700",
  },
});
