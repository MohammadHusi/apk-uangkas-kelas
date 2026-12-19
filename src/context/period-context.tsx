import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useAuth } from '@/context/auth-context';
import {
  ApiExpense,
  ApiPayment,
  ApiPeriod,
  expensesApi,
  paymentsApi,
  periodsApi,
} from '@/services/api';

export type PeriodItem = ApiPeriod;
export type ExpenseItem = ApiExpense;

export interface StudentPaymentInfo {
  id?: string;
  studentId?: string;
  status?: 'belum_lunas' | 'pending' | 'lunas' | 'susulan';
  isPaid: boolean;
  isPending?: boolean;
  isSusulan?: boolean;
  paidAt?: string;
}

interface PeriodContextType {
  periods: PeriodItem[];
  activePeriodId: string;
  activePeriod: PeriodItem;
  paymentRecords: Record<string, StudentPaymentInfo>;
  expenses: ExpenseItem[];
  isRefreshing: boolean;
  refreshPeriodData: () => Promise<void>;
  getStudentPaymentStatus: (identifier?: string, periodId?: string) => StudentPaymentInfo;
  requestSelfPayment: (periodId: string, note?: string) => Promise<{ success: boolean; message?: string }>;
  setStudentPaymentStatus: (
    identifier: string,
    isPaid: boolean,
    paidAt?: string,
    periodId?: string,
    isPending?: boolean
  ) => Promise<{ success: boolean; message?: string }>;
  addNewPeriod: (name: string, cost: string, dueDate?: string) => Promise<{ success: boolean; message?: string }>;
  updatePeriod: (id: string, name: string, cost: string, dueDate?: string) => Promise<{ success: boolean; message?: string }>;
  deletePeriod: (id: string) => Promise<{ success: boolean; message?: string }>;
  deleteAllPeriods: () => Promise<{ success: boolean; message?: string }>;
  resetToDefaultPeriods: () => void;
  setActivePeriodId: (id: string) => void;
  addExpense: (expense: ExpenseItem) => Promise<{ success: boolean; message?: string }>;
  updateExpense: (id: string, updated: Partial<ExpenseItem>) => Promise<{ success: boolean; message?: string }>;
  deleteExpense: (id: string) => Promise<{ success: boolean; message?: string }>;
  deleteAllExpenses: () => Promise<{ success: boolean; message?: string }>;
}

const FALLBACK_EMPTY_PERIOD: PeriodItem = {
  id: 'empty',
  name: 'Belum Ada Periode',
  label: 'Belum Ada Periode',
  cost: '0',
  amountPerStudent: 0,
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
  isRefreshing: false,
  refreshPeriodData: async () => {},
  getStudentPaymentStatus: () => ({ isPaid: false }),
  requestSelfPayment: async () => ({ success: false }),
  setStudentPaymentStatus: async () => ({ success: false }),
  addNewPeriod: async () => ({ success: false }),
  updatePeriod: async () => ({ success: false }),
  deletePeriod: async () => ({ success: false }),
  deleteAllPeriods: async () => ({ success: false }),
  resetToDefaultPeriods: () => {},
  setActivePeriodId: () => {},
  addExpense: async () => ({ success: false }),
  updateExpense: async () => ({ success: false }),
  deleteExpense: async () => ({ success: false }),
  deleteAllExpenses: async () => ({ success: false }),
});

function buildPaymentKey(periodId: string, studentId: string): string {
  return `${periodId}__${studentId}`;
}

function mapApiPaymentToRecord(p: ApiPayment): StudentPaymentInfo {
  return {
    id: p.id,
    studentId: p.studentId,
    status: p.status,
    isPaid: p.isPaid,
    isPending: p.isPending,
    isSusulan: p.isSusulan,
    paidAt: p.paidAt,
  };
}

