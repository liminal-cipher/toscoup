import { useThemedStyles } from "../../components/WalletThemeContext";
import React, { useEffect, useRef, useState } from "react";
import { View, Modal, StyleSheet, Image, ActivityIndicator, Platform, ScrollView, TouchableOpacity, BackHandler } from "react-native";
import { WalletText as Text } from "../../components/WalletTypography";
import { SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { Field, Button, Choices, useWalletUi } from "../../components/WalletUi";
import BarcodeRenderer from "../../components/BarcodeRenderer";
import BrandPicker from "../../components/BrandPicker";
import { displayCouponTitle } from "../../utils/couponTitle";
import { prepareCatalogueForm } from "../../utils/catalogueForm";
import { rememberBrand } from "../../services/brandPreferences";
import { addCoupon, getCoupon, updateCoupon } from "../../services/firestoreService";
import { auth } from "../../services/firebase";
import { getWalletScope, assertWalletScope } from "../../services/walletSession";
import { readLocal, writeLocal } from "../../services/localRecovery";
import { retainImage, imageDataUri, uploadOriginal } from "../../services/imageService";
import { recogniseImage } from "../../services/ocrService";
import { parseVoucherText } from "../../utils/voucherParser";
import { toDate, toDay, daysRemaining } from "../../utils/dateUtils";
import { BARCODE_TYPES, PROVIDERS, normaliseCoupon } from "../../utils/couponModel";
import { validateCouponDraft } from "../../utils/couponDraft";
import { barcodeSvg } from "../../utils/barcodes";
import { Alert } from "../../utils/feedback";
import useCalendarClock from "../../hooks/useCalendarClock";

// New coupons start without an expiry date: a guessed default would be saved
// silently whenever the printed date was overlooked.
const initialForm = () => ({ kind: "voucher", brand: "", barcodeNumber: "", barcodeType: "code128", expiryDay: "",
  provider: "other", conditions: "", sourceUrl: "", isUsed: false, image: null });
export default function AddCouponScreen({ navigation, route }) {
  const { ui, quiet } = useWalletUi();
  const journey = useThemedStyles(makeStyles, quiet);
  const id = route.params?.id;
  const uid = useRef(auth.currentUser?.uid).current;
  const scope = useRef(getWalletScope(uid)).current;
  const section = `draft:${id || "new"}`;
  const [form, setForm] = useState(initialForm);
  const [step, setStep] = useState(id ? 2 : 1);
  const [stepError, setStepError] = useState("");
  const [typeOpen, setTypeOpen] = useState(false);
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [ready, setReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  // Save failures render beside the save button, where the person is looking
  // at the end of a long form; loading and image errors stay at the top.
  const [saveError, setSaveError] = useState("");
  const [preview, setPreview] = useState(null);
  const [camera, setCamera] = useState(false);
  const [smart, setSmart] = useState(false);
  const [text, setText] = useState("");
  const [permission, requestPermission] = useCameraPermissions();
  const saving = useRef(false);
  const imagePending = useRef(false);
  const scanned = useRef(false);
  const saved = useRef(false);
  const now = useCalendarClock();
  useEffect(() => {
    let active = true;
    saved.current = false;
    setReady(false); setDirty(false); setDraft(null); setRevision(0); setForm(initialForm()); setSaveError(""); setStepError(""); setStep(id ? 2 : 1); setTypeOpen(false); setExtrasOpen(false);
    (async () => {
      const record = id ? await getCoupon(id) : null;
      const cached = validateCouponDraft(await readLocal(uid, section, null, scope));
      if (!active) return;
      if (record) {
        setForm({ ...initialForm(), ...record, brand: displayCouponTitle(record), expiryDay: toDay(record.expiryDay || record.expiryDate) || "" });
        setRevision(record.revision || 0);
      }
      setDraft(cached); setReady(true);
    })().catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [id, uid, section]);
  useEffect(() => {
    if (!ready || !dirty || saved.current) return;
    writeLocal(uid, section, { form, revision, savedAt: new Date().toISOString() }, scope).catch(() =>
      setError("입력 초안을 기기에 보관하지 못했습니다. 저장 공간을 확인해 주세요."));
  }, [form, revision, ready, dirty, uid, section]);
  useEffect(() => {
    let active = true;
    if (!form.image) { setPreview(null); return; }
    imageDataUri(form.image).then((uri) => { if (active) setPreview(uri); }).catch(() => { if (active) setPreview(null); });
    return () => { active = false; };
  }, [form.image]);
  const back = () => {
    if (busy || processing || saving.current || imagePending.current) return;
    setStepError(""); setSaveError("");
    if (step > 1) setStep(step - 1);
    else navigation.goBack();
  };
  useEffect(() => {
    if (!BackHandler?.addEventListener) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (camera || smart) return false;
      if (busy || processing || saving.current || imagePending.current) return true;
      if (step > 1) { back(); return true; }
      return false;
    });
    return () => sub.remove();
  }, [step, busy, processing, camera, smart]);
  const next = () => {
    if (!ready || busy || processing) return;
    setStepError(""); setSaveError("");
    if (step === 1) { setStep(2); return; }
    try {
      const value = normaliseCoupon({ ...prepareCatalogueForm(form), conditions: "", sourceUrl: "", image: null });
      if (!value.expiryDay) throw new Error("만료일을 입력해 주세요 (YYYY-MM-DD).");
      if (value.kind === "voucher") barcodeSvg(value.barcodeNumber, value.barcodeType);
      setStep(3);
      if (form.conditions || form.sourceUrl || form.image) setExtrasOpen(true);
    } catch (e) { setStepError(e.message); }
  };
  const change = (field, value) => { setDirty(true); setForm((current) => ({ ...current, [field]: value })); };
  const changeFields = (fields) => { setDirty(true); setForm((current) => ({ ...current, ...fields })); };
  const applyText = () => {
    const parsed = parseVoucherText(text);
    const fields = {};
    if (parsed.brand && !form.catalogue) fields.brand = parsed.brand;
    fields.catalogueSuggestionText = text;
    if (parsed.barcodeNumber) { fields.barcodeNumber = parsed.barcodeNumber; fields.barcodeType = "code128"; }
    if (parsed.expiryDate) fields.expiryDay = toDay(parsed.expiryDate);
    changeFields(fields); setSmart(false); setStep(2); setStepError("");
    if (!parsed.brand && !parsed.barcodeNumber && !parsed.expiryDate) Alert.alert("분석 결과", "자동으로 추출하지 못했습니다. 원본을 확인해 직접 입력해 주세요.");
  };
  const openScanner = async () => {
    if (Platform.OS === "web") return Alert.alert("안내", "웹에서는 바코드를 직접 입력하거나 원본 이미지를 보관해 주세요.");
    if (!permission?.granted && !(await requestPermission()).granted) return Alert.alert("권한 필요", "카메라 접근 권한을 확인해 주세요.");
    scanned.current = false; setCamera(true);
  };
  const scan = ({ data, type }) => {
    if (scanned.current) return;
    scanned.current = true; setCamera(false);
    if (!BARCODE_TYPES.includes(type)) return Alert.alert("바코드 종류", "지원하지 않는 종류입니다. 원본을 보관해 주세요.");
    changeFields({ barcodeNumber: String(data), barcodeType: type }); setStep(2); setStepError("");
  };
  const pickImage = async (analyse = true) => {
    if (imagePending.current) return;
    imagePending.current = true;
    setProcessing(true); setError("");
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: false, quality: 1 });
      if (result.canceled) return;
      assertWalletScope(scope);
      const asset = result.assets[0];
      const image = await retainImage(asset);
      change("image", image);
      if (!analyse) return;
      try { setText(await recogniseImage(asset.uri)); setSmart(true); }
      catch (e) { setError(e.message); }
    } catch (e) { setError(e.message); }
    finally { imagePending.current = false; setProcessing(false); }
  };
  const save = async () => {
    if (saving.current || !ready || processing || step !== 3) return;
    saving.current = true; setBusy(true); setError(""); setSaveError("");
    try {
      if (uid !== auth.currentUser?.uid) throw new Error("계정이 변경됐습니다.");
      assertWalletScope(scope);
      const data = normaliseCoupon(prepareCatalogueForm(form));
      if (!data.expiryDay) throw new Error("유효한 만료일을 입력해 주세요 (YYYY-MM-DD).");
      if (data.kind === "voucher") barcodeSvg(data.barcodeNumber, data.barcodeType);
      // Persist a final recovery draft before attempting the network write.
      await writeLocal(uid, section, { form, revision, savedAt: new Date().toISOString() }, scope);
      assertWalletScope(scope);
      const uploaded = await uploadOriginal(data.image);
      assertWalletScope(scope);
      if (uid !== auth.currentUser?.uid) throw new Error("계정이 변경됐습니다.");
      if (id) await updateCoupon(id, { ...data, image: uploaded.image }, revision);
      else await addCoupon({ ...data, image: uploaded.image });
      assertWalletScope(scope);
      if (uid !== auth.currentUser?.uid) throw new Error("계정이 변경됐습니다.");
      saved.current = true;
      if (data.catalogue?.brandId) {
        try { await rememberBrand(uid, data.catalogue.brandId); }
        catch { Alert.alert("저장 완료", "쿠폰은 저장됐지만 최근 선택 브랜드를 기기에 보관하지 못했습니다."); }
      }
      try { await writeLocal(uid, section, null, scope); }
      catch { Alert.alert("저장 완료", "쿠폰은 저장됐지만 기기 초안을 정리하지 못했습니다. 같은 쿠폰은 중복 등록되지 않습니다."); }
      assertWalletScope(scope);
      if (uploaded.localOnly) Alert.alert(scope.walletId ? "사진 원본은 별도 보관" : "원본은 이 기기에 보관됨", scope.walletId
        ? "쿠폰은 저장됐습니다. Drive 원본 보관은 아직 완료되지 않았습니다. 사진을 등록한 기기에서 쿠폰함 관리에서 Drive를 열어 원본 업로드를 다시 시도해 주세요. 등록한 기기의 원본은 유지됩니다."
        : "쿠폰은 저장됐습니다. 원본 이미지의 클라우드 보관은 확인하지 못했습니다. 쿠폰함 관리에서 이미지 포함 JSON 백업을 별도로 저장해 주세요.");
      navigation.goBack();
    } catch (e) { setSaveError(e.message); }
    finally { saving.current = false; setBusy(false); }
  };
  const remaining = daysRemaining(form.expiryDay, now);
  // Drafts store UTC ISO timestamps; show them in the device's local time.
  const draftSavedAt = toDate(draft?.savedAt)?.toLocaleString("ko-KR");
  const sections = ["등록 방법", "쿠폰 정보", "등록 확인"];
  const locked = busy || processing || !ready;
  return <SafeAreaView style={journey.page}>
    <View style={journey.top}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="뒤로" disabled={busy || processing} style={journey.back} onPress={back}>
        <Text style={journey.backText}>‹</Text>
      </TouchableOpacity>
      <Text style={journey.headerTitle}>{id ? "쿠폰 수정" : "쿠폰 추가"}</Text>
      <Text style={journey.stepCounter}>{step} / 3</Text>
    </View>
    <View style={journey.progress} accessibilityLabel={`3단계 중 ${step}단계`}>
      {sections.map((name, index) => <View key={name} style={[journey.segment, index < step && journey.segmentActive]} />)}
    </View>
    <ScrollView key={step} keyboardShouldPersistTaps="handled" contentContainerStyle={journey.content}>
      <Text accessibilityRole="header" style={journey.title}>{sections[step - 1]}</Text>
      {!ready && !error && <ActivityIndicator color={quiet.primary} />}
      {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
      {draft && <View style={journey.notice}>
        <Text style={journey.label}>작성 중이던 쿠폰이 있어요.</Text>
        {draftSavedAt && <Text style={ui.note}>{draftSavedAt} 저장</Text>}
        <Button label="이어서 작성" secondary disabled={busy} onPress={() => {
          setForm({ ...initialForm(), ...draft.form }); setRevision(draft.revision || 0);
          setDirty(true); setDraft(null); setStep(2); setStepError("");
        }} />
      </View>}
      {step === 1 && <>
        <Text style={journey.label}>쿠폰 종류</Text>
        <View style={journey.choiceStack}>
          {[
            ["voucher", "바코드 및 QR 쿠폰"],
            ["external", "앱 전용 혜택"],
          ].map(([key, title]) => <TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{selected:form.kind===key}} disabled={locked} onPress={() => change("kind", key)} style={[journey.option, form.kind === key && journey.optionSelected]}>
            <View style={journey.optionContent}><Text style={journey.optionTitle}>{title}</Text></View>
            <View style={[journey.radio, form.kind === key && journey.radioSelected]}>{form.kind === key && <View style={journey.radioDot} />}</View>
          </TouchableOpacity>)}
        </View>
        <Text style={journey.label}>추가 방법</Text>
        <View style={journey.methodList}>
          {[
            [processing ? "사진 읽는 중…" : "사진에서 읽기", pickImage],
            ...(form.kind === "voucher" ? [["바코드 스캔", openScanner]] : []),
            ["문자 붙여넣기", () => setSmart(true)],
          ].map(([title,onPress]) => <TouchableOpacity key={title} accessibilityRole="button" disabled={locked} style={journey.method} onPress={onPress}>
            <View style={journey.optionContent}><Text style={journey.optionTitle}>{title}</Text></View>
            <Text style={journey.chevron}>›</Text>
          </TouchableOpacity>)}
        </View>
      </>}
      {step === 2 && <>
        <Field label={form.kind === "external" ? "혜택 이름" : "쿠폰 이름"} value={form.brand} placeholder="예: 스타벅스 아메리카노" onChangeText={(v) => change("brand", v)} maxLength={200} editable={ready && !busy} />
        <BrandPicker form={form} onChange={changeFields} uid={uid} disabled={locked} compact />
        {form.kind === "voucher" ? <>
          <Field label={form.barcodeType === "qr" ? "QR 내용" : "바코드 번호"} labelAccessory={<TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:typeOpen}} style={journey.textAction} onPress={() => setTypeOpen(!typeOpen)}><Text style={journey.actionText}>{form.barcodeType.toUpperCase()} {typeOpen ? "▴" : "▾"}</Text></TouchableOpacity>} value={form.barcodeNumber} placeholder="쿠폰에 적힌 번호" onChangeText={(v) => change("barcodeNumber", v)}
            autoCapitalize="none" autoCorrect={false} maxLength={4096} multiline={form.barcodeType === "qr"} editable={ready && !busy} />
          {typeOpen && <Choices options={BARCODE_TYPES.map((t) => [t, t.toUpperCase()])} value={form.barcodeType} onChange={(v) => {change("barcodeType", v);setTypeOpen(false);}} disabled={locked} />}
          <Text style={ui.note}>공백과 하이픈도 그대로 입력해 주세요.</Text>
        </> : <>
          <Text style={journey.label}>사용할 앱</Text>
          <Choices options={Object.entries(PROVIDERS).map(([key,p]) => [key,p.label])} value={form.provider} onChange={(provider) => changeFields({provider,sourceUrl:PROVIDERS[provider].url})} disabled={locked}/>
          <Text style={ui.note}>결제와 사용 여부는 원래 앱에서 확인해 주세요.</Text>
        </>}
        <Field label="만료일" value={form.expiryDay} onChangeText={(v) => change("expiryDay", v)} placeholder="YYYY-MM-DD" maxLength={10} editable={ready && !busy} />
        {(remaining !== null || !!form.expiryDay) && <Text style={remaining === null || remaining < 0 ? ui.error : ui.note}>{remaining === null ? "날짜를 확인해 주세요." : remaining < 0 ? "만료된 쿠폰은 보관용으로 등록할 수 있어요." : remaining === 0 ? "오늘까지" : `${remaining}일 남음`}</Text>}
        <View style={ui.row}>{[7,30,90,365].map((days) => <Button key={days} label={`${days}일 후`} secondary disabled={locked} onPress={() => {
          const d = new Date(); d.setDate(d.getDate() + days); change("expiryDay", toDay(d));
        }} />)}</View>
      </>}
      {step === 3 && <>
        <View style={journey.review}>
          <Text style={journey.reviewTitle}>{displayCouponTitle(form)}</Text>
          <View style={journey.reviewRow}><Text style={ui.note}>만료일</Text><Text style={journey.label}>{form.expiryDay}</Text></View>
          {form.kind === "voucher" ? <>
            <BarcodeRenderer value={form.barcodeNumber} type={form.barcodeType} height={82} />
            <Text selectable style={journey.reviewNumber}>{form.barcodeNumber}</Text>
          </> : <View style={journey.reviewRow}><Text style={ui.note}>사용할 앱</Text><Text style={journey.label}>{PROVIDERS[form.provider]?.label || "기타"}</Text></View>}
        </View>
        <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:extrasOpen}} onPress={() => setExtrasOpen(!extrasOpen)} style={journey.method}>
          <View style={journey.optionContent}><Text style={journey.optionTitle}>추가 정보 (선택)</Text></View>
          <Text style={journey.chevron}>{extrasOpen ? "⌄" : "›"}</Text>
        </TouchableOpacity>
        {extrasOpen && <>
          <Field label="메모 및 사용 방법" value={form.conditions} onChangeText={(v) => change("conditions", v)} multiline maxLength={5000} editable={ready && !busy} />
          <Field label="공식 안내 링크" value={form.sourceUrl} onChangeText={(v) => change("sourceUrl", v)} autoCapitalize="none" autoCorrect={false} editable={ready && !busy} />
          {preview && <View style={journey.notice}><Image source={{uri:preview}} resizeMode="contain" style={{height:180,width:"100%"}}/>
            <Button label="사진 첨부 해제" secondary disabled={busy} onPress={() => change("image",null)} /><Text style={ui.note}>이미 보관한 원본은 지우지 않아요.</Text></View>}
          {!!form.image && !preview && <Text style={ui.note}>원본 미리보기를 불러오지 못했어요. 첨부 참조는 유지돼요.</Text>}
          {!form.image && <TouchableOpacity accessibilityRole="button" disabled={locked} style={journey.textAction} onPress={() => pickImage(false)}><Text style={journey.actionText}>사진 첨부</Text></TouchableOpacity>}
        </>}
      </>}
    </ScrollView>
    <View style={journey.footer}>
      {!!stepError && <Text accessibilityRole="alert" style={ui.error}>{stepError}</Text>}
      {!!saveError && <Text accessibilityRole="alert" style={ui.error}>{saveError}</Text>}
      <View style={journey.footerRow}>
        {step > 1 && <TouchableOpacity accessibilityRole="button" disabled={busy || processing} style={journey.previous} onPress={back}><Text style={journey.actionText}>이전</Text></TouchableOpacity>}
        <View style={{flex:1}}><Button label={step === 3 ? (busy ? "저장 중…" : id ? "변경 저장" : "쿠폰 등록") : step === 1 ? "직접 입력" : "다음"} disabled={locked} onPress={step === 3 ? save : next}/></View>
      </View>
    </View>
    <Modal visible={camera} onRequestClose={() => setCamera(false)}>
      <View style={{ flex: 1, backgroundColor: "black" }}>
        {camera && <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: BARCODE_TYPES }} onBarcodeScanned={scan} />}
        <View style={{ padding: 40 }}><Button label="스캔 닫기" onPress={() => setCamera(false)} /></View>
      </View>
    </Modal>
    <Modal visible={smart} transparent animationType="fade" onRequestClose={() => setSmart(false)}>
      <View style={{ flex: 1, backgroundColor: "#0008", justifyContent: "center", padding: 20 }}>
        <View style={ui.card}><Text style={ui.heading}>읽어 온 내용 확인</Text>
          <Text style={ui.note}>바코드와 만료일은 원본과 비교해 주세요.</Text>
          <Field label="쿠폰 내용" value={text} onChangeText={setText} multiline />
          <Button label="입력란에 채우기" onPress={applyText} /><Button label="닫기" secondary onPress={() => setSmart(false)} />
        </View>
      </View>
    </Modal>
  </SafeAreaView>;
}

