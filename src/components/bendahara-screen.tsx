import { DashboardTheme } from '@/constants/dashboard-theme';
import { useAuth, RegisteredStudent } from '@/context/auth-context';
import { usePeriod, PeriodItem, ExpenseItem } from '@/context/period-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  RefreshControl,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const { colors } = DashboardTheme;

interface StudentToggleItem {
  id: string;
  initials: string;
  name: string;
  nim: string;
  isPaid: boolean;
}

interface ExpenseLogItem {
  id: string;
  title: string;
  date: string;
  category: string;
  author: string;
  amount: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  isRecent?: boolean;
}

const ID_MONTHS: Record<string, number> = {
  januari: 0,
  februari: 1,
  maret: 2,
  april: 3,
  mei: 4,
  juni: 5,
  juli: 6,
  agustus: 7,
  september: 8,
  oktober: 9,
  november: 10,
  desember: 11,
};

const ID_MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function formatIndonesianDate(d: Date): string {
  const day = d.getDate();
  const dayStr = day < 10 ? `0${day}` : `${day}`;
  const monthStr = ID_MONTH_NAMES[d.getMonth()] || 'Juli';
  const yearStr = d.getFullYear();
  return `${dayStr} ${monthStr} ${yearStr}`;
}

function parseIndonesianDate(str?: string): Date | null {
  if (!str) return null;
  const parts = str.trim().split(/\s+/);
  if (parts.length >= 3) {
    const day = parseInt(parts[0], 10);
    const monthKey = parts[1].toLowerCase();
    const year = parseInt(parts[2], 10);
    if (!isNaN(day) && !isNaN(year) && ID_MONTHS[monthKey] !== undefined) {
      return new Date(year, ID_MONTHS[monthKey], day);
    }
  }
  return null;
}

