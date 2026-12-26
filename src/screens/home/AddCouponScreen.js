import { useThemedStyles } from "../../components/WalletThemeContext";
import React, { useEffect, useRef, useState } from "react";
import { View, Modal, StyleSheet, Image, ActivityIndicator, Platform, ScrollView, TouchableOpacity, BackHandler } from "react-native";
import { WalletText as Text } from "../../components/WalletTypography";
import { SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { Field, Button, Choices, useWalletUi } from "../../components/WalletUi";
import CouponPass from "../../components/CouponPass";
import BarcodeFullscreen from "../../components/BarcodeFullscreen";
import BarcodeNumberField from "../../components/BarcodeNumberField";
import BrandPicker from "../../components/BrandPicker";
import WalletIcon from "../../components/WalletIcon";
import { catalogueTitle, displayCouponTitle, isAutomaticCatalogueTitle } from "../../utils/couponTitle";
import { prepareCatalogueForm } from "../../utils/catalogueForm";
import { catalogueSuggestions, matchOcrCatalogue, selectionMetadata } from "../../utils/brandCatalogue";
import { rememberBrand } from "../../services/brandPreferences";
import { addCoupon, getCoupon, updateCoupon } from "../../services/firestoreService";
import { auth } from "../../services/firebase";
import { getWalletScope, assertWalletScope } from "../../services/walletSession";
import { readLocal, writeLocal } from "../../services/localRecovery";
import { retainImage, imageDataUri, uploadOriginal } from "../../services/imageService";
import { recogniseImage } from "../../services/ocrService";
import { parseVoucherText, extractVoucherFaceValue, extractVoucherName, extractBarcodeType } from "../../utils/voucherParser";
import { toDate, toDay, daysRemaining } from "../../utils/dateUtils";
import { BARCODE_TYPES, PROVIDERS, normaliseCoupon } from "../../utils/couponModel";
import { validateCouponDraft } from "../../utils/couponDraft";
import { barcodeSvg } from "../../utils/barcodes";
import { Alert } from "../../utils/feedback";
import useCalendarClock from "../../hooks/useCalendarClock";

// New coupons start without an expiry date: a guessed default would be saved
// silently whenever the printed date was overlooked.
const initialForm = () => ({ kind: "voucher", brand: "", barcodeNumber: "", barcodeType: "code128", barcodeGrouping: false, expiryDay: "",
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
  const [importNotice, setImportNotice] = useState("");
  const [originalOpen, setOriginalOpen] = useState(false);
  const [reviewBarcodeOpen, setReviewBarcodeOpen] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const saving = useRef(false);
  const imagePending = useRef(false);
  const scanned = useRef(false);
  const saved = useRef(false);
  const now = useCalendarClock();
  useEffect(() => {
    let active = true;
    saved.current = false;
    setReady(false); setDirty(false); setDraft(null); setRevision(0); setForm(initialForm()); setSaveError(""); setStepError(""); setStep(id ? 2 : 1); setTypeOpen(false); setExtrasOpen(false); setImportNotice(""); setOriginalOpen(false); setReviewBarcodeOpen(false);
    (async () => {
      const record = id ? await getCoupon(id) : null;
      const cached = validateCouponDraft(await readLocal(uid, section, null, scope));
      if (!active) return;
      if (record) {
        setForm({ ...initialForm(), ...record, barcodeGrouping: record.barcodeGrouping ?? true, brand: displayCouponTitle(record), expiryDay: toDay(record.expiryDay || record.expiryDate) || "" });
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
    setPreview(null);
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
      if (camera || originalOpen || reviewBarcodeOpen) return false;
      if (busy || processing || saving.current || imagePending.current) return true;
      if (step > 1) { back(); return true; }
      return false;
    });
    return () => sub.remove();
  }, [step, busy, processing, camera, originalOpen, reviewBarcodeOpen]);
  const next = () => {
    if (!ready || busy || processing || draft) return;
    setStepError(""); setSaveError("");
    if (step === 1) { setStep(2); return; }
    try {
      const value = normaliseCoupon({ ...prepareCatalogueForm(form), conditions: "", sourceUrl: "", image: null });
      if (!value.expiryDay) throw new Error("만료일을 입력해 주세요 (YYYY-MM-DD).");
      if (value.kind === "voucher") barcodeSvg(value.barcodeNumber, value.barcodeType);
      setStep(3);
      if (form.conditions || form.sourceUrl) setExtrasOpen(true);
    } catch (e) { setStepError(e.message); }
  };
  const change = (field, value) => { setDirty(true); setForm((current) => ({ ...current, [field]: value })); };
  const changeFields = (fields) => { setDirty(true); setForm((current) => ({ ...current, ...fields })); };
  // Fill editable fields directly. A new import must not silently overwrite
  // values typed or scanned on an earlier visit to this step.
  const applyRecognisedText = (input) => {
    const raw = typeof input === "string" ? input : "";
    const parsed = parseVoucherText(raw);
    const fields = { catalogueSuggestionText: raw };
    const recognisedName = extractVoucherName(raw);
    if (parsed.brand && !form.catalogue && !form.brand) {
      const match = !form.catalogueManual && matchOcrCatalogue(raw, parsed.brand);
      if (match) {
        // Brand-only recognition does not guess the benefit type, amount or
        // variant. A recognised product is an editable selection, not a sale.
        const faceValue = !match.product && !match.ambiguousProducts ? extractVoucherFaceValue(raw) : null;
        const explicitProduct = recognisedName && faceValue === null && !match.ambiguousProducts;
        const product = match.product;
        const metadata = selectionMetadata(match.brand, product, null, product || explicitProduct ? "product" : faceValue !== null ? "monetary" : null);
        if (explicitProduct && (!product || recognisedName !== product.name)) {
          // Keep a printed name (including printed options) instead of silently
          // replacing it with an incomplete catalogue match.
          metadata.productId = null;
          metadata.snapshot.productName = recognisedName;
        }
        if (faceValue !== null) metadata.money = { currency: "KRW", faceValue, balanceMode: "manual" };
        fields.catalogue = metadata;
        fields.brand = catalogueTitle(metadata);
        fields.catalogueSuggestionText = match.ambiguousProducts ? raw : "";
      } else if (new Set(catalogueSuggestions(raw, Infinity).map(({brand}) => brand.id)).size <= 1) {
        const faceValue = extractVoucherFaceValue(raw);
        if (!form.catalogueManual) {
          fields.catalogue = { schemaVersion: 1, benefitType: faceValue !== null ? "monetary" : recognisedName ? "product" : null,
            snapshot: { brandName: parsed.brand, productName: faceValue === null ? recognisedName || "" : "" },
            ...(faceValue !== null ? { money: { currency: "KRW", faceValue, balanceMode: "manual" } } : {}) };
          fields.brand = catalogueTitle(fields.catalogue);
        } else fields.brand = recognisedName || parsed.brand;
      }
    }
    if (!form.brand && !fields.brand && recognisedName) fields.brand = recognisedName;
    if (form.kind === "voucher" && parsed.barcodeNumber && !form.barcodeNumber) {
      fields.barcodeNumber = parsed.barcodeNumber;
      const printedType = extractBarcodeType(raw);
      fields.barcodeType = "code128";
      if (printedType) {
        try { barcodeSvg(parsed.barcodeNumber, printedType); fields.barcodeType = printedType; }
        catch { /* Keep a valid default; the user can inspect the original. */ }
      }
    }
    if (parsed.expiryDate && !form.expiryDay) fields.expiryDay = toDay(parsed.expiryDate);
    const filled = Object.keys(fields).some((key) => key !== "catalogueSuggestionText");
    const hasExisting = !!(form.brand || form.barcodeNumber || form.expiryDay);
    const notice = filled ? "인식 결과"
      : hasExisting ? "기존 정보 유지" : "인식 실패: 직접 입력";
    changeFields(fields); setStep(2); setStepError(""); setError("");
    setImportNotice(notice);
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
    changeFields({ barcodeNumber: String(data), barcodeType: type }); setStep(2); setStepError(""); setImportNotice("바코드 인식 결과");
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
      let recognised;
      try { recognised = await recogniseImage(asset.uri); }
      catch {
        assertWalletScope(scope);
        setImportNotice("인식 실패: 직접 입력");
        setStep(2); setStepError(""); return;
      }
      assertWalletScope(scope);
      applyRecognisedText(recognised);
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
      if (uploaded.localOnly) Alert.alert(scope.walletId ? "사진 원본은 별도 보관" : "사진은 이 기기에만 저장됨", (scope.walletId
        ? "쿠폰은 저장됐습니다. Drive 원본 보관은 아직 완료되지 않았습니다. 사진을 등록한 기기에서 쿠폰함 관리에서 Drive를 열어 원본 업로드를 다시 시도해 주세요. 등록한 기기의 원본은 유지됩니다."
        : "쿠폰은 등록됐어요. 사진은 이 기기에만 저장됐어요. 쿠폰 수정에서 다시 저장하거나 이미지 포함 백업을 만들어 주세요.") + (uploaded.failureCode ? `\n오류 코드: ${uploaded.failureCode}` : ""));
      navigation.goBack();
    } catch (e) { setSaveError(e.message); }
    finally { saving.current = false; setBusy(false); }
  };
  const discardDraft = () => Alert.alert("초안을 삭제할까요?", "작성 중이던 내용만 삭제돼요. 등록한 쿠폰은 그대로예요.", [
    { text: "취소", style: "cancel" },
    { text: "삭제", style: "destructive", onPress: async () => {
      setBusy(true);
      try { assertWalletScope(scope); await writeLocal(uid, section, null, scope); assertWalletScope(scope); setDraft(null); }
      catch (e) { setError(e.message); }
      finally { setBusy(false); }
    } },
  ]);
  const remaining = daysRemaining(form.expiryDay, now);
  // Drafts store UTC ISO timestamps; show them in the device's local time.
  const draftSavedAt = toDate(draft?.savedAt)?.toLocaleString("ko-KR");
  const sections = ["등록 방법", "쿠폰 정보", "등록 확인"];
  const locked = busy || processing || !ready || !!draft;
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
        <TouchableOpacity accessibilityRole="button" disabled={busy} style={journey.textAction} onPress={discardDraft}><Text style={ui.error}>초안 삭제</Text></TouchableOpacity>
      </View>}
      {step === 1 && !draft && <>
        <View style={journey.kindGroup}>
          <Text accessibilityRole="header" style={journey.sectionLabel}>쿠폰 종류</Text>
          <View style={journey.choiceStack}>
            {[
              ["voucher", "바코드/QR 쿠폰"],
              ["external", "앱 전용 혜택"],
            ].map(([key, title]) => <TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{selected:form.kind===key}} disabled={locked} onPress={() => change("kind", key)} style={[journey.option, form.kind === key && journey.optionSelected]}>
              <Text style={[journey.kindTitle, form.kind === key && journey.kindTitleSelected]}>{title}</Text>
            </TouchableOpacity>)}
          </View>
          {form.kind === "external" && <Text style={ui.note}>바코드 없이 해당 앱에서 사용하는 혜택</Text>}
        </View>
        <View style={journey.methodGroup}>
          <Text accessibilityRole="header" style={journey.sectionLabel}>추가 방법</Text>
          <View style={journey.methodList}>
            {[
              ["photo", processing ? "사진 읽는 중…" : "사진에서 읽기", pickImage],
              ...(form.kind === "voucher" ? [["scan", "바코드 스캔", openScanner]] : []),
              ["edit", "직접 입력", next],
            ].map(([icon,title,onPress], index) => <TouchableOpacity key={icon} accessibilityRole="button" accessibilityState={{disabled:locked}} disabled={locked} style={[journey.methodChoice, index > 0 && journey.methodDivider, locked && {opacity:0.5}]} onPress={onPress}>
              <WalletIcon name={icon} color={quiet.muted} size={23}/>
              <Text style={journey.methodTitle}>{title}</Text>
              <WalletIcon name="chevron" color={quiet.muted} size={16}/>
            </TouchableOpacity>)}
          </View>
        </View>
      </>}
      {step === 2 && !draft && <>
        {!!importNotice && <View style={journey.importNotice} accessibilityLiveRegion="polite">
          <Text style={[journey.importTitle,importNotice.startsWith("인식 실패") && ui.error]}>{importNotice}</Text>
          {!!preview && <TouchableOpacity accessibilityRole="button" onPress={() => setOriginalOpen(true)} style={journey.textAction}><Text style={journey.actionText}>원본 보기</Text></TouchableOpacity>}
        </View>}
        {!importNotice && !!preview && <TouchableOpacity accessibilityRole="button" onPress={() => setOriginalOpen(true)} style={journey.textAction}><Text style={journey.actionText}>원본 보기</Text></TouchableOpacity>}
        <BrandPicker form={form} onChange={changeFields} uid={uid} disabled={locked} compact />
        {!form.catalogue && <Field label={form.kind === "external" ? "혜택 이름" : "상품명"} value={form.brand} placeholder={form.kind === "external" ? "혜택 이름 입력" : "상품명 입력"} onChangeText={(v) => change("brand", v)} maxLength={200} editable={!locked} />}
        {form.kind === "voucher" ? <>
          <BarcodeNumberField type={form.barcodeType} value={form.barcodeNumber} grouping={form.barcodeGrouping === true} onToggleGrouping={(enabled) => change("barcodeGrouping", enabled)}
            labelAccessory={<TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:typeOpen}} disabled={locked} style={journey.textAction} onPress={() => setTypeOpen(!typeOpen)}><Text style={journey.actionText}>{typeOpen ? "형식 접기" : "바코드 형식 변경"}</Text></TouchableOpacity>}
            onChange={(v) => change("barcodeNumber", v)} disabled={locked} />
          {typeOpen && <><Text style={ui.note}>스캔한 바코드는 원래 형식을 유지해요. 다를 때만 변경하세요.</Text><Choices options={BARCODE_TYPES.map((t) => [t, t === "code128" ? "Code 128 (기본)" : t === "qr" ? "QR" : t.replace("_", "-").toUpperCase()])} value={form.barcodeType} onChange={(v) => {change("barcodeType", v);setTypeOpen(false);}} disabled={locked} /></>}
        </> : <>
          <Text style={journey.label}>사용할 앱</Text>
          <Choices options={Object.entries(PROVIDERS).map(([key,p]) => [key,p.label])} value={form.provider} onChange={(provider) => changeFields({provider,sourceUrl:PROVIDERS[provider].url})} disabled={locked}/>
          <Text style={ui.note}>결제와 사용 여부는 원래 앱에서 확인해 주세요.</Text>
        </>}
        <Field label="만료일" value={form.expiryDay} onChangeText={(v) => change("expiryDay", v)} placeholder="YYYY-MM-DD" maxLength={10} editable={ready && !busy} />
        {(remaining !== null || !!form.expiryDay) && <Text style={remaining === null || remaining < 0 ? ui.error : ui.note}>{remaining === null ? "날짜를 확인해 주세요." : remaining < 0 ? "만료된 쿠폰은 보관용으로 등록할 수 있어요." : remaining === 0 ? "오늘까지" : `${remaining}일 남음`}</Text>}
        {(!importNotice || remaining === null) && <View style={ui.row}>{[7,30,90,365].map((days) => <Button key={days} label={`${days}일 후`} secondary disabled={locked} onPress={() => {
          const d = new Date(); d.setDate(d.getDate() + days); change("expiryDay", toDay(d));
        }} />)}</View>}
      </>}
      {step === 3 && <>
        <CouponPass coupon={{...form,brand:form.brand || catalogueTitle(form.catalogue)}} now={now}
          onExpand={() => setReviewBarcodeOpen(true)} />
        <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:extrasOpen}} onPress={() => setExtrasOpen(!extrasOpen)} style={journey.method}>
          <View style={journey.optionContent}><Text style={journey.optionTitle}>추가 정보 (선택)</Text></View>
          <Text style={journey.chevron}>{extrasOpen ? "⌄" : "›"}</Text>
        </TouchableOpacity>
        {extrasOpen && <>
          {!!form.catalogue && <Field label="쿠폰 이름 (선택)" value={form.brand}
            placeholder={catalogueTitle(form.catalogue)} onChangeText={(v) => change("brand", v)}
            onBlur={() => { if (!form.brand.trim()) change("brand", catalogueTitle(form.catalogue)); }}
            labelAccessory={!isAutomaticCatalogueTitle(form.brand, form.catalogue) && <TouchableOpacity accessibilityRole="button" disabled={locked} style={journey.textAction} onPress={() => change("brand", catalogueTitle(form.catalogue))}><Text style={journey.actionText}>자동 이름 사용</Text></TouchableOpacity>}
            maxLength={200} editable={!locked} />}
          <Field label="메모 및 사용 방법" value={form.conditions} onChangeText={(v) => change("conditions", v)} multiline maxLength={5000} editable={ready && !busy} />
          <Field label="공식 안내 링크" value={form.sourceUrl} onChangeText={(v) => change("sourceUrl", v)} autoCapitalize="none" autoCorrect={false} editable={ready && !busy} />
          {preview && <View style={journey.notice}><Image source={{uri:preview}} resizeMode="contain" style={{height:180,width:"100%"}}/>
            <Button label="사진 첨부 해제" secondary disabled={busy} onPress={() => change("image",null)} /><Text style={ui.note}>이미 보관한 원본은 지우지 않아요.</Text></View>}
          {!!form.image && !preview && <Text style={ui.note}>원본 미리보기를 불러오지 못했어요. 첨부 참조는 유지돼요.</Text>}
          {!form.image && <TouchableOpacity accessibilityRole="button" disabled={locked} style={journey.textAction} onPress={() => pickImage(false)}><Text style={journey.actionText}>사진 첨부</Text></TouchableOpacity>}
        </>}
      </>}
    </ScrollView>
    {step > 1 && !draft && <View style={journey.footer}>
      {!!stepError && <Text accessibilityRole="alert" style={ui.error}>{stepError}</Text>}
      {!!saveError && <Text accessibilityRole="alert" style={ui.error}>{saveError}</Text>}
      <View style={journey.footerRow}>
        {step > 1 && <TouchableOpacity accessibilityRole="button" disabled={busy || processing} style={journey.previous} onPress={back}><Text style={journey.actionText}>이전</Text></TouchableOpacity>}
        <View style={{flex:1}}><Button label={step === 3 ? (busy ? "저장 중…" : id ? "변경 저장" : "쿠폰 등록") : "다음"} disabled={locked} onPress={step === 3 ? save : next}/></View>
      </View>
    </View>}
    <Modal visible={reviewBarcodeOpen} onRequestClose={() => setReviewBarcodeOpen(false)}>
      <SafeAreaView style={{flex:1,backgroundColor:"#FFFFFF"}}><BarcodeFullscreen coupon={{...form,brand:form.brand || catalogueTitle(form.catalogue)}} onClose={() => setReviewBarcodeOpen(false)} /></SafeAreaView>
    </Modal>
    <Modal visible={camera} onRequestClose={() => setCamera(false)}>
      <View style={{ flex: 1, backgroundColor: "black" }}>
        {camera && <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: BARCODE_TYPES }} onBarcodeScanned={scan} />}
        <View style={{ padding: 40 }}><Button label="스캔 닫기" onPress={() => setCamera(false)} /></View>
      </View>
    </Modal>
    <Modal visible={originalOpen} onRequestClose={() => setOriginalOpen(false)} animationType="slide">
      <SafeAreaView style={journey.page}>
        <View style={journey.originalHeader}><Text style={journey.headerTitle}>쿠폰 원본</Text>
          <TouchableOpacity accessibilityRole="button" style={journey.textAction} onPress={() => setOriginalOpen(false)}><Text style={journey.actionText}>닫기</Text></TouchableOpacity></View>
        {preview && <Image source={{uri:preview}} resizeMode="contain" style={{flex:1,width:"100%"}} />}
      </SafeAreaView>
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
  kindGroup:{gap:10},
  sectionLabel:{fontSize:19,fontWeight:"700",color:quiet.ink},
  choiceStack:{flexDirection:"row",gap:4,padding:4,backgroundColor:"#F1F3F5",borderRadius:12},
  option:{flex:1,minWidth:0,minHeight:48,alignItems:"center",justifyContent:"center",paddingHorizontal:6,paddingVertical:8,borderRadius:9,borderWidth:1,borderColor:"transparent"},
  optionSelected:{backgroundColor:quiet.surface,borderColor:"#DCDDE0"},
  kindTitle:{fontSize:14,fontWeight:"500",color:quiet.muted,textAlign:"center"},
  kindTitleSelected:{color:quiet.ink,fontWeight:"700"},
  methodGroup:{gap:10,marginTop:12},
  methodList:{borderTopWidth:1,borderBottomWidth:1,borderColor:"#E1E3E6"},
  methodChoice:{flexDirection:"row",alignItems:"center",gap:14,minHeight:60,paddingHorizontal:4,paddingVertical:12},
  methodDivider:{borderTopWidth:1,borderTopColor:"#E1E3E6"},
  methodTitle:{fontSize:16,fontWeight:"400",color:quiet.ink,flex:1},
  optionContent:{flex:1,minWidth:0,gap:3},
  optionTitle:{fontSize:16,fontWeight:"600",color:quiet.ink},
  method:{flexDirection:"row",gap:10,alignItems:"center",paddingVertical:10,minHeight:52,borderBottomWidth:1,borderBottomColor:quiet.border},
  chevron:{fontSize:25,color:quiet.muted,lineHeight:28},
  importNotice:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8,minHeight:44,borderBottomWidth:1,borderBottomColor:"#E1E3E6"},
  importTitle:{fontSize:14,fontWeight:"500",color:quiet.muted,flex:1},
  originalHeader:{flexDirection:"row",alignItems:"center",paddingHorizontal:20,paddingVertical:10,gap:12},
  fieldHeader:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},
  textAction:{minHeight:44,alignSelf:"flex-start",justifyContent:"center"},
  actionText:{fontSize:15,fontWeight:"600",color:quiet.primary},
  notice:{backgroundColor:quiet.canvas,borderRadius:12,padding:14,gap:8},
  footer:{width:"100%",maxWidth:520,alignSelf:"center",paddingHorizontal:20,paddingVertical:12,borderTopWidth:1,borderTopColor:quiet.border,gap:8,backgroundColor:quiet.surface},
  footerRow:{flexDirection:"row",alignItems:"center",gap:12},
  previous:{minWidth:88,minHeight:48,justifyContent:"center",alignItems:"center",borderWidth:1,borderColor:quiet.border,borderRadius:12},
});
