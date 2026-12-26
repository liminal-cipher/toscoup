import { useThemedStyles } from "./WalletThemeContext";
import React, { useEffect, useRef, useState } from "react";
import { View, TouchableOpacity, Linking, StyleSheet, Modal, ScrollView } from "react-native";
import { WalletText as Text } from "./WalletTypography";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Choices, Field, useWalletUi } from "./WalletUi";
import BrandIcon from "./BrandIcon";
import { findBrand, searchCatalogue, catalogueSuggestions } from "../utils/brandCatalogue";
import { matchesSearch } from "../utils/searchText";
import { isAutomaticCatalogueTitle } from "../utils/couponTitle";
import { BENEFITS, chooseCatalogue, chooseBenefit, customProduct, changeMoneyInput, moneyInput, prepareCatalogueForm } from "../utils/catalogueForm";
import { loadBrandPreferences, toggleFavouriteBrand } from "../services/brandPreferences";

export default function BrandPicker({ form, onChange, uid, disabled, compact = false }) {
  const { ui, quiet } = useWalletUi();
  const styles = useThemedStyles(makeStyles, quiet);
  const [expanded, setExpanded] = useState(!compact && !form.catalogue), [query, setQuery] = useState("");
  const [category, setCategory] = useState("all"), [group, setGroup] = useState("all"), [menuQuery, setMenuQuery] = useState("");
  const [preferences, setPreferences] = useState({ favourites: [], recent: [] });
  const [loaded, setLoaded] = useState(false), [pending, setPending] = useState(false), [error, setError] = useState("");
  const [extras, setExtras] = useState(false), [showMenu, setShowMenu] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    loadBrandPreferences(uid).then((value) => { if (alive.current) setPreferences(value); })
      .catch((e) => { if (alive.current) setError(e.message); }).finally(() => { if (alive.current) setLoaded(true); });
    return () => { alive.current = false; };
  }, [uid]);
  const current = form.catalogue, brand = findBrand(current?.brandId);
  useEffect(() => { if (current?.brandId) setExpanded(false); }, [current?.brandId]);
  const product = brand?.products.find((item) => item.id === current?.productId);
  const ids = group === "all" ? null : group === "favourites" ? preferences.favourites : preferences.recent;
  const results = searchCatalogue(query, { category, ids });
  if (group === "recent") results.sort((a, b) => ids.indexOf(a.brand.id) - ids.indexOf(b.brand.id));
  const choose = (selected, menu = null, variantId = null) => {
    let next = chooseCatalogue(form, selected.id, menu?.id, variantId, menu ? "product" : selected.defaultBenefitType);
    if (!current && !menu && next.catalogue.benefitType === "product" && form.brand?.trim() &&
        ![selected.name, ...selected.aliases].some(name => name.trim() === form.brand.trim())) {
      next = customProduct(next, form.brand);
    }
    onChange({ ...next, catalogueSuggestionText: "" });
    setExpanded(false); setMenuQuery(""); setShowMenu(false);
  };
  const favourite = async (id) => {
    if (pending || disabled || !loaded) return;
    setPending(true); setError("");
    try { const value = await toggleFavouriteBrand(uid, id); if (alive.current) setPreferences(value); }
    catch (e) { if (alive.current) setError(e.message); }
    finally { if (alive.current) setPending(false); }
  };
  const star = (item) => {
    const selected = preferences.favourites.includes(item.id);
    return <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${item.name} 즐겨찾기 ${selected ? "제거" : "추가"}`}
      accessibilityState={{ selected, disabled: disabled || pending || !loaded }} disabled={disabled || pending || !loaded}
      onPress={() => favourite(item.id)} style={styles.star}><Text style={{ color: selected ? "#A16207" : "#64748B", fontSize: 24 }}>{selected ? "★" : "☆"}</Text></TouchableOpacity>;
  };
  const amount = (field, value) => onChange(changeMoneyInput(form, field, value));
  let moneyError = "";
  try { prepareCatalogueForm(form); } catch (e) { moneyError = e.message; }
  const suggestions = form.catalogueSuggestionText ? catalogueSuggestions(form.catalogueSuggestionText) : [];
  return <View style={compact ? styles.compact : ui.card}>
    {!compact && <Text accessibilityRole="header" style={ui.heading}>브랜드 선택</Text>}
    {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
    {current && compact ? <>
      <Text style={ui.label}>브랜드</Text>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="브랜드 변경" disabled={disabled} onPress={() => setExpanded(true)} style={styles.autoBrand}>
        <BrandIcon brand={brand || { name: current.snapshot?.brandName }} size={32}/>
        <Text style={styles.autoBrandText}>{current.snapshot?.brandName}</Text>
        <Text style={styles.chevron}>›</Text>
      </TouchableOpacity>
    </> : current && <View style={styles.brandRow}>
      <BrandIcon brand={brand || { name: current.snapshot?.brandName }} />
      <View style={{ flex: 1 }}><Text style={ui.label}>{current.snapshot?.brandName}</Text>
        <Text style={ui.note}>{current.snapshot?.productName || BENEFITS.find(([id]) => id === current.benefitType)?.[1]}</Text></View>
      {brand && star(brand)}<Button label={expanded ? "선택 목록 닫기" : "브랜드 변경"} secondary disabled={disabled} onPress={() => setExpanded(!expanded)} />
    </View>}
    {!current && compact && <><Text style={ui.label}>브랜드 (선택)</Text><TouchableOpacity accessibilityRole="button" style={styles.browse} disabled={disabled} onPress={() => setExpanded(true)}><Text style={ui.note}>브랜드 검색 (선택)</Text><Text style={styles.chevron}>›</Text></TouchableOpacity></>}
    {(expanded || (!compact && !current && !form.catalogueManual)) && <Modal visible animationType="slide" onRequestClose={() => setExpanded(false)}>
      <SafeAreaView style={[ui.page,{backgroundColor:quiet.surface}]}><View style={styles.modalHeader}><Text accessibilityRole="header" style={styles.modalTitle}>브랜드 찾기</Text><Button label="닫기" secondary onPress={() => setExpanded(false)} /></View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalContent}>
      <TouchableOpacity accessibilityRole="button" disabled={disabled} style={styles.manual} onPress={() => {
        onChange({ ...form, brand: current?.benefitType === "product" && isAutomaticCatalogueTitle(form.brand,current) && current.snapshot?.productName ? [current.snapshot.productName,current.snapshot.variantName].filter(Boolean).join(" ") : form.brand,
          catalogue: null, catalogueManual: true, catalogueMoneyInput: null, catalogueSuggestionText: "" }); setExpanded(false);
      }}><Text style={styles.manualText}>직접 입력</Text><Text style={styles.chevron}>›</Text></TouchableOpacity>
      {!!suggestions.length && <View style={ui.group}>
        <Text accessibilityRole="header" style={ui.label}>사진에서 찾은 항목</Text>
        {suggestions.map(({ brand: item, product: menu }) => <TouchableOpacity key={`${item.id}:${menu?.id || "brand"}`} accessibilityRole="button" disabled={disabled}
          style={styles.suggestedRow} onPress={() => choose(item, menu)}>
          <BrandIcon brand={item} size={36}/><Text style={styles.autoBrandText}>{item.name}{menu ? ` ${menu.name}` : ""}</Text><Text style={styles.chevron}>›</Text>
        </TouchableOpacity>)}
      </View>}
      <Field label="브랜드 또는 메뉴 검색" placeholder="폴바셋 룽고, 메가커피, ㅍㅂㅅ" value={query} onChangeText={setQuery} editable={!disabled} />
      <View style={styles.tabs}>{[["all","전체 브랜드"],["favourites","즐겨찾기"],["recent","최근 선택"]].map(([key,label]) => <TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{selected:group===key}} disabled={disabled} style={[styles.tab,group===key&&styles.tabSelected]} onPress={() => setGroup(key)}><Text style={[styles.tabText,group===key&&styles.tabTextSelected]}>{label}</Text></TouchableOpacity>)}</View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>{[["all","모든 분류"],["cafe","카페"],["convenience","편의점"],["dining","외식"],["retail","쇼핑"],["bakery","베이커리"],["dessert","디저트"]].map(([key,label]) => <TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{selected:category===key}} disabled={disabled} style={[styles.category,category===key&&styles.categorySelected]} onPress={() => setCategory(key)}><Text style={[styles.tabText,category===key&&styles.tabTextSelected]}>{label}</Text></TouchableOpacity>)}</ScrollView>
      {!results.length && <Text style={ui.note}>{group === "favourites" ? "해당하는 즐겨찾기가 없어요." : group === "recent" ? "해당하는 최근 선택이 없어요." : "검색 결과가 없어요."}</Text>}
      <View style={styles.grid}>{results.map(({ brand: item, product: menu }) => <View key={`${item.id}:${menu?.id || "brand"}`} style={styles.tile}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={menu ? `${item.name} ${menu.name} 선택` : `${item.name} 선택`}
          accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={() => choose(item, menu)} style={styles.select}>
          <BrandIcon brand={item} size={40} /><View style={{flex:1,minWidth:0,gap:2}}><Text style={ui.label}>{item.name}</Text>{menu && <Text style={ui.note}>{menu.name}</Text>}</View>
        </TouchableOpacity>{!menu && star(item)}
      </View>)}</View>

      </ScrollView></SafeAreaView>
    </Modal>}
    {!compact && !current && form.catalogueManual && <Button label="브랜드 목록에서 선택" secondary disabled={disabled} onPress={() => setExpanded(true)} />}
    {current && <>
      {brand?.family && <Text style={ui.note}>매머드커피와 익스프레스는 구분해 보관합니다. 쿠폰의 사용처를 확인해 주세요.</Text>}
      {!brand && current.brandId && <Text style={ui.note}>현재 목록에 없는 항목입니다. 저장할 때의 이름과 금액은 유지돼요.</Text>}
      <Text style={ui.label}>혜택 유형</Text>
      {compact ? <View style={styles.benefitSegment}>{BENEFITS.map(([key,label]) => <TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{selected:current.benefitType===key}} disabled={disabled} onPress={() => { if (current.benefitType !== key) onChange(chooseBenefit(form,key)); setMenuQuery(""); }} style={[styles.benefitOption,current.benefitType===key&&styles.benefitSelected]}><Text style={[styles.tabText,current.benefitType===key&&styles.tabTextSelected]}>{label}</Text></TouchableOpacity>)}</View>
        : <Choices options={BENEFITS} value={current.benefitType} disabled={disabled} onChange={(type) => { if (current.benefitType !== type) onChange(chooseBenefit(form, type)); setMenuQuery(""); }} />}
      {(current.benefitType === "product" || current.benefitType == null) && <>
        <Field label="상품명" value={current.snapshot?.productName || ""} maxLength={200} editable={!disabled}
          placeholder="상품명 입력" onChangeText={(value) => onChange(customProduct(current.benefitType == null ? chooseBenefit(form, "product") : form, value))}
          labelAccessory={!!brand?.products.length && <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:showMenu}} disabled={disabled} onPress={() => setShowMenu(!showMenu)} style={styles.inlineAction}><Text style={styles.inlineText}>{showMenu ? "메뉴 목록 닫기" : "메뉴 찾기"}</Text></TouchableOpacity>} />
        {(!compact || showMenu) && <><Field label="메뉴 검색" value={menuQuery} onChangeText={setMenuQuery} editable={!disabled} />
        <View style={ui.row}>{brand?.products.filter((p) => p.state === "active" && matchesSearch([p.name, ...p.aliases].join(" "), menuQuery)).map((p) =>
          <Button key={p.id} label={p.name} secondary={p.id !== current.productId} disabled={disabled} onPress={() => choose(brand, p)} />)}</View></>}
        {(extras || !!current.variantId) && !!product?.variants.length && <Choices options={[["", "표기 없음"], ...product.variants.map((v) => [v.id, v.name])]} value={current.variantId || ""} disabled={disabled}
          onChange={(id) => choose(brand, product, id || null)} />}
        {(extras || !!current.snapshot?.variantName) && <Field label="쿠폰에 적힌 추가 옵션" placeholder="예: 라지, 2개 (없으면 비워 두세요)" value={current.snapshot?.variantName || ""} maxLength={200} editable={!disabled}
          onChangeText={(value) => onChange(customProduct(form, value, true))} />}
      </>}
      {current.benefitType === "monetary" && <>
        <Field label="쿠폰 금액 (원)" value={moneyInput(form, "faceValue")} onChangeText={(v) => amount("faceValue", v)} keyboardType="number-pad" maxLength={16} editable={!disabled} />
        {!compact && <View style={ui.row}>{[5000, 10000, 30000, 50000].map((value) => <Button key={value} secondary disabled={disabled}
          label={`${value.toLocaleString("ko-KR")}원 입력`} onPress={() => amount("faceValue", String(value))} />)}</View>}
        {(extras || moneyInput(form, "remainingBalance") !== "") && <Field label="남은 금액 (원)" value={moneyInput(form, "remainingBalance")} onChangeText={(v) => amount("remainingBalance", v)} keyboardType="number-pad" maxLength={16} editable={!disabled} />}

      </>}
      {current.benefitType === "discount" && <>
        <Field label="할인 금액 (원)" value={moneyInput(form, "discountAmount")} onChangeText={(v) => amount("discountAmount", v)} keyboardType="number-pad" maxLength={16} editable={!disabled} />
        <Field label="할인율 (%)" value={moneyInput(form, "discountPercent")} onChangeText={(v) => amount("discountPercent", v)} keyboardType="decimal-pad" maxLength={6} editable={!disabled} />
        <Text style={ui.note}>할인 금액과 할인율 중 하나만 입력해 주세요.</Text>
      </>}
      <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:extras}} disabled={disabled} onPress={() => setExtras(!extras)} style={styles.inlineAction}><Text style={styles.inlineText}>{extras ? "추가 정보 접기" : "추가 정보 (선택)"}</Text></TouchableOpacity>
      {extras && <>
        <Field label="구매 가격 (원, 선택)" value={moneyInput(form, "purchasePrice")} onChangeText={(v) => amount("purchasePrice", v)} keyboardType="number-pad" maxLength={16} editable={!disabled} />
        <Field label="발행처 (선택)" value={current.issuer} onChangeText={(issuer) => onChange({ ...form, catalogue: { ...current, issuer } })} maxLength={200} editable={!disabled} />
        <Field label="구매 또는 전달 경로 (선택)" value={current.purchaseChannel} onChangeText={(purchaseChannel) => onChange({ ...form, catalogue: { ...current, purchaseChannel } })} maxLength={200} editable={!disabled} />
      </>}
      {!!moneyError && <Text accessibilityRole="alert" style={ui.error}>{moneyError}</Text>}
      {brand && (!compact || extras) && <Button label="공식 안내 보기" secondary disabled={disabled} onPress={() => Linking.openURL(brand.source.url).catch((e) => setError(e.message))} />}
    </>}
  </View>;
}
const makeStyles = (quiet) => StyleSheet.create({
  compact:{gap:8},
  autoBrand:{flexDirection:"row",alignItems:"center",gap:10,minHeight:48,paddingHorizontal:12,borderWidth:1,borderColor:quiet.border,borderRadius:12},
  autoBrandText:{fontSize:16,color:quiet.ink,fontWeight:"500",flex:1,minWidth:0},
  inlineAction:{minHeight:32,justifyContent:"center",alignSelf:"flex-start"},
  inlineText:{color:quiet.primary,fontSize:14,fontWeight:"600"},
  benefitSegment:{flexDirection:"row",padding:3,gap:3,backgroundColor:quiet.canvas,borderRadius:10,borderWidth:1,borderColor:quiet.border},
  benefitOption:{flex:1,minHeight:38,borderRadius:7,alignItems:"center",justifyContent:"center"},
  benefitSelected:{backgroundColor:quiet.surface,borderWidth:1,borderColor:quiet.border},
  suggestedRow:{minHeight:48,flexDirection:"row",gap:10,alignItems:"center",borderBottomWidth:1,borderBottomColor:"#E1E3E6"},
  browse:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",minHeight:48,borderWidth:1,borderColor:quiet.border,borderRadius:12,paddingHorizontal:14},
  chevron:{color:quiet.muted,fontSize:24},
  modalHeader:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:10,paddingHorizontal:20,paddingVertical:10},
  modalTitle:{fontSize:22,fontWeight:"700",color:quiet.ink},
  modalContent:{paddingHorizontal:20,paddingTop:10,paddingBottom:28,gap:12},
  manual:{minHeight:48,flexDirection:"row",alignItems:"center",justifyContent:"space-between",borderBottomWidth:1,borderBottomColor:quiet.border},
  manualText:{fontSize:16,fontWeight:"600",color:quiet.primary},
  tabs:{flexDirection:"row",borderBottomWidth:1,borderBottomColor:quiet.border},
  tab:{flex:1,minHeight:48,alignItems:"center",justifyContent:"center",borderBottomWidth:2,borderBottomColor:"transparent"},
  tabSelected:{borderBottomColor:quiet.primary},
  tabText:{fontSize:14,color:quiet.muted},
  tabTextSelected:{color:quiet.primary,fontWeight:"600"},
  categoryRow:{gap:8},
  category:{minHeight:48,paddingHorizontal:12,justifyContent:"center",borderRadius:8},
  categorySelected:{backgroundColor:quiet.subtle},
  grid:{borderTopWidth:1,borderTopColor:quiet.border},
  tile:{flexDirection:"row",alignItems:"center",borderBottomWidth:1,borderBottomColor:quiet.border},
  select:{minHeight:64,paddingVertical:10,flexDirection:"row",gap:12,alignItems:"center",flex:1,minWidth:0}, star: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  brandRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
});
