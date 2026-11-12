import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { LoginTheme } from '@/constants/login-theme';
import { useAuth } from '@/context/auth-context';

const { colors } = LoginTheme;

export default function RegisterScreen() {
  const { registerStudent, hasBendaharaRegistered, clearAllRegisteredStudents } = useAuth();
  const [isMounted, setIsMounted] = useState(false);
  const [role, setRole] = useState<'mahasiswa' | 'bendahara'>('mahasiswa');
  const [name, setName] = useState('');
  const [nim, setNim] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    nim?: string;
    username?: string;
    password?: string;
    confirmPassword?: string;
  }>({});
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successData, setSuccessData] = useState<{
    name: string;
    nim: string;
    username: string;
    roleLabel: string;
  } | null>(null);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const handleRegister = () => {
    const errors: {
      name?: string;
      nim?: string;
      username?: string;
      password?: string;
      confirmPassword?: string;
    } = {};

    const cleanName = name.trim();
    const cleanNim = nim.trim();
    const cleanUsername = username.trim();

    if (!cleanName) {
      errors.name = `Nama lengkap ${role === 'bendahara' ? 'bendahara' : 'siswa/mahasiswa'} wajib diisi.`;
    } else if (cleanName.length < 3) {
      errors.name = 'Nama terlalu pendek (minimal 3 karakter).';
    } else if (!/^[a-zA-Z\s.,'-]+$/.test(cleanName)) {
      errors.name = 'Nama hanya boleh berupa huruf.';
    }

    if (!cleanNim) {
      errors.nim = 'Nomor NIS / NIM wajib diisi.';
    } else if (!/^\d+$/.test(cleanNim)) {
      errors.nim = 'NIS / NIM hanya boleh berisi angka.';
    } else if (cleanNim.length < 4 || cleanNim.length > 18) {
      errors.nim = 'NIS / NIM harus antara 4 - 18 digit angka.';
    }

    if (!cleanUsername) {
      errors.username = 'Username wajib diisi.';
    } else if (cleanUsername.length < 3) {
      errors.username = 'Username minimal 3 karakter.';
    } else if (!/^[a-zA-Z0-9_]+$/.test(cleanUsername)) {
      errors.username = 'Username hanya boleh huruf, angka, atau underscore (_).';
    }

    if (!password) {
      errors.password = 'Password wajib diisi.';
    } else if (password.length < 6) {
      errors.password = 'Password minimal 6 karakter.';
    }

    if (!confirmPassword) {
      errors.confirmPassword = 'Konfirmasi password wajib diisi.';
    } else if (password !== confirmPassword) {
      errors.confirmPassword = 'Konfirmasi password tidak cocok dengan password.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const firstError = Object.values(errors)[0];
      setErrorMsg(firstError || 'Mohon periksa kembali formulir Anda.');
      return;
    }

    setFieldErrors({});
    setErrorMsg(null);
    setIsSubmitting(true);

    const isBendahara = role === 'bendahara';
    const roleLabel = isBendahara ? 'Pengurus / Bendahara' : 'Siswa / Mahasiswa';

    // Daftarkan akun ke AuthContext
    registerStudent({
      name: cleanName,
      nim: cleanNim,
      username: cleanUsername,
      password: password.trim(),
      role: role,
    }).then((result) => {
      setIsSubmitting(false);

      if (!result.success) {
        setErrorMsg(result.message || `Pendaftaran gagal. Mohon periksa kembali data Anda.`);
        return;
      }

      // Tampilkan popup sukses (kompatibel penuh di web, android, dan iOS)
      setSuccessData({
        name: cleanName,
        nim: cleanNim,
        username: cleanUsername,
        roleLabel: roleLabel,
      });
    });
  };

  if (Platform.OS === 'web' && !isMounted) {
    return <SafeAreaView style={styles.safeArea} />;
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Bar Header */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          activeOpacity={0.7}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <MaterialIcons name="arrow-back" size={24} color={colors.onSurface} />
        </TouchableOpacity>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          {/* Brand Header selaras dengan Login Screen */}
          <View style={styles.brandContainer}>
            <View style={styles.logoWrapper}>
              <Image
                source={require('../../assets/images/uang-kas-kelas-logo.png')}
                style={styles.logoBanner}
                contentFit="contain"
              />
            </View>
            <Text style={styles.subtitle}>Daftar Akun</Text>
            <Text style={styles.subtext}>Lengkapi data untuk bergabung ke kas kelas</Text>
          </View>

          {/* Form Card */}
          <View style={styles.formCard}>
            {errorMsg && (
              <View style={styles.errorBanner}>
                <MaterialIcons name="error-outline" size={18} color={colors.error} />
                <Text style={styles.errorBannerText}>{errorMsg}</Text>
              </View>
            )}

            {/* Pilihan Peran Akun (Mahasiswa / Bendahara) */}
            <View style={styles.roleSection}>
              <View style={styles.roleHeaderRow}>
                <View style={styles.roleHeaderLeft}>
                  <MaterialIcons name="manage-accounts" size={18} color={colors.primary} />
                  <Text style={styles.inputLabel}>Daftar Sebagai / Peran Akun</Text>
                </View>
                <Text style={styles.roleSubtext}>Pilih hak akses</Text>
              </View>
              <View style={styles.roleSelectorContainer}>
                <TouchableOpacity
                  style={[
                    styles.roleSelectorOption,
                    role === 'mahasiswa' && styles.roleSelectorOptionActive,
                  ]}
                  onPress={() => setRole('mahasiswa')}
                  activeOpacity={0.8}
                >
                  <MaterialIcons
                    name="school"
                    size={18}
                    color={role === 'mahasiswa' ? colors.onSurface : colors.onSurfaceVariant}
                  />
                  <Text
                    style={[
                      styles.roleOptionText,
                      role === 'mahasiswa' && styles.roleOptionTextActive,
                    ]}
                  >
                    Siswa / Mahasiswa
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.roleSelectorOption,
                    role === 'bendahara' && styles.roleSelectorOptionActive,
                    hasBendaharaRegistered && { opacity: 0.5, backgroundColor: 'rgba(0,0,0,0.04)' },
                  ]}
                  onPress={() => {
                    if (hasBendaharaRegistered) {
                      Alert.alert(
                        'Jabatan Bendahara Terisi',
                        'Dalam kelas ini sudah ada 1 bendahara yang terdaftar. Hanya diperbolehkan maksimal 1 akun bendahara kas.'
                      );
                      return;
                    }
                    setRole('bendahara');
                  }}
                  activeOpacity={0.8}
                >
                  <MaterialIcons
                    name="verified-user"
                    size={18}
                    color={role === 'bendahara' ? colors.onSurface : colors.onSurfaceVariant}
                  />
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text
                      style={[
                        styles.roleOptionText,
                        role === 'bendahara' && styles.roleOptionTextActive,
                      ]}
                    >
                      Bendahara
                    </Text>
                    {hasBendaharaRegistered && (
                      <View style={{ backgroundColor: colors.errorContainer, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }}>
                        <Text style={{ fontSize: 9, fontWeight: '700', color: colors.error }}>PENUH</Text>
                      </View>
                    )}
                  </View>
                </TouchableOpacity>
              </View>
            </View>

            {/* Nama Lengkap */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                {role === 'bendahara' ? 'Nama Bendahara' : 'Nama Siswa / Mahasiswa'}
              </Text>
              <View
                style={[
                  styles.inputWrapper,
                  !!fieldErrors.name && styles.inputWrapperError,
                ]}
              >
                <MaterialIcons
                  name="person"
                  size={20}
                  color={fieldErrors.name ? colors.error : colors.onSurfaceVariant}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="Masukkan nama lengkap"
                  placeholderTextColor={colors.outlineVariant}
                  value={name}
                  onChangeText={(val) => {
                    setName(val);
                    if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
                    if (errorMsg) setErrorMsg(null);
                  }}
                  autoCapitalize="words"
                />
                {!!fieldErrors.name && (
                  <MaterialIcons name="error" size={18} color={colors.error} />
                )}
              </View>
              {!!fieldErrors.name && (
                <View style={styles.fieldErrorRow}>
                  <MaterialIcons name="warning" size={13} color={colors.error} />
                  <Text style={styles.fieldErrorText}>{fieldErrors.name}</Text>
                </View>
              )}
            </View>

            {/* Nomor NIS / NIM */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Nomor NIS / NIM</Text>
              <View
                style={[
                  styles.inputWrapper,
                  !!fieldErrors.nim && styles.inputWrapperError,
                ]}
              >
                <MaterialIcons
                  name="tag"
                  size={20}
                  color={fieldErrors.nim ? colors.error : colors.onSurfaceVariant}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="Masukkan nomor NIS atau NIM"
                  placeholderTextColor={colors.outlineVariant}
                  value={nim}
                  onChangeText={(val) => {
                    setNim(val);
                    if (fieldErrors.nim) setFieldErrors((prev) => ({ ...prev, nim: undefined }));
                    if (errorMsg) setErrorMsg(null);
                  }}
                  keyboardType="numeric"
                />
                {!!fieldErrors.nim && (
                  <MaterialIcons name="error" size={18} color={colors.error} />
                )}
              </View>
              {!!fieldErrors.nim && (
                <View style={styles.fieldErrorRow}>
                  <MaterialIcons name="warning" size={13} color={colors.error} />
                  <Text style={styles.fieldErrorText}>{fieldErrors.nim}</Text>
                </View>
              )}
            </View>

            {/* Username */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Username</Text>
              <View
                style={[
                  styles.inputWrapper,
                  !!fieldErrors.username && styles.inputWrapperError,
                ]}
              >
                <MaterialIcons
                  name="alternate-email"
                  size={20}
                  color={fieldErrors.username ? colors.error : colors.onSurfaceVariant}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="Masukkan username (min 3 karakter)"
                  placeholderTextColor={colors.outlineVariant}
                  value={username}
                  onChangeText={(val) => {
                    setUsername(val);
                    if (fieldErrors.username) setFieldErrors((prev) => ({ ...prev, username: undefined }));
                    if (errorMsg) setErrorMsg(null);
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                {!!fieldErrors.username && (
                  <MaterialIcons name="error" size={18} color={colors.error} />
                )}
              </View>
              {!!fieldErrors.username && (
                <View style={styles.fieldErrorRow}>
                  <MaterialIcons name="warning" size={13} color={colors.error} />
                  <Text style={styles.fieldErrorText}>{fieldErrors.username}</Text>
                </View>
              )}
            </View>

            {/* Password */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Password</Text>
              <View
                style={[
                  styles.inputWrapper,
                  !!fieldErrors.password && styles.inputWrapperError,
                ]}
              >
                <MaterialIcons
                  name="lock-outline"
                  size={20}
                  color={fieldErrors.password ? colors.error : colors.onSurfaceVariant}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="Buat password (min 6 karakter)"
                  placeholderTextColor={colors.outlineVariant}
                  value={password}
                  onChangeText={(val) => {
                    setPassword(val);
                    if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                    if (errorMsg) setErrorMsg(null);
                  }}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <MaterialIcons
                    name={showPassword ? 'visibility' : 'visibility-off'}
                    size={20}
                    color={colors.onSurfaceVariant}
                  />
                </TouchableOpacity>
              </View>
              {!!fieldErrors.password && (
                <View style={styles.fieldErrorRow}>
                  <MaterialIcons name="warning" size={13} color={colors.error} />
                  <Text style={styles.fieldErrorText}>{fieldErrors.password}</Text>
                </View>
              )}
            </View>

            {/* Konfirmasi Password */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Konfirmasi Password</Text>
              <View
                style={[
                  styles.inputWrapper,
                  !!fieldErrors.confirmPassword && styles.inputWrapperError,
                ]}
              >
                <MaterialIcons
                  name="lock"
                  size={20}
                  color={fieldErrors.confirmPassword ? colors.error : colors.onSurfaceVariant}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="Ulangi password"
                  placeholderTextColor={colors.outlineVariant}
                  value={confirmPassword}
                  onChangeText={(val) => {
                    setConfirmPassword(val);
                    if (fieldErrors.confirmPassword) setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                    if (errorMsg) setErrorMsg(null);
                  }}
                  secureTextEntry={!showConfirmPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <TouchableOpacity
                  onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <MaterialIcons
                    name={showConfirmPassword ? 'visibility' : 'visibility-off'}
                    size={20}
                    color={colors.onSurfaceVariant}
                  />
                </TouchableOpacity>
              </View>
              {!!fieldErrors.confirmPassword && (
                <View style={styles.fieldErrorRow}>
                  <MaterialIcons name="warning" size={13} color={colors.error} />
                  <Text style={styles.fieldErrorText}>{fieldErrors.confirmPassword}</Text>
                </View>
              )}
            </View>

            {/* Submit Register Button */}
            <TouchableOpacity
              style={styles.submitButton}
              onPress={handleRegister}
              disabled={isSubmitting}
              activeOpacity={0.85}
            >
              {isSubmitting ? (
                <>
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                  <Text style={styles.submitButtonText}>Mendaftarkan Akun...</Text>
                </>
              ) : (
                <>
                  <MaterialIcons name="how-to-reg" size={20} color={colors.onPrimary} />
                  <Text style={styles.submitButtonText}>Daftar Sekarang</Text>
                </>
              )}
            </TouchableOpacity>

            {/* Login Link */}
            <View style={styles.loginRow}>
              <Text style={styles.loginSubText}>Sudah memiliki akun kas?</Text>
              <TouchableOpacity
                onPress={() => router.push('/login')}
                activeOpacity={0.7}
                style={styles.loginLinkBtn}
              >
                <Text style={styles.loginLinkText}>Masuk ke Akun</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Modal Sukses Pendaftaran (Web & Mobile Compatible) */}
      <Modal
        visible={!!successData}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {}}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.successModalCard}>
            <View style={styles.successIconBadge}>
              <MaterialIcons name="check-circle" size={42} color="#006c49" />
            </View>

            <Text style={styles.successModalTitle}>Pendaftaran Berhasil! 🎉</Text>
            
            <Text style={styles.successModalBody}>
              Selamat datang! Akun kas peran{' '}
              <Text style={{ fontWeight: '700', color: colors.primary }}>{successData?.roleLabel}</Text> atas nama{' '}
              <Text style={{ fontWeight: '700', color: '#0f172a' }}>{successData?.name}</Text> (@{successData?.username}) telah berhasil dibuat dan disimpan di sistem kas kelas.
            </Text>

            <TouchableOpacity
              style={styles.successModalBtn}
              onPress={() => {
                const target = successData;
                setSuccessData(null);
                if (target) {
                  router.replace({
                    pathname: '/dashboard',
                    params: {
                      name: target.name,
                      nim: target.nim,
                      username: target.username,
                    },
                  });
                } else {
                  router.replace('/dashboard');
                }
              }}
              activeOpacity={0.85}
            >
              <MaterialIcons name="dashboard" size={18} color="#ffffff" />
              <Text style={styles.successModalBtnText}>Lanjut ke Dashboard</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  topBar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(11, 28, 48, 0.04)',
    backgroundColor: colors.surface,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.onSurface,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 24,
    justifyContent: 'center',
  },
  brandContainer: {
    alignItems: 'center',
    paddingTop: 2,
    paddingBottom: 12,
  },
  logoWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  logoBanner: {
    width: 200,
    height: 76,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.onSurface,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#064e3b',
    marginTop: 2,
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  subtext: {
    fontSize: 12.5,
    color: '#64748b',
    marginTop: 2,
    textAlign: 'center',
    fontWeight: '500',
  },
  formCard: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    padding: 10,
    borderRadius: 14,
    marginBottom: 12,
  },
  errorBannerText: {
    fontSize: 12,
    color: colors.error,
    fontWeight: '500',
    flex: 1,
  },
  inputGroup: {
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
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
    color: '#0f172a',
    paddingVertical: 0,
    fontWeight: '500',
  },
  submitButton: {
    height: 50,
    borderRadius: 14,
    backgroundColor: '#006c49',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
    shadowColor: '#006c49',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  submitButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  loginRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  loginSubText: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '500',
  },
  loginLinkBtn: {
    paddingVertical: 2,
  },
  loginLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#006c49',
  },
  roleSection: {
    marginBottom: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  roleHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  roleHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  roleSubtext: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: '500',
  },
  roleSelectorContainer: {
    flexDirection: 'row',
    gap: 10,
  },
  roleSelectorOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  roleSelectorOptionActive: {
    borderColor: '#006c49',
    backgroundColor: 'rgba(0, 108, 73, 0.08)',
  },
  roleOptionText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
  },
  roleOptionTextActive: {
    color: '#006c49',
    fontWeight: '700',
  },
  fieldErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
    marginLeft: 2,
  },
  fieldErrorText: {
    fontSize: 11,
    color: colors.error,
    fontWeight: '500',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  successModalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
  },
  successIconBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  successModalTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 10,
    textAlign: 'center',
  },
  successModalBody: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  successModalBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#006c49',
    paddingVertical: 13,
    borderRadius: 14,
  },
  successModalBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
});
