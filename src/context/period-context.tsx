import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface PeriodItem {
  id: string;
  name: string;
  label: string;
  cost: string;
  dueDate: string;
  createdAt?: number;
  isActive: boolean;
  targetPercent: number;
  lunasCount: number;
  totalMhs: number;
  collected: string;
  target: string;
}

export interface StudentPaymentInfo {
  isPaid: boolean;
  isPending?: boolean;
  paidAt?: string;
}

export interface ExpenseItem {
  id: string;
  title: string;
  date: string;
  category: string;
  author: string;
  amount: string;
  icon?: string;
  isRecent?: boolean;
}

interface PeriodContextType {
  periods: PeriodItem[];
  activePeriodId: string;
  activePeriod: PeriodItem;
  paymentRecords: Record<string, StudentPaymentInfo>;
  expenses: ExpenseItem[];
  getStudentPaymentStatus: (identifier?: string, periodId?: string) => StudentPaymentInfo;
  setStudentPaymentStatus: (
    identifier: string,
    isPaid: boolean,
    paidAt?: string,
    periodId?: string,
    isPending?: boolean
  ) => void;
  addNewPeriod: (name: string, cost: string, dueDate?: string) => void;
  updatePeriod: (id: string, name: string, cost: string, dueDate?: string) => void;
  deletePeriod: (id: string) => void;
  deleteAllPeriods: () => void;
  resetToDefaultPeriods: () => void;
  setActivePeriodId: (id: string) => void;
  addExpense: (expense: ExpenseItem) => void;
  updateExpense: (id: string, updated: Partial<ExpenseItem>) => void;
  deleteExpense: (id: string) => void;
  deleteAllExpenses: () => void;
}

const STORAGE_KEYS = {
  PERIODS: '@cash_kelas_periods',
  ACTIVE_ID: '@cash_kelas_active_period_id',
  PAYMENT_RECORDS: '@cash_kelas_payment_records',
  EXPENSES: '@cash_kelas_expense_logs',
};

const DEFAULT_PERIODS: PeriodItem[] = [];

const DEFAULT_PAYMENT_RECORDS: Record<string, StudentPaymentInfo> = {};

const FALLBACK_EMPTY_PERIOD: PeriodItem = {
  id: 'empty',
  name: 'Belum Ada Periode',
  label: 'Belum Ada Periode',
  cost: '0',
  dueDate: '-',
  isActive: false,
  targetPercent: 0,
  lunasCount: 0,
  totalMhs: 0,
  collected: 'Rp 0',
  target: 'Rp 0',
};

const PeriodContext = createContext<PeriodContextType>({
  periods: [],
  activePeriodId: '',
  activePeriod: FALLBACK_EMPTY_PERIOD,
  paymentRecords: {},
  expenses: [],
  getStudentPaymentStatus: () => ({ isPaid: false }),
  setStudentPaymentStatus: () => {},
  addNewPeriod: () => {},
  updatePeriod: () => {},
  deletePeriod: () => {},
  deleteAllPeriods: () => {},
  resetToDefaultPeriods: () => {},
  setActivePeriodId: () => {},
  addExpense: () => {},
  updateExpense: () => {},
  deleteExpense: () => {},
  deleteAllExpenses: () => {},
});

