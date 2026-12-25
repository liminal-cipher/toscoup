import React, { useState, useCallback, useRef, useEffect } from "react";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  View,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  StatusBar,
  Modal,
  RefreshControl,
  Image,
  ScrollView,
} from "react-native";
import { logoutUser } from "../../services/authService";
import {
  fetchCoupons,
  subscribeCoupons,
  updateCoupon,
  deleteCoupon,
} from "../../services/firestoreService";
import { auth } from "../../services/firebase";
import { getWalletScope, assertWalletScope } from "../../services/walletSession";
import BarcodeRenderer from "../../components/BarcodeRenderer";
import { getExpiryInfo, filterCoupons, toDate } from "../../utils/dateUtils";
import useCalendarClock from "../../hooks/useCalendarClock";
import { readLocal } from "../../services/localRecovery";
import { imageDataUri } from "../../services/imageService";
import { openOriginalProvider } from "../../services/providerLinks";
import { Alert } from "../../utils/feedback";
import { Button, ui } from "../../components/WalletUi";
import { WalletText as Text, WalletInput as TextInput } from "../../components/WalletTypography";
import { quiet, passAccent, passIdentity } from "../../components/quietTheme";
import { sortWalletCoupons, walletOverview } from "../../utils/walletOverview";
import BrandIcon from "../../components/BrandIcon";
import CatalogueDetails from "../../components/CatalogueDetails";
import { findBrand } from "../../utils/brandCatalogue";

