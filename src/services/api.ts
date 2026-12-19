import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const AUTH_TOKEN_KEY = '@kas_kelas_auth_token';

let cachedToken: string | null = null;
let hasLoadedToken = false;

export class ApiError extends Error {
  status: number;
  remainingSeconds?: number;
  attemptsLeft?: number;

  constructor(
    message: string,
    status: number,
    extra?: { remainingSeconds?: number; attemptsLeft?: number }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.remainingSeconds = extra?.remainingSeconds;
    this.attemptsLeft = extra?.attemptsLeft;
  }
}

/**
 * Menentukan base URL API backend sesuai environment:
 * 1. EXPO_PUBLIC_API_URL (jika diset dan bukan localhost pada perangkat native fisik)
 * 2. Host Metro bundler (untuk Expo Go / perangkat fisik di LAN yang sama)
 * 3. Fallback emulator Android (10.0.2.2) atau localhost (iOS/Web)
 */
export function resolveApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  const isLocalhostUrl = configured
    ? /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(configured)
    : false;

  if (configured && !isLocalhostUrl) {
    return configured.replace(/\/+$/, '');
  }

  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location?.hostname) {
      return `http://${window.location.hostname}:4000/api`;
    }
    return configured || 'http://localhost:4000/api';
  }

  const hostUri =
    Constants.expoConfig?.hostUri ||
    Constants.expoGoConfig?.debuggerHost ||
    '';

  if (hostUri) {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:4000/api`;
    }
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:4000/api';
  }

  return configured || 'http://localhost:4000/api';
}

export async function getStoredAuthToken(): Promise<string | null> {
  if (hasLoadedToken) return cachedToken;
  try {
    cachedToken = await AsyncStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    cachedToken = null;
  } finally {
    hasLoadedToken = true;
  }
  return cachedToken;
}

export async function setStoredAuthToken(token: string | null): Promise<void> {
  cachedToken = token;
  hasLoadedToken = true;
  try {
    if (token) {
      await AsyncStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      await AsyncStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch (error) {
    console.error('Gagal menyimpan token autentikasi:', error);
  }
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    auth?: boolean;
  } = {}
): Promise<T> {
  const { method = 'GET', body, auth = true } = options;
  const baseUrl = resolveApiBaseUrl();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (auth) {
    const token = await getStoredAuthToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new ApiError(
        data?.message || `Permintaan gagal (${response.status}).`,
        response.status,
        {
          remainingSeconds: data?.remainingSeconds,
          attemptsLeft: data?.attemptsLeft,
        }
      );
    }

    return data as T;
  } catch (error: unknown) {
    if (error instanceof ApiError) {
      throw error;
    }
    const errObj = error as { name?: string };
    if (errObj?.name === 'AbortError') {
      throw new ApiError(
        'Koneksi ke server PostgreSQL timeout. Pastikan server backend berjalan.',
        0
      );
    }
    throw new ApiError(
      `Tidak dapat terhubung ke server API (${baseUrl}). Pastikan server backend berjalan (npm run server:dev).`,
      0
    );
  } finally {
    clearTimeout(timeout);
  }
}

export interface ApiStudent {
  id: string;
  name: string;
  nim: string;
  username: string;
  role: 'mahasiswa' | 'bendahara';
}

export interface ApiPeriod {
  id: string;
  name: string;
  label: string;
  cost: string;
  amountPerStudent: number;
  dueDate: string;
  createdAt?: number;
  isActive: boolean;
  targetPercent: number;
  lunasCount: number;
  pendingCount?: number;
  totalMhs: number;
  collected: string;
  target: string;
}

export interface ApiPayment {
  id: string;
  periodId: string;
  studentId: string;
  studentNim: string;
  studentName: string;
  studentUsername: string;
  status: 'belum_lunas' | 'pending' | 'lunas' | 'susulan';
  amountPaid: number;
  isPaid: boolean;
  isPending: boolean;
  isSusulan: boolean;
  paidAt?: string;
  note?: string;
}

export interface ApiExpense {
  id: string;
  title: string;
  date: string;
  category: string;
  author: string;
  amount: string;
  amountNumber?: number;
  icon?: string;
  isRecent?: boolean;
}

export const authApi = {
  bootstrap: () =>
    apiRequest<{ success: boolean; hasBendaharaRegistered: boolean }>('/auth/bootstrap', {
      auth: false,
    }),

  register: (payload: {
    name: string;
    nim: string;
    username: string;
    password: string;
    role: 'mahasiswa' | 'bendahara';
  }) =>
    apiRequest<{ success: boolean; token: string; user: ApiStudent }>('/auth/register', {
      method: 'POST',
      body: payload,
      auth: false,
    }),

  login: (identifier: string, password: string) =>
    apiRequest<{ success: boolean; token: string; user: ApiStudent }>('/auth/login', {
      method: 'POST',
      body: { identifier, password },
      auth: false,
    }),

  me: () => apiRequest<{ success: boolean; user: ApiStudent }>('/auth/me'),
};

export const studentsApi = {
  getAll: () => apiRequest<{ success: boolean; students: ApiStudent[] }>('/students'),

  create: (payload: {
    name: string;
    nim: string;
    username: string;
    password: string;
  }) =>
    apiRequest<{ success: boolean; student: ApiStudent }>('/students', {
      method: 'POST',
      body: payload,
    }),

  update: (
    id: string,
    payload: {
      name?: string;
      nim?: string;
      username?: string;
      password?: string;
    }
  ) =>
    apiRequest<{ success: boolean; student: ApiStudent }>(`/students/${id}`, {
      method: 'PUT',
      body: payload,
    }),

  remove: (id: string) =>
    apiRequest<{ success: boolean }>(`/students/${id}`, {
      method: 'DELETE',
    }),
};

export const periodsApi = {
  getAll: () =>
    apiRequest<{ success: boolean; periods: ApiPeriod[]; activePeriodId: string }>('/periods'),

  create: (payload: { name: string; cost: string; dueDate?: string }) =>
    apiRequest<{ success: boolean; period: ApiPeriod }>('/periods', {
      method: 'POST',
      body: payload,
    }),

  update: (id: string, payload: { name?: string; cost?: string; dueDate?: string }) =>
    apiRequest<{ success: boolean; period: ApiPeriod }>(`/periods/${id}`, {
      method: 'PUT',
      body: payload,
    }),

  activate: (id: string) =>
    apiRequest<{ success: boolean; period: ApiPeriod }>(`/periods/${id}/activate`, {
      method: 'PATCH',
    }),

  remove: (id: string) =>
    apiRequest<{ success: boolean }>(`/periods/${id}`, {
      method: 'DELETE',
    }),

  removeAll: () =>
    apiRequest<{ success: boolean }>('/periods', {
      method: 'DELETE',
    }),
};

export const paymentsApi = {
  getAll: (periodId?: string) =>
    apiRequest<{ success: boolean; payments: ApiPayment[] }>(
      periodId ? `/payments?periodId=${encodeURIComponent(periodId)}` : '/payments'
    ),

  requestSelfPayment: (periodId: string, note?: string) =>
    apiRequest<{ success: boolean; payment: ApiPayment }>('/payments/request', {
      method: 'POST',
      body: { periodId, note },
    }),

  updateStatus: (payload: {
    periodId: string;
    studentId?: string;
    studentIdentifier?: string;
    status: 'belum_lunas' | 'pending' | 'lunas' | 'susulan';
    note?: string;
  }) =>
    apiRequest<{ success: boolean; payment: ApiPayment }>('/payments', {
      method: 'PUT',
      body: payload,
    }),
};

export const expensesApi = {
  getAll: () => apiRequest<{ success: boolean; expenses: ApiExpense[] }>('/expenses'),

  create: (payload: {
    title: string;
    category: string;
    amount: string;
    date?: string;
    icon?: string;
  }) =>
    apiRequest<{ success: boolean; expense: ApiExpense }>('/expenses', {
      method: 'POST',
      body: payload,
    }),

  update: (
    id: string,
    payload: {
      title?: string;
      category?: string;
      amount?: string;
      icon?: string;
    }
  ) =>
    apiRequest<{ success: boolean; expense: ApiExpense }>(`/expenses/${id}`, {
      method: 'PUT',
      body: payload,
    }),

  remove: (id: string) =>
    apiRequest<{ success: boolean }>(`/expenses/${id}`, {
      method: 'DELETE',
    }),

  removeAll: () =>
    apiRequest<{ success: boolean }>('/expenses', {
      method: 'DELETE',
    }),
};

