import { useThemedStyles } from "../../components/WalletThemeContext";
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
  useWindowDimensions,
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
import BarcodeFullscreen from "../../components/BarcodeFullscreen";
import { formatBarcodeDisplay } from "../../utils/barcodeDisplay";
import { getExpiryInfo, filterCoupons, toDate, daysRemaining } from "../../utils/dateUtils";
import useCalendarClock from "../../hooks/useCalendarClock";
import { readLocal } from "../../services/localRecovery";
import { imageDataUri } from "../../services/imageService";
import { openOriginalProvider } from "../../services/providerLinks";
import { Alert } from "../../utils/feedback";
import { Button, useWalletUi } from "../../components/WalletUi";
import { WalletText as Text, WalletInput as TextInput } from "../../components/WalletTypography";
import { passIdentity } from "../../components/quietTheme";
import { sortWalletCoupons, walletOverview, expirySections } from "../../utils/walletOverview";
import BrandIcon from "../../components/BrandIcon";
import { brandPassPalette } from "../../components/brandPassPalette";
import WalletIcon from "../../components/WalletIcon";
import CatalogueDetails from "../../components/CatalogueDetails";
import { findBrand } from "../../utils/brandCatalogue";
import { displayCouponTitle } from "../../utils/couponTitle";

export default function HomeScreen() {
  const { ui, quiet } = useWalletUi();
  const styles = useThemedStyles(makeStyles, quiet);
  const { width } = useWindowDimensions();
  const barcodeWidth = Math.max(120, Math.min(480, width - 88));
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
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const detailRequest = useRef(0);
  const [search, setSearch] = useState("");
  const [order, setOrder] = useState("expiry");
  const [cacheNotice, setCacheNotice] = useState("");
  const [original, setOriginal] = useState(null);
  const [fullBarcode, setFullBarcode] = useState(false);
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
      setFullBarcode(false);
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
          setCacheNotice("기기에 저장한 쿠폰을 보고 있어요. 연결되면 업데이트해요.");
        }
      }).catch(() => { if (active) setCacheNotice("기기에 저장한 쿠폰을 불러오지 못했어요."); });
      const unsubscribe = subscribeCoupons(
        userId,
        (data, metadata) => {
          if (!active) return;
          if (metadata?.fromCache && !data.length && !received) {
            setLoading(false); setCacheNotice("인터넷 연결을 기다리고 있어요."); return;
          }
          received = true;
          dataVersion.current++;
          setCoupons(data);
          setFetchError(false);
          setCacheNotice(metadata?.fromCache ? "오프라인으로 저장한 쿠폰을 보고 있어요. 수정하려면 인터넷에 연결해 주세요." : "");
          setLoading(false);
          setRefreshing(false);
        },
        (error, details) => {
          if (!active) return;
          if (details?.localRecovery) { setCacheNotice("자동 백업에 실패했어요. 파일로 따로 백업해 주세요."); return; }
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
      `'${displayCouponTitle(coupon)}' 쿠폰은 쿠폰함 관리의 휴지통에서 다시 복원할 수 있어요.`,
      [
        { text: "취소", style: "cancel" },
        {
          text: "휴지통으로 이동",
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
  const sections = expirySections(filteredCoupons, order, filter, now);
  const sectionStarts = new Map(sections.map(section => [section.firstId, section]));
  const sectionEnds = new Set(sections.map(section => section.lastId));
  const closeDetail = () => {
    detailRequest.current++;
    setOriginal(null);
    setFullBarcode(false);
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
  const expiryStatus = (coupon) => {
    const expiry = coupon.expiryDay || coupon.expiryDate;
    const info = getExpiryInfo(expiry, coupon.isUsed, now), days = daysRemaining(expiry, now);
    const urgent = !coupon.isUsed && days !== null && days <= 7;
    return { text: coupon.isUsed || days === null || days < 0 ? info.text : days === 0 ? "오늘까지" : `${days}일 남음`, urgent };
  };
  const renderCouponCard = ({ item }) => {
    const expiryInfo = expiryStatus(item);
    const { name, title } = passIdentity(item);
    const section = sectionStarts.get(item.id);
    const dateValue = toDate(item.expiryDay || item.expiryDate);
    const date = dateValue ? dateValue.toLocaleDateString("ko-KR", {
      ...(dateValue.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
      month: "long", day: "numeric",
    }) : "";
    const label = displayCouponTitle(item);
    return (
      <View>
      {!!section && <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>{section.label}</Text>
        <Text style={styles.sectionCount}>{section.count}개</Text>
      </View>}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={item.kind === "external" ? `${label} 상세 보기` : `${label} 바코드 보기`}
        accessibilityHint="쿠폰 정보와 관리 기능을 엽니다."
        activeOpacity={0.88}
        style={styles.couponCard}
        onPress={() => { detailRequest.current++; setOriginal(null); setSelectedCouponId(item.id); }}
      >
        <BrandIcon size={44} brand={findBrand(item.catalogue?.brandId) || {name}} />
        <View style={styles.cardIdentity}>
          {!!title && <Text style={styles.passTitle}>{name}</Text>}
          <Text style={styles.couponTitle}>{title || name}</Text>
        </View>
        <View style={styles.cardStatus}>
          <Text style={[styles.passStatus, expiryInfo.urgent && styles.statusUrgent]}>{expiryInfo.text}</Text>
          {!!date && <Text style={styles.expiryText}>{date}</Text>}
        </View>
      </TouchableOpacity>
      {!sectionEnds.has(item.id) && <View style={styles.listDivider} />}
      </View>
    );
  };
  const detail = selectedCoupon;
  const pendingDetail = detail && pending.includes(detail.id);
  const identity = detail && passIdentity(detail);
  const status = detail && expiryStatus(detail);
  const pass = brandPassPalette(detail);

  return (
    <SafeAreaView style={styles.page} edges={["top", "bottom"]}>
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={quiet.surface} />
        <View style={styles.header}>
          <View style={styles.titleBlock}><Text accessibilityRole="header" style={styles.title}>{scope.walletId ? scope.name : "내 쿠폰함"}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="쿠폰함 전환" style={styles.walletSwitch} onPress={() => navigation.navigate("SharedWallet")}><Text style={styles.walletSwitchLabel}>쿠폰함 전환</Text><WalletIcon name="down" size={15} color={quiet.primary} /></TouchableOpacity></View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={searchOpen ? "검색 닫기" : "검색 열기"} accessibilityState={{expanded:searchOpen}} style={styles.iconAction}
            onPress={() => { if (searchOpen) setSearch(""); setSearchOpen(!searchOpen); }}><WalletIcon name="search" size={23} color={quiet.ink} /></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="쿠폰함 관리" accessibilityState={{expanded:toolsOpen}} style={styles.iconAction} onPress={() => setToolsOpen(!toolsOpen)}><WalletIcon name="more" size={24} color={quiet.ink} /></TouchableOpacity>
        </View>
        {toolsOpen && <View style={styles.controlPanel}>
          <TouchableOpacity accessibilityRole="button" style={styles.textAction} onPress={() => { setSummaryOpen(!summaryOpen); setToolsOpen(false); }}><Text style={styles.textActionLabel}>쿠폰함 현황</Text></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" style={styles.textAction} onPress={() => navigation.navigate("WalletTools")}><Text style={styles.textActionLabel}>쿠폰함 관리</Text></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" style={styles.textAction} onPress={() => { setToolsOpen(false); navigation.navigate("Appearance"); }}><Text style={styles.textActionLabel}>색상 설정</Text></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" style={styles.textAction} onPress={handleLogout}><Text style={styles.textActionLabel}>로그아웃</Text></TouchableOpacity>
        </View>}
        {!!cacheNotice && <Text style={styles.notice}>{cacheNotice}</Text>}
        {!!fetchError && <Text accessibilityRole="alert" style={styles.noticeError}>목록을 불러오지 못했어요. {fetchError} 기기에 저장한 쿠폰은 유지돼요.</Text>}
        {summaryOpen && <View style={styles.overview}>
          <View style={styles.overviewHeader}><Text accessibilityRole="header" style={styles.sectionTitle}>쿠폰함 현황</Text><TouchableOpacity accessibilityRole="button" style={styles.textAction} onPress={() => setSummaryOpen(false)}><Text style={styles.textActionLabel}>닫기</Text></TouchableOpacity></View>
          <View style={styles.summaryRow}>{[["사용 가능",summary.active],["오늘 만료",summary.today],["7일 내 만료",summary.soon]].map(([label,count]) => <View key={label} style={styles.metric}>
            <Text style={styles.summaryLabel}>{label}</Text><Text style={[styles.summaryValue,label === "사용 가능" && styles.activeValue,label === "오늘 만료" && count > 0 && styles.statusUrgent]}>{count}<Text style={styles.summaryUnit}>개</Text></Text>
          </View>)}</View>
          {!!(summary.knownBalances+summary.unknownBalances) && <View style={styles.balanceRow}>
            <View style={styles.balanceLabel}><Text style={styles.summaryLabel}>기록한 금액권 잔액</Text>{summary.unknownBalances > 0 && <Text style={styles.summaryLabel}>잔액 미입력 {summary.unknownBalances}개</Text>}</View>
            <Text style={styles.balanceValue}>{!summary.knownBalances ? "미확인" : summary.balance === null ? "합계 표시 범위 초과" : `${summary.balance.toLocaleString("ko-KR")}원`}</Text>
          </View>}
        </View>}
        {searchOpen && <View style={styles.searchField}><WalletIcon name="search" size={21} color={quiet.muted} /><TextInput accessibilityLabel="쿠폰 검색" accessibilityHint="브랜드, 상품, 바코드, 이용 조건으로 검색" placeholder="쿠폰 검색" placeholderTextColor={quiet.muted} value={search} onChangeText={setSearch} autoFocus style={styles.searchInput} /></View>}
        <View style={styles.controlRow}>
          <View style={styles.tabs}>
            {[["active", "사용 가능"], ["used", "사용 완료"]].map(([key, label]) => <TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{selected:filter === key}} style={[styles.tab, filter === key && styles.tabActive]} onPress={() => { setFilter(key); setControlsOpen(null); }}><Text style={[styles.tabLabel, filter === key && styles.tabLabelActive]}>{label}</Text></TouchableOpacity>)}
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="쿠폰 상태 필터" accessibilityState={{ expanded: controlsOpen === "filter" }} style={styles.iconAction} onPress={() => setControlsOpen(controlsOpen === "filter" ? null : "filter")}>
            <View style={styles.controlLabel}>{filter !== "active" && filter !== "used" && <Text style={styles.sortLabel}>{activeLabel(filters, filter)}</Text>}<WalletIcon name="filter" size={20} color={quiet.primary} /></View>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="쿠폰 정렬" accessibilityState={{ expanded: controlsOpen === "sort" }} style={styles.textAction} onPress={() => setControlsOpen(controlsOpen === "sort" ? null : "sort")}>
            <View style={styles.controlLabel}><WalletIcon name="sort" size={16} color={quiet.muted}/><Text style={styles.sortLabel}>{activeLabel(orders, order)}</Text></View>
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
            style={{flex:1}}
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
                <Text style={styles.emptyTitle}>{search.trim() ? "검색 결과가 없어요" : "쿠폰이 없어요"}</Text>
                {!search.trim() && filter === "active" && <Button label="쿠폰 추가" onPress={() => navigation.navigate("AddCoupon")} />}
              </View>
            }
          />
        )}

        <View style={styles.bottomNav}>
          <TouchableOpacity accessibilityRole="tab" accessibilityState={{selected:true}} accessibilityLabel="쿠폰함" style={styles.navItem} onPress={() => { setFilter("active"); setControlsOpen(null); }}>
            <WalletIcon name="wallet" size={24} color={quiet.primary}/><Text style={styles.navSelected}>쿠폰함</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="쿠폰 추가" style={styles.navItem} onPress={() => navigation.navigate("AddCoupon")}>
            <View style={styles.addButton}><WalletIcon name="plus" size={26} color={quiet.white}/></View><Text style={styles.navLabel}>등록</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="설정" style={styles.navItem} onPress={() => navigation.navigate("WalletTools")}>
            <WalletIcon name="settings" size={24} color={quiet.muted}/><Text style={styles.navLabel}>설정</Text>
          </TouchableOpacity>
        </View>
        <Modal visible={!!detail} animationType="slide" onRequestClose={() => fullBarcode ? setFullBarcode(false) : original ? setOriginal(null) : closeDetail()}>
          {!!detail && <SafeAreaView style={styles.detailPage} edges={["top", "bottom"]}>
            {fullBarcode && detail.kind !== "external" ? <BarcodeFullscreen coupon={detail} onClose={() => setFullBarcode(false)} /> : original ? <View style={styles.originalView}>
              <Button label="원본 닫기" onPress={() => setOriginal(null)} secondary />
              <Image source={{ uri: original }} style={styles.originalImage} resizeMode="contain" />
            </View> : <>
              <View style={styles.detailToolbar}>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="닫기" style={styles.textAction} onPress={closeDetail}>
                  <WalletIcon name="back" size={24} color={quiet.ink} />
                </TouchableOpacity>
                <Text accessibilityRole="header" style={styles.detailToolbarTitle}>쿠폰 상세</Text>
                <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !!pendingDetail }} disabled={pendingDetail} style={styles.textAction} onPress={() => { const id = detail.id; closeDetail(); navigation.navigate("AddCoupon", { id }); }}>
                  <Text style={styles.textActionLabel}>수정</Text>
                </TouchableOpacity>
              </View>
              <ScrollView contentContainerStyle={styles.detailContent}>
                <View testID="coupon-pass" style={[styles.detailPass,{borderColor:pass.border}]}>
                  <View testID="coupon-pass-header" style={[styles.detailPassHeader,{backgroundColor:pass.background}]}>
                  <View style={styles.detailIdentity}>
                    <BrandIcon size={50} brand={findBrand(detail.catalogue?.brandId) || {name:identity.name}} />
                    <Text accessibilityRole={identity.title ? undefined : "header"} style={identity.title ? [styles.detailBrand,{color:pass.muted}] : [styles.detailTitle,{flex:1,color:pass.ink}]}>{identity.name}</Text>
                  </View>
                  {!!identity.title && <Text accessibilityRole="header" accessibilityLabel={displayCouponTitle(detail)} style={[styles.detailTitle,{color:pass.ink}]}>{identity.title}</Text>}
                  <View style={styles.detailExpiry}>
                    <View style={styles.expiryGroup}><Text style={[styles.summaryLabel,{color:pass.muted}]}>만료일</Text><Text style={[styles.infoValue,{color:pass.ink}]}>{getFormattedDate(detail.expiryDay || detail.expiryDate)}</Text></View>
                    <Text style={[styles.detailStatus,{color:pass.ink},status.urgent && styles.statusUrgent]}>{status.text}</Text>
                  </View>
                  </View>
                  {detail.kind === "external" ? <View style={[styles.externalPanel,{borderColor:pass.border}]}>
                    <Button label={detail.provider === "kakaoPay" ? "카카오페이 열기" : "공식 안내 열기"} onPress={() => openOriginalProvider(detail).catch((e) => Alert.alert("열기 실패", e.message))} />
                    <Text style={ui.note}>사용 여부는 자동으로 바뀌지 않아요.</Text>
                  </View> : <View testID="coupon-pass-barcode" style={[styles.detailBarcode,{borderColor:pass.border}]}>
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel="바코드 전체 화면" onPress={() => setFullBarcode(true)} style={styles.barcodeExpand}>
                      <BarcodeRenderer value={detail.barcodeNumber || ""} type={detail.barcodeType || "code128"} height={110} maxContainerWidth={barcodeWidth} containerStyle={styles.barcodeRenderer} />
                      <View style={styles.expandGlyph}><WalletIcon name="expand" size={20} color={quiet.muted}/></View>
                    </TouchableOpacity>
                    <Text selectable style={styles.barcodeNumber}>{formatBarcodeDisplay(detail.barcodeNumber, detail.barcodeType, detail.barcodeGrouping)}</Text>
                  </View>}
                </View>
                {detail.catalogue && <CatalogueDetails record={detail} identityVisible />}
                {!!detail.conditions && <View style={styles.detailInfo}>
                  <Text style={ui.label}>사용 방법 및 메모</Text><Text style={[ui.note,{flexBasis:"100%"}]}>{detail.conditions}</Text>
                </View>}
                {detail.image && !detail.image.cloudPath && !detail.image.drive && <Text style={ui.note}>{detail.image.walletId
                  ? "아직 Drive에 원본 사진을 올리지 못했어요. 사진을 등록한 기기의 쿠폰함 관리에서 Drive 업로드를 다시 시도해 주세요."
                  : "원본은 등록한 기기에 보관돼 있습니다. 수정 후 저장하면 클라우드 보관을 다시 시도합니다."}</Text>}
                <View style={styles.detailActions}>
                  <TouchableOpacity accessibilityRole="button" style={styles.detailAction} onPress={() => { const id = detail.id; closeDetail(); navigation.navigate("CouponHistory", { id }); }}><Text style={styles.detailActionLabel}>수정 이력</Text><WalletIcon name="chevron" size={17} color={quiet.muted} /></TouchableOpacity>
                  {detail.image && <TouchableOpacity accessibilityRole="button" style={styles.detailAction} onPress={() => showOriginal(detail)}><Text style={styles.detailActionLabel}>원본 보기</Text><WalletIcon name="chevron" size={17} color={quiet.muted} /></TouchableOpacity>}
                  <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !!pendingDetail }} disabled={pendingDetail} style={styles.detailAction} onPress={() => handleDelete(detail)}><Text style={styles.deleteButtonText}>휴지통으로 이동</Text><WalletIcon name="chevron" size={17} color={quiet.muted} /></TouchableOpacity>
                </View>
              </ScrollView>
              <View style={styles.detailFooter}>
                <Button label={detail.isUsed ? "미사용으로 변경" : "사용 완료"} disabled={pendingDetail} onPress={() => handleToggleUsed(detail)} />
              </View>
            </>}
          </SafeAreaView>}
        </Modal>
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (quiet) => StyleSheet.create({
  page: { flex: 1, backgroundColor: quiet.surface },
  titleBlock:{flex:1,minWidth:0},
  detailPage:{flex:1,backgroundColor:"#F3F4F5"},
  walletSwitch:{minHeight:36,flexDirection:"row",justifyContent:"flex-start",alignItems:"center",alignSelf:"flex-start",gap:3},
  walletSwitchLabel:{fontSize:14,fontWeight:"600",color:quiet.primary},
  iconAction:{width:48,minHeight:48,justifyContent:"center",alignItems:"center"},
  metric:{flex:1,minWidth:72,gap:3},
  activeValue:{color:quiet.primary},
  summaryUnit:{fontSize:13,fontWeight:"400",color:quiet.muted},
  balanceRow:{flexDirection:"row",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",paddingTop:12,borderTopWidth:StyleSheet.hairlineWidth||1,borderTopColor:quiet.border,gap:8},
  balanceLabel:{flex:1,minWidth:108,gap:3},
  balanceValue:{fontSize:19,fontWeight:"700",color:quiet.ink,flexShrink:1,fontVariant:["tabular-nums"]},
  cardStatus:{alignItems:"flex-end",gap:5,maxWidth:"36%",flexShrink:0},
  detailIdentity:{flexDirection:"row",alignItems:"center",gap:12},
  sectionHeader:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",paddingTop:24,paddingBottom:8},
  sectionTitle:{fontSize:19,fontWeight:"700",color:quiet.ink},
  sectionCount:{fontSize:13,color:quiet.muted},
  tabs:{flexDirection:"row",gap:16,flexGrow:1},
  tab:{minHeight:48,justifyContent:"center",borderBottomWidth:2,borderBottomColor:"transparent"},
  tabActive:{borderBottomColor:quiet.primary},
  tabLabel:{fontSize:14,color:quiet.muted,fontWeight:"600"},
  tabLabelActive:{color:quiet.ink,fontWeight:"700"},
  bottomNav:{flexDirection:"row",alignItems:"center",justifyContent:"space-around",borderTopWidth:StyleSheet.hairlineWidth||1,borderTopColor:"#E3E5E8",paddingTop:8,paddingBottom:4,backgroundColor:quiet.surface},
  navItem:{flex:1,alignItems:"center",justifyContent:"center",minHeight:64,gap:4},
  navLabel:{fontSize:12,color:quiet.muted,fontWeight:"600"},
  navSelected:{fontSize:12,color:quiet.primary,fontWeight:"600"},
  overviewHeader:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},
  container: { flex: 1, width: "100%", maxWidth: 760, alignSelf: "center", paddingTop: 12, paddingHorizontal: 16 },
  header: {flexDirection:"row",alignItems:"center",gap:4,marginBottom:8},
  title: {fontSize:30,fontWeight:"700",color:quiet.ink,flexShrink:1},
  addButton: {backgroundColor:quiet.primary,width:48,height:48,borderRadius:24,justifyContent:"center",alignItems:"center"},
  textAction: { minHeight: 48, paddingHorizontal: 6, justifyContent: "center", alignItems: "center" },
  textActionLabel: { fontSize: 15, fontWeight: "600", color: quiet.primary },
  notice: { color: quiet.muted, fontSize: 14, lineHeight: 20, marginBottom: 8 },
  noticeError: { color: quiet.danger, fontSize: 14, lineHeight: 20, marginBottom: 8 },
  overview: {gap:8,paddingVertical:4,marginBottom:12,borderBottomWidth:StyleSheet.hairlineWidth||1,borderBottomColor:"#E3E5E8"},
  summaryRow: {flexDirection:"row",alignItems:"stretch",flexWrap:"wrap",gap:8},
  summaryLabel: {fontSize:12,color:quiet.muted,lineHeight:18},
  summaryValue: {fontSize:25,fontWeight:"700",color:quiet.ink,fontVariant:["tabular-nums"]},
  statusUrgent: {color:quiet.warning,fontWeight:"700"},
  searchField:{backgroundColor:"#F2F3F5",borderRadius:12,minHeight:48,flexDirection:"row",alignItems:"center",paddingHorizontal:13,gap:9},
  searchInput: {flex:1,minWidth:0,minHeight:48,paddingVertical:10,fontSize:16,color:quiet.ink},
  controlLabel:{flexDirection:"row",alignItems:"center",gap:5},
  controlRow: { flexDirection: "row", flexWrap: "wrap", alignItems:"center", justifyContent: "space-between", marginTop: 4,borderBottomWidth:StyleSheet.hairlineWidth||1,borderBottomColor:"#E3E5E8" },
  controlPanel: {borderRadius:12,backgroundColor:quiet.surface,paddingHorizontal:10,marginBottom:8,borderColor:quiet.border,borderWidth:1},
  choice: {minHeight:48,paddingHorizontal:8,flexDirection:"row",alignItems:"center",justifyContent:"space-between",borderBottomColor:quiet.border,borderBottomWidth:StyleSheet.hairlineWidth||1},
  choiceActive: {backgroundColor:quiet.subtle},
  sortLabel: { fontSize: 14, color: quiet.muted, fontWeight: "600" },
  listContainer: {paddingBottom:24},
  listDivider:{height:StyleSheet.hairlineWidth||1,backgroundColor:"#E3E5E8",marginLeft:58},
  couponCard: {backgroundColor:quiet.surface,flexDirection:"row",alignItems:"center",paddingVertical:14,paddingHorizontal:0,gap:12,minHeight:78},
  cardIdentity: {flex:1,minWidth:0,gap:3},
  passTitle: {fontSize:12,lineHeight:17,fontWeight:"400",color:quiet.muted},
  passStatus: {fontSize:13,lineHeight:18,fontWeight:"600",color:quiet.ink,textAlign:"right"},
  couponTitle: {fontSize:16,lineHeight:22,fontWeight:"700",color:quiet.ink,flexShrink:1},
  expiryText: {fontSize:12,lineHeight:18,color:quiet.muted,textAlign:"right"},
  centerContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  errorContainer: { flex:1, alignItems: "center", justifyContent: "center", marginTop: 40, paddingHorizontal: 20 },
  errorTitle: { fontSize: 18, fontWeight: "600", color: quiet.ink, marginBottom: 8 },
  errorSubtitle: { fontSize: 14, color: quiet.muted, textAlign: "center", lineHeight: 20, marginBottom: 16 },
  retryButton: { backgroundColor: quiet.primary, minHeight: 48, paddingHorizontal: 20, borderRadius: 12, justifyContent: "center" },
  retryButtonText: { color: quiet.white, fontSize: 14, fontWeight: "600" },
  emptyContainer: { alignItems: "center", justifyContent: "center", marginTop: 40, paddingHorizontal: 20 },
  emptyTitle: { fontSize: 18, fontWeight: "600", color: quiet.ink, marginBottom: 16 },
  emptySubtitle: { fontSize: 14, color: quiet.muted, textAlign: "center", lineHeight: 20 },
  detailToolbar:{minHeight:56,width:"100%",maxWidth:560,alignSelf:"center",flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:16},
  detailToolbarTitle:{fontWeight:"700",fontSize:17,color:quiet.ink},
  detailContent: {width:"100%",maxWidth:560,alignSelf:"center",padding:18,paddingTop:14,paddingBottom:24,gap:20},
  detailPass:{borderRadius:20,backgroundColor:quiet.white,borderWidth:1,borderColor:"#DCDDE0",overflow:"hidden"},
  detailPassHeader:{padding:20,gap:20},
  detailExpiry:{flexDirection:"row",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:8,paddingTop:8},
  expiryGroup:{gap:3,flex:1,minWidth:130},
  detailStatus:{fontSize:14,fontWeight:"600",color:quiet.muted},
  externalPanel:{gap:8,padding:20,borderTopWidth:StyleSheet.hairlineWidth||1,backgroundColor:quiet.white},
  detailBrand: {color:quiet.muted,fontSize:16,fontWeight:"600",flex:1},
  detailTitle: {color:quiet.ink,fontSize:26,lineHeight:34,fontWeight:"700"},
  detailBarcode: {backgroundColor:quiet.white,padding:20,gap:10,alignItems:"center",borderTopWidth:StyleSheet.hairlineWidth||1},
  barcodeRenderer:{alignSelf:"stretch"},
  barcodeExpand:{width:"100%",alignItems:"center",position:"relative"},
  expandGlyph:{position:"absolute",right:0,top:0,padding:4},
  barcodeNumber: { width: "100%", textAlign: "center", color: quiet.ink, fontSize: 17, fontWeight: "600", fontVariant: ["tabular-nums"] },
  detailInfo: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, borderBottomWidth: 1, borderBottomColor: quiet.border, paddingBottom: 14 },
  infoValue: { color: quiet.ink, fontSize: 15, fontWeight: "600" },
  detailActions:{borderTopWidth:StyleSheet.hairlineWidth||1,borderTopColor:"#E3E5E8"},
  detailAction:{minHeight:54,flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:12,borderBottomWidth:StyleSheet.hairlineWidth||1,borderBottomColor:"#E3E5E8",paddingHorizontal:4},
  detailActionLabel:{fontSize:15,fontWeight:"600",color:quiet.ink},
  detailFooter:{width:"100%",maxWidth:560,alignSelf:"center",paddingHorizontal:18,paddingTop:12,paddingBottom:12,backgroundColor:"#F3F4F5"},
  deleteButtonText: { color: quiet.danger, fontSize: 14, fontWeight: "600" },
  originalView: { flex: 1, padding: 20, gap: 12, backgroundColor: quiet.white },
  originalImage: { flex: 1, width: "100%" },
});