const makeStyles = (quiet) => StyleSheet.create({
  page:{flex:1,backgroundColor:quiet.surface},
  top:{flexDirection:"row",alignItems:"center",paddingHorizontal:16,minHeight:56,gap:12},
  back:{width:48,height:48,justifyContent:"center",alignItems:"flex-start"},
  backText:{fontSize:34,color:quiet.ink,lineHeight:40,fontWeight:"400"},
  headerTitle:{fontSize:17,fontWeight:"700",color:quiet.ink,flex:1,textAlign:"center"},
  stepCounter:{fontSize:14,color:quiet.muted,width:48,textAlign:"right",fontWeight:"600"},
  progress:{flexDirection:"row",gap:5,paddingHorizontal:20,paddingVertical:6},
  segment:{height:3,flex:1,borderRadius:2,backgroundColor:quiet.border},
  segmentActive:{backgroundColor:quiet.primary},
  content:{width:"100%",maxWidth:520,alignSelf:"center",paddingHorizontal:20,paddingTop:20,paddingBottom:24,gap:16},
  title:{fontSize:30,fontWeight:"700",color:quiet.ink,marginBottom:4},
  label:{fontSize:16,fontWeight:"600",color:quiet.ink},
  choiceStack:{gap:8},
  option:{minHeight:56,flexDirection:"row",alignItems:"center",gap:12,padding:14,borderWidth:1,borderColor:quiet.border,borderRadius:12},
  optionSelected:{borderColor:quiet.primary,backgroundColor:quiet.subtle},
  optionContent:{flex:1,minWidth:0,gap:3},
  optionTitle:{fontSize:16,fontWeight:"600",color:quiet.ink},
  radio:{width:22,height:22,borderRadius:11,borderWidth:1.5,borderColor:quiet.muted,alignItems:"center",justifyContent:"center"},
  radioSelected:{borderColor:quiet.primary},
  radioDot:{width:12,height:12,borderRadius:6,backgroundColor:quiet.primary},
  methodList:{borderTopWidth:1,borderTopColor:quiet.border},
  method:{flexDirection:"row",gap:10,alignItems:"center",paddingVertical:10,minHeight:52,borderBottomWidth:1,borderBottomColor:quiet.border},
  chevron:{fontSize:25,color:quiet.muted,lineHeight:28},
  fieldHeader:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},
  textAction:{minHeight:44,alignSelf:"flex-start",justifyContent:"center"},
  actionText:{fontSize:15,fontWeight:"600",color:quiet.primary},
  review:{padding:18,borderWidth:1,borderColor:"#DCDDE0",borderRadius:18,gap:14,backgroundColor:quiet.surface},
  reviewTitle:{fontSize:22,fontWeight:"700",color:quiet.ink},
  reviewRow:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:8},
  reviewNumber:{fontSize:16,color:quiet.ink,textAlign:"center",fontWeight:"600"},
  notice:{backgroundColor:quiet.canvas,borderRadius:12,padding:14,gap:8},
  footer:{width:"100%",maxWidth:520,alignSelf:"center",paddingHorizontal:20,paddingVertical:12,borderTopWidth:1,borderTopColor:quiet.border,gap:8,backgroundColor:quiet.surface},
  footerRow:{flexDirection:"row",alignItems:"center",gap:12},
  previous:{minWidth:88,minHeight:48,justifyContent:"center",alignItems:"center",borderWidth:1,borderColor:quiet.border,borderRadius:12},
});