export default function HomeScreen() {
  const scope = useRef(getWalletScope(auth.currentUser?.uid)).current;
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState(false);
  const [filter, setFilter] = useState("active"); // "all", "active", "used"
  const [selectedCouponId, setSelectedCouponId] = useState(null);
  const selectedCoupon = coupons.find((coupon) => coupon.id === selectedCouponId && !coupon.deletedAt) || null;
  const [controlsOpen, setControlsOpen] = useState(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const detailRequest = useRef(0);
  const [search, setSearch] = useState("");
  const [order, setOrder] = useState("expiry");
  const [cacheNotice, setCacheNotice] = useState("");
  const [original, setOriginal] = useState(null);
  const [pending, setPending] = useState([]);
  const locks = useRef(new Set());
  const lifecycle = useRef(0);
  const dataVersion = useRef(0);
  const refreshLock = useRef(false);
  const now = useCalendarClock();

  const navigation = useNavigation();
  useEffect(() => {
    if (selectedCouponId && !selectedCoupon) {
      detailRequest.current++;
      setSelectedCouponId(null);
      setOriginal(null);
    }
  }, [selectedCouponId, selectedCoupon]);

  // Set up a real-time listener whenever the screen is focused
  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      setFetchError(false);

      const userId = auth.currentUser?.uid;
      const generation = ++lifecycle.current;
      const initialVersion = dataVersion.current;
      let active = true, received = false;
      readLocal(userId, "snapshots", []).then((copies) => {
        if (active && !received && dataVersion.current === initialVersion && copies[0]) {
          setCoupons(copies[0].records); setLoading(false);
          setCacheNotice("기기 내 사본을 표시 중입니다. 서버 연결 후 최신 상태로 갱신됩니다.");
        }
      }).catch(() => { if (active) setCacheNotice("기기 내 사본을 읽지 못했습니다."); });
      const unsubscribe = subscribeCoupons(
        userId,
        (data, metadata) => {
          if (!active) return;
          if (metadata?.fromCache && !data.length && !received) {
            setLoading(false); setCacheNotice("서버 연결을 기다리는 중입니다. 보관된 기기 사본을 확인합니다."); return;
          }
          received = true;
          dataVersion.current++;
          setCoupons(data);
          setFetchError(false);
          setCacheNotice(metadata?.fromCache ? "오프라인 사본입니다. 변경하려면 서버 연결이 필요합니다." : "");
          setLoading(false);
          setRefreshing(false);
        },
        (error, details) => {
          if (!active) return;
          if (details?.localRecovery) { setCacheNotice("기기 자동 사본을 저장하지 못했습니다. 파일 백업을 권장합니다."); return; }
          console.error("Subscription error:", error);
          setFetchError(error.message || "목록을 불러오지 못했습니다.");
          setLoading(false);
          setRefreshing(false);
        }
      );

      return () => {
        active = false;
        if (lifecycle.current === generation) lifecycle.current++;
        if (typeof unsubscribe === "function") {
          unsubscribe();
        }
      };
    }, [])
  );

  const handleRefresh = async () => {
    if (refreshLock.current) return;
    refreshLock.current = true;
    const generation = lifecycle.current, version = dataVersion.current;
    try {
      setRefreshing(true);
      setFetchError(false);
      const data = await fetchCoupons(auth.currentUser?.uid);
      if (lifecycle.current !== generation || dataVersion.current !== version) return;
      dataVersion.current++;
      setCoupons(data);
      setCacheNotice("");
    } catch (error) {
      console.error("Refresh error:", error);
      if (lifecycle.current === generation && dataVersion.current === version) setFetchError(error.message || "새로고침에 실패했습니다.");
    } finally {
      refreshLock.current = false;
      if (lifecycle.current === generation) setRefreshing(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
    } catch (error) {
      Alert.alert("로그아웃 실패", error.message);
    }
  };

  const handleToggleUsed = async (coupon) => {
    if (locks.current.has(coupon.id)) return;
    locks.current.add(coupon.id); setPending([...locks.current]);
    try {
      const nextStatus = !coupon.isUsed;
      if (auth.currentUser?.uid !== scope.uid) throw new Error("계정이 변경됐습니다.");
      assertWalletScope(scope);
      await updateCoupon(coupon.id, { isUsed: nextStatus }, coupon.revision || 0);
    } catch (error) {
      Alert.alert("변경 실패", error.message);
    } finally {
      locks.current.delete(coupon.id); setPending([...locks.current]);
    }
  };

  const handleDelete = (coupon) => {
    Alert.alert(
      "휴지통으로 이동",
      `'${coupon.brand}' 쿠폰은 보관·복원 화면에서 다시 복원할 수 있습니다.`,
      [
        { text: "취소", style: "cancel" },
        {
          text: "삭제",
          style: "destructive",
          onPress: async () => {
            if (locks.current.has(coupon.id)) return;
            locks.current.add(coupon.id); setPending([...locks.current]);
            try {
              if (auth.currentUser?.uid !== scope.uid) throw new Error("계정이 변경됐습니다.");
              assertWalletScope(scope);
              await deleteCoupon(coupon.id, coupon.revision || 0);
            } catch (error) {
              Alert.alert("이동 실패", error.message);
            } finally {
              locks.current.delete(coupon.id); setPending([...locks.current]);
            }
          },
        },
      ]
    );
  };

  const getFormattedDate = (expiryDate) => {
    if (!expiryDate) return "만료일 없음";
    const d = toDate(expiryDate);
    if (!d) return "만료일 없음";
    return d.toLocaleDateString("ko-KR", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const filteredCoupons = sortWalletCoupons(filterCoupons(coupons, filter, search, now), order);
  const summary = walletOverview(coupons, now);
  const closeDetail = () => {
    detailRequest.current++;
    setOriginal(null);
    setSelectedCouponId(null);
  };
  const showOriginal = async (coupon) => {
    const request = ++detailRequest.current;
    try {
      const uri = await imageDataUri(coupon.image);
      if (detailRequest.current === request) setOriginal(uri);
    } catch (error) {
      if (detailRequest.current === request) Alert.alert("원본 불러오기 실패", error.message);
    }
  };
  const filters = [
    ["active", "사용 가능"], ["used", "사용 완료"], ["soon", "7일 내 만료"],
    ["expired", "만료됨"], ["all", "전체"],
  ];
  const orders = [["expiry", "만료일순"], ["newest", "최근 등록순"], ["title", "이름순"]];
  const activeLabel = (options, value) => options.find(([key]) => key === value)?.[1];
  const renderCouponCard = ({ item }) => {
    const expiryInfo = getExpiryInfo(item.expiryDay || item.expiryDate, item.isUsed, now);
    const { name, title } = passIdentity(item);
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={item.kind === "external" ? `${item.brand} 상세 보기` : `${item.brand} 바코드 보기`}
        accessibilityHint="쿠폰 정보와 관리 기능을 엽니다."
        activeOpacity={0.88}
        style={styles.couponCard}
        onPress={() => { detailRequest.current++; setOriginal(null); setSelectedCouponId(item.id); }}
      >
        <View style={[styles.passHeader, { backgroundColor: passAccent(item) }]}>
          {item.catalogue && <BrandIcon size={38} brand={findBrand(item.catalogue.brandId) || { name }} />}
          <View style={styles.cardIdentity}><Text style={styles.passTitle}>{name}</Text></View>
          <Text style={styles.passStatus}>{expiryInfo.text}</Text>
        </View>
        <View style={styles.cardBody}>
          {title && <Text style={styles.couponTitle}>{title}</Text>}
          <View style={styles.cardFooter}>
            <Text style={styles.expiryText}>만료일 {getFormattedDate(item.expiryDay || item.expiryDate)}</Text>
            <Text style={styles.disclosure}>{item.kind === "external" ? "상세 보기" : "바코드 보기"}  ›</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };
  const detail = selectedCoupon;
  const pendingDetail = detail && pending.includes(detail.id);
  const identity = detail && passIdentity(detail);
  const status = detail && getExpiryInfo(detail.expiryDay || detail.expiryDate, detail.isUsed, now);

  return (
    <SafeAreaView style={styles.page} edges={["top", "bottom"]}>
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={quiet.canvas} />
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>{getWalletScope(auth.currentUser?.uid).name}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="쿠폰 등록" style={styles.addButton} onPress={() => navigation.navigate("AddCoupon")}>
            <Text style={styles.addButtonText}>+</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.toolbar}>
          <TouchableOpacity accessibilityRole="button" style={styles.textAction} onPress={() => navigation.navigate("SharedWallet")}><Text style={styles.textActionLabel}>공유 쿠폰함</Text></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="쿠폰함 관리" accessibilityState={{ expanded: toolsOpen }} style={styles.textAction} onPress={() => setToolsOpen(!toolsOpen)}><Text style={styles.textActionLabel}>더보기  ···</Text></TouchableOpacity>
        </View>
        {toolsOpen && <View style={styles.controlPanel}>
          <TouchableOpacity accessibilityRole="button" style={styles.textAction} onPress={() => navigation.navigate("WalletTools")}><Text style={styles.textActionLabel}>보관·복원·알림</Text></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" style={styles.textAction} onPress={handleLogout}><Text style={styles.textActionLabel}>로그아웃</Text></TouchableOpacity>
        </View>}
        {!!cacheNotice && <Text style={styles.notice}>{cacheNotice}</Text>}
        {!!fetchError && <Text accessibilityRole="alert" style={styles.noticeError}>목록 갱신 실패: {fetchError} 표시된 사본을 유지합니다.</Text>}
        <View style={styles.overview}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}><Text style={styles.summaryValue}>사용 가능 {summary.active}개</Text></Text>
            <Text style={[styles.summaryLabel, summary.today > 0 && styles.statusUrgent]}>오늘 만료 {summary.today}개</Text>
            <Text style={styles.summaryLabel}>7일 내 만료 {summary.soon}개</Text>
          </View>
          {!!(summary.knownBalances + summary.unknownBalances) && <Text style={styles.summaryLabel}>
            기록한 금액권 잔액 <Text style={styles.summaryValue}>{summary.balance === null ? "합계 표시 범위 초과" : `${summary.balance.toLocaleString("ko-KR")}원`}</Text> · 잔액 미입력 {summary.unknownBalances}개 (사용 가능한 금액권 기준·수동 기록)
          </Text>}
        </View>
        <TextInput accessibilityLabel="쿠폰 검색" accessibilityHint="브랜드, 상품, 바코드, 이용 조건으로 검색" placeholder="쿠폰 검색" placeholderTextColor={quiet.muted} value={search} onChangeText={setSearch} style={styles.searchInput} />
        <View style={styles.controlRow}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="쿠폰 상태 필터" accessibilityState={{ expanded: controlsOpen === "filter" }} style={styles.textAction} onPress={() => setControlsOpen(controlsOpen === "filter" ? null : "filter")}>
            <Text style={styles.textActionLabel}>{activeLabel(filters, filter)}  ▾</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="쿠폰 정렬" accessibilityState={{ expanded: controlsOpen === "sort" }} style={styles.textAction} onPress={() => setControlsOpen(controlsOpen === "sort" ? null : "sort")}>
            <Text style={styles.sortLabel}>{activeLabel(orders, order)}  ▾</Text>
          </TouchableOpacity>
        </View>
        {controlsOpen && <View style={styles.controlPanel}>
          {(controlsOpen === "filter" ? filters : orders).map(([key, label]) => {
            const isFilter = controlsOpen === "filter";
            const selected = (isFilter ? filter : order) === key;
            return <TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{ selected }}
              style={[styles.choice, selected && styles.choiceActive]} onPress={() => {
                if (isFilter) setFilter(key); else setOrder(key);
                setControlsOpen(null);
              }}>
              <Text style={selected ? styles.textActionLabel : styles.sortLabel}>{label}</Text>
            </TouchableOpacity>;
          })}
        </View>}

        {/* Coupon List / Loading / Error State */}
        {loading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={quiet.primary} />
          </View>
        ) : fetchError && !coupons.length ? (
          <View style={styles.errorContainer}>
            <Text style={styles.errorTitle}>목록을 불러올 수 없습니다</Text>
            <Text style={styles.errorSubtitle}>
              네트워크 연결을 확인하거나 잠시 후 다시 시도해 주세요.
            </Text>
            <TouchableOpacity accessibilityRole="button" style={styles.retryButton} onPress={handleRefresh}>
              <Text style={styles.retryButtonText}>다시 시도</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={filteredCoupons}
            keyExtractor={(item) => item.id}
            renderItem={renderCouponCard}
            contentContainerStyle={styles.listContainer}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                colors={[quiet.primary]}
                tintColor={quiet.primary}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyTitle}>{search.trim() ? "검색 결과가 없습니다" : "쿠폰이 없습니다"}</Text>
                <Text style={styles.emptySubtitle}>
                  {search.trim() ? "다른 검색어나 상태 필터로 다시 찾아보세요." : filter === "active"
                    ? "사용 가능한 쿠폰이 없습니다.\n상단의 '+' 버튼을 눌러보세요."
                    : "해당 상태의 쿠폰 내역이 없습니다."}
                </Text>
              </View>
            }
          />
        )}

        <Modal visible={!!detail} animationType="slide" onRequestClose={() => original ? setOriginal(null) : closeDetail()}>
          {!!detail && <SafeAreaView style={styles.page} edges={["top", "bottom"]}>
            {original ? <View style={styles.originalView}>
              <Button label="원본 닫기" onPress={() => setOriginal(null)} secondary />
              <Image source={{ uri: original }} style={styles.originalImage} resizeMode="contain" />
            </View> : <ScrollView contentContainerStyle={styles.detailContent}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="닫기" style={styles.back} onPress={closeDetail}>
                <Text style={styles.textActionLabel}>‹  닫기</Text>
              </TouchableOpacity>
              <View style={[styles.detailPass, { backgroundColor: passAccent(detail) }]}>
                {identity.title && <Text style={styles.detailBrand}>{identity.name}</Text>}
                <Text accessibilityRole="header" accessibilityLabel={detail.brand} style={styles.detailTitle}>{identity.title || identity.name}</Text>
                <Text style={styles.passStatus}>{status.text}</Text>
              </View>
              {detail.kind === "external" ? <View style={ui.card}>
                <Text style={ui.heading}>공식 앱·페이지</Text>
                <Text style={ui.note}>결제·멤버십 바코드는 원래 앱에서 확인하세요.</Text>
                <Button label={detail.provider === "kakaoPay" ? "카카오페이 열기" : "공식 안내 열기"} onPress={() => openOriginalProvider(detail).catch((e) => Alert.alert("열기 실패", e.message))} />
                <Text style={ui.note}>앱·페이지 열기는 결제 완료 처리가 아닙니다.</Text>
              </View> : <View style={styles.detailBarcode}>
                <Text style={ui.label}>바코드</Text>
                <Text style={ui.note}>결제 시 아래 바코드를 리더기에 스캔해 주세요.</Text>
                <BarcodeRenderer value={detail.barcodeNumber || ""} type={detail.barcodeType || "code128"} height={88} maxContainerWidth={280} />
                <Text selectable style={styles.barcodeNumber}>{detail.barcodeNumber}</Text>
              </View>}
              <View style={styles.detailInfo}>
                <Text style={ui.label}>만료일</Text>
                <Text style={styles.infoValue}>{getFormattedDate(detail.expiryDay || detail.expiryDate)}</Text>
              </View>
              {detail.catalogue && <CatalogueDetails record={detail} />}
              {!!detail.conditions && <View style={styles.detailInfo}>
                <Text style={ui.label}>이용 조건·메모</Text><Text style={ui.note}>{detail.conditions}</Text>
              </View>}
              {detail.image && !detail.image.cloudPath && !detail.image.drive && <Text style={ui.note}>{detail.image.walletId
                ? "Drive 원본 보관이 아직 완료되지 않았습니다. 사진을 등록한 기기에서 보관·복원 → Drive를 열어 원본을 업로드해 주세요."
                : "원본은 등록한 기기에 보관돼 있습니다. 수정 후 저장하면 클라우드 보관을 다시 시도합니다."}</Text>}
              <Button label={detail.isUsed ? "다시 활성화" : "사용 완료 처리"} disabled={pendingDetail} onPress={() => handleToggleUsed(detail)} />
              <View style={styles.detailActions}>
                <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !!pendingDetail }} disabled={pendingDetail} style={styles.textAction} onPress={() => { const id = detail.id; closeDetail(); navigation.navigate("AddCoupon", { id }); }}><Text style={styles.textActionLabel}>수정</Text></TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" style={styles.textAction} onPress={() => { const id = detail.id; closeDetail(); navigation.navigate("CouponHistory", { id }); }}><Text style={styles.textActionLabel}>수정 이력</Text></TouchableOpacity>
                {detail.image && <TouchableOpacity accessibilityRole="button" style={styles.textAction} onPress={() => showOriginal(detail)}><Text style={styles.textActionLabel}>원본 보기</Text></TouchableOpacity>}
                <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !!pendingDetail }} disabled={pendingDetail} style={[styles.textAction, styles.deleteButton]} onPress={() => handleDelete(detail)}><Text style={styles.deleteButtonText}>삭제</Text></TouchableOpacity>
              </View>
            </ScrollView>}
          </SafeAreaView>}
        </Modal>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: quiet.canvas },
  container: { flex: 1, width: "100%", maxWidth: 760, alignSelf: "center", paddingTop: 12, paddingHorizontal: 16 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  title: { flex: 1, fontSize: 32, fontWeight: "600", color: quiet.ink },
  addButton: { backgroundColor: quiet.primary, width: 48, height: 48, borderRadius: 24, justifyContent: "center", alignItems: "center" },
  addButtonText: { color: quiet.white, fontSize: 28, fontWeight: "600", lineHeight: 32 },
  toolbar: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", marginBottom: 4 },
  textAction: { minHeight: 48, paddingHorizontal: 6, justifyContent: "center", alignItems: "center" },
  textActionLabel: { fontSize: 15, fontWeight: "600", color: quiet.primary },
  notice: { color: quiet.muted, fontSize: 14, lineHeight: 20, marginBottom: 8 },
  noticeError: { color: quiet.danger, fontSize: 14, lineHeight: 20, marginBottom: 8 },
  overview: { gap: 6, paddingTop: 12, paddingBottom: 14, borderTopWidth: 1, borderTopColor: quiet.border },
  summaryRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 6 },
  summaryLabel: { fontSize: 13, lineHeight: 21, color: quiet.muted },
  summaryValue: { fontSize: 15, fontWeight: "600", color: quiet.ink },
  statusUrgent: { color: quiet.warning, fontWeight: "600" },
  searchInput: { backgroundColor: quiet.surface, borderRadius: 12, borderWidth: 1, borderColor: quiet.border, minHeight: 48, paddingHorizontal: 15, paddingVertical: 10, fontSize: 16, color: quiet.ink },
  controlRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", marginTop: 4 },
  controlPanel: { flexDirection: "row", flexWrap: "wrap", gap: 6, backgroundColor: quiet.surface, padding: 8, borderRadius: 12, borderWidth: 1, borderColor: quiet.border, marginBottom: 8 },
  choice: { minHeight: 48, paddingHorizontal: 10, justifyContent: "center", borderRadius: 10 },
  choiceActive: { backgroundColor: quiet.subtle },
  sortLabel: { fontSize: 14, color: quiet.muted, fontWeight: "600" },
  listContainer: { paddingBottom: 24, gap: 12 },
  couponCard: { backgroundColor: quiet.surface, borderRadius: 16, borderWidth: 1, borderColor: quiet.border, overflow: "hidden" },
  passHeader: { padding: 15, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 },
  cardIdentity: { flex: 1, minWidth: 100 },
  passTitle: { fontSize: 20, fontWeight: "600", color: quiet.white },
  passStatus: { fontSize: 13, fontWeight: "600", color: quiet.white },
  cardBody: { padding: 14, gap: 7 },
  couponTitle: { fontSize: 17, fontWeight: "600", color: quiet.ink },
  cardFooter: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8 },
  expiryText: { fontSize: 13, lineHeight: 20, color: quiet.muted },
  disclosure: { fontSize: 14, fontWeight: "600", color: quiet.primary },
  centerContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  errorContainer: { alignItems: "center", justifyContent: "center", marginTop: 40, paddingHorizontal: 20 },
  errorTitle: { fontSize: 18, fontWeight: "600", color: quiet.ink, marginBottom: 8 },
  errorSubtitle: { fontSize: 14, color: quiet.muted, textAlign: "center", lineHeight: 20, marginBottom: 16 },
  retryButton: { backgroundColor: quiet.primary, minHeight: 48, paddingHorizontal: 20, borderRadius: 12, justifyContent: "center" },
  retryButtonText: { color: quiet.white, fontSize: 14, fontWeight: "600" },
  emptyContainer: { alignItems: "center", justifyContent: "center", marginTop: 40, paddingHorizontal: 20 },
  emptyTitle: { fontSize: 18, fontWeight: "600", color: quiet.ink, marginBottom: 8 },
  emptySubtitle: { fontSize: 14, color: quiet.muted, textAlign: "center", lineHeight: 20 },
  detailContent: { width: "100%", maxWidth: 560, alignSelf: "center", padding: 16, paddingBottom: 32, gap: 16 },
  back: { minHeight: 48, alignSelf: "flex-start", justifyContent: "center" },
  detailPass: { padding: 22, borderRadius: 18, gap: 12 },
  detailBrand: { color: quiet.white, fontSize: 16 },
  detailTitle: { color: quiet.white, fontSize: 26, fontWeight: "600" },
  detailBarcode: { backgroundColor: quiet.white, borderRadius: 16, borderWidth: 1, borderColor: quiet.border, padding: 12, gap: 12, alignItems: "center" },
  barcodeNumber: { width: "100%", textAlign: "center", color: quiet.ink, fontSize: 17, fontWeight: "600", fontVariant: ["tabular-nums"] },
  detailInfo: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, borderBottomWidth: 1, borderBottomColor: quiet.border, paddingBottom: 14 },
  infoValue: { color: quiet.ink, fontSize: 15, fontWeight: "600" },
  detailActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  deleteButton: { marginLeft: "auto" },
  deleteButtonText: { color: quiet.danger, fontSize: 14, fontWeight: "600" },
  originalView: { flex: 1, padding: 20, gap: 12, backgroundColor: quiet.white },
  originalImage: { flex: 1, width: "100%" },
});