export const PeriodProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [periods, setPeriods] = useState<PeriodItem[]>(DEFAULT_PERIODS);
  const [activePeriodId, setActivePeriodId] = useState<string>('minggu3');
  const [paymentRecords, setPaymentRecords] = useState<Record<string, StudentPaymentInfo>>(DEFAULT_PAYMENT_RECORDS);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  // 1. Muat data yang tersimpan di perangkat saat aplikasi pertama dibuka
  useEffect(() => {
    const loadStoredData = async () => {
      try {
        const storedPeriods = await AsyncStorage.getItem(STORAGE_KEYS.PERIODS);
        const storedActiveId = await AsyncStorage.getItem(STORAGE_KEYS.ACTIVE_ID);
        const storedPayments = await AsyncStorage.getItem(STORAGE_KEYS.PAYMENT_RECORDS);
        const storedExpenses = await AsyncStorage.getItem(STORAGE_KEYS.EXPENSES);

        if (storedPeriods !== null) {
          const parsed = JSON.parse(storedPeriods);
          if (Array.isArray(parsed)) {
            // Bersihkan periode bawaan (minggu1, minggu2, minggu3)
            const filteredWithoutDefaults = parsed.filter(
              (p: any) =>
                !['minggu1', 'minggu2', 'minggu3'].includes(p.id) &&
                !p.name?.toLowerCase().includes('42') &&
                !p.name?.toLowerCase().includes('minggu 4')
            );
            setPeriods(filteredWithoutDefaults);
            if (filteredWithoutDefaults.length > 0) {
              const active = filteredWithoutDefaults.find((p: any) => p.isActive) || filteredWithoutDefaults[0];
              setActivePeriodId(active.id);
            } else {
              setActivePeriodId('');
            }
            await AsyncStorage.setItem(STORAGE_KEYS.PERIODS, JSON.stringify(filteredWithoutDefaults));
          }
        } else {
          setPeriods([]);
          setActivePeriodId('');
          await AsyncStorage.setItem(STORAGE_KEYS.PERIODS, JSON.stringify([]));
        }

        if (storedPayments !== null) {
          const parsedPayments = JSON.parse(storedPayments);
          setPaymentRecords(parsedPayments);
        }

        if (storedExpenses !== null) {
          const parsedExpenses = JSON.parse(storedExpenses);
          if (Array.isArray(parsedExpenses)) {
            setExpenses(parsedExpenses);
          }
        }
      } catch (e) {
        console.error('Gagal memuat data periode:', e);
      } finally {
        setIsLoaded(true);
      }
    };

    loadStoredData();
  }, []);

  // 2. Simpan setiap perubahan data periode dan pengeluaran ke penyimpanan lokal
  useEffect(() => {
    if (!isLoaded) return;
    const savePeriods = async () => {
      try {
        await AsyncStorage.setItem(STORAGE_KEYS.PERIODS, JSON.stringify(periods));
        await AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_ID, activePeriodId);
        await AsyncStorage.setItem(STORAGE_KEYS.PAYMENT_RECORDS, JSON.stringify(paymentRecords));
        await AsyncStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(expenses));
      } catch (e) {
        console.error('Gagal menyimpan data periode:', e);
      }
    };

    savePeriods();
  }, [periods, activePeriodId, paymentRecords, expenses, isLoaded]);

  const activePeriod = useMemo(() => {
    return periods.find((p) => p.isActive) || periods.find((p) => p.id === activePeriodId) || periods[0] || FALLBACK_EMPTY_PERIOD;
  }, [periods, activePeriodId]);

  const getStudentPaymentStatus = (identifier?: string, periodId?: string): StudentPaymentInfo => {
    if (!identifier) return { isPaid: false };
    const pId = periodId || activePeriod.id || '';
    const clean = identifier.toLowerCase().trim();
    const key = `${pId}_${clean}`;

    if (paymentRecords[key] !== undefined) {
      return paymentRecords[key];
    }

    return { isPaid: false };
  };

  const setStudentPaymentStatus = (
    identifier: string,
    isPaid: boolean,
    paidAt?: string,
    periodId?: string,
    isPending?: boolean
  ) => {
    const pId = periodId || activePeriod.id || '';
    if (!pId) return;
    const clean = identifier.toLowerCase().trim();
    const key = `${pId}_${clean}`;
    const timestamp = paidAt || (isPaid ? `${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} • ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB` : undefined);

    setPaymentRecords((prev) => ({
      ...prev,
      [key]: {
        isPaid,
        isPending: Boolean(isPending),
        paidAt: timestamp,
      },
    }));
  };

  const addNewPeriod = (name: string, cost: string, dueDate?: string) => {
    // Bersihkan akhiran (Aktif) jika ada
    const cleanName = name.replace(/\s*\(Aktif\)/i, '').trim();
    const newId = `periode_${Date.now()}`;
    const cleanCost = cost.trim() || '15.000';
    const cleanDueDate = dueDate?.trim() || `${new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`;

    // Nonaktifkan periode sebelumnya dan tandai yang baru sebagai aktif
    setPeriods((prev) => {
      const updatedPrev = prev.map((p) => ({
        ...p,
        isActive: false,
        label: p.name,
      }));

      const now = Date.now();
      const newPeriodItem: PeriodItem = {
        id: newId,
        name: cleanName,
        label: `${cleanName} (Aktif)`,
        cost: cleanCost,
        dueDate: cleanDueDate,
        createdAt: now,
        isActive: true,
        targetPercent: 0,
        lunasCount: 0,
        totalMhs: 35,
        collected: 'Rp 0',
        target: `Rp ${((parseInt(cleanCost.replace(/[^0-9]/g, ''), 10) || 15000) * 35).toLocaleString('id-ID')}`,
      };

      // Letakkan periode baru di posisi terdepan
      return [newPeriodItem, ...updatedPrev];
    });

    setActivePeriodId(newId);
  };

  const updatePeriod = (id: string, name: string, cost: string, dueDate?: string) => {
    const cleanCost = cost.replace(/[^0-9.]/g, '');
    const formattedCost = cleanCost.includes('.') ? cleanCost : Number(cleanCost || '0').toLocaleString('id-ID');
    const targetNumeric = (parseInt(cleanCost.replace(/[^0-9]/g, ''), 10) || 15000) * 35;

    setPeriods((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          return {
            ...p,
            name: name.trim() || p.name,
            cost: formattedCost || p.cost,
            dueDate: dueDate || p.dueDate,
            label: p.isActive ? `${name.trim() || p.name} (Aktif)` : (name.trim() || p.name),
            target: `Rp ${targetNumeric.toLocaleString('id-ID')}`,
          };
        }
        return p;
      })
    );
  };

  const deletePeriod = (id: string) => {
    setPeriods((prev) => {
      const filtered = prev.filter((p) => p.id !== id);
      // Jika list tidak kosong dan tidak ada yang aktif, jadikan elemen pertama aktif
      const hasActive = filtered.some((p) => p.isActive);
      if (!hasActive && filtered.length > 0) {
        filtered[0] = {
          ...filtered[0],
          isActive: true,
          label: filtered[0].label.includes('(Aktif)') ? filtered[0].label : `${filtered[0].name} (Aktif)`,
        };
        setActivePeriodId(filtered[0].id);
      } else if (filtered.length === 0) {
        setActivePeriodId('all');
      }

      // Simpan langsung ke AsyncStorage agar sinkron
      AsyncStorage.setItem(STORAGE_KEYS.PERIODS, JSON.stringify(filtered)).catch(console.error);

      return [...filtered];
    });
  };

  const deleteAllPeriods = () => {
    setPeriods([]);
    setActivePeriodId('all');
    AsyncStorage.setItem(STORAGE_KEYS.PERIODS, JSON.stringify([])).catch(console.error);
  };

  const resetToDefaultPeriods = () => {
    setPeriods(DEFAULT_PERIODS);
    setActivePeriodId('minggu3');
    setPaymentRecords(DEFAULT_PAYMENT_RECORDS);
  };

  const addExpense = (newExpense: ExpenseItem) => {
    setExpenses((prev) => [newExpense, ...prev]);
  };

  const updateExpense = (id: string, updated: Partial<ExpenseItem>) => {
    setExpenses((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...updated } : item))
    );
  };

  const deleteExpense = (id: string) => {
    setExpenses((prev) => prev.filter((item) => item.id !== id));
  };

  const deleteAllExpenses = () => {
    setExpenses([]);
    AsyncStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify([])).catch(console.error);
  };

  return (
    <PeriodContext.Provider
      value={{
        periods,
        activePeriodId,
        activePeriod,
        paymentRecords,
        expenses,
        getStudentPaymentStatus,
        setStudentPaymentStatus,
        addNewPeriod,
        updatePeriod,
        deletePeriod,
        deleteAllPeriods,
        resetToDefaultPeriods,
        setActivePeriodId,
        addExpense,
        updateExpense,
        deleteExpense,
        deleteAllExpenses,
      }}
    >
      {children}
    </PeriodContext.Provider>
  );
};

export const usePeriod = () => useContext(PeriodContext);