export const PeriodProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentStudent, registeredStudents, isLoaded, refreshStudents } = useAuth();
  const [periods, setPeriods] = useState<PeriodItem[]>([]);
  const [activePeriodId, setActivePeriodIdState] = useState<string>('');
  const [paymentRecords, setPaymentRecords] = useState<Record<string, StudentPaymentInfo>>({});
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Peta cepat untuk mencocokkan identifier (id, nim, username, atau nama) -> canonical student.id
  const studentIdByIdentifier = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of registeredStudents) {
      map.set(s.id.toLowerCase(), s.id);
      map.set(s.nim.trim().toLowerCase(), s.id);
      map.set(s.username.trim().toLowerCase(), s.id);
      map.set(s.name.trim().toLowerCase(), s.id);
    }
    if (currentStudent) {
      map.set(currentStudent.id.toLowerCase(), currentStudent.id);
      map.set(currentStudent.nim.trim().toLowerCase(), currentStudent.id);
      map.set(currentStudent.username.trim().toLowerCase(), currentStudent.id);
      map.set(currentStudent.name.trim().toLowerCase(), currentStudent.id);
    }
    return map;
  }, [registeredStudents, currentStudent]);

  const loadPeriodData = useCallback(async () => {
    if (!currentStudent) {
      setPeriods([]);
      setActivePeriodIdState('');
      setPaymentRecords({});
      setExpenses([]);
      return;
    }

    setIsRefreshing(true);
    try {
      const [periodsRes, paymentsRes, expensesRes] = await Promise.all([
        periodsApi.getAll(),
        paymentsApi.getAll(),
        expensesApi.getAll(),
      ]);

      setPeriods(periodsRes.periods);
      setActivePeriodIdState(periodsRes.activePeriodId || '');

      const mappedPayments: Record<string, StudentPaymentInfo> = {};
      for (const p of paymentsRes.payments) {
        mappedPayments[buildPaymentKey(p.periodId, p.studentId)] = mapApiPaymentToRecord(p);
      }
      setPaymentRecords(mappedPayments);
      setExpenses(expensesRes.expenses);
    } catch (error) {
      console.error('Gagal memuat data kas dari PostgreSQL API:', error);
    } finally {
      setIsRefreshing(false);
    }
  }, [currentStudent]);

  const refreshPeriodData = useCallback(async () => {
    await Promise.all([refreshStudents(), loadPeriodData()]);
  }, [refreshStudents, loadPeriodData]);

  useEffect(() => {
    if (!isLoaded) return;
    loadPeriodData();
  }, [isLoaded, currentStudent?.id, loadPeriodData]);

  const activePeriod = useMemo(() => {
    return (
      periods.find((p) => p.isActive) ||
      periods.find((p) => p.id === activePeriodId) ||
      periods[0] ||
      FALLBACK_EMPTY_PERIOD
    );
  }, [periods, activePeriodId]);

  const setActivePeriodId = (id: string) => {
    setActivePeriodIdState(id);
    if (!id || id === 'all') return;
    periodsApi
      .activate(id)
      .then(() => loadPeriodData())
      .catch(console.error);
  };

  const getStudentPaymentStatus = useCallback(
    (identifier?: string, periodId?: string): StudentPaymentInfo => {
      if (!identifier) return { isPaid: false };
      const pId = periodId || activePeriod.id || '';
      if (!pId || pId === 'empty') return { isPaid: false };

      const clean = identifier.trim().toLowerCase();
      const canonicalStudentId = studentIdByIdentifier.get(clean) || identifier.trim();
      const key = buildPaymentKey(pId, canonicalStudentId);
      return paymentRecords[key] || { isPaid: false };
    },
    [activePeriod.id, paymentRecords, studentIdByIdentifier]
  );

  const requestSelfPayment = async (
    periodId: string,
    note?: string
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await paymentsApi.requestSelfPayment(periodId, note);
      const p = res.payment;
      setPaymentRecords((prev) => ({
        ...prev,
        [buildPaymentKey(p.periodId, p.studentId)]: mapApiPaymentToRecord(p),
      }));
      return { success: true };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal mengirim konfirmasi pembayaran.';
      return { success: false, message };
    }
  };

  const setStudentPaymentStatus = async (
    identifier: string,
    isPaid: boolean,
    paidAt?: string,
    periodId?: string,
    isPending?: boolean
  ): Promise<{ success: boolean; message?: string }> => {
    const pId = periodId || activePeriod.id || '';
    if (!pId || pId === 'empty') {
      return { success: false, message: 'Periode kas tidak valid.' };
    }

    const clean = identifier.trim().toLowerCase();
    const canonicalStudentId = studentIdByIdentifier.get(clean);

    const status: 'belum_lunas' | 'pending' | 'lunas' | 'susulan' = isPending
      ? 'pending'
      : isPaid
      ? paidAt?.toLowerCase().includes('susulan')
        ? 'susulan'
        : 'lunas'
      : 'belum_lunas';

    try {
      const res = await paymentsApi.updateStatus({
        periodId: pId,
        studentId: canonicalStudentId,
        studentIdentifier: canonicalStudentId ? undefined : identifier,
        status,
      });

      const p = res.payment;
      setPaymentRecords((prev) => ({
        ...prev,
        [buildPaymentKey(p.periodId, p.studentId)]: mapApiPaymentToRecord(p),
      }));

      // Segarkan rekap agregat periode dari PostgreSQL
      periodsApi
        .getAll()
        .then((periodsRes) => {
          setPeriods(periodsRes.periods);
          setActivePeriodIdState(periodsRes.activePeriodId || '');
        })
        .catch(console.error);

      return { success: true };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal memperbarui status pembayaran.';
      return { success: false, message };
    }
  };

  const addNewPeriod = async (
    name: string,
    cost: string,
    dueDate?: string
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await periodsApi.create({ name, cost, dueDate });
      await loadPeriodData();
      setActivePeriodIdState(res.period.id);
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal membuat periode kas.';
      return { success: false, message };
    }
  };

  const updatePeriod = async (
    id: string,
    name: string,
    cost: string,
    dueDate?: string
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      await periodsApi.update(id, { name, cost, dueDate });
      await loadPeriodData();
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal memperbarui periode kas.';
      return { success: false, message };
    }
  };

  const deletePeriod = async (id: string): Promise<{ success: boolean; message?: string }> => {
    try {
      await periodsApi.remove(id);
      await loadPeriodData();
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal menghapus periode kas.';
      return { success: false, message };
    }
  };

  const deleteAllPeriods = async (): Promise<{ success: boolean; message?: string }> => {
    try {
      await periodsApi.removeAll();
      await loadPeriodData();
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal menghapus semua periode.';
      return { success: false, message };
    }
  };

  const resetToDefaultPeriods = () => {
    loadPeriodData().catch(console.error);
  };

  const addExpense = async (
    newExpense: ExpenseItem
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await expensesApi.create({
        title: newExpense.title,
        category: newExpense.category,
        amount: newExpense.amount,
        date: newExpense.date,
        icon: newExpense.icon,
      });
      setExpenses((prev) => [res.expense, ...prev]);
      return { success: true };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal mencatat pengeluaran kas.';
      return { success: false, message };
    }
  };

  const updateExpense = async (
    id: string,
    updated: Partial<ExpenseItem>
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await expensesApi.update(id, {
        title: updated.title,
        category: updated.category,
        amount: updated.amount,
        icon: updated.icon,
      });
      setExpenses((prev) => prev.map((item) => (item.id === id ? res.expense : item)));
      return { success: true };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal memperbarui pengeluaran kas.';
      return { success: false, message };
    }
  };

  const deleteExpense = async (id: string): Promise<{ success: boolean; message?: string }> => {
    try {
      await expensesApi.remove(id);
      setExpenses((prev) => prev.filter((item) => item.id !== id));
      return { success: true };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal menghapus pengeluaran kas.';
      return { success: false, message };
    }
  };

  const deleteAllExpenses = async (): Promise<{ success: boolean; message?: string }> => {
    try {
      await expensesApi.removeAll();
      setExpenses([]);
      return { success: true };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal menghapus semua pengeluaran.';
      return { success: false, message };
    }
  };

  return (
    <PeriodContext.Provider
      value={{
        periods,
        activePeriodId,
        activePeriod,
        paymentRecords,
        expenses,
        isRefreshing,
        refreshPeriodData,
        getStudentPaymentStatus,
        requestSelfPayment,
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
