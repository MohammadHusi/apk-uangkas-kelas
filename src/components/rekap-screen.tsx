import { DashboardTheme } from "@/constants/dashboard-theme";
import { useAuth } from "@/context/auth-context";
import { usePeriod } from "@/context/period-context";
import { MaterialIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import {
    Modal,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from "react-native";
import {
    SafeAreaView,
    useSafeAreaInsets,
} from "react-native-safe-area-context";

const { colors } = DashboardTheme;

interface StudentRecord {
  id: string;
  initials: string;
  name: string;
  nim: string;
  status: "lunas" | "tunggakan" | "susulan";
  timeOrAmount: string;
}

interface PeriodConfig {
  label: string;
  targetPercent: number;
  lunasCount: number;
  totalMhs: number;
  collected: string;
  target: string;
  students: StudentRecord[];
}

export default function RekapScreen() {
  const insets = useSafeAreaInsets();
  const { currentStudent, registeredStudents, logout } = useAuth();
  const isBendahara = currentStudent?.role === "bendahara";
  const {
    periods,
    activePeriodId,
    getStudentPaymentStatus,
    refreshPeriodData,
    isRefreshing,
  } = usePeriod();
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>(
    activePeriodId || "",
  );
  const [activeFilter, setActiveFilter] = useState<
    "all" | "lunas" | "susulan" | "tunggakan"
  >("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshPeriodData();
    setRefreshing(false);
  };

  // Menentukan periode terpilih atau fallback jika periode dihapus
  const isPeriodExist = periods.some((p) => p.id === selectedPeriodId);
  const activePeriod = isPeriodExist
    ? selectedPeriodId
    : activePeriodId || periods[0]?.id || "all";
  const setActivePeriod = setSelectedPeriodId;

  // Inisial avatar profil berdasarkan akun yang login
  const userInitials = useMemo(() => {
    const raw = currentStudent?.name || currentStudent?.username || "MH";
    const parts = raw.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return raw.substring(0, 2).toUpperCase();
  }, [currentStudent]);

  const currentPeriodConfig: PeriodConfig = useMemo(() => {
    if (periods.length === 0) {
      return {
        label: "Belum Ada Periode",
        targetPercent: 0,
        lunasCount: 0,
        totalMhs: 0,
        collected: "Rp 0",
        target: "Rp 0",
        students: [],
      };
    }

    const foundPeriod = periods.find((p) => p.id === activePeriod);
    const cost = foundPeriod ? foundPeriod.cost : "15.000";
    const costNum = parseInt(cost.replace(/\D/g, ""), 10) || 15000;

    // Basis siswa diambil dari akun yang terdaftar (semua anggota termasuk bendahara)
    const baseList: StudentRecord[] =
      registeredStudents.length > 0
        ? registeredStudents.map((s) => ({
            id: s.id,
            initials: s.name
              .split(" ")
              .map((n) => n[0])
              .slice(0, 2)
              .join("")
              .toUpperCase(),
            name: s.role === "bendahara" ? `${s.name} (Bendahara)` : s.name,
            nim: s.nim,
            status: "tunggakan" as const,
            timeOrAmount: `Tunggakan: Rp ${cost}`,
          }))
        : [];

    const syncedStudents = baseList.map((s) => {
      const payment = getStudentPaymentStatus(s.id, activePeriod);
      if (payment.isPaid) {
        const isSusulan = Boolean(
          payment.isSusulan ||
          (payment.paidAt && payment.paidAt.toLowerCase().includes("susulan")),
        );
        return {
          ...s,
          status: (isSusulan ? "susulan" : "lunas") as "susulan" | "lunas",
          timeOrAmount: payment.paidAt || "Lunas",
        };
      }
      if (payment.isPending) {
        return {
          ...s,
          status: "tunggakan" as const,
          timeOrAmount: payment.paidAt || "Menunggu Verifikasi",
        };
      }
      return {
        ...s,
        status: "tunggakan" as const,
        timeOrAmount: `Tunggakan: Rp ${cost}`,
      };
    });

    const calculatedPaid = syncedStudents.filter(
      (s) => s.status === "lunas" || s.status === "susulan",
    ).length;
    const totalCount = syncedStudents.length;
    const percent =
      totalCount > 0 ? Math.round((calculatedPaid / totalCount) * 100) : 0;
    const totalCollected = calculatedPaid * costNum;
    const totalTarget = totalCount * costNum;

    return {
      label: foundPeriod
        ? foundPeriod.label
        : activePeriod === "all"
          ? "Semua Periode"
          : "Periode Kas",
      targetPercent: percent,
      lunasCount: calculatedPaid,
      totalMhs: totalCount,
      collected: `Rp ${totalCollected.toLocaleString("id-ID")}`,
      target: `Rp ${totalTarget.toLocaleString("id-ID")}`,
      students: syncedStudents,
    };
  }, [activePeriod, periods, registeredStudents, getStudentPaymentStatus]);

  const filteredStudents = useMemo(() => {
    return currentPeriodConfig.students.filter((s) => {
      const matchFilter = activeFilter === "all" || s.status === activeFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q || s.name.toLowerCase().includes(q) || s.nim.includes(q);
      return matchFilter && matchSearch;
    });
  }, [activeFilter, searchQuery, currentPeriodConfig]);

  const lunasCount = currentPeriodConfig.students.filter(
    (s) => s.status === "lunas",
  ).length;
  const susulanCount = currentPeriodConfig.students.filter(
    (s) => s.status === "susulan",
  ).length;
  const tunggakanCount = currentPeriodConfig.students.filter(
    (s) => s.status === "tunggakan",
  ).length;
  const totalCount = currentPeriodConfig.students.length;

  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  const handleProfilePress = () => {
    setIsLogoutModalOpen(true);
  };

  const handleConfirmLogout = async () => {
    setIsLogoutModalOpen(false);
    await logout();
    router.replace("/login");
  };

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerBrand}>
          <Image
            source={{
              uri: "https://lh3.googleusercontent.com/aida/ALJJyrDRZ-w-mzkMbO9wKgmJlvfkfYlXU3kv4Gxk60SfKwAlGf1e9S0PqM70Bgvj_V_P5OsxYcfiGHijJY4bkYc3mYG-MrGSwN_W-1Px11Jg7SpCZcYER7bpGVk3f46AJD_7xRnIMicq_Q7Dfjvavfzs-3WAcXN6DiZLc5ef5OPQwxm94Q1W-mylWjlnW_Q-ErVSlbc7nOpfG8xUu_fEnYMbV5qiu4kxy-ydbgrMetqg1wXFvg",
            }}
            style={styles.headerLogo}
            contentFit="contain"
          />
          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle}>Rekap Kas</Text>
            <View style={styles.headerSubtitleRow}>
              <View style={styles.headerDotLive} />
              <Text style={styles.headerSubtitle}>Transparansi Keuangan</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          style={styles.profileButton}
          onPress={handleProfilePress}
          activeOpacity={0.7}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <View style={styles.initialsAvatarBadge}>
            <Text style={styles.initialsAvatarText}>{userInitials}</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Cross-platform Logout Modal */}
      <Modal visible={isLogoutModalOpen} transparent animationType="fade">
        <View style={styles.logoutModalOverlay}>
          <View style={styles.logoutModalBox}>
            <View style={styles.logoutIconCircle}>
              <MaterialIcons name="logout" size={28} color={colors.error} />
            </View>
            <Text style={styles.logoutModalTitle}>Konfirmasi Logout</Text>
            <Text style={styles.logoutModalSubtitle}>
              Apakah Anda yakin ingin keluar dari akun ini?
            </Text>
            <View style={styles.logoutModalActions}>
              <TouchableOpacity
                style={styles.logoutBtnCancel}
                onPress={() => setIsLogoutModalOpen(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.logoutBtnCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.logoutBtnConfirm}
                onPress={handleConfirmLogout}
                activeOpacity={0.85}
              >
                <Text style={styles.logoutBtnConfirmText}>Logout</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing || isRefreshing}
            onRefresh={onRefresh}
            colors={["#006c49"]}
            tintColor="#006c49"
            title="Memuat ulang rekap kas..."
            titleColor={colors.onSurfaceVariant}
          />
        }
      >
        {/* Period Buttons Horizontal Scroll */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.periodRow}
        >
          {[...periods]
            .sort((a, b) => {
              const numA =
                parseInt((a.name || a.label).replace(/[^0-9]/g, ""), 10) || 0;
              const numB =
                parseInt((b.name || b.label).replace(/[^0-9]/g, ""), 10) || 0;
              return numA - numB;
            })
            .map((item) => {
              const isSelected = activePeriod === item.id;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[
                    styles.periodChip,
                    isSelected && styles.periodChipActive,
                  ]}
                  onPress={() => setActivePeriod(item.id)}
                  activeOpacity={0.8}
                >
                  {item.isActive && (
                    <MaterialIcons
                      name="calendar-today"
                      size={14}
                      color={isSelected ? "#ffffff" : colors.onSurfaceVariant}
                      style={{ marginRight: 4 }}
                    />
                  )}
                  <Text
                    style={[
                      styles.periodChipText,
                      isSelected && styles.periodChipTextActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
        </ScrollView>

        {/* Transparency Bento Card */}
        <View style={styles.bentoCard}>
          <View style={styles.bentoCardGlow} />

          <View style={styles.bentoTop}>
            <View>
              <View style={styles.transparencyBadge}>
                <MaterialIcons
                  name="verified"
                  size={16}
                  color={colors.primary}
                />
                <Text style={styles.transparencyLabel}>
                  TRANSPARANSI ANGKATAN
                </Text>
              </View>
              <Text style={styles.bentoTitle}>{currentPeriodConfig.label}</Text>
            </View>

            <View style={styles.percentBadge}>
              <Text style={styles.percentText}>
                {currentPeriodConfig.targetPercent}% Tercapai
              </Text>
            </View>
          </View>

          {/* Progress Bar Modern & Presisi */}
          <View style={styles.progressBarContainer}>
            <View style={styles.progressTrack}>
              {currentPeriodConfig.targetPercent > 0 && (
                <View
                  style={[
                    styles.progressBarLunas,
                    {
                      width: `${currentPeriodConfig.targetPercent}%`,
                      borderTopRightRadius:
                        currentPeriodConfig.targetPercent >= 100 ? 5 : 0,
                      borderBottomRightRadius:
                        currentPeriodConfig.targetPercent >= 100 ? 5 : 0,
                    },
                  ]}
                />
              )}
              {currentPeriodConfig.targetPercent < 100 && (
                <View
                  style={[
                    styles.progressBarTunggakan,
                    {
                      width: `${100 - currentPeriodConfig.targetPercent}%`,
                      borderTopLeftRadius:
                        currentPeriodConfig.targetPercent <= 0 ? 5 : 0,
                      borderBottomLeftRadius:
                        currentPeriodConfig.targetPercent <= 0 ? 5 : 0,
                    },
                  ]}
                />
              )}
            </View>

            <View style={styles.progressLegendRow}>
              <View style={styles.legendItem}>
                <View
                  style={[styles.legendDot, { backgroundColor: "#006c49" }]}
                />
                <Text style={styles.legendBoldText}>
                  {currentPeriodConfig.lunasCount} Lunas
                </Text>
                <Text style={styles.legendSubText}>
                  / {currentPeriodConfig.totalMhs} Siswa
                </Text>
              </View>

              <View style={styles.legendItem}>
                <View
                  style={[styles.legendDot, { backgroundColor: "#ba1a1a" }]}
                />
                <Text style={[styles.legendBoldText, { color: "#ba1a1a" }]}>
                  {currentPeriodConfig.totalMhs -
                    currentPeriodConfig.lunasCount}{" "}
                  Belum Bayar
                </Text>
              </View>
            </View>
          </View>

          {/* Financial Breakdown */}
          <View style={styles.breakdownBox}>
            <View style={styles.breakdownCol}>
              <View style={styles.breakdownLabelRow}>
                <MaterialIcons
                  name="arrow-circle-up"
                  size={13}
                  color="#006c49"
                />
                <Text style={styles.breakdownLabel}>Terkumpul Pekan Ini</Text>
              </View>
              <Text style={styles.breakdownValueCollected}>
                {currentPeriodConfig.collected}
              </Text>
            </View>
            <View style={styles.breakdownDivider} />
            <View style={[styles.breakdownCol, { alignItems: "flex-end" }]}>
              <View style={styles.breakdownLabelRow}>
                <MaterialIcons
                  name="track-changes"
                  size={13}
                  color={colors.onSurfaceVariant}
                />
                <Text style={styles.breakdownLabel}>Target Keseluruhan</Text>
              </View>
              <Text style={styles.breakdownValueTarget}>
                {currentPeriodConfig.target}
              </Text>
            </View>
          </View>
        </View>

        {/* Search Bar & Filter Controls */}
        <View style={styles.searchSection}>
          <View style={styles.searchBar}>
            <MaterialIcons
              name="search"
              size={20}
              color={colors.outline}
              style={styles.searchIcon}
            />
            <TextInput
              style={styles.searchInput}
              placeholder="Cari nama atau NIM teman..."
              placeholderTextColor={colors.outlineVariant}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery("")}
                activeOpacity={0.7}
              >
                <MaterialIcons
                  name="cancel"
                  size={18}
                  color={colors.outlineVariant}
                />
              </TouchableOpacity>
            )}
          </View>

          {/* Filter Status Chips (Bisa scroll horizontal kanan-kiri) */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterChipsRow}
          >
            <TouchableOpacity
              style={[
                styles.filterChip,
                activeFilter === "all" && styles.filterChipActive,
              ]}
              onPress={() => setActiveFilter("all")}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.filterChipText,
                  activeFilter === "all" && styles.filterChipTextActive,
                ]}
              >
                Semua
              </Text>
              <View
                style={[
                  styles.badgeCount,
                  activeFilter === "all" && styles.badgeCountActive,
                ]}
              >
                <Text
                  style={[
                    styles.badgeCountText,
                    activeFilter === "all" && styles.badgeCountTextActive,
                  ]}
                >
                  {totalCount}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterChip,
                activeFilter === "lunas" && styles.filterChipActive,
              ]}
              onPress={() => setActiveFilter("lunas")}
              activeOpacity={0.8}
            >
              <View
                style={[
                  styles.filterDot,
                  { backgroundColor: colors.primaryContainer },
                ]}
              />
              <Text
                style={[
                  styles.filterChipText,
                  activeFilter === "lunas" && styles.filterChipTextActive,
                ]}
              >
                Lunas
              </Text>
              <View
                style={[
                  styles.badgeCount,
                  activeFilter === "lunas" && styles.badgeCountActive,
                ]}
              >
                <Text
                  style={[
                    styles.badgeCountText,
                    activeFilter === "lunas" && styles.badgeCountTextActive,
                  ]}
                >
                  {lunasCount}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterChip,
                activeFilter === "susulan" && styles.filterChipActive,
              ]}
              onPress={() => setActiveFilter("susulan")}
              activeOpacity={0.8}
            >
              <View
                style={[styles.filterDot, { backgroundColor: "#0284c7" }]}
              />
              <Text
                style={[
                  styles.filterChipText,
                  activeFilter === "susulan" && styles.filterChipTextActive,
                ]}
              >
                Bayar Susulan
              </Text>
              <View
                style={[
                  styles.badgeCount,
                  activeFilter === "susulan" && styles.badgeCountActive,
                ]}
              >
                <Text
                  style={[
                    styles.badgeCountText,
                    activeFilter === "susulan" && styles.badgeCountTextActive,
                  ]}
                >
                  {susulanCount}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterChip,
                activeFilter === "tunggakan" && styles.filterChipActive,
              ]}
              onPress={() => setActiveFilter("tunggakan")}
              activeOpacity={0.8}
            >
              <View
                style={[
                  styles.filterDot,
                  { backgroundColor: colors.tertiaryContainer },
                ]}
              />
              <Text
                style={[
                  styles.filterChipText,
                  activeFilter === "tunggakan" && styles.filterChipTextActive,
                ]}
              >
                Belum Bayar
              </Text>
              <View
                style={[
                  styles.badgeCount,
                  activeFilter === "tunggakan" && styles.badgeCountActive,
                ]}
              >
                <Text
                  style={[
                    styles.badgeCountText,
                    activeFilter === "tunggakan" && styles.badgeCountTextActive,
                  ]}
                >
                  {tunggakanCount}
                </Text>
              </View>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {/* Student Ledger List */}
        <View style={styles.studentList}>
          {filteredStudents.length > 0 ? (
            filteredStudents.map((item) => (
              <View key={item.id} style={styles.studentCard}>
                <View style={styles.studentLeft}>
                  <View
                    style={[
                      styles.avatarBadge,
                      item.status === "lunas"
                        ? styles.avatarBadgeLunas
                        : item.status === "susulan"
                          ? { backgroundColor: "#e0f2fe" }
                          : styles.avatarBadgeTunggakan,
                    ]}
                  >
                    <Text
                      style={[
                        styles.avatarText,
                        item.status === "lunas"
                          ? styles.avatarTextLunas
                          : item.status === "susulan"
                            ? { color: "#0284c7" }
                            : styles.avatarTextTunggakan,
                      ]}
                    >
                      {item.initials}
                    </Text>
                  </View>

                  <View style={styles.studentInfo}>
                    <Text style={styles.studentName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <View style={styles.studentNimRow}>
                      <MaterialIcons
                        name="badge"
                        size={11}
                        color={colors.onSurfaceVariant}
                      />
                      <Text style={styles.studentNim}>
                        NIS / NIM {item.nim}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.studentRight}>
                  {item.status === "lunas" ? (
                    <View style={styles.lunasBadge}>
                      <MaterialIcons
                        name="check-circle"
                        size={12}
                        color="#006c49"
                      />
                      <Text style={styles.lunasText}>LUNAS</Text>
                    </View>
                  ) : item.status === "susulan" ? (
                    <View
                      style={[
                        styles.lunasBadge,
                        { backgroundColor: "#e0f2fe" },
                      ]}
                    >
                      <MaterialIcons name="history" size={12} color="#0284c7" />
                      <Text style={[styles.lunasText, { color: "#0284c7" }]}>
                        SUSULAN
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.tunggakanBadge}>
                      <MaterialIcons
                        name="error-outline"
                        size={12}
                        color="#ba1a1a"
                      />
                      <Text style={styles.tunggakanText}>BELUM BAYAR</Text>
                    </View>
                  )}
                  <Text
                    style={[
                      styles.studentTimeText,
                      item.status === "tunggakan" &&
                        styles.studentTimeTextTunggakan,
                      item.status === "susulan" && {
                        color: "#0284c7",
                        fontWeight: "600",
                      },
                    ]}
                  >
                    {item.timeOrAmount}
                  </Text>
                </View>
              </View>
            ))
          ) : periods.length === 0 ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyIconCircle}>
                <MaterialIcons
                  name="event-busy"
                  size={32}
                  color={colors.outline}
                />
              </View>
              <Text style={styles.emptyTitle}>Belum Ada Periode Kas</Text>
              <Text style={styles.emptySubtitle}>
                Data tagihan dan status iuran kas akan muncul setelah bendahara
                membuat periode kas.
              </Text>
            </View>
          ) : (
            <View style={styles.emptyState}>
              <View
                style={[
                  styles.emptyIconCircle,
                  activeFilter === "susulan" && { backgroundColor: "#e0f2fe" },
                  activeFilter === "lunas" && { backgroundColor: "#dcfce7" },
                  activeFilter === "tunggakan" && {
                    backgroundColor: "#fee2e2",
                  },
                ]}
              >
                <MaterialIcons
                  name={
                    searchQuery
                      ? "person-search"
                      : activeFilter === "susulan"
                        ? "history"
                        : activeFilter === "lunas"
                          ? "verified"
                          : activeFilter === "tunggakan"
                            ? "error-outline"
                            : "people-outline"
                  }
                  size={32}
                  color={
                    activeFilter === "susulan"
                      ? "#0284c7"
                      : activeFilter === "lunas"
                        ? "#006c49"
                        : activeFilter === "tunggakan"
                          ? "#ba1a1a"
                          : colors.outline
                  }
                />
              </View>
              <Text style={styles.emptyTitle}>
                {searchQuery
                  ? "Data Tidak Ditemukan"
                  : activeFilter === "susulan"
                    ? "Belum Ada Bayar Susulan"
                    : activeFilter === "lunas"
                      ? "Belum Ada Mahasiswa Lunas"
                      : activeFilter === "tunggakan"
                        ? "Semua Mahasiswa Sudah Lunas 🎉"
                        : "Belum Ada Mahasiswa"}
              </Text>
              <Text style={styles.emptySubtitle}>
                {searchQuery
                  ? `Tidak ada hasil untuk pencarian "${searchQuery}". Coba periksa kembali ejaan nama atau NIM.`
                  : activeFilter === "susulan"
                    ? "Tidak ada mahasiswa yang melakukan pembayaran susulan pada periode ini."
                    : activeFilter === "lunas"
                      ? "Belum ada pembayaran yang tercatat lunas pada periode ini."
                      : activeFilter === "tunggakan"
                        ? "Hebat! Tidak ada tunggakan kas pada periode ini."
                        : "Daftar mahasiswa akan muncul di sini."}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Floating Bottom Nav */}
      <View
        style={[
          styles.bottomNavWrapper,
          {
            paddingBottom: insets.bottom > 0 ? insets.bottom : 8,
          },
        ]}
      >
        <View style={styles.bottomNav}>
          <TouchableOpacity
            style={styles.navItem}
            onPress={() => router.push("/dashboard")}
            activeOpacity={0.8}
          >
            <MaterialIcons
              name="home"
              size={24}
              color={colors.onSurfaceVariant}
            />
            <Text style={styles.navLabel}>Beranda</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.navItem} activeOpacity={0.8}>
            <MaterialIcons name="group" size={22} color={colors.primary} />
            <Text style={[styles.navLabel, styles.navLabelActive]}>Rekap</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navItem}
            onPress={() => router.push("/riwayat")}
            activeOpacity={0.8}
          >
            <MaterialIcons
              name="receipt-long"
              size={22}
              color={colors.onSurfaceVariant}
            />
            <Text style={styles.navLabel}>Riwayat</Text>
          </TouchableOpacity>

          {isBendahara && (
            <TouchableOpacity
              style={styles.navItem}
              onPress={() => router.push("/bendahara")}
              activeOpacity={0.8}
            >
              <MaterialIcons
                name="shield"
                size={22}
                color={colors.onSurfaceVariant}
              />
              <Text style={styles.navLabel}>Bendahara</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  header: {
    height: 60,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(248, 249, 255, 0.95)",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(11, 28, 48, 0.04)",
    zIndex: 10,
  },
  headerBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerLogo: {
    width: 34,
    height: 34,
  },
  headerTitleContainer: {
    flexDirection: "column",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.onSurface,
    letterSpacing: -0.3,
  },
  headerSubtitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 1,
  },
  headerDotLive: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#006c49",
  },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: "600",
    color: "#006c49",
    letterSpacing: 0.1,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  notificationButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  profileButton: {
    padding: 2,
  },
  profileAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: "rgba(0, 108, 73, 0.25)",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 135,
    gap: 16,
  },
  periodHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  periodLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.onSurfaceVariant,
    letterSpacing: 0.6,
  },
  cycleBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  pulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primaryContainer,
  },
  cycleText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.primary,
  },
  periodRow: {
    flexDirection: "row",
    gap: 8,
    paddingVertical: 2,
  },
  periodChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.surfaceContainerLow,
  },
  periodChipActive: {
    backgroundColor: colors.secondary,
    shadowColor: colors.secondary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  periodChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.onSurfaceVariant,
  },
  periodChipTextActive: {
    color: "#ffffff",
    fontWeight: "700",
  },
  bentoCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 24,
    padding: 18,
    shadowColor: "#0b1c30",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
    position: "relative",
    overflow: "hidden",
    gap: 14,
  },
  bentoCardGlow: {
    position: "absolute",
    top: -20,
    right: -20,
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "rgba(0, 108, 73, 0.08)",
  },
  bentoTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  transparencyBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 4,
  },
  transparencyLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.primary,
    letterSpacing: 0.5,
  },
  bentoTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.onSurface,
  },
  percentBadge: {
    backgroundColor: "rgba(0, 108, 73, 0.1)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
  },
  percentText: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.primary,
  },
  progressBarContainer: {
    gap: 8,
  },
  progressTrack: {
    height: 10,
    backgroundColor: colors.surfaceContainerHigh,
    borderRadius: 5,
    flexDirection: "row",
    padding: 2,
    alignItems: "center",
    gap: 3,
  },
  progressBarLunas: {
    height: "100%",
    backgroundColor: colors.primaryContainer,
    borderRadius: 4,
  },
  progressBarTunggakan: {
    height: "100%",
    backgroundColor: colors.tertiaryContainer,
    borderRadius: 4,
  },
  progressLegendRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  legendBoldText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.primary,
  },
  legendSubText: {
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  breakdownBox: {
    backgroundColor: "#f1f5f9",
    borderRadius: 16,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  breakdownCol: {
    flex: 1,
  },
  breakdownLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 4,
  },
  breakdownDivider: {
    width: 1,
    height: 32,
    backgroundColor: "rgba(0, 0, 0, 0.08)",
    marginHorizontal: 12,
  },
  breakdownLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.onSurfaceVariant,
  },
  breakdownValueCollected: {
    fontSize: 16,
    fontWeight: "800",
    color: "#006c49",
  },
  breakdownValueTarget: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.onSurface,
  },
  searchSection: {
    gap: 10,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.06)",
    paddingHorizontal: 12,
    height: 46,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: colors.onSurface,
  },
  filterChipsRow: {
    flexDirection: "row",
    gap: 8,
    paddingRight: 16,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: colors.surfaceContainerLow,
  },
  filterChipActive: {
    backgroundColor: colors.secondary,
    shadowColor: colors.secondary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  filterDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.onSurfaceVariant,
  },
  filterChipTextActive: {
    color: "#ffffff",
  },
  badgeCount: {
    backgroundColor: colors.surfaceContainerHigh,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
  },
  badgeCountActive: {
    backgroundColor: "rgba(255, 255, 255, 0.25)",
  },
  badgeCountText: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.onSurfaceVariant,
  },
  badgeCountTextActive: {
    color: "#ffffff",
  },
  studentList: {
    gap: 10,
  },
  studentCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#ffffff",
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.05)",
    shadowColor: "#0b1c30",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2,
  },
  studentLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  avatarBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
  },
  avatarBadgeLunas: {
    backgroundColor: "#e6f4ea",
    borderColor: "#006c49",
  },
  avatarBadgeTunggakan: {
    backgroundColor: "#ffeaea",
    borderColor: "#ba1a1a",
  },
  avatarText: {
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  avatarTextLunas: {
    color: "#006c49",
  },
  avatarTextTunggakan: {
    color: "#ba1a1a",
  },
  studentInfo: {
    flex: 1,
  },
  studentName: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.onSurface,
  },
  studentNimRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  studentNim: {
    fontSize: 11,
    color: colors.onSurfaceVariant,
    fontWeight: "500",
  },
  studentRight: {
    alignItems: "flex-end",
    gap: 4,
  },
  lunasBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#e6f4ea",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  lunasText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#006c49",
    letterSpacing: 0.4,
  },
  tunggakanBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#ffeaea",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  tunggakanText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#ba1a1a",
    letterSpacing: 0.4,
  },
  studentTimeText: {
    fontSize: 10,
    color: colors.onSurfaceVariant,
  },
  studentTimeTextTunggakan: {
    color: "#ba1a1a",
    fontWeight: "600",
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 32,
    paddingHorizontal: 20,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.surfaceContainerHigh,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.onSurface,
  },
  emptySubtitle: {
    fontSize: 11,
    color: colors.onSurfaceVariant,
    textAlign: "center",
    marginTop: 4,
    maxWidth: 220,
  },
  waReminderCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "rgba(0, 108, 73, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(0, 108, 73, 0.2)",
    padding: 14,
    borderRadius: 18,
    marginTop: 6,
  },
  waIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  waTextContainer: {
    flex: 1,
  },
  waTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.primary,
  },
  waSub: {
    fontSize: 11,
    color: colors.onSurfaceVariant,
    marginTop: 2,
  },
  toastContainer: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 95,
    zIndex: 99,
    alignItems: "center",
  },
  toastCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.inverseSurface,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  toastText: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.inverseOnSurface,
  },
  bottomNavWrapper: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#ffffff",
    borderTopWidth: 1,
    borderTopColor: "rgba(229, 238, 255, 0.9)",
    shadowColor: "#0b1c30",
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 8,
  },
  bottomNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    backgroundColor: "#ffffff",
    paddingVertical: 8,
    paddingHorizontal: 8,
    width: "100%",
  },
  navItem: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
    paddingHorizontal: 8,
    minWidth: 60,
  },
  navLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: colors.onSurfaceVariant,
    marginTop: 2,
  },
  navLabelActive: {
    color: colors.primary,
    fontWeight: "700",
  },
  logoutModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(11, 28, 48, 0.55)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  logoutModalBox: {
    width: "100%",
    maxWidth: 320,
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 24,
    padding: 22,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  logoutIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.errorContainer,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  logoutModalTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.onSurface,
    textAlign: "center",
  },
  logoutModalSubtitle: {
    fontSize: 13,
    color: colors.onSurfaceVariant,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 20,
  },
  logoutModalActions: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
  },
  logoutBtnCancel: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surfaceContainerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutBtnCancelText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.onSurface,
  },
  logoutBtnConfirm: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.error,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutBtnConfirmText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#ffffff",
  },
  initialsAvatarBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#e6f4ea",
    borderWidth: 1.5,
    borderColor: "#006c49",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#006c49",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  initialsAvatarText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#006c49",
    letterSpacing: 0.5,
  },
});
