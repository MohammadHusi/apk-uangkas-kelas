import { DashboardTheme } from "@/constants/dashboard-theme";
import { useAuth } from "@/context/auth-context";
import { usePeriod } from "@/context/period-context";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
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

interface TransactionRecord {
  id: string;
  title: string;
  studentName?: string;
  nim?: string;
  subtitle?: string;
  date: string;
  amount: string;
  type: "masuk" | "keluar";
  category: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  status: "Lunas" | "Terverifikasi";
}

export default function RiwayatScreen() {
  const insets = useSafeAreaInsets();
  const { currentStudent, registeredStudents } = useAuth();
  const {
    periods,
    getStudentPaymentStatus,
    expenses,
    refreshPeriodData,
    isRefreshing,
  } = usePeriod();
  const isBendahara = currentStudent?.role === "bendahara";
  const [filterType, setFilterType] = useState<"semua" | "masuk" | "keluar">(
    "semua",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshPeriodData();
    setRefreshing(false);
  };

  // Transaksi riil kas masuk & kas keluar
  const realTransactions: TransactionRecord[] = React.useMemo(() => {
    const list: TransactionRecord[] = [];

    // Kas Masuk dari Mahasiswa
    periods.forEach((period) => {
      registeredStudents.forEach((student) => {
        const payment = getStudentPaymentStatus(student.nim, period.id);
        if (payment.isPaid) {
          list.push({
            id: `pay_${period.id}_${student.id}`,
            title: `Iuran ${period.name || period.label}`,
            studentName: student.name,
            nim: student.nim,
            date: payment.paidAt || "Lunas",
            amount: `+ Rp ${period.cost}`,
            type: "masuk",
            category: "Iuran",
            icon: "account-balance-wallet",
            status: "Lunas",
          });
        }
      });
    });

    // Kas Keluar (Pengeluaran yang dicatat oleh bendahara)
    expenses.forEach((item) => {
      const cleanNum = parseInt(item.amount.replace(/[^0-9]/g, ""), 10) || 0;
      list.push({
        id: `exp_${item.id}`,
        title: item.title,
        subtitle: item.author,
        date: item.date,
        amount: `- Rp ${cleanNum.toLocaleString("id-ID")}`,
        type: "keluar",
        category: item.category || "Operasional Kas",
        icon: (item.icon as any) || "receipt-long",
        status: "Terverifikasi",
      });
    });

    return list;
  }, [periods, registeredStudents, getStudentPaymentStatus, expenses]);

  const totalMasukNum = React.useMemo(() => {
    return realTransactions
      .filter((t) => t.type === "masuk")
      .reduce(
        (sum, t) => sum + (parseInt(t.amount.replace(/\D/g, ""), 10) || 0),
        0,
      );
  }, [realTransactions]);

  const totalKeluarNum = React.useMemo(() => {
    return realTransactions
      .filter((t) => t.type === "keluar")
      .reduce(
        (sum, t) => sum + (parseInt(t.amount.replace(/\D/g, ""), 10) || 0),
        0,
      );
  }, [realTransactions]);

  const filteredTransactions = realTransactions.filter((item) => {
    const matchFilter =
      filterType === "semua" ? true : item.type === filterType;
    const q = searchQuery.toLowerCase().trim();
    const matchSearch =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      (item.studentName && item.studentName.toLowerCase().includes(q)) ||
      (item.nim && item.nim.toLowerCase().includes(q));
    return matchFilter && matchSearch;
  });

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <MaterialIcons
              name="arrow-back"
              size={22}
              color={colors.onSurface}
            />
          </TouchableOpacity>
          <View>
            <Text style={styles.headerTitle}>Riwayat Transaksi</Text>
            <View style={styles.headerSubtitleRow}>
              <View style={styles.headerDotLive} />
              <Text style={styles.headerSubtitle}>
                Catatan Kas Masuk & Keluar
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.badgeCount}>
          <Text style={styles.badgeCountText}>
            {filteredTransactions.length} Data
          </Text>
        </View>
      </View>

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
            title="Memuat ulang riwayat..."
            titleColor={colors.onSurfaceVariant}
          />
        }
      >
        {/* Ringkasan Ringkas */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryItem}>
            <View style={styles.summaryIconUp}>
              <MaterialIcons name="arrow-downward" size={18} color="#006c49" />
            </View>
            <View>
              <Text style={styles.summaryLabel}>Total Iuran Masuk</Text>
              <Text style={styles.summaryValGreen}>
                + Rp {totalMasukNum.toLocaleString("id-ID")}
              </Text>
            </View>
          </View>

          <View style={styles.summaryDivider} />

          <View style={styles.summaryItem}>
            <View style={styles.summaryIconDown}>
              <MaterialIcons name="arrow-upward" size={18} color="#ba1a1a" />
            </View>
            <View>
              <Text style={styles.summaryLabel}>Pengeluaran Kas</Text>
              <Text style={styles.summaryValRed}>
                - Rp {totalKeluarNum.toLocaleString("id-ID")}
              </Text>
            </View>
          </View>
        </View>

        {/* Search Input */}
        <View style={styles.searchWrapper}>
          <MaterialIcons
            name="search"
            size={20}
            color={colors.outline}
            style={styles.searchIcon}
          />
          <TextInput
            style={styles.searchInput}
            placeholder="Cari transaksi, keperluan, ATK..."
            placeholderTextColor={colors.outlineVariant}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery("")}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <MaterialIcons name="cancel" size={18} color={colors.outline} />
            </TouchableOpacity>
          )}
        </View>

        {/* Filter Pills */}
        <View style={styles.filterRow}>
          <TouchableOpacity
            style={[
              styles.filterChip,
              filterType === "semua" && styles.filterChipActive,
            ]}
            onPress={() => setFilterType("semua")}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.filterChipText,
                filterType === "semua" && styles.filterChipTextActive,
              ]}
            >
              Semua
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.filterChip,
              filterType === "masuk" && styles.filterChipActive,
            ]}
            onPress={() => setFilterType("masuk")}
            activeOpacity={0.7}
          >
            <MaterialIcons
              name="add-circle-outline"
              size={15}
              color={filterType === "masuk" ? colors.onPrimary : colors.primary}
            />
            <Text
              style={[
                styles.filterChipText,
                filterType === "masuk" && styles.filterChipTextActive,
              ]}
            >
              Kas Masuk (Iuran)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.filterChip,
              filterType === "keluar" && styles.filterChipActive,
            ]}
            onPress={() => setFilterType("keluar")}
            activeOpacity={0.7}
          >
            <MaterialIcons
              name="remove-circle-outline"
              size={15}
              color={
                filterType === "keluar" ? colors.onPrimary : colors.tertiary
              }
            />
            <Text
              style={[
                styles.filterChipText,
                filterType === "keluar" && styles.filterChipTextActive,
              ]}
            >
              Pengeluaran
            </Text>
          </TouchableOpacity>
        </View>

        {/* Transaction List */}
        <View style={styles.txListContainer}>
          {filteredTransactions.length === 0 ? (
            <View style={styles.emptyState}>
              <MaterialIcons
                name="receipt"
                size={48}
                color={colors.outlineVariant}
              />
              <Text style={styles.emptyTitle}>
                Tidak ada transaksi ditemukan
              </Text>
              <Text style={styles.emptySub}>
                Coba kata kunci atau filter lain
              </Text>
            </View>
          ) : (
            filteredTransactions.map((tx, index) => (
              <View key={tx.id} style={styles.txCard}>
                <View
                  style={[
                    styles.txIconBox,
                    tx.type === "masuk"
                      ? styles.txIconBoxGreen
                      : styles.txIconBoxRed,
                  ]}
                >
                  <MaterialIcons
                    name={
                      tx.type === "masuk" ? "arrow-downward" : "arrow-upward"
                    }
                    size={20}
                    color={tx.type === "masuk" ? "#006c49" : "#ba1a1a"}
                  />
                </View>

                <View style={styles.txInfo}>
                  <Text style={styles.txTitle} numberOfLines={1}>
                    {tx.title}
                  </Text>
                  {tx.studentName && (
                    <Text style={styles.txStudentName} numberOfLines={1}>
                      {tx.studentName}
                    </Text>
                  )}
                  <View style={styles.txBottomRow}>
                    <Text style={styles.txDate}>{tx.date}</Text>
                    <View style={styles.categoryBadge}>
                      <Text style={styles.categoryBadgeText}>
                        {tx.category}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.txAmountCol}>
                  <Text
                    style={[
                      styles.txAmount,
                      tx.type === "masuk"
                        ? styles.txAmountGreen
                        : styles.txAmountRed,
                    ]}
                  >
                    {tx.amount}
                  </Text>
                  <View
                    style={[
                      styles.txStatusPill,
                      tx.type === "masuk"
                        ? styles.txStatusPillGreen
                        : styles.txStatusPillBlue,
                    ]}
                  >
                    <Text
                      style={[
                        styles.txStatusText,
                        tx.type === "masuk"
                          ? styles.txStatusTextGreen
                          : styles.txStatusTextBlue,
                      ]}
                    >
                      {tx.status}
                    </Text>
                  </View>
                </View>
              </View>
            ))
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

          <TouchableOpacity
            style={styles.navItem}
            onPress={() => router.push("/rekap")}
            activeOpacity={0.8}
          >
            <MaterialIcons
              name="group"
              size={22}
              color={colors.onSurfaceVariant}
            />
            <Text style={styles.navLabel}>Rekap</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.navItem} activeOpacity={0.8}>
            <MaterialIcons
              name="receipt-long"
              size={22}
              color={colors.primary}
            />
            <Text style={[styles.navLabel, styles.navLabelActive]}>
              Riwayat
            </Text>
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
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceContainerLowest,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.onSurface,
    letterSpacing: -0.2,
  },
  headerSubtitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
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
  badgeCount: {
    backgroundColor: colors.primaryFixed,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeCountText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.onPrimaryFixed,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 135,
    gap: 14,
  },
  summaryCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 18,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  summaryItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  summaryIconUp: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0, 108, 73, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  summaryIconDown: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(186, 26, 26, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  summaryLabel: {
    fontSize: 11,
    color: colors.onSurfaceVariant,
    fontWeight: "500",
  },
  summaryValGreen: {
    fontSize: 14,
    fontWeight: "700",
    color: "#006c49",
    marginTop: 2,
  },
  summaryValRed: {
    fontSize: 14,
    fontWeight: "700",
    color: "#ba1a1a",
    marginTop: 2,
  },
  summaryDivider: {
    width: 1,
    height: 34,
    backgroundColor: colors.surfaceContainerHigh,
    marginHorizontal: 12,
  },
  searchWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 46,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
    gap: 8,
  },
  searchIcon: {
    marginLeft: 2,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: colors.onSurface,
    paddingVertical: 0,
  },
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: colors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.onSurfaceVariant,
  },
  filterChipTextActive: {
    color: colors.onPrimary,
  },
  txListContainer: {
    gap: 10,
    marginTop: 4,
  },
  txCard: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.05)",
    shadowColor: "#0b1c30",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2,
  },
  txIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
  },
  txIconBoxGreen: {
    backgroundColor: "#e6f4ea",
    borderColor: "#006c49",
  },
  txIconBoxRed: {
    backgroundColor: "#ffeaea",
    borderColor: "#ba1a1a",
  },
  txInfo: {
    flex: 1,
  },
  txTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.onSurface,
  },
  txStudentName: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.onSurfaceVariant,
    marginTop: 2,
  },
  txBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 5,
  },
  txDate: {
    fontSize: 10,
    color: colors.outline,
    fontWeight: "500",
  },
  categoryBadge: {
    backgroundColor: colors.surfaceContainerHigh,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  categoryBadgeText: {
    fontSize: 9,
    fontWeight: "600",
    color: colors.onSurfaceVariant,
  },
  txAmountCol: {
    alignItems: "flex-end",
    gap: 4,
  },
  txAmount: {
    fontSize: 14,
    fontWeight: "800",
  },
  txAmountGreen: {
    color: "#006c49",
  },
  txAmountRed: {
    color: "#ba1a1a",
  },
  txStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  txStatusPillGreen: {
    backgroundColor: "#e6f4ea",
  },
  txStatusPillBlue: {
    backgroundColor: "#ffeaea",
  },
  txStatusText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  txStatusTextGreen: {
    color: "#006c49",
  },
  txStatusTextBlue: {
    color: "#5654a8",
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.onSurface,
  },
  emptySub: {
    fontSize: 12,
    color: colors.outline,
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
});
