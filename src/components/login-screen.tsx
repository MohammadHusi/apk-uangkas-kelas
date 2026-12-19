import { LoginTheme } from "@/constants/login-theme";
import { useAuth } from "@/context/auth-context";
import { MaterialIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Animated,
    Easing,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const { colors } = LoginTheme;

export default function LoginScreen() {
  const {
    loginStudent,
    registerStudent,
    resetBendaharaAccount,
    registeredStudents,
    setCurrentStudent,
    lockoutRemainingSeconds,
  } = useAuth();
  const [role, setRole] = useState<"mahasiswa" | "bendahara">("mahasiswa");

  // Mahasiswa states
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [mhsError, setMhsError] = useState<string | null>(null);
  const [isMhsSubmitting, setIsMhsSubmitting] = useState(false);
  const [isMhsSuccess, setIsMhsSuccess] = useState(false);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);

  // Cool Fullscreen Loading State
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [loadingStep, setLoadingStep] = useState("Memverifikasi Akun...");
  const spinAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  // Form Registrasi States
  const [regName, setRegName] = useState("");
  const [regNim, setRegNim] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regShowPassword, setRegShowPassword] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [isRegSubmitting, setIsRegSubmitting] = useState(false);

  // Bendahara states
  const [pin, setPin] = useState("");
  const [isBndSubmitting, setIsBndSubmitting] = useState(false);
  const [isBndSuccess, setIsBndSuccess] = useState(false);

  const handleRegisterSubmit = async () => {
    if (!regName.trim() || !regNim.trim() || !regPassword.trim()) {
      setRegError("Mohon isi semua data (Nama, NIM, dan Password).");
      return;
    }
    if (regNim.trim().length < 8) {
      setRegError("Nomor NIM minimal 8 digit angka.");
      return;
    }
    if (regPassword.trim().length < 6) {
      setRegError("Password minimal 6 karakter.");
      return;
    }

    setRegError(null);
    setIsRegSubmitting(true);

    const registeredName = regName.trim();
    const registeredNim = regNim.trim();
    const generatedUsername =
      registeredName.toLowerCase().split(" ")[0] + registeredNim.slice(-3);

    const regResult = await registerStudent({
      name: registeredName,
      nim: registeredNim,
      username: generatedUsername,
      password: regPassword.trim(),
      role: "mahasiswa",
    });

    setIsRegSubmitting(false);

    if (!regResult.success) {
      setRegError(
        regResult.message ||
          `NIM ${registeredNim} sudah pernah terdaftar di sistem.`,
      );
      return;
    }

    setIsRegisterModalOpen(false);
    setRegName("");
    setRegNim("");
    setRegPassword("");

    Alert.alert(
      "Pendaftaran Berhasil! 🎉",
      `Selamat datang ${registeredName}! Akun Anda telah terdaftar.\nUsername Anda: ${generatedUsername}`,
      [
        {
          text: "Masuk ke Dashboard",
          onPress: () => {
            router.replace({
              pathname: "/dashboard",
              params: {
                name: registeredName,
                nim: registeredNim,
                username: generatedUsername,
              },
            });
          },
        },
      ],
    );
  };

  const handleRoleChange = (newRole: "mahasiswa" | "bendahara") => {
    setRole(newRole);
    setMhsError(null);
  };

  // Efek animasi berputar & berdenyut saat loading transisi
  useEffect(() => {
    if (isTransitioning) {
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }).start();

      const spinAnimation = Animated.loop(
        Animated.timing(spinAnim, {
          toValue: 1,
          duration: 1200,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      );

      const pulseAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.08,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 0.96,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      );

      spinAnimation.start();
      pulseAnimation.start();

      return () => {
        spinAnimation.stop();
        pulseAnimation.stop();
      };
    } else {
      fadeAnim.setValue(0);
      spinAnim.setValue(0);
      pulseAnim.setValue(1);
    }
  }, [isTransitioning]);

  const handleMahasiswaSubmit = async () => {
    if (lockoutRemainingSeconds > 0) {
      setMhsError(
        `Login terkunci. Mohon tunggu ${lockoutRemainingSeconds} detik lagi.`,
      );
      return;
    }

    if (!username.trim() || !password.trim()) {
      setMhsError(
        "Gagal Masuk: Mohon lengkapi Username / NIM dan Password Anda sebelum melanjutkan.",
      );
      return;
    }

    setMhsError(null);
    setIsMhsSubmitting(true);

    // Validasi apakah akun sudah terdaftar & cek rate-limiting di PostgreSQL
    const result = await loginStudent(username.trim(), password.trim());
    setIsMhsSubmitting(false);

    if (!result.success) {
      setMhsError(result.message || "Akun ini belum terdaftar di sistem.");
      return;
    }

    setIsMhsSuccess(true);
    router.replace("/dashboard");
  };

  const pressPin = (digit: string) => {
    if (pin.length < 6) {
      setPin((prev) => prev + digit);
    }
  };

  const resetPin = () => {
    if (pin.length > 0) {
      setPin((prev) => prev.slice(0, -1));
    }
  };

  const pressBiometric = () => {
    setPin("123456");
  };

  const handleBendaharaSubmit = () => {
    if (pin.length < 6) {
      Alert.alert("PIN Tidak Lengkap", "Silakan masukkan 6 digit PIN kas.");
      return;
    }

    setIsBndSubmitting(true);
    setTimeout(() => {
      // Pastikan akun bendahara diset sebagai current student
      const bnd = registeredStudents.find((s) => s.role === "bendahara") || {
        id: "bnd-1",
        name: "Mohammad Husi",
        nim: "1234567890",
        username: "bendahara",
        password: "password123",
        role: "bendahara" as const,
      };
      setCurrentStudent(bnd);
      setIsBndSubmitting(false);
      setIsBndSuccess(true);
      setTimeout(() => {
        setIsBndSuccess(false);
        router.replace("/bendahara");
      }, 500);
    }, 700);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          {/* Brand Header */}
          <View style={styles.brandContainer}>
            <View style={styles.logoWrapper}>
              <Image
                source={require("../../assets/images/uang-kas-kelas-logo.png")}
                style={styles.logoBanner}
                contentFit="contain"
              />
            </View>
            <Text style={styles.subtitle}>Selamat Datang</Text>
            <Text style={styles.subtext}>Silakan masuk ke akun kelas kamu</Text>
          </View>

          {/* Mahasiswa Login Form Panel */}
          <View style={styles.panelContainer}>
            {lockoutRemainingSeconds > 0 ? (
              <View
                style={[
                  styles.errorBanner,
                  { backgroundColor: "#ffebee", borderColor: "#ef5350" },
                ]}
              >
                <MaterialIcons
                  name="lock-clock"
                  size={20}
                  color={colors.error}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.errorBannerText, { fontWeight: "700" }]}>
                    Akun Dikunci Sementara!
                  </Text>
                  <Text
                    style={[
                      styles.errorBannerText,
                      { fontSize: 12, marginTop: 2 },
                    ]}
                  >
                    Terlalu banyak percobaan gagal. Silakan tunggu{" "}
                    {lockoutRemainingSeconds} detik sebelum mencoba lagi.
                  </Text>
                </View>
              </View>
            ) : mhsError ? (
              <View style={styles.errorBanner}>
                <MaterialIcons
                  name="error-outline"
                  size={18}
                  color={colors.error}
                />
                <Text style={styles.errorBannerText}>{mhsError}</Text>
              </View>
            ) : null}

            <View style={styles.formCard}>
              {/* Username Input */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Username / NIS / NIM</Text>
                <View
                  style={[
                    styles.inputWrapper,
                    mhsError && !username.trim() && styles.inputWrapperError,
                  ]}
                >
                  <MaterialIcons
                    name="person"
                    size={20}
                    color={colors.primary}
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={styles.textInput}
                    placeholder="Masukkan username atau NIS/NIM..."
                    placeholderTextColor={colors.outlineVariant}
                    value={username}
                    onChangeText={(val) => {
                      setUsername(val);
                      if (mhsError) setMhsError(null);
                    }}
                    autoCapitalize="none"
                  />
                  {mhsError && !username.trim() && (
                    <MaterialIcons
                      name="error"
                      size={18}
                      color={colors.error}
                    />
                  )}
                </View>
                {mhsError && !username.trim() && (
                  <View style={styles.fieldErrorRow}>
                    <MaterialIcons
                      name="warning"
                      size={13}
                      color={colors.error}
                    />
                    <Text style={styles.fieldErrorText}>
                      Username wajib diisi
                    </Text>
                  </View>
                )}
              </View>

              {/* Password Input */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Password</Text>
                <View
                  style={[
                    styles.inputWrapper,
                    mhsError &&
                      (!password.trim() || password.trim().length < 4) &&
                      styles.inputWrapperError,
                  ]}
                >
                  <MaterialIcons
                    name="lock-outline"
                    size={20}
                    color={colors.primary}
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={styles.textInput}
                    placeholder="Masukkan password"
                    placeholderTextColor={colors.outlineVariant}
                    value={password}
                    onChangeText={(val) => {
                      setPassword(val);
                      if (mhsError) setMhsError(null);
                    }}
                    secureTextEntry={!showPassword}
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword(!showPassword)}
                    activeOpacity={0.7}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <MaterialIcons
                      name={showPassword ? "visibility" : "visibility-off"}
                      size={20}
                      color={colors.onSurfaceVariant}
                    />
                  </TouchableOpacity>
                </View>
                {mhsError &&
                  (!password.trim() || password.trim().length < 4) && (
                    <View style={styles.fieldErrorRow}>
                      <MaterialIcons
                        name="warning"
                        size={13}
                        color={colors.error}
                      />
                      <Text style={styles.fieldErrorText}>
                        Password wajib diisi (minimal 4 karakter)
                      </Text>
                    </View>
                  )}
              </View>

              {/* Submit Button */}
              <TouchableOpacity
                style={[
                  styles.primaryButton,
                  isMhsSuccess && styles.successButton,
                  lockoutRemainingSeconds > 0 && {
                    backgroundColor: "#b0bec5",
                    opacity: 0.7,
                  },
                ]}
                onPress={handleMahasiswaSubmit}
                disabled={isMhsSubmitting || lockoutRemainingSeconds > 0}
                activeOpacity={0.85}
              >
                {isMhsSubmitting ? (
                  <>
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                    <Text style={styles.primaryButtonText}>
                      Memverifikasi Akun...
                    </Text>
                  </>
                ) : isMhsSuccess ? (
                  <>
                    <MaterialIcons
                      name="check-circle"
                      size={20}
                      color={colors.onPrimary}
                    />
                    <Text style={styles.primaryButtonText}>
                      Berhasil Masuk!
                    </Text>
                  </>
                ) : lockoutRemainingSeconds > 0 ? (
                  <>
                    <MaterialIcons
                      name="timer"
                      size={20}
                      color={colors.onPrimary}
                    />
                    <Text style={styles.primaryButtonText}>
                      Terkunci ({lockoutRemainingSeconds}s)
                    </Text>
                  </>
                ) : (
                  <>
                    <MaterialIcons
                      name="login"
                      size={20}
                      color={colors.onPrimary}
                    />
                    <Text style={styles.primaryButtonText}>Masuk Sekarang</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            {/* Bottom Register Option */}
            <View style={styles.footerRegisterRow}>
              <Text style={styles.footerRegisterText}>Belum punya akun?</Text>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => router.push("/register")}
                style={styles.registerLinkBtn}
              >
                <Text style={styles.registerLinkText}>Daftar Akun Baru</Text>
                <MaterialIcons
                  name="arrow-forward"
                  size={14}
                  color={colors.primary}
                />
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Modal Formulir Daftar Akun Baru */}
      <Modal visible={isRegisterModalOpen} transparent animationType="slide">
        <View style={styles.registerModalOverlay}>
          <View style={styles.registerModalBox}>
            <View style={styles.registerModalHeader}>
              <View style={styles.registerHeaderLeft}>
                <View style={styles.registerIconCircle}>
                  <MaterialIcons
                    name="person-add"
                    size={20}
                    color={colors.primary}
                  />
                </View>
                <Text style={styles.registerModalTitle}>Daftar Akun Baru</Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setIsRegisterModalOpen(false);
                  setRegError(null);
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <MaterialIcons name="close" size={22} color={colors.outline} />
              </TouchableOpacity>
            </View>

            {regError && (
              <View style={styles.regErrorBanner}>
                <MaterialIcons
                  name="error-outline"
                  size={16}
                  color={colors.error}
                />
                <Text style={styles.regErrorText}>{regError}</Text>
              </View>
            )}

            <View style={styles.regFormBody}>
              {/* Nama Siswa / Mahasiswa */}
              <View style={styles.regInputGroup}>
                <Text style={styles.regLabel}>Nama Siswa / Mahasiswa</Text>
                <View style={styles.regInputWrapper}>
                  <MaterialIcons
                    name="person"
                    size={18}
                    color={colors.onSurfaceVariant}
                    style={{ marginRight: 8 }}
                  />
                  <TextInput
                    style={styles.regTextInput}
                    placeholder="Masukkan nama lengkap"
                    placeholderTextColor={colors.outlineVariant}
                    value={regName}
                    onChangeText={(val) => {
                      setRegName(val);
                      if (regError) setRegError(null);
                    }}
                    autoCapitalize="words"
                  />
                </View>
              </View>

              {/* No NIS / NIM */}
              <View style={styles.regInputGroup}>
                <Text style={styles.regLabel}>Nomor NIS / NIM</Text>
                <View style={styles.regInputWrapper}>
                  <MaterialIcons
                    name="tag"
                    size={18}
                    color={colors.onSurfaceVariant}
                    style={{ marginRight: 8 }}
                  />
                  <TextInput
                    style={styles.regTextInput}
                    placeholder="Masukkan nomor NIS atau NIM"
                    placeholderTextColor={colors.outlineVariant}
                    value={regNim}
                    onChangeText={(val) => {
                      setRegNim(val);
                      if (regError) setRegError(null);
                    }}
                    keyboardType="numeric"
                  />
                </View>
              </View>

              {/* Password */}
              <View style={styles.regInputGroup}>
                <Text style={styles.regLabel}>Password</Text>
                <View style={styles.regInputWrapper}>
                  <MaterialIcons
                    name="lock-outline"
                    size={18}
                    color={colors.onSurfaceVariant}
                    style={{ marginRight: 8 }}
                  />
                  <TextInput
                    style={styles.regTextInput}
                    placeholder="Buat password akun"
                    placeholderTextColor={colors.outlineVariant}
                    value={regPassword}
                    onChangeText={(val) => {
                      setRegPassword(val);
                      if (regError) setRegError(null);
                    }}
                    secureTextEntry={!regShowPassword}
                  />
                  <TouchableOpacity
                    onPress={() => setRegShowPassword(!regShowPassword)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <MaterialIcons
                      name={regShowPassword ? "visibility" : "visibility-off"}
                      size={18}
                      color={colors.onSurfaceVariant}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Submit Register Button */}
              <TouchableOpacity
                style={styles.btnSubmitRegister}
                onPress={handleRegisterSubmit}
                disabled={isRegSubmitting}
                activeOpacity={0.85}
              >
                {isRegSubmitting ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <>
                    <MaterialIcons
                      name="how-to-reg"
                      size={18}
                      color={colors.onPrimary}
                    />
                    <Text style={styles.btnSubmitRegisterText}>
                      Daftarkan Akun
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL / OVERLAY: Animasi Reload Elegan Warna Hijau */}
      <Modal visible={isTransitioning} transparent={false} animationType="fade">
        <SafeAreaView style={styles.greenReloadContainer}>
          <View style={styles.greenReloadContent}>
            <View style={styles.greenReloadLogoBadge}>
              <Image
                source={require("../../assets/images/uang-kas-kelas-logo.png")}
                style={styles.greenReloadLogo}
                contentFit="contain"
              />
            </View>

            <View style={styles.greenSpinnerBox}>
              <ActivityIndicator size="large" color="#ffffff" />
              <Text style={styles.greenReloadText}>{loadingStep}</Text>
            </View>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 20,
  },
  brandContainer: {
    alignItems: "center",
    paddingTop: 4,
    paddingBottom: 14,
  },
  logoWrapper: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  logoBanner: {
    width: 210,
    height: 82,
  },
  subtitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#064e3b",
    marginTop: 2,
    textAlign: "center",
    letterSpacing: -0.3,
  },
  subtext: {
    fontSize: 12.5,
    color: "#64748b",
    marginTop: 2,
    textAlign: "center",
    fontWeight: "500",
  },
  panelContainer: {
    gap: 12,
  },
  errorBanner: {
    backgroundColor: colors.errorBg,
    borderColor: colors.errorBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    color: colors.error,
    fontWeight: "500",
    lineHeight: 16,
  },
  formCard: {
    backgroundColor: "#ffffff",
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  inputGroup: {
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#1e293b",
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    height: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#e2e8f0",
    backgroundColor: "#f8fafc",
    paddingHorizontal: 14,
  },
  inputWrapperError: {
    borderColor: colors.error,
    backgroundColor: colors.errorBg,
  },
  inputIcon: {
    marginRight: 10,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    color: "#0f172a",
    paddingVertical: 0,
    fontWeight: "500",
  },
  fieldErrorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 6,
  },
  fieldErrorText: {
    fontSize: 11,
    color: colors.error,
    fontWeight: "500",
  },
  primaryButton: {
    height: 50,
    borderRadius: 14,
    backgroundColor: "#006c49",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 6,
    shadowColor: "#006c49",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  successButton: {
    backgroundColor: "#10b981",
  },
  primaryButtonText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  footerRegisterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 8,
    paddingVertical: 8,
  },
  footerRegisterText: {
    fontSize: 13,
    color: "#64748b",
    fontWeight: "500",
  },
  registerLinkBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  registerLinkText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#006c49",
  },
  quickAccountBox: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceContainerHigh,
  },
  quickAccountTitle: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.onSurfaceVariant,
    marginBottom: 8,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  quickAccountRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  quickAccountChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
  },
  quickAccountChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.onSurface,
  },
  footerLinkRow: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceContainerHigh,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  footerLinkSub: {
    fontSize: 12,
    color: colors.onSurfaceVariant,
  },
  registerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  registerBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.primary,
  },
  securityBanner: {
    backgroundColor: colors.surfaceContainer,
    borderRadius: 16,
    padding: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  securityIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  securityTextWrapper: {
    flex: 1,
  },
  securityTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  securityTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.onSurface,
  },
  securitySubtitle: {
    fontSize: 11,
    color: colors.onSurfaceVariant,
    marginTop: 2,
    lineHeight: 15,
  },
  pinHeader: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.onSurface,
    textAlign: "center",
    marginBottom: 2,
  },
  pinSubHeader: {
    fontSize: 12,
    color: colors.onSurfaceVariant,
    textAlign: "center",
    marginBottom: 20,
  },
  pinDotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 12,
    marginBottom: 24,
  },
  pinDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  pinDotFilled: {
    backgroundColor: colors.primaryContainer,
    shadowColor: colors.primaryContainer,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    elevation: 2,
  },
  pinDotEmpty: {
    backgroundColor: colors.surfaceContainerHigh,
  },
  keypadGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
    width: "100%",
    maxWidth: 260,
    alignSelf: "center",
    marginBottom: 20,
  },
  keypadKey: {
    width: "30%",
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surfaceContainerLow,
    alignItems: "center",
    justifyContent: "center",
  },
  keypadDigit: {
    fontSize: 18,
    fontWeight: "600",
    color: colors.onSurface,
  },
  bendaharaButton: {
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.secondary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    width: "100%",
    shadowColor: colors.secondary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 3,
  },
  bendaharaButtonText: {
    color: colors.onSecondary,
    fontSize: 14,
    fontWeight: "600",
  },
  footerContainer: {
    paddingTop: 24,
    alignItems: "center",
  },
  footerText: {
    fontSize: 11,
    color: colors.outline,
    letterSpacing: 0.2,
  },
  registerModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(11, 28, 48, 0.55)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  registerModalBox: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 24,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  registerModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  registerHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  registerIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(111, 251, 190, 0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  registerModalTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.onSurface,
  },
  regErrorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    marginBottom: 12,
  },
  regErrorText: {
    fontSize: 11,
    color: colors.error,
    fontWeight: "500",
    flex: 1,
  },
  regFormBody: {
    gap: 12,
  },
  regInputGroup: {
    gap: 5,
  },
  regLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.onSurface,
  },
  regInputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    height: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.surfaceContainerHigh,
    backgroundColor: colors.surfaceContainerLow,
    paddingHorizontal: 10,
  },
  regTextInput: {
    flex: 1,
    fontSize: 13,
    color: colors.onSurface,
  },
  btnSubmitRegister: {
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 6,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  btnSubmitRegisterText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.onPrimary,
  },
  // Elegant Emerald Green Reload Screen Styles
  greenReloadContainer: {
    flex: 1,
    backgroundColor: "#006c49",
    alignItems: "center",
    justifyContent: "center",
  },
  greenReloadContent: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    gap: 28,
  },
  greenReloadLogoBadge: {
    backgroundColor: "#ffffff",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 6,
  },
  greenReloadLogo: {
    width: 210,
    height: 85,
  },
  greenSpinnerBox: {
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
  },
  greenReloadText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#ffffff",
    textAlign: "center",
    letterSpacing: 0.2,
  },
});
