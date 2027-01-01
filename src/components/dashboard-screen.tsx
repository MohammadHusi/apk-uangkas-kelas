import { DashboardTheme } from "@/constants/dashboard-theme";
import { useAuth } from "@/context/auth-context";
import { usePeriod } from "@/context/period-context";
import { MaterialIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import {
    Alert,
    KeyboardAvoidingView,
    Modal,
    Platform,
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

interface HistoryItem {
  id: string;
  week: string;
  date: string;
  amount: string;
  status: "Lunas" | "Menunggak";
}

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const { currentStudent, registeredStudents, updateStudent, logout } =
    useAuth();
  const {
    periods,
    activePeriod,
    getStudentPaymentStatus,
    requestSelfPayment,
    expenses,
  } = usePeriod();
  const isBendahara = currentStudent?.role === "bendahara";
  const params = useLocalSearchParams<{
    name?: string;
    nim?: string;
    username?: string;
  }>();
  const displayName =
    currentStudent?.name ||
    params.name ||
    (params.username ? `@${params.username}` : "Aditya Pratama");
  const displayNim = currentStudent?.nim || params.nim || "2210511042";

  // Inisial avatar profil berdasarkan nama/username mahasiswa (contoh: Mohammad Husi -> MH)
  const userInitials = useMemo(() => {
    const raw =
      currentStudent?.name ||
      params.name ||
      currentStudent?.username ||
      params.username ||
      "MH";
    const parts = raw.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return raw.substring(0, 2).toUpperCase();
  }, [currentStudent, params]);

  // Hitung total kas masuk secara dinamis berdasarkan pembayaran semua siswa/bendahara
  const totalKasMasukDinamis = useMemo(() => {
    return periods.reduce((sum, period) => {
      const costNum = parseInt(period.cost.replace(/\D/g, ""), 10) || 15000;
      const lunasCount = registeredStudents.filter(
        (mhs) => getStudentPaymentStatus(mhs.nim, period.id).isPaid,
      ).length;
      return sum + lunasCount * costNum;
    }, 0);
  }, [periods, registeredStudents, getStudentPaymentStatus]);

  // Hitung total kas keluar secara dinamis dari pengeluaran kas
  const totalKasKeluarDinamis = useMemo(() => {
    return expenses.reduce((sum, item) => {
      const num = parseInt(item.amount.replace(/[^0-9]/g, ""), 10) || 0;
      return sum + num;
    }, 0);
  }, [expenses]);

  const saldoKasBersih = totalKasMasukDinamis - totalKasKeluarDinamis;

  // State untuk memilih periode yang ingin dilihat/dibayar oleh mahasiswa
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>("");
  const [isPeriodPickerOpen, setIsPeriodPickerOpen] = useState(false);

  // Periode yang sedang ditampilkan pada kartu status tagihan (bisa periode aktif atau periode lampau yang dipilih mahasiswa)
  const displayedPeriod = useMemo(() => {
    if (selectedPeriodId) {
      const found = periods.find((p) => p.id === selectedPeriodId);
      if (found) return found;
    }
    return activePeriod;
  }, [periods, selectedPeriodId, activePeriod]);

  // Ambil identifier untuk sinkronisasi status pembayaran tagihan
  const studentIdentifier =
    currentStudent?.nim ||
    params.nim ||
    currentStudent?.username ||
    params.username ||
    currentStudent?.name ||
    params.name ||
    "23081010045";
  const currentPayment = getStudentPaymentStatus(
    studentIdentifier,
    displayedPeriod.id,
  );

  const [activeTab, setActiveTab] = useState<
    "dashboard" | "rekap" | "riwayat" | "bendahara"
  >("dashboard");
  const [isConfirming, setIsConfirming] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [showToast, setShowToast] = useState(false);

  // Status apakah tagihan periode yang dipilih ini sudah lunas atau sedang dalam proses konfirmasi
  const isPaid = currentPayment.isPaid;
  const isPending = Boolean(currentPayment.isPending);

  // Riwayat Iuran Personal dinamis sesuai tanggal dan waktu bayar asli hp
  const historyList = useMemo(() => {
    return periods
      .map((p) => {
        const payment = getStudentPaymentStatus(studentIdentifier, p.id);
        const isPeriodPaid = payment.isPaid;
        return {
          id: p.id,
          week: p.name || p.label,
          date: isPeriodPaid
            ? `Dibayar: ${payment.paidAt || new Date().toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}`
            : `Jatuh tempo: ${p.dueDate || "-"}`,
          amount: `Rp ${p.cost}`,
          status: (isPeriodPaid ? "Lunas" : "Menunggak") as
            | "Lunas"
            | "Menunggak",
          isPaid: isPeriodPaid,
        };
      })
      .filter((item) => item.isPaid);
  }, [periods, studentIdentifier, getStudentPaymentStatus]);

  // Modal Konfirmasi Pembayaran Kas
  const [isPayConfirmModalOpen, setIsPayConfirmModalOpen] = useState(false);

  const handleConfirmPay = () => {
    if (isPaid || isPending || isConfirming) return;
    setIsPayConfirmModalOpen(true);
  };

  const executePayment = async () => {
    setIsPayConfirmModalOpen(false);
    setIsConfirming(true);

    const result = await requestSelfPayment(displayedPeriod.id);
    setIsConfirming(false);

    if (result.success) {
      setIsConfirmed(true);
      setShowToast(true);
      setTimeout(() => {
        setShowToast(false);
      }, 3500);
    }
  };

  const handleNotificationPress = () => {
    Alert.alert(
      "Notifikasi Kas",
      isPaid
        ? `Status Tagihan: Iuran kas ${activePeriod.label || activePeriod.name} sebesar Rp ${activePeriod.cost} sudah LUNAS terverifikasi.`
        : `Pengingat: Tagihan kas ${activePeriod.label || activePeriod.name} sebesar Rp ${activePeriod.cost} telah jatuh tempo pada ${activePeriod.dueDate || "22 Maret 2025"}.`,
    );
  };

  // State Menu Avatar Profil & Setting Akun
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isAccountSettingsOpen, setIsAccountSettingsOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
    }, 1000);
  };

  // Form State Setting Akun
  const [settingName, setSettingName] = useState(displayName);
  const [settingNim, setSettingNim] = useState(displayNim);
  const [settingUsername, setSettingUsername] = useState(
    currentStudent?.username || "",
  );
  const [settingPassword, setSettingPassword] = useState("");
  const [showSettingPassword, setShowSettingPassword] = useState(false);
  const [settingError, setSettingError] = useState<string | null>(null);

  const handleProfilePress = () => {
    setIsProfileMenuOpen(true);
  };

  const handleOpenAccountSettings = () => {
    setIsProfileMenuOpen(false);
    setSettingName(currentStudent?.name || displayName);
    setSettingNim(currentStudent?.nim || displayNim);
    setSettingUsername(currentStudent?.username || "");
    setSettingPassword("");
    setShowSettingPassword(false);
    setSettingError(null);
    setIsAccountSettingsOpen(true);
  };

  const handleOpenLogout = () => {
    setIsProfileMenuOpen(false);
    setIsLogoutModalOpen(true);
  };

  const handleConfirmLogout = () => {
    setIsLogoutModalOpen(false);
    logout();
  };

  const handleSaveAccountSettings = async () => {
    if (!settingName.trim() || !settingNim.trim() || !settingUsername.trim()) {
      setSettingError("Nama, NIS/NIM, dan username wajib diisi.");
      return;
    }
    if (settingPassword.trim() && settingPassword.trim().length < 4) {
      setSettingError("Password baru minimal 4 karakter.");
      return;
    }

    if (!currentStudent) {
      setIsAccountSettingsOpen(false);
      Alert.alert("Sukses", "Pengaturan akun berhasil disimpan.");
      return;
    }

    const payload: {
      name: string;
      nim: string;
      username: string;
      password?: string;
    } = {
      name: settingName.trim(),
      nim: settingNim.trim(),
      username: settingUsername.trim(),
    };

    if (settingPassword.trim()) {
      payload.password = settingPassword.trim();
    }

    const res = await updateStudent(currentStudent.id, payload);
    if (res.success) {
      setIsAccountSettingsOpen(false);
      setSettingPassword("");
      setSettingError(null);
      Alert.alert("Sukses 🎉", "Data akun kamu berhasil diperbarui!");
    } else {
      setSettingError(res.message || "Gagal menyimpan perubahan.");
    }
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
            <Text style={styles.headerTitle}>Uang Kas Kelas</Text>
            <View style={styles.headerSubtitleRow}>
              <View style={styles.headerDotLive} />
              <Text style={styles.headerSubtitle}>Sistem Kas Aktif</Text>
            </View>
          </View>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.profileButton}
            onPress={handleProfilePress}
            activeOpacity={0.7}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <View style={styles.initialsAvatarBadge}>
              <Text style={styles.initialsAvatarText}>{userInitials}</Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {/* POPUP MODAL 1: Menu Profil (Setting Akun & Logout) */}
      <Modal visible={isProfileMenuOpen} transparent animationType="fade">
        <TouchableOpacity
          style={styles.logoutModalOverlay}
          activeOpacity={1}
          onPress={() => setIsProfileMenuOpen(false)}
        >
          <View
            style={[styles.logoutModalBox, { padding: 20 }]}
            onStartShouldSetResponder={() => true}
          >
            {/* Header Profil Ringkas */}
            <View style={{ alignItems: "center", marginBottom: 16 }}>
              <View
                style={[
                  styles.initialsAvatarBadge,
                  { width: 54, height: 54, borderRadius: 27, marginBottom: 8 },
                ]}
              >
                <Text style={[styles.initialsAvatarText, { fontSize: 18 }]}>
                  {userInitials}
                </Text>
              </View>
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "700",
                  color: colors.onSurface,
                }}
              >
                {displayName}
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: colors.onSurfaceVariant,
                  marginTop: 2,
                }}
              >
                NIS / NIM {displayNim} • @{currentStudent?.username || "user"}
              </Text>
              <View
                style={{
                  marginTop: 6,
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                  borderRadius: 6,
                  backgroundColor: isBendahara
                    ? "rgba(0, 108, 73, 0.12)"
                    : "#e0f2fe",
                }}
              >
                <Text
                  style={{
                    fontSize: 10,
                    fontWeight: "800",
                    color: isBendahara ? "#006c49" : "#0284c7",
                  }}
                >
                  {isBendahara ? "BENDAHARA KELAS" : "SISWA / MAHASISWA"}
                </Text>
              </View>
            </View>

            {/* Menu Items */}
            <View style={{ width: "100%", gap: 10 }}>
              {/* Tombol 1: Setting Akun */}
              <TouchableOpacity
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingVertical: 12,
                  paddingHorizontal: 14,
                  backgroundColor: "#f8fafc",
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: "rgba(0,0,0,0.06)",
                  gap: 12,
                }}
                onPress={handleOpenAccountSettings}
                activeOpacity={0.8}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: "#e0f2fe",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <MaterialIcons name="settings" size={20} color="#0284c7" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: "700",
                      color: colors.onSurface,
                    }}
                  >
                    Setting Akun
                  </Text>
                  <Text
                    style={{ fontSize: 11, color: colors.onSurfaceVariant }}
                  >
                    Ubah nama, NIS/NIM & password
                  </Text>
                </View>
                <MaterialIcons
                  name="chevron-right"
                  size={20}
                  color={colors.outline}
                />
              </TouchableOpacity>

              {/* Tombol 2: Logout */}
              <TouchableOpacity
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingVertical: 12,
                  paddingHorizontal: 14,
                  backgroundColor: "#fff1f2",
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: "#fecdd3",
                  gap: 12,
                }}
                onPress={handleOpenLogout}
                activeOpacity={0.8}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: "#fee2e2",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <MaterialIcons name="logout" size={20} color="#ef4444" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: "700",
                      color: "#b91c1c",
                    }}
                  >
                    Logout
                  </Text>
                  <Text style={{ fontSize: 11, color: "#f87171" }}>
                    Keluar dari akun kelas ini
                  </Text>
                </View>
                <MaterialIcons name="chevron-right" size={20} color="#f87171" />
              </TouchableOpacity>
            </View>

            {/* Tombol Tutup */}
            <TouchableOpacity
              style={{
                width: "100%",
                paddingVertical: 11,
                alignItems: "center",
                justifyContent: "center",
                marginTop: 12,
              }}
              onPress={() => setIsProfileMenuOpen(false)}
              activeOpacity={0.7}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "600",
                  color: colors.onSurfaceVariant,
                }}
              >
                Tutup
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* POPUP MODAL 2: Form Setting Akun Lengkap */}
      <Modal visible={isAccountSettingsOpen} transparent animationType="slide">
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.logoutModalOverlay}
        >
          <View style={[styles.logoutModalBox, { maxWidth: 360, padding: 20 }]}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                width: "100%",
                marginBottom: 14,
              }}
            >
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <MaterialIcons
                  name="manage-accounts"
                  size={22}
                  color={colors.primary}
                />
                <Text
                  style={{
                    fontSize: 16,
                    fontWeight: "700",
                    color: colors.onSurface,
                  }}
                >
                  Setting Akun Saya
                </Text>
              </View>
              <TouchableOpacity onPress={() => setIsAccountSettingsOpen(false)}>
                <MaterialIcons name="close" size={22} color={colors.outline} />
              </TouchableOpacity>
            </View>

            {settingError && (
              <View
                style={{
                  width: "100%",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  backgroundColor: "#fee2e2",
                  padding: 10,
                  borderRadius: 10,
                  marginBottom: 12,
                }}
              >
                <MaterialIcons name="error-outline" size={16} color="#ef4444" />
                <Text style={{ fontSize: 11, color: "#b91c1c", flex: 1 }}>
                  {settingError}
                </Text>
              </View>
            )}

            <ScrollView
              style={{ width: "100%", maxHeight: 360 }}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: 12 }}
            >
              {/* Nama Lengkap */}
              <View>
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: colors.onSurface,
                    marginBottom: 4,
                  }}
                >
                  Nama Lengkap
                </Text>
                <TextInput
                  style={{
                    backgroundColor: colors.surfaceContainerLow,
                    borderWidth: 1,
                    borderColor: "rgba(0,0,0,0.08)",
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 9,
                    fontSize: 13,
                    color: colors.onSurface,
                  }}
                  value={settingName}
                  onChangeText={(val) => {
                    setSettingName(val);
                    if (settingError) setSettingError(null);
                  }}
                  placeholder="Nama Lengkap"
                />
              </View>

              {/* Nomor NIS / NIM */}
              <View>
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: colors.onSurface,
                    marginBottom: 4,
                  }}
                >
                  Nomor NIS / NIM
                </Text>
                <TextInput
                  style={{
                    backgroundColor: colors.surfaceContainerLow,
                    borderWidth: 1,
                    borderColor: "rgba(0,0,0,0.08)",
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 9,
                    fontSize: 13,
                    color: colors.onSurface,
                  }}
                  value={settingNim}
                  onChangeText={(val) => {
                    setSettingNim(val);
                    if (settingError) setSettingError(null);
                  }}
                  keyboardType="numeric"
                  placeholder="Nomor NIS atau NIM"
                />
              </View>

              {/* Username */}
              <View>
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: colors.onSurface,
                    marginBottom: 4,
                  }}
                >
                  Username
                </Text>
                <TextInput
                  style={{
                    backgroundColor: colors.surfaceContainerLow,
                    borderWidth: 1,
                    borderColor: "rgba(0,0,0,0.08)",
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 9,
                    fontSize: 13,
                    color: colors.onSurface,
                  }}
                  value={settingUsername}
                  onChangeText={(val) => {
                    setSettingUsername(val);
                    if (settingError) setSettingError(null);
                  }}
                  autoCapitalize="none"
                  placeholder="Username login"
                />
              </View>

              {/* Password Baru */}
              <View>
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 4,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "700",
                      color: colors.onSurface,
                    }}
                  >
                    Password Baru (Opsional)
                  </Text>
                  <Text style={{ fontSize: 9, color: colors.onSurfaceVariant }}>
                    Kosongkan jika tak diubah
                  </Text>
                </View>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    backgroundColor: colors.surfaceContainerLow,
                    borderWidth: 1,
                    borderColor: "rgba(0,0,0,0.08)",
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 9,
                  }}
                >
                  <TextInput
                    style={{
                      flex: 1,
                      fontSize: 13,
                      color: colors.onSurface,
                      padding: 0,
                    }}
                    value={settingPassword}
                    onChangeText={(val) => {
                      setSettingPassword(val);
                      if (settingError) setSettingError(null);
                    }}
                    secureTextEntry={!showSettingPassword}
                    placeholder="Masukkan password baru..."
                    placeholderTextColor={colors.outlineVariant}
                  />
                  <TouchableOpacity
                    onPress={() => setShowSettingPassword(!showSettingPassword)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <MaterialIcons
                      name={
                        showSettingPassword ? "visibility" : "visibility-off"
                      }
                      size={18}
                      color={colors.outline}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>

            <View
              style={{
                flexDirection: "row",
                gap: 10,
                width: "100%",
                marginTop: 16,
              }}
            >
              <TouchableOpacity
                style={{
                  flex: 1,
                  height: 42,
                  borderRadius: 12,
                  backgroundColor: colors.surfaceContainerHigh,
                  alignItems: "center",
                  justifyContent: "center",
                }}
                onPress={() => setIsAccountSettingsOpen(false)}
                activeOpacity={0.8}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "700",
                    color: colors.onSurface,
                  }}
                >
                  Batal
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{
                  flex: 1.4,
                  height: 42,
                  borderRadius: 12,
                  backgroundColor: colors.primary,
                  alignItems: "center",
                  justifyContent: "center",
                }}
                onPress={handleSaveAccountSettings}
                activeOpacity={0.85}
              >
                <Text
                  style={{ fontSize: 13, fontWeight: "700", color: "#ffffff" }}
                >
                  Simpan
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* POPUP MODAL 3: Konfirmasi Logout */}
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

      {/* POPUP MODAL 4: Konfirmasi Pembayaran Kas */}
      <Modal visible={isPayConfirmModalOpen} transparent animationType="fade">
        <View style={styles.logoutModalOverlay}>
          <View style={styles.logoutModalBox}>
            <View
              style={[styles.logoutIconCircle, { backgroundColor: "#dcfce7" }]}
            >
              <MaterialIcons name="payments" size={28} color="#006c49" />
            </View>
            <Text style={styles.logoutModalTitle}>Konfirmasi Pembayaran</Text>
            <Text style={styles.logoutModalSubtitle}>
              Apakah Anda yakin ingin membayar iuran kas{" "}
              {displayedPeriod.label || displayedPeriod.name} sebesar Rp{" "}
              {displayedPeriod.cost || "15.000"}?
            </Text>
            <View style={styles.logoutModalActions}>
              <TouchableOpacity
                style={styles.logoutBtnCancel}
                onPress={() => setIsPayConfirmModalOpen(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.logoutBtnCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.logoutBtnConfirm,
                  { backgroundColor: "#006c49" },
                ]}
                onPress={executePayment}
                activeOpacity={0.85}
              >
                <Text style={styles.logoutBtnConfirmText}>Ya, Bayar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* POPUP MODAL 5: Pemilih Periode Tagihan Kas */}
      <Modal visible={isPeriodPickerOpen} transparent animationType="fade">
        <View style={styles.logoutModalOverlay}>
          <View style={[styles.logoutModalBox, { maxWidth: 350, padding: 20 }]}>
            <View
              style={[
                styles.logoutIconCircle,
                { backgroundColor: "rgba(0, 108, 73, 0.1)", marginBottom: 10 },
              ]}
            >
              <MaterialIcons name="date-range" size={26} color="#006c49" />
            </View>
            <Text style={styles.logoutModalTitle}>Pilih Periode Kas</Text>
            <Text style={[styles.logoutModalSubtitle, { marginBottom: 14 }]}>
              Pilih periode kas yang ingin Anda lihat atau bayar:
            </Text>

            <ScrollView
              style={{ maxHeight: 280, width: "100%", marginBottom: 16 }}
              contentContainerStyle={{
                paddingVertical: 2,
                paddingHorizontal: 2,
              }}
              showsVerticalScrollIndicator={true}
              nestedScrollEnabled={true}
            >
              <View style={{ gap: 8 }}>
                {periods.map((p) => {
                  const isSelected = p.id === displayedPeriod.id;
                  const isPeriodActive = p.id === activePeriod.id;
                  const pStatus = getStudentPaymentStatus(
                    studentIdentifier,
                    p.id,
                  );

                  return (
                    <TouchableOpacity
                      key={p.id}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        borderRadius: 12,
                        borderWidth: 1.5,
                        borderColor: isSelected ? "#006c49" : "#e2e8f0",
                        backgroundColor: isSelected
                          ? "rgba(0, 108, 73, 0.06)"
                          : "#ffffff",
                      }}
                      onPress={() => {
                        setSelectedPeriodId(p.id);
                        setIsPeriodPickerOpen(false);
                      }}
                      activeOpacity={0.8}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 8,
                          flex: 1,
                        }}
                      >
                        <MaterialIcons
                          name={
                            isSelected
                              ? "radio-button-checked"
                              : "radio-button-unchecked"
                          }
                          size={18}
                          color={isSelected ? "#006c49" : "#94a3b8"}
                        />
                        <View style={{ flex: 1 }}>
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 13,
                                fontWeight: isSelected ? "700" : "600",
                                color: colors.onSurface,
                              }}
                            >
                              {p.name || p.label}
                            </Text>
                            {isPeriodActive && (
                              <View
                                style={{
                                  backgroundColor: "#dcfce7",
                                  paddingHorizontal: 5,
                                  paddingVertical: 1,
                                  borderRadius: 4,
                                }}
                              >
                                <Text
                                  style={{
                                    fontSize: 9,
                                    fontWeight: "800",
                                    color: "#15803d",
                                  }}
                                >
                                  AKTIF
                                </Text>
                              </View>
                            )}
                          </View>
                          <Text
                            style={{
                              fontSize: 11,
                              color: colors.onSurfaceVariant,
                              marginTop: 1,
                            }}
                          >
                            Rp {p.cost} • Jatuh tempo: {p.dueDate}
                          </Text>
                        </View>
                      </View>

                      {/* Status Lunas Badge */}
                      <View
                        style={{
                          backgroundColor: pStatus.isPaid
                            ? "#dcfce7"
                            : pStatus.isPending
                              ? "#fef3c7"
                              : "#fee2e2",
                          paddingHorizontal: 7,
                          paddingVertical: 3,
                          borderRadius: 8,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 10,
                            fontWeight: "800",
                            color: pStatus.isPaid
                              ? "#15803d"
                              : pStatus.isPending
                                ? "#b45309"
                                : "#b91c1c",
                          }}
                        >
                          {pStatus.isPaid
                            ? "LUNAS"
                            : pStatus.isPending
                              ? "PROSES"
                              : "BELUM"}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            <TouchableOpacity
              style={[
                styles.logoutBtnCancel,
                { width: "100%", height: 42, borderRadius: 12 },
              ]}
              onPress={() => setIsPeriodPickerOpen(false)}
              activeOpacity={0.8}
            >
              <Text style={styles.logoutBtnCancelText}>Tutup</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Main Content */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={["#006c49"]}
            tintColor="#006c49"
            title="Memuat ulang data kas..."
            titleColor={colors.onSurfaceVariant}
          />
        }
      >
        {/* User Greeting Section */}
        <View style={styles.greetingSection}>
          <View style={styles.greetingHeaderRow}>
            <View style={styles.greetingTextCol}>
              <View style={styles.welcomeTagRow}>
                <View style={styles.roleBadge}>
                  <View style={styles.pulseDot} />
                  <Text style={styles.roleBadgeText}>
                    {isBendahara ? "BENDAHARA" : "SISWA / MAHASISWA"}
                  </Text>
                </View>
                <Text style={styles.welcomeSubtitle}>
                  Selamat datang kembali
                </Text>
              </View>
              <Text style={styles.greetingName}>{displayName}</Text>
              <View style={styles.nimRow}>
                <MaterialIcons
                  name="badge"
                  size={13}
                  color={colors.onSurfaceVariant}
                />
                <Text style={styles.nimText}>NIS / NIM {displayNim}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Saldo Aktif Kas Card (Hero Card) */}
        <View style={styles.heroCard}>
          {/* Subtle Background Accent Blurs */}
          <View style={styles.heroCardGlowTop} />
          <View style={styles.heroCardBgIcon}>
            <MaterialIcons
              name="account-balance-wallet"
              size={90}
              color="rgba(255,255,255,0.06)"
            />
          </View>

          <View style={styles.heroCardHeader}>
            <View style={styles.heroCardBadgeLeft}>
              <View style={styles.heroIconBox}>
                <MaterialIcons
                  name="account-balance-wallet"
                  size={17}
                  color={colors.primaryFixed}
                />
              </View>
              <Text style={styles.heroCardLabel}>SALDO AKTIF KAS KELAS</Text>
            </View>

            <View style={styles.auditBadge}>
              <View style={styles.auditDot} />
              <Text style={styles.auditText}>Audit Real-time</Text>
            </View>
          </View>

          <View style={styles.balanceContainer}>
            <Text style={styles.balanceAmount}>
              Rp {saldoKasBersih.toLocaleString("id-ID")}
            </Text>
          </View>

          {/* In & Out Cash Stats */}
          <View style={styles.statsGrid}>
            <View style={styles.statBox}>
              <View style={styles.statHeaderRow}>
                <MaterialIcons
                  name="arrow-circle-up"
                  size={16}
                  color={colors.primaryFixed}
                />
                <Text
                  style={[styles.statLabel, { color: colors.primaryFixed }]}
                >
                  Total Masuk
                </Text>
              </View>
              <Text style={styles.statValue}>
                Rp {totalKasMasukDinamis.toLocaleString("id-ID")}
              </Text>
            </View>

            <View style={styles.statBox}>
              <View style={styles.statHeaderRow}>
                <MaterialIcons
                  name="arrow-circle-down"
                  size={16}
                  color={colors.tertiaryFixed}
                />
                <Text
                  style={[styles.statLabel, { color: colors.tertiaryFixed }]}
                >
                  Total Keluar
                </Text>
              </View>
              <Text style={styles.statValue}>
                Rp {totalKasKeluarDinamis.toLocaleString("id-ID")}
              </Text>
            </View>
          </View>
        </View>

        {/* Status Tagihan Kamu Section (Mahasiswa & Bendahara tetap membayar kas) */}
        {activePeriod.id !== "empty" && activePeriod.id !== "" && (
          <>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionTitleLeft}>
                <View
                  style={
                    isPaid
                      ? styles.greenDot
                      : isPending
                        ? {
                            width: 8,
                            height: 8,
                            borderRadius: 4,
                            backgroundColor: "#f59e0b",
                            marginRight: 4,
                          }
                        : styles.redDot
                  }
                />
                <Text style={styles.sectionTitle}>Status Tagihan Kamu</Text>
              </View>

              {/* Tombol Pemilih Periode */}
              <TouchableOpacity
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                  backgroundColor: "#ffffff",
                  borderWidth: 1,
                  borderColor: "#cbd5e1",
                  paddingVertical: 5,
                  paddingHorizontal: 10,
                  borderRadius: 12,
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 1 },
                  shadowOpacity: 0.05,
                  shadowRadius: 2,
                  elevation: 1,
                }}
                onPress={() => setIsPeriodPickerOpen(true)}
                activeOpacity={0.8}
              >
                <MaterialIcons name="date-range" size={14} color="#006c49" />
                <Text
                  style={{ fontSize: 12, fontWeight: "700", color: "#0f172a" }}
                >
                  {displayedPeriod.name ||
                    displayedPeriod.label ||
                    "Pilih Periode"}
                </Text>
                <MaterialIcons
                  name="arrow-drop-down"
                  size={18}
                  color="#64748b"
                  style={{ marginLeft: -2 }}
                />
              </TouchableOpacity>
            </View>

            <View style={[styles.billCard, isPaid && styles.billCardPaid]}>
              <View style={styles.billCardTop}>
                <View style={styles.billDueRow}>
                  <MaterialIcons
                    name={isPaid ? "check-circle" : "event"}
                    size={15}
                    color={isPaid ? colors.primary : colors.error}
                  />
                  <Text
                    style={[
                      styles.billDueText,
                      isPaid && styles.billDueTextPaid,
                    ]}
                  >
                    {isPaid
                      ? `Lunas: ${currentPayment.paidAt || "Periode Ini"}`
                      : isPending
                        ? currentPayment.paidAt ||
                          "Sedang diverifikasi bendahara"
                        : `Jatuh tempo: ${displayedPeriod.dueDate || "22 Maret 2025"}`}
                  </Text>
                </View>

                <View
                  style={isPaid ? styles.paidBadge : styles.delinquentBadge}
                >
                  <MaterialIcons
                    name={isPaid ? "verified" : "warning"}
                    size={13}
                    color={
                      isPaid ? colors.onPrimaryFixed : colors.onErrorContainer
                    }
                  />
                  <Text
                    style={
                      isPaid ? styles.paidBadgeText : styles.delinquentBadgeText
                    }
                  >
                    {isPaid ? "LUNAS" : "MENUNGGAK"}
                  </Text>
                </View>
              </View>

              {/* Amount Box */}
              <View
                style={[
                  styles.billAmountRow,
                  isPaid && styles.billAmountRowPaid,
                ]}
              >
                <Text style={styles.billAmountLabel}>
                  {isPaid ? "Iuran Terbayar" : "Nominal Iuran Rutin"}
                </Text>
                <Text
                  style={[
                    styles.billAmountValue,
                    isPaid && styles.billAmountValuePaid,
                  ]}
                >
                  Rp {displayedPeriod.cost || "15.000"}
                </Text>
              </View>

              {/* Action or Paid Confirmation */}
              {isPaid ? (
                <View style={styles.paidInfoBox}>
                  <MaterialIcons
                    name="task-alt"
                    size={18}
                    color={colors.primary}
                  />
                  <Text style={styles.paidInfoText}>
                    Iuran kas periode ini sudah lunas terverifikasi
                  </Text>
                </View>
              ) : isBendahara ? (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    backgroundColor: "rgba(0, 108, 73, 0.08)",
                    borderRadius: 14,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    marginTop: 4,
                  }}
                >
                  <MaterialIcons
                    name="admin-panel-settings"
                    size={20}
                    color={colors.primary}
                  />
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "600",
                      color: colors.primary,
                      flex: 1,
                    }}
                  >
                    Kelola status pembayaran kas melalui Panel Bendahara.
                  </Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={[
                    styles.confirmButton,
                    isPending && {
                      backgroundColor: "#facc15",
                      borderWidth: 1,
                      borderColor: "#eab308",
                      shadowColor: "#ca8a04",
                    },
                    isConfirming && styles.confirmButtonLoading,
                  ]}
                  onPress={handleConfirmPay}
                  activeOpacity={0.85}
                  disabled={isConfirming || isPending}
                >
                  {isConfirming ? (
                    <>
                      <MaterialIcons
                        name="sync"
                        size={20}
                        color={colors.onPrimaryContainer}
                      />
                      <Text style={styles.confirmButtonText}>
                        Mengirim Permintaan...
                      </Text>
                    </>
                  ) : isPending ? (
                    <>
                      <MaterialIcons
                        name="hourglass-top"
                        size={20}
                        color="#78350f"
                      />
                      <Text
                        style={[
                          styles.confirmButtonText,
                          { color: "#78350f", fontWeight: "800" },
                        ]}
                      >
                        Konfirmasi Sedang Diproses...
                      </Text>
                    </>
                  ) : (
                    <>
                      <MaterialIcons
                        name="send-to-mobile"
                        size={20}
                        color={colors.onPrimaryContainer}
                      />
                      <Text style={styles.confirmButtonText}>
                        Konfirmasi Bayar ke Bendahara
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </>
        )}

        {/* Riwayat Iuran Personal Section */}
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionTitleLeft}>
            <MaterialIcons name="history" size={20} color={colors.primary} />
            <Text style={styles.sectionTitle}>Riwayat Iuran Personal</Text>
          </View>
          <Text style={styles.historyRangeBadge}>3 MINGGU TERAKHIR</Text>
        </View>

        <View style={styles.historyList}>
          {historyList.length === 0 ? (
            <View
              style={{
                alignItems: "center",
                justifyContent: "center",
                paddingVertical: 24,
                backgroundColor: colors.surfaceContainerLow,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: "rgba(0,0,0,0.04)",
                gap: 8,
              }}
            >
              <MaterialIcons
                name="receipt-long"
                size={26}
                color={colors.outline}
              />
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "700",
                  color: colors.onSurface,
                }}
              >
                Belum Ada Riwayat Pembayaran
              </Text>
              <Text style={{ fontSize: 11, color: colors.onSurfaceVariant }}>
                Setelah iuran dibayar, riwayat pembayaran otomatis tercatat di
                sini.
              </Text>
            </View>
          ) : (
            historyList.map((item) => (
              <View key={item.id} style={styles.historyCard}>
                <View style={styles.historyLeft}>
                  <View style={styles.historyIconWrapper}>
                    <MaterialIcons
                      name="check-circle"
                      size={20}
                      color={colors.primary}
                    />
                  </View>
                  <View style={styles.historyTextContainer}>
                    <Text style={styles.historyTitle}>{item.week}</Text>
                    <Text style={styles.historyDate}>{item.date}</Text>
                  </View>
                </View>

                <View style={styles.historyRight}>
                  <Text style={styles.historyAmount}>{item.amount}</Text>
                  <View style={styles.lunasBadge}>
                    <View style={styles.lunasDot} />
                    <Text style={styles.lunasText}>LUNAS</Text>
                  </View>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Floating Toast Notification */}
      {showToast && (
        <View style={styles.toastContainer}>
          <View style={styles.toastCard}>
            <MaterialIcons
              name="check-circle"
              size={24}
              color={colors.primaryFixedDim}
            />
            <View style={styles.toastTextContainer}>
              <Text style={styles.toastTitle}>Notifikasi Terkirim!</Text>
              <Text style={styles.toastSubtitle}>
                Permintaan konfirmasi pembayaran telah dikirim kepada Bendahara
                di aplikasi.
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* Floating Bottom Navigation Bar */}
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
            onPress={() => setActiveTab("dashboard")}
            activeOpacity={0.8}
          >
            <MaterialIcons
              name="home"
              size={24}
              color={
                activeTab === "dashboard"
                  ? colors.primary
                  : colors.onSurfaceVariant
              }
            />
            <Text
              style={[
                styles.navLabel,
                activeTab === "dashboard" && styles.navLabelActive,
              ]}
            >
              Beranda
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navItem}
            onPress={() => router.push("/rekap")}
            activeOpacity={0.8}
          >
            <MaterialIcons
              name="group"
              size={22}
              color={
                activeTab === "rekap" ? colors.primary : colors.onSurfaceVariant
              }
            />
            <Text
              style={[
                styles.navLabel,
                activeTab === "rekap" && styles.navLabelActive,
              ]}
            >
              Rekap
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navItem}
            onPress={() => router.push("/riwayat")}
            activeOpacity={0.8}
          >
            <MaterialIcons
              name="receipt-long"
              size={22}
              color={
                activeTab === "riwayat"
                  ? colors.primary
                  : colors.onSurfaceVariant
              }
            />
            <Text
              style={[
                styles.navLabel,
                activeTab === "riwayat" && styles.navLabelActive,
              ]}
            >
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
                color={
                  activeTab === "bendahara"
                    ? colors.primary
                    : colors.onSurfaceVariant
                }
              />
              <Text
                style={[
                  styles.navLabel,
                  activeTab === "bendahara" && styles.navLabelActive,
                ]}
              >
                Bendahara
              </Text>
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
  profileButton: {
    padding: 2,
  },
  initialsAvatarBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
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
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 135,
    gap: 18,
  },
  greetingSection: {
    flexDirection: "column",
  },
  greetingHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  greetingTextCol: {
    flex: 1,
  },
  welcomeTagRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#e6f4ea",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  pulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#006c49",
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#006c49",
    letterSpacing: 0.5,
  },
  welcomeSubtitle: {
    fontSize: 12,
    fontWeight: "500",
    color: colors.onSurfaceVariant,
  },
  greetingName: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.onSurface,
    letterSpacing: -0.4,
    marginBottom: 3,
  },
  nimRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  nimText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.onSurfaceVariant,
  },
  heroCard: {
    backgroundColor: "#006c49",
    borderRadius: 24,
    padding: 20,
    position: "relative",
    overflow: "hidden",
    shadowColor: "#006c49",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 6,
  },
  heroCardGlowTop: {
    position: "absolute",
    top: -30,
    right: -30,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: "rgba(111, 251, 190, 0.18)",
  },
  heroCardBgIcon: {
    position: "absolute",
    top: 10,
    right: 14,
  },
  heroCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  heroCardBadgeLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  heroIconBox: {
    padding: 5,
    borderRadius: 8,
    backgroundColor: "rgba(255, 255, 255, 0.15)",
  },
  heroCardLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.primaryFixed,
    letterSpacing: 0.6,
  },
  auditBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 20,
  },
  auditDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primaryContainer,
  },
  auditText: {
    fontSize: 10,
    fontWeight: "600",
    color: colors.primaryFixed,
  },
  balanceContainer: {
    marginBottom: 16,
  },
  balanceAmount: {
    fontSize: 32,
    fontWeight: "800",
    color: "#ffffff",
    letterSpacing: -0.6,
  },
  statsGrid: {
    flexDirection: "row",
    gap: 10,
  },
  statBox: {
    flex: 1,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 16,
    padding: 12,
  },
  statHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  statValue: {
    fontSize: 16,
    fontWeight: "700",
    color: "#ffffff",
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  sectionTitleLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  redDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.error,
  },
  greenDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.onSurface,
  },
  sectionSubtitleBadge: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.onSurfaceVariant,
  },
  billCard: {
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: 20,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  billCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  billDueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  billDueText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.error,
  },
  billDueTextPaid: {
    color: colors.primary,
    fontWeight: "700",
  },
  billCardPaid: {
    borderWidth: 1,
    borderColor: "rgba(0, 108, 73, 0.2)",
    backgroundColor: colors.surfaceContainerLow,
  },
  paidBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.primaryFixed,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 20,
  },
  paidBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.onPrimaryFixed,
    letterSpacing: 0.5,
  },
  delinquentBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.errorContainer,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 20,
  },
  delinquentBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.onErrorContainer,
    letterSpacing: 0.5,
  },
  billAmountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surfaceContainerLowest,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    marginBottom: 12,
  },
  billAmountRowPaid: {
    backgroundColor: colors.surfaceContainerLowest,
  },
  billAmountLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.onSurfaceVariant,
  },
  billAmountSub: {
    fontSize: 10,
    color: colors.outline,
    marginTop: 2,
  },
  billAmountValue: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.onSurface,
  },
  billAmountValuePaid: {
    color: colors.primary,
  },
  paidInfoBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: "rgba(0, 108, 73, 0.08)",
  },
  paidInfoText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
  },
  confirmButton: {
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primaryContainer,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: colors.primaryContainer,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  confirmButtonDone: {
    backgroundColor: colors.primary,
  },
  confirmButtonLoading: {
    opacity: 0.85,
  },
  confirmButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.onPrimaryContainer,
  },
  historyRangeBadge: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.primary,
    letterSpacing: 0.5,
  },
  historyList: {
    gap: 10,
  },
  historyCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surfaceContainerLowest,
    padding: 14,
    borderRadius: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  historyLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  historyIconWrapper: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "rgba(111, 251, 190, 0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  historyTextContainer: {
    flex: 1,
  },
  historyTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.onSurface,
  },
  historyDate: {
    fontSize: 11,
    color: colors.onSurfaceVariant,
    marginTop: 2,
  },
  historyRight: {
    alignItems: "flex-end",
    gap: 4,
  },
  historyAmount: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.onSurface,
  },
  lunasBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(111, 251, 190, 0.4)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  lunasDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.primary,
  },
  lunasText: {
    fontSize: 9,
    fontWeight: "800",
    color: colors.onPrimaryFixedVariant,
    letterSpacing: 0.4,
  },
  toastContainer: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 95,
    zIndex: 99,
  },
  toastCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.inverseSurface,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 8,
  },
  toastTextContainer: {
    flex: 1,
  },
  toastTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.inverseOnSurface,
  },
  toastSubtitle: {
    fontSize: 11,
    color: "rgba(234, 241, 255, 0.85)",
    marginTop: 2,
    lineHeight: 15,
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
});