function calculateNextDueDate(periodList: PeriodItem[]): string {
  if (periodList.length === 0) {
    return formatIndonesianDate(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
  }
  // Ambil periode terbaru (index 0 karena terurut createdAt DESC)
  const latestPeriod = periodList[0];
  const parsed = parseIndonesianDate(latestPeriod.dueDate);
  if (parsed && !isNaN(parsed.getTime())) {
    parsed.setDate(parsed.getDate() + 7);
    return formatIndonesianDate(parsed);
  }
  return formatIndonesianDate(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
}

const INITIAL_STUDENTS: StudentToggleItem[] = [];

export default function PanelBendaharaScreen() {
  const insets = useSafeAreaInsets();
  const { currentStudent, registeredStudents, registerStudent, updateStudent, deleteStudent, logout } = useAuth();
  const isBendahara = currentStudent?.role === 'bendahara';

  // Inisial avatar profil berdasarkan akun yang login
  const userInitials = useMemo(() => {
    const raw = currentStudent?.name || currentStudent?.username || 'MH';
    const parts = raw.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return raw.substring(0, 2).toUpperCase();
  }, [currentStudent]);

  // Proteksi Hak Akses Bendahara
  useEffect(() => {
    if (currentStudent && currentStudent.role !== 'bendahara') {
      Alert.alert(
        'Akses Ditolak',
        'Layar ini hanya dapat diakses oleh Bendahara yang terdaftar.',
        [
          {
            text: 'Kembali ke Dashboard',
            onPress: () => router.replace('/dashboard'),
          },
        ]
      );
    }
  }, [currentStudent]);

  const {
    periods,
    addNewPeriod,
    updatePeriod,
    deletePeriod,
    deleteAllPeriods,
    resetToDefaultPeriods,
    setStudentPaymentStatus,
    getStudentPaymentStatus,
    expenses,
    addExpense,
    updateExpense,
    deleteExpense,
    deleteAllExpenses,
    refreshPeriodData,
    isRefreshing,
  } = usePeriod();

  // Cari periode aktif saat ini dari context jika ada
  const activePeriodObj = periods.find((p) => p.isActive) || periods[0];
  const isCustomPeriod = activePeriodObj && activePeriodObj.id.startsWith('periode_');
  // Izinkan menghapus Minggu 3 dan seterusnya jika periode lebih dari 1
  const canDeletePeriod = periods.length > 0;

  // Checklist Students State
  const [students, setStudents] = useState<StudentToggleItem[]>(INITIAL_STUDENTS);
  const [savedPreviousStudents, setSavedPreviousStudents] = useState<StudentToggleItem[]>(INITIAL_STUDENTS);

  const [studentSearch, setStudentSearch] = useState('');

  // Inline Sections State
  const [showStudentAccountsList, setShowStudentAccountsList] = useState(false);
  const [showPaymentStatusList, setShowPaymentStatusList] = useState(false);
  const [showTotalCashSummary, setShowTotalCashSummary] = useState(true);
  const [paymentStatusTab, setPaymentStatusTab] = useState<'lunas' | 'susulan' | 'belum_lunas'>('lunas');
  const [selectedPaymentPeriodId, setSelectedPaymentPeriodId] = useState<string>('');
  const [accountSearch, setAccountSearch] = useState('');
  const [paymentStatusSearch, setPaymentStatusSearch] = useState('');

  // Modals Detail, Edit, Tambah & Hapus Akun Mahasiswa
  const [selectedStudentDetail, setSelectedStudentDetail] = useState<RegisteredStudent | null>(null);
  const [editingStudent, setEditingStudent] = useState<RegisteredStudent | null>(null);
  const [studentToDelete, setStudentToDelete] = useState<RegisteredStudent | null>(null);
  const [isAddStudentModalOpen, setIsAddStudentModalOpen] = useState(false);
  const [addStudentName, setAddStudentName] = useState('');
  const [addStudentNim, setAddStudentNim] = useState('');
  const [addStudentUsername, setAddStudentUsername] = useState('');
  const [addStudentPassword, setAddStudentPassword] = useState('');
  const [addStudentConfirmPassword, setAddStudentConfirmPassword] = useState('');
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [showAddConfirmPassword, setShowAddConfirmPassword] = useState(false);
  const [addStudentError, setAddStudentError] = useState<string | null>(null);
  const [editStudentName, setEditStudentName] = useState('');
  const [editStudentNim, setEditStudentNim] = useState('');
  const [editStudentUsername, setEditStudentUsername] = useState('');
  const [editStudentPassword, setEditStudentPassword] = useState('');
  const [editStudentConfirmPassword, setEditStudentConfirmPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [showEditConfirmPassword, setShowEditConfirmPassword] = useState(false);
  const [editStudentError, setEditStudentError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      refreshPeriodData();
    }, [refreshPeriodData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshPeriodData();
    setRefreshing(false);
  };

  // Form State
  const [selectedCategory, setSelectedCategory] = useState<'kebersihan' | 'atk' | 'konsumsi' | 'lain'>('kebersihan');
  const [nominal, setNominal] = useState('75.000');
  const [deskripsi, setDeskripsi] = useState('Beli 3 Refill Spidol Snowman & Penghapus Board');
  const [isSavedRecently, setIsSavedRecently] = useState(false);

  // Active Period State
  const [currentWeekIndex, setCurrentWeekIndex] = useState(0);
  const [activePeriodTitle, setActivePeriodTitle] = useState(activePeriodObj?.label || activePeriodObj?.name || 'Belum Ada Periode');
  const [activePeriodCost, setActivePeriodCost] = useState(activePeriodObj?.cost || '0');

  // Modal Catat & Edit Pengeluaran State
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [modalNominal, setModalNominal] = useState('');
  const [modalDeskripsi, setModalDeskripsi] = useState('');
  const [expenseError, setExpenseError] = useState<string | null>(null);
  const [expenseToDelete, setExpenseToDelete] = useState<ExpenseItem | null>(null);
  const [isDeleteAllExpensesModalOpen, setIsDeleteAllExpensesModalOpen] = useState(false);

  // New & Edit Period Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isAddingPeriod, setIsAddingPeriod] = useState(false);
  const [editingPeriodId, setEditingPeriodId] = useState<string | null>(null);
  const [periodToDelete, setPeriodToDelete] = useState<PeriodItem | null>(null);
  const [isDeleteAllModalOpen, setIsDeleteAllModalOpen] = useState(false);
  const [periodName, setPeriodName] = useState('Minggu-01');
  const [periodTarget, setPeriodTarget] = useState('5.000');
  const [periodDueDate, setPeriodDueDate] = useState('01 Juli 2027');
  const [periodError, setPeriodError] = useState<string | null>(null);

  // Modal Konfirmasi Bayar Susulan & Batalkan (Support Web & Native)
  const [paymentConfirmAction, setPaymentConfirmAction] = useState<{
    type: 'bayar_susulan' | 'lunas_langsung' | 'batalkan';
    student: RegisteredStudent;
    periodId: string;
    periodName: string;
    periodCost?: string;
  } | null>(null);

  // Expense Logs (Tersinkronisasi global via usePeriod)
  const expenseLogs = expenses;

  const toggleStudentPayment = (studentId: string) => {
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id === studentId) {
          const nextState = !s.isPaid;
          setStudentPaymentStatus(s.nim, nextState);
          setStudentPaymentStatus(s.name, nextState);
          return { ...s, isPaid: nextState };
        }
        return s;
      })
    );
  };

  const handleAddExpense = async () => {
    if (!nominal.trim() || !deskripsi.trim()) {
      Alert.alert('Perhatian', 'Mohon lengkapi nominal dan peruntukan pengeluaran.');
      return;
    }

    const catLabels: Record<string, string> = {
      kebersihan: 'Kebersihan',
      atk: 'ATK & Print',
      konsumsi: 'Konsumsi Acara',
      lain: 'Lain-lain',
    };

    const catIcons: Record<string, keyof typeof MaterialIcons.glyphMap> = {
      kebersihan: 'cleaning-services',
      atk: 'print',
      konsumsi: 'restaurant',
      lain: 'more-horiz',
    };

    const newExpense: ExpenseLogItem = {
      id: Date.now().toString(),
      title: deskripsi.trim(),
      date: 'Hari ini',
      category: catLabels[selectedCategory],
      author: currentStudent?.name || 'Bendahara',
      amount: `-Rp ${nominal.trim()}`,
      icon: catIcons[selectedCategory],
      isRecent: true,
    };

    const res = await addExpense(newExpense);
    if (!res.success) {
      Alert.alert('Gagal', res.message || 'Gagal mencatat pengeluaran ke PostgreSQL.');
      return;
    }

    setIsSavedRecently(true);
    setTimeout(() => {
      setIsSavedRecently(false);
    }, 2500);

    Alert.alert('Pengeluaran Dicatat', `Pengeluaran sebesar Rp ${nominal} berhasil dibukukan!`);
  };

  const handleModalAddExpense = async () => {
    if (!modalNominal.trim() || !modalDeskripsi.trim()) {
      setExpenseError('Mohon isi nominal dan deskripsi pengeluaran.');
      return;
    }

    setExpenseError(null);

    if (editingExpenseId) {
      // Mode Edit Pengeluaran
      const res = await updateExpense(editingExpenseId, {
        title: modalDeskripsi.trim(),
        amount: `-Rp ${modalNominal.trim()}`,
      });
      if (!res.success) {
        setExpenseError(res.message || 'Gagal memperbarui pengeluaran.');
        return;
      }

      const updatedNominal = modalNominal.trim();
      setModalNominal('');
      setModalDeskripsi('');
      setEditingExpenseId(null);
      setIsAddingExpense(false);

      Alert.alert(
        'Pengeluaran Diperbarui! ✅',
        `Pengeluaran telah berhasil diubah menjadi Rp ${updatedNominal}.`
      );
      return;
    }

    const newExpense: ExpenseLogItem = {
      id: Date.now().toString(),
      title: modalDeskripsi.trim(),
      date: 'Hari ini',
      category: 'Operasional Kas',
      author: currentStudent?.name || 'Bendahara',
      amount: `-Rp ${modalNominal.trim()}`,
      icon: 'payments',
      isRecent: true,
    };

    const res = await addExpense(newExpense);
    if (!res.success) {
      setExpenseError(res.message || 'Gagal menyimpan pengeluaran ke PostgreSQL.');
      return;
    }

    const addedNominal = modalNominal.trim();
    setModalNominal('');
    setModalDeskripsi('');
    setEditingExpenseId(null);
    setIsAddingExpense(false);

    Alert.alert(
      'Pengeluaran Berhasil Dicatat! 🎉',
      `Pengeluaran sebesar Rp ${addedNominal} telah berhasil dibukukan ke dalam riwayat audit pengeluaran kas.`
    );
  };

  const handleCreatePeriod = async () => {
    if (!periodName.trim()) {
      setPeriodError('Mohon isi nama periode/pekan kas.');
      return;
    }
    if (!periodTarget.trim()) {
      setPeriodError('Mohon masukkan tarif kas per mahasiswa.');
      return;
    }

    setPeriodError(null);
    const newName = periodName.trim();
    const newCost = periodTarget.trim();

    if (editingPeriodId) {
      // Mode Edit Periode
      const res = await updatePeriod(editingPeriodId, newName, newCost, periodDueDate);
      if (!res.success) {
        setPeriodError(res.message || 'Gagal memperbarui periode.');
        return;
      }
      const isTargetActive = periods.find((p) => p.id === editingPeriodId)?.isActive;
      if (isTargetActive) {
        setActivePeriodTitle(newName.includes('(Aktif)') ? newName : `${newName} (Aktif)`);
        setActivePeriodCost(newCost);
      }
      setIsAddingPeriod(false);
      setEditingPeriodId(null);
      Alert.alert(
        'Periode Berhasil Diperbarui! ✅',
        `Periode "${newName}" dengan tarif Rp ${newCost} telah berhasil diubah.`
      );
      return;
    }

    // Format nama agar konsisten dengan chip filter: 'Minggu X (Aktif)'
    let finalTitle = newName;
    if (!finalTitle.includes('(Aktif)')) {
      finalTitle = `${finalTitle} (Aktif)`;
    }

    // Simpan ke PeriodContext (PostgreSQL) agar otomatis sinkron di Rekap Kas dan Dashboard
    const res = await addNewPeriod(finalTitle, newCost, periodDueDate);
    if (!res.success) {
      setPeriodError(res.message || 'Gagal membuka periode kas baru.');
      return;
    }

    // Terapkan periode baru ke state layar
    setActivePeriodTitle(finalTitle);
    setActivePeriodCost(newCost);

    // Hitung nomor minggu berikutnya berdasarkan jumlah periode
    const nextNum = periods.length + 1;
    setCurrentWeekIndex(nextNum);
    const nextFormatted = nextNum < 10 ? `0${nextNum}` : `${nextNum}`;
    setPeriodName(`Minggu-${nextFormatted}`);

    // Siapkan tanggal jatuh tempo pekan berikutnya (+7 hari dari periode yang baru dibuat)
    const currentParsedDate = parseIndonesianDate(periodDueDate);
    if (currentParsedDate && !isNaN(currentParsedDate.getTime())) {
      currentParsedDate.setDate(currentParsedDate.getDate() + 7);
      setPeriodDueDate(formatIndonesianDate(currentParsedDate));
    }

    // Simpan snapshot presensi pekan sebelumnya sebelum di-reset
    setSavedPreviousStudents([...students]);

    // Reset status pembayaran mahasiswa untuk siklus baru
    setStudents((prev) => prev.map((s) => ({ ...s, isPaid: false })));

    setIsAddingPeriod(false);
    Alert.alert(
      'Periode Kas Aktif! 🎉',
      `Siklus "${finalTitle}" dengan tarif Rp ${newCost}/mahasiswa berhasil dibuka dan diaktifkan. Presensi pembayaran telah disetel ulang untuk periode ini.`
    );
  };

  const handleDeleteActivePeriod = () => {
    if (!activePeriodObj) return;

    Alert.alert(
      'Hapus Periode Ini?',
      `Apakah Anda yakin ingin menghapus "${activePeriodObj.name}"? Periode ini akan dihapus dari sistem dan baris filter Rekap Kas.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus Periode',
          style: 'destructive',
          onPress: async () => {
            const currentId = activePeriodObj.id;
            const res = await deletePeriod(currentId);
            if (!res.success) {
              Alert.alert('Gagal', res.message || 'Gagal menghapus periode.');
              return;
            }

            // Cari periode berikutnya yang akan aktif setelah currentId dihapus
            const remaining = periods.filter((p) => p.id !== currentId);
            const nextActive = remaining[0];

            if (nextActive) {
              setActivePeriodTitle(`${nextActive.name} (Aktif)`);
              setActivePeriodCost(nextActive.cost);
            } else {
              setActivePeriodTitle('Tidak Ada Periode Aktif');
              setActivePeriodCost('0');
            }

            // Pulihkan presensi pembayaran mahasiswa
            setStudents([...savedPreviousStudents]);

            Alert.alert('Berhasil', `Periode "${activePeriodObj.name}" telah dihapus.`);
          },
        },
      ]
    );
  };

  const handleDeleteAllPeriods = () => {
    setIsDeleteAllModalOpen(true);
  };

  const filteredStudents = students.filter(
    (s) =>
      s.name.toLowerCase().includes(studentSearch.toLowerCase().trim()) ||
      s.nim.includes(studentSearch.trim())
  );

  const paidCount = students.filter((s) => s.isPaid).length;

  // Perhitungan Keuangan & Total Uang Kas (Semua anggota kelas termasuk Bendahara wajib bayar kas)
  const eligibleStudents = registeredStudents;
  const totalMhsCount = eligibleStudents.length || 0;

  // Hitung total kas masuk dari semua periode berdasarkan status lunas mahasiswa
  const totalKasMasuk = periods.reduce((sum, period) => {
    const costNum = parseInt(period.cost.replace(/\D/g, ''), 10) || 15000;
    const lunasInPeriod = eligibleStudents.filter(
      (mhs) => getStudentPaymentStatus(mhs.nim, period.id).isPaid
    ).length;
    return sum + (lunasInPeriod * costNum);
  }, 0);

  // Hitung total pengeluaran (hanya berdasarkan pengeluaran yang dicatat)
  const totalKasKeluar = expenseLogs.reduce((sum, item) => {
    const num = parseInt(item.amount.replace(/\D/g, ''), 10) || 0;
    return sum + num;
  }, 0);
  const saldoKasBersih = totalKasMasuk - totalKasKeluar;

  const formatRupiah = (val: number) => {
    return 'Rp ' + val.toLocaleString('id-ID');
  };

  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerBrand}>
          <Image
            source={{
              uri: 'https://lh3.googleusercontent.com/aida/ALJJyrDRZ-w-mzkMbO9wKgmJlvfkfYlXU3kv4Gxk60SfKwAlGf1e9S0PqM70Bgvj_V_P5OsxYcfiGHijJY4bkYc3mYG-MrGSwN_W-1Px11Jg7SpCZcYER7bpGVk3f46AJD_7xRnIMicq_Q7Dfjvavfzs-3WAcXN6DiZLc5ef5OPQwxm94Q1W-mylWjlnW_Q-ErVSlbc7nOpfG8xUu_fEnYMbV5qiu4kxy-ydbgrMetqg1wXFvg',
            }}
            style={styles.headerLogo}
            contentFit="contain"
          />
          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle}>Admin Bendahara</Text>
            <View style={styles.headerSubtitleRow}>
              <View style={styles.headerDotLive} />
              <Text style={styles.headerSubtitle}>Manajemen Kas Kelas</Text>
            </View>
          </View>
        </View>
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
              Apakah Anda yakin ingin keluar dari Akun Bendahara?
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
                onPress={async () => {
                  setIsLogoutModalOpen(false);
                  await logout();
                  router.replace('/login');
                }}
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
            colors={['#006c49']}
            tintColor="#006c49"
            title="Memuat ulang data bendahara..."
            titleColor={colors.onSurfaceVariant}
          />
        }
      >

        {/* Admin Navigation Pills */}
        <View style={styles.quickActionsContainer}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickActionScrollContent}
          >
            <TouchableOpacity
              style={[
                styles.quickActionChip,
                showTotalCashSummary && styles.quickActionChipActive,
              ]}
              onPress={() => {
                setShowTotalCashSummary(true);
                setIsModalOpen(false);
                setIsExpenseModalOpen(false);
                setShowStudentAccountsList(false);
                setShowPaymentStatusList(false);
              }}
              activeOpacity={0.8}
            >
              <MaterialIcons
                name="account-balance-wallet"
                size={16}
                color={showTotalCashSummary ? '#ffffff' : colors.onSurfaceVariant}
              />
              <Text
                style={[
                  styles.quickActionChipText,
                  showTotalCashSummary && styles.quickActionChipTextActive,
                ]}
              >
                Total Kas
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.quickActionChip,
                isModalOpen && styles.quickActionChipActive,
              ]}
              onPress={() => {
                setPeriodError(null);
                setPeriodName(`Minggu ${currentWeekIndex + 1}`);
                setIsModalOpen(true);
                setIsExpenseModalOpen(false);
                setShowStudentAccountsList(false);
                setShowPaymentStatusList(false);
                setShowTotalCashSummary(false);
              }}
              activeOpacity={0.8}
            >
              <MaterialIcons
                name="event-repeat"
                size={16}
                color={isModalOpen ? '#ffffff' : colors.onSurfaceVariant}
              />
              <Text
                style={[
                  styles.quickActionChipText,
                  isModalOpen && styles.quickActionChipTextActive,
                ]}
              >
                Daftar Periode
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.quickActionChip,
                isExpenseModalOpen && styles.quickActionChipActive,
              ]}
              onPress={() => {
                setExpenseError(null);
                setIsExpenseModalOpen(true);
                setIsModalOpen(false);
                setShowStudentAccountsList(false);
                setShowPaymentStatusList(false);
                setShowTotalCashSummary(false);
              }}
              activeOpacity={0.8}
            >
              <MaterialIcons
                name="post-add"
                size={16}
                color={isExpenseModalOpen ? '#ffffff' : colors.onSurfaceVariant}
              />
              <Text
                style={[
                  styles.quickActionChipText,
                  isExpenseModalOpen && styles.quickActionChipTextActive,
                ]}
              >
                Pengeluaran
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.quickActionChip,
                showStudentAccountsList && styles.quickActionChipActive,
              ]}
              onPress={() => {
                setShowStudentAccountsList(true);
                setIsModalOpen(false);
                setIsExpenseModalOpen(false);
                setShowPaymentStatusList(false);
                setShowTotalCashSummary(false);
              }}
              activeOpacity={0.8}
            >
              <MaterialIcons
                name="people-alt"
                size={16}
                color={showStudentAccountsList ? '#ffffff' : colors.onSurfaceVariant}
              />
              <Text
                style={[
                  styles.quickActionChipText,
                  showStudentAccountsList && styles.quickActionChipTextActive,
                ]}
              >
                Akun Mhs
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.quickActionChip,
                showPaymentStatusList && styles.quickActionChipActive,
              ]}
              onPress={() => {
                setShowPaymentStatusList(true);
                setIsModalOpen(false);
                setIsExpenseModalOpen(false);
                setShowStudentAccountsList(false);
                setShowTotalCashSummary(false);
              }}
              activeOpacity={0.8}
            >
              <MaterialIcons
                name="fact-check"
                size={16}
                color={showPaymentStatusList ? '#ffffff' : colors.onSurfaceVariant}
              />
              <Text
                style={[
                  styles.quickActionChipText,
                  showPaymentStatusList && styles.quickActionChipTextActive,
                ]}
              >
                Status Bayar
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {/* SECTION INLINE: Daftar & Kelola Periode Kas */}
        {isModalOpen && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <MaterialIcons name="event-repeat" size={20} color={colors.secondary} />
                  <Text style={{ fontSize: 15, fontWeight: '700', color: colors.onSurface }}>
                    Daftar Periode Kas
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => {
                  setEditingPeriodId(null);
                  setPeriodError(null);
                  const nextNum = periods.length + 1;
                  const nextFormatted = nextNum < 10 ? `0${nextNum}` : `${nextNum}`;
                  setPeriodName(`Minggu-${nextFormatted}`);
                  setPeriodTarget('5.000');
                  setPeriodDueDate(calculateNextDueDate(periods));
                  setIsAddingPeriod(true);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  backgroundColor: colors.secondary,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 8,
                }}
                activeOpacity={0.8}
              >
                <MaterialIcons name="add" size={15} color="#ffffff" />
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: '#ffffff',
                  }}
                >
                  Tambah Periode
                </Text>
              </TouchableOpacity>
            </View>

            {/* Daftar Periode Tersimpan */}
            {periods.length === 0 ? (
              <View
                style={{
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingVertical: 24,
                  backgroundColor: colors.surfaceContainerLow,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: 'rgba(0,0,0,0.04)',
                  gap: 10,
                }}
              >
                <MaterialIcons name="event-busy" size={28} color={colors.outline} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.onSurface }}>
                  Belum Ada Periode Kas
                </Text>
              </View>
            ) : (
              <View style={styles.managePeriodsSection}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text style={styles.managePeriodsTitle}>Daftar Periode Kas ({periods.length}):</Text>
                </View>
                {periods.map((item) => (
                  <View key={item.id} style={styles.managePeriodItem}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={styles.managePeriodName}>{item.name}</Text>
                        {item.isActive && (
                          <View style={styles.newBadge}>
                            <Text style={styles.newBadgeText}>AKTIF</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.managePeriodCost}>Tarif: Rp {item.cost}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <TouchableOpacity
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: 8,
                          backgroundColor: '#e0f2fe',
                        }}
                        onPress={() => {
                          setEditingPeriodId(item.id);
                          setPeriodName(item.name);
                          setPeriodTarget(item.cost);
                          setPeriodDueDate(item.dueDate || '01 Juli 2027');
                          setPeriodError(null);
                          setIsAddingPeriod(true);
                        }}
                        activeOpacity={0.8}
                      >
                        <MaterialIcons name="edit" size={16} color="#0284c7" />
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#0284c7' }}>Edit</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.btnTrashPeriod}
                        onPress={() => setPeriodToDelete(item)}
                      >
                        <MaterialIcons name="delete" size={18} color={colors.error} />
                        <Text style={styles.btnTrashPeriodText}>Hapus</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* SECTION INLINE: Daftar Akun Mahasiswa Terdaftar */}
        {showStudentAccountsList && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <MaterialIcons name="people-alt" size={20} color="#0284c7" />
                  <Text style={{ fontSize: 15, fontWeight: '700', color: colors.onSurface }}>
                    Akun Siswa / Mahasiswa Terdaftar
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: '#006c49',
                  paddingVertical: 7,
                  paddingHorizontal: 12,
                  borderRadius: 10,
                }}
                onPress={() => {
                  setAddStudentName('');
                  setAddStudentNim('');
                  setAddStudentUsername('');
                  setAddStudentPassword('');
                  setAddStudentError(null);
                  setIsAddStudentModalOpen(true);
                }}
                activeOpacity={0.8}
              >
                <MaterialIcons name="person-add" size={16} color="#ffffff" />
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#ffffff' }}>
                  Tambah Akun
                </Text>
              </TouchableOpacity>
            </View>

            {/* Search Box Mahasiswa */}
            <View style={styles.searchBar}>
              <MaterialIcons name="search" size={18} color={colors.onSurfaceVariant} style={{ marginRight: 6 }} />
              <TextInput
                style={styles.searchInput}
                placeholder="Cari nama, NIS/NIM, atau username..."
                placeholderTextColor={colors.outline}
                value={accountSearch}
                onChangeText={setAccountSearch}
              />
              {accountSearch.length > 0 && (
                <TouchableOpacity onPress={() => setAccountSearch('')}>
                  <MaterialIcons name="cancel" size={16} color={colors.outline} />
                </TouchableOpacity>
              )}
            </View>

            {/* List Mahasiswa Terdaftar */}
            <View style={{ gap: 8 }}>
              {registeredStudents.filter(
                (s) =>
                  s.name.toLowerCase().includes(accountSearch.toLowerCase().trim()) ||
                  s.nim.includes(accountSearch.trim()) ||
                  s.username.toLowerCase().includes(accountSearch.toLowerCase().trim())
              ).length === 0 ? (
                <View
                  style={{
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingVertical: 24,
                    backgroundColor: colors.surfaceContainerLow,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: 'rgba(0,0,0,0.04)',
                    gap: 6,
                  }}
                >
                  <MaterialIcons name="person-off" size={28} color={colors.outline} />
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.onSurface }}>
                    Belum Ada Mahasiswa
                  </Text>
                </View>
              ) : (
                registeredStudents
                  .filter(
                    (s) =>
                      s.name.toLowerCase().includes(accountSearch.toLowerCase().trim()) ||
                      s.nim.includes(accountSearch.trim()) ||
                      s.username.toLowerCase().includes(accountSearch.toLowerCase().trim())
                  )
                  .map((mhs, idx) => {
                  const isBendaharaRole = mhs.role === 'bendahara';
                  const initials = mhs.name
                    .split(' ')
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase();

                  return (
                    <View
                      key={mhs.id || idx.toString()}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        backgroundColor: isBendaharaRole
                          ? 'rgba(0, 108, 73, 0.08)'
                          : colors.surfaceContainerLow,
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: isBendaharaRole
                          ? 'rgba(0, 108, 73, 0.25)'
                          : 'rgba(0,0,0,0.04)',
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        <View
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 18,
                            backgroundColor: isBendaharaRole
                              ? colors.primaryContainer
                              : colors.secondaryContainer,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: '800',
                              color: isBendaharaRole
                                ? colors.onPrimaryContainer
                                : colors.onSecondaryContainer,
                            }}
                          >
                            {initials}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text
                              style={{
                                fontSize: 13,
                                fontWeight: '700',
                                color: colors.onSurface,
                              }}
                              numberOfLines={1}
                            >
                              {mhs.name}
                            </Text>
                            {isBendaharaRole && (
                              <View
                                style={{
                                  backgroundColor: colors.primary,
                                  paddingHorizontal: 6,
                                  paddingVertical: 1,
                                  borderRadius: 4,
                                }}
                              >
                                <Text
                                  style={{
                                    fontSize: 8,
                                    fontWeight: '800',
                                    color: '#ffffff',
                                  }}
                                >
                                  BENDAHARA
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
                            NIS / NIM {mhs.nim} • @{mhs.username}
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {/* Tombol Detail */}
                        <TouchableOpacity
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 8,
                            backgroundColor: '#f1f5f9',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          onPress={() => setSelectedStudentDetail(mhs)}
                          activeOpacity={0.7}
                        >
                          <MaterialIcons name="info-outline" size={17} color="#475569" />
                        </TouchableOpacity>

                        {/* Tombol Edit */}
                        <TouchableOpacity
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 8,
                            backgroundColor: '#e0f2fe',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          onPress={() => {
                            setEditingStudent(mhs);
                            setEditStudentName(mhs.name);
                            setEditStudentNim(mhs.nim);
                            setEditStudentUsername(mhs.username);
                            setEditStudentPassword('');
                            setEditStudentConfirmPassword('');
                            setShowEditPassword(false);
                            setShowEditConfirmPassword(false);
                            setEditStudentError(null);
                          }}
                          activeOpacity={0.7}
                        >
                          <MaterialIcons name="edit" size={16} color="#0284c7" />
                        </TouchableOpacity>

                        {/* Tombol Hapus (Kecuali jika akun Bendahara utama) */}
                        {!isBendaharaRole ? (
                          <TouchableOpacity
                            style={{
                              width: 30,
                              height: 30,
                              borderRadius: 8,
                              backgroundColor: '#fee2e2',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                            onPress={() => setStudentToDelete(mhs)}
                            activeOpacity={0.7}
                          >
                            <MaterialIcons name="delete-outline" size={17} color={colors.error} />
                          </TouchableOpacity>
                        ) : (
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 2,
                              backgroundColor: 'rgba(0, 108, 73, 0.1)',
                              paddingHorizontal: 6,
                              paddingVertical: 4,
                              borderRadius: 6,
                            }}
                          >
                            <MaterialIcons name="verified" size={12} color={colors.primary} />
                            <Text style={{ fontSize: 9, fontWeight: '800', color: colors.primary }}>
                              Utama
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </View>
        )}

        {/* SECTION INLINE: Status Pembayaran Mahasiswa (Lunas & Belum Lunas) */}
        {showPaymentStatusList && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <MaterialIcons name="fact-check" size={20} color="#006c49" />
                  <Text style={{ fontSize: 15, fontWeight: '700', color: colors.onSurface }}>
                    Status Pembayaran Siswa / Mahasiswa
                  </Text>
                </View>
              </View>
            </View>

            {/* Jika belum ada periode kas sama sekali */}
            {periods.length === 0 ? (
              <View
                style={{
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingVertical: 28,
                  backgroundColor: colors.surfaceContainerLow,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: 'rgba(0,0,0,0.04)',
                  gap: 8,
                }}
              >
                <MaterialIcons name="event-busy" size={32} color={colors.outline} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.onSurface }}>
                  Belum Ada Periode Kas Dibuat
                </Text>
                <Text
                  style={{
                    fontSize: 11,
                    color: colors.onSurfaceVariant,
                    textAlign: 'center',
                    maxWidth: 240,
                  }}
                >
                  Silakan buat periode kas terlebih dahulu pada menu "Kelola Periode" di atas.
                </Text>
              </View>
            ) : (
              <>
                {/* Pilihan Semua Periode Kas Yang Dibuat (Horizontal Scroll) */}
                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: colors.onSurfaceVariant, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    Pilih Periode Kas ({periods.length}):
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
                  >
                    {[...periods]
                      .sort((a, b) => {
                        const numA = parseInt((a.name || a.label).replace(/[^0-9]/g, ''), 10) || 0;
                        const numB = parseInt((b.name || b.label).replace(/[^0-9]/g, ''), 10) || 0;
                        return numA - numB;
                      })
                      .map((p) => {
                      const validSelectedId = periods.some((item) => item.id === selectedPaymentPeriodId)
                        ? selectedPaymentPeriodId
                        : (activePeriodObj?.id || periods[0]?.id || '');
                      const isSelected = validSelectedId === p.id;

                      return (
                        <TouchableOpacity
                          key={p.id}
                          onPress={() => setSelectedPaymentPeriodId(p.id)}
                          style={[
                            {
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              paddingHorizontal: 12,
                              paddingVertical: 7,
                              borderRadius: 12,
                              backgroundColor: '#ffffff',
                              borderWidth: 1.5,
                              borderColor: 'rgba(0,0,0,0.08)',
                            },
                            isSelected && {
                              backgroundColor: '#e6f4ea',
                              borderColor: '#006c49',
                            },
                          ]}
                          activeOpacity={0.8}
                        >
                          <MaterialIcons
                            name={p.isActive ? 'calendar-today' : 'history'}
                            size={14}
                            color={isSelected ? '#006c49' : colors.onSurfaceVariant}
                          />
                          <Text
                            style={[
                              {
                                fontSize: 12,
                                fontWeight: '600',
                                color: colors.onSurfaceVariant,
                              },
                              isSelected && {
                                color: '#006c49',
                                fontWeight: '700',
                              },
                            ]}
                          >
                            {p.name || p.label}
                          </Text>
                          {p.isActive && (
                            <View
                              style={{
                                backgroundColor: isSelected ? '#006c49' : 'rgba(0,108,73,0.12)',
                                paddingHorizontal: 5,
                                paddingVertical: 1,
                                borderRadius: 4,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 9,
                                  fontWeight: '800',
                                  color: isSelected ? '#ffffff' : '#006c49',
                                }}
                              >
                                AKTIF
                              </Text>
                            </View>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>

                {/* Sub-tabs: Lunas vs Belum Lunas */}
                {(() => {
              const currentTargetPeriod = periods.find(
                (p) => p.id === (selectedPaymentPeriodId || activePeriodObj?.id)
              ) || activePeriodObj || periods[0];
              const targetPeriodId = currentTargetPeriod?.id;

              const eligibleStudents = registeredStudents;
              const susulanCount = eligibleStudents.filter((s) => {
                const status = getStudentPaymentStatus(s.nim, targetPeriodId);
                return status.isPaid && status.paidAt && status.paidAt.toLowerCase().includes('susulan');
              }).length;
              const directLunasCount = eligibleStudents.filter((s) => {
                const status = getStudentPaymentStatus(s.nim, targetPeriodId);
                return status.isPaid && (!status.paidAt || !status.paidAt.toLowerCase().includes('susulan'));
              }).length;
              const unpaidCount = eligibleStudents.filter((s) => !getStudentPaymentStatus(s.nim, targetPeriodId).isPaid).length;

              return (
                <View
                  style={{
                    flexDirection: 'row',
                    backgroundColor: '#f1f5f9',
                    borderRadius: 12,
                    padding: 3,
                    gap: 4,
                  }}
                >
                  <TouchableOpacity
                    style={[
                      {
                        flex: 1,
                        paddingVertical: 8,
                        borderRadius: 10,
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexDirection: 'row',
                        gap: 4,
                      },
                      paymentStatusTab === 'lunas' && {
                        backgroundColor: '#ffffff',
                        shadowColor: '#000',
                        shadowOffset: { width: 0, height: 1 },
                        shadowOpacity: 0.08,
                        shadowRadius: 2,
                        elevation: 1,
                      },
                    ]}
                    onPress={() => setPaymentStatusTab('lunas')}
                    activeOpacity={0.8}
                  >
                    <MaterialIcons
                      name="check-circle"
                      size={15}
                      color={paymentStatusTab === 'lunas' ? '#10b981' : '#64748b'}
                    />
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: paymentStatusTab === 'lunas' ? '700' : '600',
                        color: paymentStatusTab === 'lunas' ? '#10b981' : '#64748b',
                      }}
                    >
                      Lunas ({directLunasCount})
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      {
                        flex: 1.1,
                        paddingVertical: 8,
                        borderRadius: 10,
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexDirection: 'row',
                        gap: 4,
                      },
                      paymentStatusTab === 'susulan' && {
                        backgroundColor: '#ffffff',
                        shadowColor: '#000',
                        shadowOffset: { width: 0, height: 1 },
                        shadowOpacity: 0.08,
                        shadowRadius: 2,
                        elevation: 1,
                      },
                    ]}
                    onPress={() => setPaymentStatusTab('susulan')}
                    activeOpacity={0.8}
                  >
                    <MaterialIcons
                      name="history"
                      size={15}
                      color={paymentStatusTab === 'susulan' ? '#0284c7' : '#64748b'}
                    />
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: paymentStatusTab === 'susulan' ? '700' : '600',
                        color: paymentStatusTab === 'susulan' ? '#0284c7' : '#64748b',
                      }}
                    >
                      Susulan ({susulanCount})
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      {
                        flex: 1.1,
                        paddingVertical: 8,
                        borderRadius: 10,
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexDirection: 'row',
                        gap: 4,
                      },
                      paymentStatusTab === 'belum_lunas' && {
                        backgroundColor: '#ffffff',
                        shadowColor: '#000',
                        shadowOffset: { width: 0, height: 1 },
                        shadowOpacity: 0.08,
                        shadowRadius: 2,
                        elevation: 1,
                      },
                    ]}
                    onPress={() => setPaymentStatusTab('belum_lunas')}
                    activeOpacity={0.8}
                  >
                    <MaterialIcons
                      name="cancel"
                      size={15}
                      color={paymentStatusTab === 'belum_lunas' ? '#ef4444' : '#64748b'}
                    />
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: paymentStatusTab === 'belum_lunas' ? '700' : '600',
                        color: paymentStatusTab === 'belum_lunas' ? '#ef4444' : '#64748b',
                      }}
                    >
                      Belum Lunas ({unpaidCount})
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })()}

            {/* Search Box */}
            <View style={styles.searchBar}>
              <MaterialIcons name="search" size={18} color={colors.onSurfaceVariant} style={{ marginRight: 6 }} />
              <TextInput
                style={styles.searchInput}
                placeholder={
                  paymentStatusTab === 'lunas'
                    ? 'Cari mahasiswa lunas...'
                    : 'Cari mahasiswa belum lunas...'
                }
                placeholderTextColor={colors.outline}
                value={paymentStatusSearch}
                onChangeText={setPaymentStatusSearch}
              />
              {paymentStatusSearch.length > 0 && (
                <TouchableOpacity onPress={() => setPaymentStatusSearch('')}>
                  <MaterialIcons name="cancel" size={16} color={colors.outline} />
                </TouchableOpacity>
              )}
            </View>

            {/* List Mahasiswa Berdasarkan Periode & Tab */}
            {(() => {
              const currentTargetPeriod = periods.find(
                (p) => p.id === (selectedPaymentPeriodId || activePeriodObj?.id)
              ) || activePeriodObj || periods[0];
              const targetPeriodId = currentTargetPeriod?.id;

              return (
                <View style={{ gap: 8 }}>
                  {registeredStudents
                    .filter((s) => {
                      const status = getStudentPaymentStatus(s.nim, targetPeriodId);
                      const isSusulan = Boolean(status.isPaid && status.paidAt && status.paidAt.toLowerCase().includes('susulan'));
                      if (paymentStatusTab === 'lunas') {
                        return status.isPaid && !isSusulan;
                      }
                      if (paymentStatusTab === 'susulan') {
                        return status.isPaid && isSusulan;
                      }
                      return !status.isPaid;
                    })
                    .filter(
                      (s) =>
                        s.name.toLowerCase().includes(paymentStatusSearch.toLowerCase().trim()) ||
                        s.nim.includes(paymentStatusSearch.trim())
                    )
                    .map((mhs, idx) => {
                      const initials = mhs.name.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase();
                      const status = getStudentPaymentStatus(mhs.nim, targetPeriodId);
                      const isPaid = status.isPaid;
                      const isPending = Boolean(status.isPending && !isPaid);

                      return (
                        <View
                          key={mhs.id || idx.toString()}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            paddingVertical: 12,
                            paddingHorizontal: 12,
                            backgroundColor: isPaid ? '#f0fdf4' : isPending ? '#fffbeb' : '#fff1f2',
                            borderRadius: 14,
                            borderWidth: 1,
                            borderColor: isPaid ? '#bbf7d0' : isPending ? '#fde68a' : '#fecdd3',
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                            <View
                              style={{
                                width: 38,
                                height: 38,
                                borderRadius: 19,
                                backgroundColor: isPaid ? '#dcfce7' : isPending ? '#fef3c7' : '#ffe4e6',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderWidth: 1,
                                borderColor: isPaid ? '#86efac' : isPending ? '#fde68a' : '#fca5a5',
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: '800',
                                  color: isPaid ? '#15803d' : isPending ? '#b45309' : '#b91c1c',
                                }}
                              >
                                {initials}
                              </Text>
                            </View>
                            <View style={{ flex: 1 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.onSurface }} numberOfLines={1}>
                                  {mhs.name}
                                </Text>
                                {isPending && (
                                  <View style={{ backgroundColor: '#fef3c7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: '#fde68a' }}>
                                    <Text style={{ fontSize: 9, fontWeight: '800', color: '#b45309' }}>PROSES</Text>
                                  </View>
                                )}
                              </View>
                              <Text style={{ fontSize: 11, color: isPending ? '#92400e' : colors.onSurfaceVariant, marginTop: 1 }}>
                                NIS / NIM {mhs.nim} • {isPaid ? (status.paidAt || 'Lunas') : isPending ? (status.paidAt || 'Mengajukan konfirmasi bayar') : `Tagihan: Rp ${currentTargetPeriod?.cost || '15.000'}`}
                              </Text>
                            </View>
                          </View>

                          {isPaid ? (
                            <TouchableOpacity
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 4,
                                backgroundColor: '#fef2f2',
                                paddingHorizontal: 10,
                                paddingVertical: 6,
                                borderRadius: 8,
                                borderWidth: 1,
                                borderColor: '#fecaca',
                              }}
                              onPress={() => {
                                const targetName = currentTargetPeriod?.name || currentTargetPeriod?.label || 'Periode Ini';
                                setPaymentConfirmAction({
                                  type: 'batalkan',
                                  student: mhs,
                                  periodId: targetPeriodId,
                                  periodName: targetName,
                                  periodCost: currentTargetPeriod?.cost,
                                });
                              }}
                              activeOpacity={0.8}
                            >
                              <MaterialIcons name="undo" size={13} color="#ef4444" />
                              <Text style={{ fontSize: 11, fontWeight: '700', color: "#ef4444" }}>Batalkan</Text>
                            </TouchableOpacity>
                          ) : (() => {
                            // Pembayaran susulan terjadi jika membayar periode lampau (bukan periode aktif terkini)
                            const isCurrentActive = Boolean(
                              currentTargetPeriod?.isActive ||
                              currentTargetPeriod?.id === activePeriodObj?.id
                            );

                            const isLatePayment = !isCurrentActive;

                            const buttonLabel = isPending ? 'Setujui' : isLatePayment ? 'Bayar Susulan' : 'Lunas';
                            const actionType = isLatePayment ? 'bayar_susulan' : 'lunas_langsung';

                            return (
                              <TouchableOpacity
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 4,
                                  backgroundColor: isPending ? '#0284c7' : isLatePayment ? '#047857' : '#006c49',
                                  paddingHorizontal: 10,
                                  paddingVertical: 6,
                                  borderRadius: 8,
                                  shadowColor: isPending ? '#0284c7' : '#006c49',
                                  shadowOffset: { width: 0, height: 1 },
                                  shadowOpacity: 0.2,
                                  shadowRadius: 2,
                                  elevation: 2,
                                }}
                                onPress={() => {
                                  const targetName = currentTargetPeriod?.name || currentTargetPeriod?.label || 'Periode Ini';
                                  setPaymentConfirmAction({
                                    type: actionType,
                                    student: mhs,
                                    periodId: targetPeriodId,
                                    periodName: targetName,
                                    periodCost: currentTargetPeriod?.cost,
                                  });
                                }}
                                activeOpacity={0.85}
                              >
                                <MaterialIcons name="check" size={14} color="#ffffff" />
                                <Text style={{ fontSize: 11, fontWeight: '700', color: '#ffffff' }}>{buttonLabel}</Text>
                              </TouchableOpacity>
                            );
                          })()}
                        </View>
                      );
                    })}

                  {registeredStudents
                    .filter((s) => {
                      const status = getStudentPaymentStatus(s.nim, targetPeriodId);
                      const isSusulan = Boolean(status.isPaid && status.paidAt && status.paidAt.toLowerCase().includes('susulan'));
                      if (paymentStatusTab === 'lunas') {
                        return status.isPaid && !isSusulan;
                      }
                      if (paymentStatusTab === 'susulan') {
                        return status.isPaid && isSusulan;
                      }
                      return !status.isPaid;
                    }).length === 0 && (
                    <View
                      style={{
                        alignItems: 'center',
                        justifyContent: 'center',
                        paddingVertical: 24,
                        backgroundColor: colors.surfaceContainerLow,
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: 'rgba(0,0,0,0.04)',
                        gap: 6,
                      }}
                    >
                      <MaterialIcons
                        name={
                          paymentStatusTab === 'lunas'
                            ? 'money-off'
                            : paymentStatusTab === 'susulan'
                            ? 'history'
                            : 'verified'
                        }
                        size={28}
                        color={paymentStatusTab === 'susulan' ? '#0284c7' : colors.outline}
                      />
                      <Text style={{ fontSize: 13, fontWeight: '700', color: colors.onSurface }}>
                        {paymentStatusTab === 'lunas'
                          ? `Belum Ada Mahasiswa Lunas di ${currentTargetPeriod?.name || 'Periode Ini'}`
                          : paymentStatusTab === 'susulan'
                          ? `Belum Ada Bayar Susulan di ${currentTargetPeriod?.name || 'Periode Ini'}`
                          : `Semua Mahasiswa Sudah Lunas di ${currentTargetPeriod?.name || 'Periode Ini'}`}
                      </Text>
                    </View>
                  )}
                </View>
              );
            })()}
            </>
            )}
          </View>
        )}

        {/* SECTION INLINE: Daftar Pengeluaran Kas */}
        {isExpenseModalOpen && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <MaterialIcons name="post-add" size={20} color={colors.primary} />
                  <Text style={{ fontSize: 15, fontWeight: '700', color: colors.onSurface }}>
                    Daftar Pengeluaran Kas
                  </Text>
                </View>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TouchableOpacity
                  onPress={() => {
                    setExpenseError(null);
                    setIsAddingExpense(true);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    backgroundColor: colors.primary,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 8,
                  }}
                  activeOpacity={0.8}
                >
                  <MaterialIcons name="add" size={15} color="#ffffff" />
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: '#ffffff',
                    }}
                  >
                    Tambah Pengeluaran
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* List Riwayat Pengeluaran Kas */}
            {expenseLogs.length === 0 ? (
              <View
                style={{
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingVertical: 24,
                  backgroundColor: colors.surfaceContainerLow,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: 'rgba(0,0,0,0.04)',
                  gap: 6,
                }}
              >
                <MaterialIcons name="receipt-long" size={28} color={colors.outline} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.onSurface }}>
                  Belum Ada Pengeluaran
                </Text>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: colors.onSurface }}>
                    Tercatat ({expenseLogs.length}):
                  </Text>
                  <TouchableOpacity
                    onPress={() => setIsDeleteAllExpensesModalOpen(true)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
                  >
                    <MaterialIcons name="delete-sweep" size={16} color={colors.error} />
                    <Text style={{ fontSize: 11, fontWeight: '700', color: colors.error }}>Hapus Semua</Text>
                  </TouchableOpacity>
                </View>

                {expenseLogs.map((item) => (
                  <View
                    key={item.id}
                    style={[
                      styles.expenseItemCard,
                      item.isRecent && styles.expenseItemCardRecent,
                    ]}
                  >
                    <View style={styles.expenseItemLeft}>
                      <View style={styles.expenseItemIconBox}>
                        <MaterialIcons name={(item.icon as any) || 'payments'} size={20} color={colors.primary} />
                      </View>
                      <View style={styles.expenseItemTextGroup}>
                        <Text style={styles.expenseItemTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <View style={styles.expenseItemMetaRow}>
                          <Text style={styles.expenseItemDate}>{item.date}</Text>
                          <View style={styles.metaDot} />
                          <View style={styles.categoryBadge}>
                            <Text style={styles.categoryBadgeText}>{item.category}</Text>
                          </View>
                        </View>
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={styles.expenseItemRight}>
                        <Text style={styles.expenseItemAmount}>{item.amount}</Text>
                        <View style={styles.verifiedRow}>
                          <MaterialIcons name="verified" size={13} color={colors.primary} />
                          <Text style={styles.verifiedText}>Diverifikasi</Text>
                        </View>
                      </View>

                      <TouchableOpacity
                        onPress={() => {
                          const cleanNominal = item.amount.replace(/[^0-9]/g, '');
                          setEditingExpenseId(item.id);
                          setModalDeskripsi(item.title);
                          setModalNominal(cleanNominal || '');
                          setExpenseError(null);
                          setIsAddingExpense(true);
                        }}
                        style={{ padding: 4 }}
                        activeOpacity={0.7}
                      >
                        <MaterialIcons name="edit" size={17} color="#0284c7" />
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => setExpenseToDelete(item)}
                        style={{ padding: 4 }}
                      >
                        <MaterialIcons name="delete-outline" size={18} color={colors.error} />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* SECTION INLINE: Ringkasan Total Uang Kas */}
        {showTotalCashSummary && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <MaterialIcons name="account-balance-wallet" size={20} color="#006c49" />
                  <Text style={{ fontSize: 15, fontWeight: '700', color: colors.onSurface }}>
                    Total Uang Kas Kelas
                  </Text>
                </View>
              </View>
            </View>

            {/* Financial Ledger Overview - Clean & Distinct Modern Card */}
            <View
              style={{
                backgroundColor: '#ffffff',
                borderRadius: 18,
                padding: 16,
                borderWidth: 1,
                borderColor: 'rgba(0, 0, 0, 0.06)',
                shadowColor: '#0b1c30',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.05,
                shadowRadius: 6,
                elevation: 2,
                gap: 14,
              }}
            >
              {/* Row 1: Saldo Kas Utama Bersih */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingBottom: 14,
                  borderBottomWidth: 1,
                  borderBottomColor: '#f1f5f9',
                }}
              >
                <View>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: colors.onSurfaceVariant, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    Sisa Kas Kelas
                  </Text>
                  <Text style={{ fontSize: 26, fontWeight: '800', color: '#006c49', marginTop: 2, letterSpacing: -0.5 }}>
                    {formatRupiah(saldoKasBersih)}
                  </Text>
                </View>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    backgroundColor: '#e6f4ea',
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: '#bbf7d0',
                  }}
                >
                  <MaterialIcons name="verified" size={15} color="#006c49" />
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#006c49' }}>Kas Aktif</Text>
                </View>
              </View>

              {/* Row 2: Dua Kotak Pemasukan vs Pengeluaran Berjejer */}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {/* Pemasukan */}
                <View
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    backgroundColor: '#f0fdf4',
                    borderRadius: 12,
                    padding: 12,
                    borderWidth: 1,
                    borderColor: '#bbf7d0',
                  }}
                >
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      backgroundColor: '#dcfce7',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <MaterialIcons name="south-west" size={18} color="#16a34a" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '600', color: '#15803d' }}>Total Masuk</Text>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: '#166534', marginTop: 1 }}>
                      {formatRupiah(totalKasMasuk)}
                    </Text>
                  </View>
                </View>

                {/* Pengeluaran */}
                <View
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    backgroundColor: '#fff1f2',
                    borderRadius: 12,
                    padding: 12,
                    borderWidth: 1,
                    borderColor: '#fecdd3',
                  }}
                >
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      backgroundColor: '#ffe4e6',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <MaterialIcons name="north-east" size={18} color="#e11d48" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '600', color: '#be123c' }}>Total Keluar</Text>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: '#9f1239', marginTop: 1 }}>
                      {formatRupiah(totalKasKeluar)}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Rincian per Periode */}
            <View style={{ gap: 8 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.onSurface }}>
                Rincian Akumulasi Tiap Periode ({periods.length}):
              </Text>
              {periods.length === 0 ? (
                <View
                  style={{
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingVertical: 24,
                    backgroundColor: colors.surfaceContainerLow,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: 'rgba(0,0,0,0.04)',
                    gap: 10,
                  }}
                >
                  <MaterialIcons name="account-balance-wallet" size={28} color={colors.outline} />
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.onSurface }}>
                    Belum Ada Data Kas
                  </Text>
                </View>
              ) : (
                periods.map((p) => {
                  const cost = parseInt(p.cost.replace(/\D/g, ''), 10) || 15000;
                  const paidMhs = eligibleStudents.filter(
                    (mhs) => getStudentPaymentStatus(mhs.nim, p.id).isPaid
                  ).length;
                  const actualPaid = paidMhs;
                  const subtotal = actualPaid * cost;

                  return (
                    <View
                      key={p.id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        backgroundColor: '#ffffff',
                        paddingHorizontal: 14,
                        paddingVertical: 12,
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: 'rgba(0, 0, 0, 0.05)',
                        shadowColor: '#0b1c30',
                        shadowOffset: { width: 0, height: 1 },
                        shadowOpacity: 0.03,
                        shadowRadius: 3,
                        elevation: 1,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.onSurface }}>
                            {p.name}
                          </Text>
                          {p.isActive && (
                            <View
                              style={{
                                backgroundColor: '#e6f4ea',
                                paddingHorizontal: 6,
                                paddingVertical: 2,
                                borderRadius: 6,
                              }}
                            >
                              <Text style={{ fontSize: 9, fontWeight: '800', color: '#006c49' }}>AKTIF</Text>
                            </View>
                          )}
                        </View>
                        <Text style={{ fontSize: 11, color: colors.onSurfaceVariant, marginTop: 2 }}>
                          {actualPaid} dari {totalMhsCount} Mhs Lunas (Tarif: Rp {p.cost})
                        </Text>
                      </View>

                      <Text style={{ fontSize: 13, fontWeight: '800', color: '#006c49' }}>
                        {formatRupiah(subtotal)}
                      </Text>
                    </View>
                  );
                })
              )}
            </View>
          </View>
        )}

      </ScrollView>

      {/* POPUP MODAL: Tambah Periode Kas Baru */}
      <Modal visible={isAddingPeriod} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '90%' }]}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderLeft}>
                <MaterialIcons
                  name={editingPeriodId ? "edit" : "event-repeat"}
                  size={22}
                  color={editingPeriodId ? "#0284c7" : colors.secondary}
                />
                <Text style={styles.modalTitle}>
                  {editingPeriodId ? 'Edit Periode Kas' : 'Buka Periode Kas Baru'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setIsAddingPeriod(false);
                  setEditingPeriodId(null);
                  setPeriodError(null);
                }}
              >
                <MaterialIcons name="close" size={22} color={colors.outline} />
              </TouchableOpacity>
            </View>

            {periodError && (
              <View style={styles.periodErrorBanner}>
                <MaterialIcons name="error-outline" size={16} color={colors.error} />
                <Text style={styles.periodErrorText}>{periodError}</Text>
              </View>
            )}

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
              <View style={styles.formGroup}>
                <Text style={styles.inputLabel}>Nama Periode / Pekan</Text>
                <TextInput
                  style={styles.modalInput}
                  value={periodName}
                  onChangeText={(val) => {
                    setPeriodName(val);
                    if (periodError) setPeriodError(null);
                  }}
                  placeholder="Contoh: Minggu-01"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.inputLabel}>Tarif Kas per Mahasiswa (Rp)</Text>
                <TextInput
                  style={styles.modalInput}
                  value={periodTarget}
                  onChangeText={(val) => {
                    setPeriodTarget(val);
                    if (periodError) setPeriodError(null);
                  }}
                  keyboardType="numeric"
                  placeholder="Contoh: 5.000"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.inputLabel}>Tanggal Jatuh Tempo Tagihan</Text>
                <TextInput
                  style={styles.modalInput}
                  value={periodDueDate}
                  onChangeText={(val) => {
                    setPeriodDueDate(val);
                    if (periodError) setPeriodError(null);
                  }}
                  placeholder="Contoh: 01 Juli 2027"
                />
              </View>

              <TouchableOpacity
                style={[
                  styles.btnModalConfirm,
                  editingPeriodId && { backgroundColor: '#0284c7' },
                ]}
                onPress={handleCreatePeriod}
                activeOpacity={0.85}
              >
                <Text style={styles.btnModalConfirmText}>
                  {editingPeriodId ? 'Simpan Perubahan' : 'Buka & Aktifkan Periode'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* POPUP MODAL: Catat Pengeluaran Baru */}
      <Modal visible={isAddingExpense} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '90%' }]}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderLeft}>
                <MaterialIcons name={editingExpenseId ? 'edit' : 'post-add'} size={22} color={editingExpenseId ? '#0284c7' : colors.primary} />
                <Text style={styles.modalTitle}>
                  {editingExpenseId ? 'Edit Data Pengeluaran' : 'Catat Pengeluaran Baru'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setIsAddingExpense(false);
                  setEditingExpenseId(null);
                  setExpenseError(null);
                }}
              >
                <MaterialIcons name="close" size={22} color={colors.outline} />
              </TouchableOpacity>
            </View>

            {expenseError && (
              <View style={styles.periodErrorBanner}>
                <MaterialIcons name="error-outline" size={16} color={colors.error} />
                <Text style={styles.periodErrorText}>{expenseError}</Text>
              </View>
            )}

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
              <View style={styles.formGroup}>
                <Text style={styles.inputLabel}>Nominal Pengeluaran (Rp)</Text>
                <TextInput
                  style={styles.modalInput}
                  value={modalNominal}
                  onChangeText={(val) => {
                    setModalNominal(val);
                    if (expenseError) setExpenseError(null);
                  }}
                  keyboardType="numeric"
                  placeholder="Contoh: 50.000"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.inputLabel}>Deskripsi / Peruntukan</Text>
                <TextInput
                  style={styles.modalInput}
                  value={modalDeskripsi}
                  onChangeText={(val) => {
                    setModalDeskripsi(val);
                    if (expenseError) setExpenseError(null);
                  }}
                  placeholder="Contoh: Beli spidol"
                />
              </View>

              <TouchableOpacity
                style={[
                  styles.btnModalConfirm,
                  { backgroundColor: editingExpenseId ? '#0284c7' : colors.primary },
                ]}
                onPress={handleModalAddExpense}
                activeOpacity={0.85}
              >
                <Text style={styles.btnModalConfirmText}>
                  {editingExpenseId ? 'Simpan Perubahan' : 'Simpan Pengeluaran'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* POPUP MODAL: Detail Mahasiswa */}
      <Modal visible={selectedStudentDetail !== null} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 360, width: '100%' }]}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderLeft}>
                <MaterialIcons name="account-circle" size={24} color="#0284c7" />
                <Text style={styles.modalTitle}>Detail Akun Mahasiswa</Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedStudentDetail(null)}>
                <MaterialIcons name="close" size={22} color={colors.outline} />
              </TouchableOpacity>
            </View>

            {selectedStudentDetail && (
              <View style={{ gap: 14 }}>
                <View style={{ alignItems: 'center', paddingVertical: 10 }}>
                  <View
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 28,
                      backgroundColor: selectedStudentDetail.role === 'bendahara' ? colors.primaryContainer : '#e0f2fe',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 8,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 20,
                        fontWeight: '800',
                        color: selectedStudentDetail.role === 'bendahara' ? colors.onPrimaryContainer : '#0284c7',
                      }}
                    >
                      {selectedStudentDetail.name
                        .split(' ')
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase()}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: colors.onSurface }}>
                    {selectedStudentDetail.name}
                  </Text>
                  <View
                    style={{
                      marginTop: 4,
                      backgroundColor: selectedStudentDetail.role === 'bendahara' ? colors.primary : '#0284c7',
                      paddingHorizontal: 8,
                      paddingVertical: 2,
                      borderRadius: 6,
                    }}
                  >
                    <Text style={{ fontSize: 10, fontWeight: '800', color: '#ffffff' }}>
                      {selectedStudentDetail.role === 'bendahara' ? 'BENDAHARA KELAS' : 'MAHASISWA'}
                    </Text>
                  </View>
                </View>

                <View style={{ backgroundColor: colors.surfaceContainerLow, borderRadius: 12, padding: 12, gap: 10 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 12, color: colors.onSurfaceVariant }}>Nomor Induk (NIS / NIM):</Text>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.onSurface }}>
                      {selectedStudentDetail.nim}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 12, color: colors.onSurfaceVariant }}>Username:</Text>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.onSurface }}>
                      @{selectedStudentDetail.username}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 12, color: colors.onSurfaceVariant }}>Status Periode Ini:</Text>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: getStudentPaymentStatus(selectedStudentDetail.nim, activePeriodObj?.id).isPaid
                          ? '#006c49'
                          : '#ba1a1a',
                      }}
                    >
                      {getStudentPaymentStatus(selectedStudentDetail.nim, activePeriodObj?.id).isPaid
                        ? 'Lunas'
                        : 'Belum Lunas'}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.btnModalConfirm, { backgroundColor: '#0284c7', marginTop: 4 }]}
                  onPress={() => setSelectedStudentDetail(null)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.btnModalConfirmText}>Tutup</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* POPUP MODAL: Edit Data Mahasiswa */}
      <Modal visible={editingStudent !== null} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '90%' }]}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderLeft}>
                <MaterialIcons name="edit" size={22} color="#0284c7" />
                <Text style={styles.modalTitle}>Edit Data Siswa / Mahasiswa</Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setEditingStudent(null);
                  setEditStudentError(null);
                }}
              >
                <MaterialIcons name="close" size={22} color={colors.outline} />
              </TouchableOpacity>
            </View>

            {editStudentError && (
              <View style={styles.periodErrorBanner}>
                <MaterialIcons name="error-outline" size={16} color={colors.error} />
                <Text style={styles.periodErrorText}>{editStudentError}</Text>
              </View>
            )}

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
              <View style={styles.formGroup}>
                <Text style={styles.inputLabel}>Nama Lengkap</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editStudentName}
                  onChangeText={(val) => {
                    setEditStudentName(val);
                    if (editStudentError) setEditStudentError(null);
                  }}
                  placeholder="Nama Siswa / Mahasiswa"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.inputLabel}>Nomor NIS / NIM</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editStudentNim}
                  onChangeText={(val) => {
                    setEditStudentNim(val);
                    if (editStudentError) setEditStudentError(null);
                  }}
                  keyboardType="numeric"
                  placeholder="Contoh: 12345 / 23081010045"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.inputLabel}>Username Login</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editStudentUsername}
                  onChangeText={(val) => {
                    setEditStudentUsername(val);
                    if (editStudentError) setEditStudentError(null);
                  }}
                  autoCapitalize="none"
                  placeholder="Username tanpa spasi"
                />
              </View>

              <View style={styles.formGroup}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.inputLabel}>Password Baru (Opsional)</Text>
                  <Text style={{ fontSize: 10, color: colors.onSurfaceVariant }}>Kosongkan jika tidak diubah</Text>
                </View>
                <View
                  style={[
                    styles.modalInput,
                    {
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingRight: 10,
                    },
                  ]}
                >
                  <TextInput
                    style={{ flex: 1, fontSize: 13, color: colors.onSurface, padding: 0 }}
                    value={editStudentPassword}
                    onChangeText={(val) => {
                      setEditStudentPassword(val);
                      if (editStudentError) setEditStudentError(null);
                    }}
                    secureTextEntry={!showEditPassword}
                    placeholder="Masukkan password baru..."
                    placeholderTextColor={colors.outlineVariant}
                  />
                  <TouchableOpacity
                    onPress={() => setShowEditPassword(!showEditPassword)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <MaterialIcons
                      name={showEditPassword ? 'visibility' : 'visibility-off'}
                      size={18}
                      color={colors.outline}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Konfirmasi Password Baru */}
              <View style={styles.formGroup}>
                <Text style={styles.inputLabel}>Konfirmasi Password Baru</Text>
                <View
                  style={[
                    styles.modalInput,
                    {
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingRight: 10,
                    },
                  ]}
                >
                  <TextInput
                    style={{ flex: 1, fontSize: 13, color: colors.onSurface, padding: 0 }}
                    value={editStudentConfirmPassword}
                    onChangeText={(val) => {
                      setEditStudentConfirmPassword(val);
                      if (editStudentError) setEditStudentError(null);
                    }}
                    secureTextEntry={!showEditConfirmPassword}
                    placeholder="Ulangi password baru..."
                    placeholderTextColor={colors.outlineVariant}
                  />
                  <TouchableOpacity
                    onPress={() => setShowEditConfirmPassword(!showEditConfirmPassword)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <MaterialIcons
                      name={showEditConfirmPassword ? 'visibility' : 'visibility-off'}
                      size={18}
                      color={colors.outline}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.btnModalConfirm, { backgroundColor: '#0284c7' }]}
                onPress={async () => {
                  if (!editStudentName.trim() || !editStudentNim.trim() || !editStudentUsername.trim()) {
                    setEditStudentError('Mohon isi nama, NIM, dan username.');
                    return;
                  }
                  if (editStudentPassword.trim()) {
                    if (editStudentPassword.trim().length < 4) {
                      setEditStudentError('Password minimal harus 4 karakter.');
                      return;
                    }
                    if (editStudentPassword.trim() !== editStudentConfirmPassword.trim()) {
                      setEditStudentError('Konfirmasi password tidak cocok dengan password baru.');
                      return;
                    }
                  }
                  if (!editingStudent) return;

                  const payload: { name: string; nim: string; username: string; password?: string } = {
                    name: editStudentName.trim(),
                    nim: editStudentNim.trim(),
                    username: editStudentUsername.trim(),
                  };

                  if (editStudentPassword.trim()) {
                    payload.password = editStudentPassword.trim();
                  }

                  const res = await updateStudent(editingStudent.id, payload);

                  if (res.success) {
                    setEditingStudent(null);
                    setEditStudentPassword('');
                    setEditStudentConfirmPassword('');
                    setEditStudentError(null);
                    Alert.alert('Sukses', 'Data akun mahasiswa & password berhasil diperbarui!');
                  } else {
                    setEditStudentError(res.message || 'Gagal memperbarui data.');
                  }
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.btnModalConfirmText}>Simpan Perubahan</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* POPUP MODAL: Tambah Akun Siswa / Mahasiswa Baru */}
      <Modal visible={isAddStudentModalOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderLeft}>
                <MaterialIcons name="person-add" size={22} color="#006c49" />
                <Text style={styles.modalTitle}>Tambah Akun Siswa / Mahasiswa</Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setIsAddStudentModalOpen(false);
                  setAddStudentError(null);
                }}
              >
                <MaterialIcons name="close" size={22} color={colors.outline} />
              </TouchableOpacity>
            </View>

            {addStudentError && (
              <View style={styles.periodErrorBanner}>
                <MaterialIcons name="error-outline" size={16} color={colors.error} />
                <Text style={styles.periodErrorText}>{addStudentError}</Text>
              </View>
            )}

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
              <View style={styles.formGroup}>
                <Text style={styles.inputLabel}>Nama Lengkap *</Text>
                <TextInput
                  style={styles.modalInput}
                  value={addStudentName}
                  onChangeText={(val) => {
                    setAddStudentName(val);
                    if (addStudentError) setAddStudentError(null);
                  }}
                  placeholder="Contoh: Muhammad Haris"
                  placeholderTextColor={colors.outlineVariant}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.inputLabel}>Nomor NIS / NIM *</Text>
                <TextInput
                  style={styles.modalInput}
                  value={addStudentNim}
                  onChangeText={(val) => {
                    setAddStudentNim(val);
                    if (addStudentError) setAddStudentError(null);
                  }}
                  keyboardType="numeric"
                  placeholder="Contoh: 20241100015"
                  placeholderTextColor={colors.outlineVariant}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.inputLabel}>Username Login *</Text>
                <TextInput
                  style={styles.modalInput}
                  value={addStudentUsername}
                  onChangeText={(val) => {
                    setAddStudentUsername(val);
                    if (addStudentError) setAddStudentError(null);
                  }}
                  autoCapitalize="none"
                  placeholder="Contoh: haris1234"
                  placeholderTextColor={colors.outlineVariant}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.inputLabel}>Password *</Text>
                <View
                  style={[
                    styles.modalInput,
                    {
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingRight: 10,
                    },
                  ]}
                >
                  <TextInput
                    style={{ flex: 1, fontSize: 13, color: colors.onSurface, padding: 0 }}
                    value={addStudentPassword}
                    onChangeText={(val) => {
                      setAddStudentPassword(val);
                      if (addStudentError) setAddStudentError(null);
                    }}
                    secureTextEntry={!showAddPassword}
                    placeholder="Minimal 4 karakter (misal: 123456)"
                    placeholderTextColor={colors.outlineVariant}
                  />
                  <TouchableOpacity
                    onPress={() => setShowAddPassword(!showAddPassword)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <MaterialIcons
                      name={showAddPassword ? 'visibility' : 'visibility-off'}
                      size={18}
                      color={colors.outline}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Konfirmasi Password */}
              <View style={styles.formGroup}>
                <Text style={styles.inputLabel}>Konfirmasi Password *</Text>
                <View
                  style={[
                    styles.modalInput,
                    {
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingRight: 10,
                    },
                  ]}
                >
                  <TextInput
                    style={{ flex: 1, fontSize: 13, color: colors.onSurface, padding: 0 }}
                    value={addStudentConfirmPassword}
                    onChangeText={(val) => {
                      setAddStudentConfirmPassword(val);
                      if (addStudentError) setAddStudentError(null);
                    }}
                    secureTextEntry={!showAddConfirmPassword}
                    placeholder="Ulangi password..."
                    placeholderTextColor={colors.outlineVariant}
                  />
                  <TouchableOpacity
                    onPress={() => setShowAddConfirmPassword(!showAddConfirmPassword)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <MaterialIcons
                      name={showAddConfirmPassword ? 'visibility' : 'visibility-off'}
                      size={18}
                      color={colors.outline}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.btnModalConfirm, { backgroundColor: '#006c49' }]}
                onPress={async () => {
                  if (!addStudentName.trim()) {
                    setAddStudentError('Nama Siswa/Mahasiswa wajib diisi.');
                    return;
                  }
                  if (!addStudentNim.trim()) {
                    setAddStudentError('Nomor NIS/NIM wajib diisi.');
                    return;
                  }
                  if (!addStudentUsername.trim()) {
                    setAddStudentError('Username login wajib diisi.');
                    return;
                  }
                  if (!addStudentPassword.trim() || addStudentPassword.trim().length < 4) {
                    setAddStudentError('Password minimal harus 4 karakter.');
                    return;
                  }
                  if (addStudentPassword.trim() !== addStudentConfirmPassword.trim()) {
                    setAddStudentError('Konfirmasi password tidak cocok dengan password.');
                    return;
                  }

                  const res = await registerStudent(
                    {
                      name: addStudentName.trim(),
                      nim: addStudentNim.trim(),
                      username: addStudentUsername.trim(),
                      password: addStudentPassword.trim(),
                      role: 'mahasiswa',
                    },
                    { autoLogin: false }
                  );

                  if (res.success) {
                    setIsAddStudentModalOpen(false);
                    setAddStudentName('');
                    setAddStudentNim('');
                    setAddStudentUsername('');
                    setAddStudentPassword('');
                    setAddStudentConfirmPassword('');
                    setAddStudentError(null);
                    Alert.alert('Sukses 🎉', 'Akun mahasiswa baru berhasil ditambahkan!');
                  } else {
                    setAddStudentError(res.message || 'Gagal menambahkan akun.');
                  }
                }}
                activeOpacity={0.85}
              >
                <MaterialIcons name="person-add" size={18} color="#ffffff" />
                <Text style={styles.btnModalConfirmText}>Simpan & Buat Akun</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* POPUP MODAL: Konfirmasi Hapus Mahasiswa */}
      <Modal visible={studentToDelete !== null} transparent animationType="fade">
        <View style={styles.logoutModalOverlay}>
          <View style={styles.logoutModalBox}>
            <View style={styles.logoutIconCircle}>
              <MaterialIcons name="delete-forever" size={30} color={colors.error} />
            </View>
            <Text style={styles.logoutModalTitle}>Hapus Akun Mahasiswa</Text>
            <Text style={styles.logoutModalSubtitle}>
              Apakah Anda yakin ingin menghapus "{studentToDelete?.name}" ({studentToDelete?.nim})? Tindakan ini tidak dapat dibatalkan.
            </Text>
            <View style={styles.logoutModalActions}>
              <TouchableOpacity
                style={styles.logoutBtnCancel}
                onPress={() => setStudentToDelete(null)}
                activeOpacity={0.8}
              >
                <Text style={styles.logoutBtnCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.logoutBtnConfirm}
                onPress={async () => {
                  if (!studentToDelete) return;
                  const res = await deleteStudent(studentToDelete.id);
                  setStudentToDelete(null);
                  if (!res.success) {
                    Alert.alert('Gagal', res.message || 'Gagal menghapus akun.');
                  }
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.logoutBtnConfirmText}>Hapus</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* POPUP MODAL: Konfirmasi Hapus Periode Kas */}
      <Modal visible={periodToDelete !== null} transparent animationType="fade">
        <View style={styles.logoutModalOverlay}>
          <View style={styles.logoutModalBox}>
            <View style={styles.logoutIconCircle}>
              <MaterialIcons name="delete-forever" size={30} color={colors.error} />
            </View>
            <Text style={styles.logoutModalTitle}>Hapus Periode Kas</Text>
            <Text style={styles.logoutModalSubtitle}>
              Apakah Anda yakin ingin menghapus "{periodToDelete?.name}" dari daftar periode kas?
            </Text>
            <View style={styles.logoutModalActions}>
              <TouchableOpacity
                style={styles.logoutBtnCancel}
                onPress={() => setPeriodToDelete(null)}
                activeOpacity={0.8}
              >
                <Text style={styles.logoutBtnCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.logoutBtnConfirm}
                onPress={async () => {
                  if (!periodToDelete) return;
                  const item = periodToDelete;
                  setPeriodToDelete(null);
                  const res = await deletePeriod(item.id);
                  if (!res.success) {
                    Alert.alert('Gagal', res.message || 'Gagal menghapus periode.');
                    return;
                  }
                  if (item.isActive) {
                    const remaining = periods.filter((p) => p.id !== item.id);
                    if (remaining[0]) {
                      setActivePeriodTitle(`${remaining[0].name} (Aktif)`);
                      setActivePeriodCost(remaining[0].cost);
                    }
                  }
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.logoutBtnConfirmText}>Hapus</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* POPUP MODAL: Konfirmasi Hapus Semua Periode */}
      <Modal visible={isDeleteAllModalOpen} transparent animationType="fade">
        <View style={styles.logoutModalOverlay}>
          <View style={styles.logoutModalBox}>
            <View style={styles.logoutIconCircle}>
              <MaterialIcons name="warning" size={30} color={colors.error} />
            </View>
            <Text style={styles.logoutModalTitle}>Hapus Semua Periode?</Text>
            <Text style={styles.logoutModalSubtitle}>
              Apakah Anda yakin ingin menghapus SEMUA periode kas? Baris filter di Rekap Kas hanya akan menyisakan tombol "Semua".
            </Text>
            <View style={styles.logoutModalActions}>
              <TouchableOpacity
                style={styles.logoutBtnCancel}
                onPress={() => setIsDeleteAllModalOpen(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.logoutBtnCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.logoutBtnConfirm}
                onPress={async () => {
                  setIsDeleteAllModalOpen(false);
                  const res = await deleteAllPeriods();
                  if (!res.success) {
                    Alert.alert('Gagal', res.message || 'Gagal menghapus semua periode.');
                    return;
                  }
                  setActivePeriodTitle('Belum Ada Periode');
                  setActivePeriodCost('0');
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.logoutBtnConfirmText}>Hapus Semua</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* POPUP MODAL: Konfirmasi Hapus Satu Pengeluaran */}
      <Modal visible={expenseToDelete !== null} transparent animationType="fade">
        <View style={styles.logoutModalOverlay}>
          <View style={styles.logoutModalBox}>
            <View style={styles.logoutIconCircle}>
              <MaterialIcons name="delete-forever" size={30} color={colors.error} />
            </View>
            <Text style={styles.logoutModalTitle}>Hapus Pengeluaran</Text>
            <Text style={styles.logoutModalSubtitle}>
              Apakah Anda yakin ingin menghapus "{expenseToDelete?.title}" ({expenseToDelete?.amount})?
            </Text>
            <View style={styles.logoutModalActions}>
              <TouchableOpacity
                style={styles.logoutBtnCancel}
                onPress={() => setExpenseToDelete(null)}
                activeOpacity={0.8}
              >
                <Text style={styles.logoutBtnCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.logoutBtnConfirm}
                onPress={async () => {
                  if (!expenseToDelete) return;
                  const target = expenseToDelete;
                  setExpenseToDelete(null);
                  const res = await deleteExpense(target.id);
                  if (!res.success) {
                    Alert.alert('Gagal', res.message || 'Gagal menghapus pengeluaran kas.');
                  }
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.logoutBtnConfirmText}>Hapus</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* POPUP MODAL: Konfirmasi Hapus Semua Pengeluaran */}
      <Modal visible={isDeleteAllExpensesModalOpen} transparent animationType="fade">
        <View style={styles.logoutModalOverlay}>
          <View style={styles.logoutModalBox}>
            <View style={styles.logoutIconCircle}>
              <MaterialIcons name="warning" size={30} color={colors.error} />
            </View>
            <Text style={styles.logoutModalTitle}>Hapus Semua Pengeluaran?</Text>
            <Text style={styles.logoutModalSubtitle}>
              Apakah Anda yakin ingin menghapus seluruh riwayat pengeluaran kas? Tindakan ini tidak dapat dibatalkan.
            </Text>
            <View style={styles.logoutModalActions}>
              <TouchableOpacity
                style={styles.logoutBtnCancel}
                onPress={() => setIsDeleteAllExpensesModalOpen(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.logoutBtnCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.logoutBtnConfirm}
                onPress={async () => {
                  setIsDeleteAllExpensesModalOpen(false);
                  const res = await deleteAllExpenses();
                  if (!res.success) {
                    Alert.alert('Gagal', res.message || 'Gagal menghapus semua pengeluaran.');
                  }
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.logoutBtnConfirmText}>Hapus Semua</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* POPUP MODAL: Konfirmasi Bayar Susulan & Batalkan Status */}
      <Modal visible={paymentConfirmAction !== null} transparent animationType="fade">
        <View style={styles.logoutModalOverlay}>
          <View style={styles.logoutModalBox}>
            <View
              style={[
                styles.logoutIconCircle,
                paymentConfirmAction?.type === 'batalkan'
                  ? { backgroundColor: '#fee2e2' }
                  : { backgroundColor: '#dcfce7' },
              ]}
            >
              <MaterialIcons
                name={paymentConfirmAction?.type === 'batalkan' ? 'undo' : 'check-circle'}
                size={30}
                color={paymentConfirmAction?.type === 'batalkan' ? colors.error : '#006c49'}
              />
            </View>
            <Text style={styles.logoutModalTitle}>
              {paymentConfirmAction?.type === 'bayar_susulan'
                ? 'Konfirmasi Bayar Susulan'
                : paymentConfirmAction?.type === 'lunas_langsung'
                ? 'Konfirmasi Pembayaran Lunas'
                : 'Batalkan Status Lunas?'}
            </Text>
            <Text style={styles.logoutModalSubtitle}>
              {paymentConfirmAction?.type === 'bayar_susulan'
                ? `Apakah Anda yakin ingin memproses bayar susulan${paymentConfirmAction.periodCost ? ` sebesar Rp ${paymentConfirmAction.periodCost}` : ''} untuk "${paymentConfirmAction.student.name}" (NIS/NIM ${paymentConfirmAction.student.nim}) pada ${paymentConfirmAction.periodName}?`
                : paymentConfirmAction?.type === 'lunas_langsung'
                ? `Apakah Anda yakin ingin menyetel lunas iuran kas${paymentConfirmAction?.periodCost ? ` sebesar Rp ${paymentConfirmAction.periodCost}` : ''} untuk "${paymentConfirmAction?.student.name}" (NIS/NIM ${paymentConfirmAction?.student.nim}) pada ${paymentConfirmAction?.periodName}?`
                : `Apakah Anda yakin ingin membatalkan status lunas untuk "${paymentConfirmAction?.student.name}" (NIS/NIM ${paymentConfirmAction?.student.nim}) pada ${paymentConfirmAction?.periodName}? Mahasiswa ini akan kembali berstatus Belum Lunas.`}
            </Text>
            <View style={styles.logoutModalActions}>
              <TouchableOpacity
                style={styles.logoutBtnCancel}
                onPress={() => setPaymentConfirmAction(null)}
                activeOpacity={0.8}
              >
                <Text style={styles.logoutBtnCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.logoutBtnConfirm,
                  paymentConfirmAction?.type === 'batalkan'
                    ? { backgroundColor: colors.error }
                    : { backgroundColor: '#006c49' },
                ]}
                onPress={async () => {
                  if (!paymentConfirmAction) return;
                  const { type, student, periodId } = paymentConfirmAction;
                  const waktuBayar = new Date().toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  });
                  const res =
                    type === 'bayar_susulan'
                      ? await setStudentPaymentStatus(student.id, true, `Bayar Susulan (${waktuBayar})`, periodId)
                      : type === 'lunas_langsung'
                      ? await setStudentPaymentStatus(student.id, true, `Lunas (${waktuBayar})`, periodId)
                      : await setStudentPaymentStatus(student.id, false, undefined, periodId);

                  setPaymentConfirmAction(null);
                  if (!res.success) {
                    Alert.alert('Gagal', res.message || 'Gagal memperbarui status pembayaran.');
                  }
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.logoutBtnConfirmText}>
                  {paymentConfirmAction?.type === 'batalkan' ? 'Ya, Batalkan' : 'Ya, Setujui'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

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
            onPress={() => router.push('/dashboard')}
            activeOpacity={0.8}
          >
            <MaterialIcons name="home" size={24} color={colors.onSurfaceVariant} />
            <Text style={styles.navLabel}>Beranda</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navItem}
            onPress={() => router.push('/rekap')}
            activeOpacity={0.8}
          >
            <MaterialIcons name="group" size={22} color={colors.onSurfaceVariant} />
            <Text style={styles.navLabel}>Rekap</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navItem}
            onPress={() => router.push('/riwayat')}
            activeOpacity={0.8}
          >
            <MaterialIcons name="receipt-long" size={22} color={colors.onSurfaceVariant} />
            <Text style={styles.navLabel}>Riwayat</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.navItem} activeOpacity={0.8}>
            <MaterialIcons name="shield" size={22} color={colors.primary} />
            <Text style={[styles.navLabel, styles.navLabelActive]}>Bendahara</Text>
          </TouchableOpacity>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(248, 249, 255, 0.95)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(11, 28, 48, 0.04)',
    zIndex: 10,
  },
  headerBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerLogo: {
    width: 34,
    height: 34,
  },
  headerTitleContainer: {
    flexDirection: 'column',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.onSurface,
    letterSpacing: -0.3,
  },
  headerSubtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 1,
  },
  headerDotLive: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#006c49',
  },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#006c49',
    letterSpacing: 0.1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileButton: {
    padding: 2,
  },
  profileAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: 'rgba(0, 108, 73, 0.25)',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 135,
    gap: 18,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceContainerHigh,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  statusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  pingContainer: {
    width: 10,
    height: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primaryContainer,
  },
  statusTextCol: {
    flex: 1,
  },
  statusLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: 0.6,
  },
  statusTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.onSurface,
    marginTop: 1,
  },
  statusBadgeIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0, 108, 73, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionsContainer: {
    gap: 8,
  },
  quickActionScrollContent: {
    gap: 10,
    paddingVertical: 2,
  },
  quickActionChip: {
    paddingHorizontal: 16,
    height: 44,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.08)',
    shadowColor: '#0b1c30',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  quickActionChipActive: {
    backgroundColor: '#006c49',
    borderColor: '#006c49',
    shadowColor: '#006c49',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  quickActionChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.onSurfaceVariant,
  },
  quickActionChipTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  quickActionGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  btnNewPeriod: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.secondary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    shadowColor: colors.secondary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  btnNewPeriodText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  btnNewExpense: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primaryContainer,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    shadowColor: colors.primaryContainer,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  btnNewExpenseText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.onPrimaryContainer,
  },
  btnStudentAccounts: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#0284c7', // Sky Blue elegan
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  btnStudentAccountsText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  syncCycle: {
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  syncStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  syncDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  syncText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.primary,
  },
  sectionCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 20,
    padding: 16,
    shadowColor: '#0b1c30',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
    gap: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  activePeriodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  greenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primaryContainer,
  },
  activePeriodLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.onSurfaceVariant,
    letterSpacing: 0.6,
  },
  activePeriodTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.onSurface,
    marginTop: 2,
  },
  periodCost: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
    marginTop: 2,
  },
  counterBox: {
    backgroundColor: colors.surfaceContainerLow,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    alignItems: 'flex-end',
  },
  counterLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: colors.onSurfaceVariant,
  },
  counterValue: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.primary,
    marginTop: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 10,
    height: 42,
  },
  searchInput: {
    flex: 1,
    fontSize: 12,
    color: colors.onSurface,
  },
  studentRowsContainer: {
    gap: 8,
  },
  studentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 14,
  },
  studentRowPending: {
    backgroundColor: 'rgba(239, 244, 255, 0.7)',
  },
  studentRowPaid: {
    backgroundColor: 'rgba(78, 222, 163, 0.18)',
  },
  studentInfoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  studentAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  studentAvatarPending: {
    backgroundColor: colors.secondaryFixed,
  },
  studentAvatarPaid: {
    backgroundColor: colors.primaryContainer,
  },
  studentAvatarText: {
    fontSize: 13,
    fontWeight: '800',
  },
  studentTextGroup: {
    flex: 1,
  },
  studentNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  studentName: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.onSurface,
  },
  inlineLunasBadge: {
    backgroundColor: colors.primaryContainer,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
  },
  inlineLunasText: {
    fontSize: 8,
    fontWeight: '800',
    color: colors.onPrimaryContainer,
  },
  studentNim: {
    fontSize: 11,
    color: colors.onSurfaceVariant,
    marginTop: 1,
  },
  btnMarkPay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primaryContainer,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  btnMarkPayText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.onPrimaryContainer,
  },
  btnUndoPay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceContainerHigh,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  btnUndoPayText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.tertiary,
  },
  ledgerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  ledgerFooterText: {
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewAllText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
  formHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  formTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  expenseIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: colors.tertiaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.onSurface,
  },
  debitTag: {
    backgroundColor: 'rgba(185, 26, 36, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  debitTagText: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.tertiary,
    letterSpacing: 0.5,
  },
  formGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.onSurfaceVariant,
  },
  categoryChipsGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: colors.surfaceContainerLow,
  },
  categoryChipActive: {
    backgroundColor: colors.secondary,
  },
  categoryChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.onSurfaceVariant,
  },
  categoryChipTextActive: {
    color: '#ffffff',
  },
  nominalInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 48,
  },
  nominalPrefix: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.onSurface,
    marginRight: 6,
  },
  nominalInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: colors.onSurface,
  },
  textAreaInput: {
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
    color: colors.onSurface,
    textAlignVertical: 'top',
    minHeight: 64,
  },
  receiptBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(239, 244, 255, 0.6)',
    padding: 10,
    borderRadius: 12,
  },
  receiptLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  receiptIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: colors.surfaceContainerHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.onSurface,
  },
  receiptSub: {
    fontSize: 10,
    color: colors.outline,
  },
  btnAddPhoto: {
    backgroundColor: colors.surfaceContainerHigh,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  btnAddPhotoText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.primary,
  },
  btnSubmitExpense: {
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.tertiary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: colors.tertiary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
    marginTop: 4,
  },
  btnSubmitExpenseSuccess: {
    backgroundColor: colors.primaryContainer,
  },
  btnSubmitExpenseText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.onTertiary,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  sectionTitleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitleText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.onSurface,
  },
  auditTrailText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.outlineVariant,
    letterSpacing: 0.8,
  },
  expenseLogsContainer: {
    gap: 8,
  },
  expenseItemCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceContainerLowest,
    padding: 12,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  expenseItemCardRecent: {
    borderWidth: 1,
    borderColor: 'rgba(0, 108, 73, 0.25)',
  },
  expenseItemLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    flex: 1,
  },
  expenseItemIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(78, 222, 163, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  expenseItemTextGroup: {
    flex: 1,
  },
  expenseItemTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.onSurface,
  },
  expenseItemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  expenseItemDate: {
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  metaDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: colors.outlineVariant,
  },
  categoryBadge: {
    backgroundColor: colors.surfaceContainerHigh,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  categoryBadgeText: {
    fontSize: 9,
    fontWeight: '600',
    color: colors.onSurfaceVariant,
  },
  expenseItemAuthor: {
    fontSize: 10,
    color: colors.outline,
    marginTop: 3,
  },
  expenseItemRight: {
    alignItems: 'flex-end',
    gap: 3,
  },
  expenseItemAmount: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.tertiary,
  },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  verifiedText: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.primary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(11, 28, 48, 0.5)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalContent: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 20,
    padding: 18,
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.onSurface,
  },
  modalBody: {
    gap: 12,
  },
  modalInput: {
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 13,
    color: colors.onSurface,
  },
  btnModalConfirm: {
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  btnModalConfirmText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  bottomNavWrapper: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: 'rgba(229, 238, 255, 0.9)',
    shadowColor: '#0b1c30',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 8,
  },
  bottomNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#ffffff',
    paddingVertical: 8,
    paddingHorizontal: 8,
    width: '100%',
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    minWidth: 60,
  },
  navLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.onSurfaceVariant,
    marginTop: 2,
  },
  navLabelActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  logoutModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(11, 28, 48, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  logoutModalBox: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    shadowColor: '#000',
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
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  logoutModalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.onSurface,
    textAlign: 'center',
  },
  logoutModalSubtitle: {
    fontSize: 13,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
  },
  logoutModalActions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  logoutBtnCancel: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surfaceContainerHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutBtnCancelText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.onSurface,
  },
  logoutBtnConfirm: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutBtnConfirmText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  periodErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.errorContainer,
    borderWidth: 1,
    borderColor: 'rgba(185, 26, 36, 0.25)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    marginHorizontal: 20,
    marginTop: 12,
  },
  periodErrorText: {
    flex: 1,
    fontSize: 12,
    color: colors.error,
    fontWeight: '600',
  },
  newBadge: {
    backgroundColor: colors.secondaryContainer,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  newBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.onSecondaryContainer,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  btnDeleteActivePeriod: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: colors.errorContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  managePeriodsSection: {
    marginTop: 18,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceContainerHigh,
    paddingTop: 14,
    gap: 8,
  },
  managePeriodsTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.onSurfaceVariant,
    marginBottom: 2,
  },
  managePeriodItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceContainerLow,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  managePeriodName: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.onSurface,
  },
  managePeriodCost: {
    fontSize: 11,
    color: colors.primary,
    marginTop: 2,
  },
  btnTrashPeriod: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.errorContainer,
  },
  btnTrashPeriodText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.error,
  },
  initialsAvatarBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#e6f4ea',
    borderWidth: 1.5,
    borderColor: '#006c49',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#006c49',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  initialsAvatarText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#006c49',
    letterSpacing: 0.5,
  },
});
