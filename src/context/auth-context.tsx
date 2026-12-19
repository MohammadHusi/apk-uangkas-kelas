import {
    ApiError,
    ApiStudent,
    authApi,
    getStoredAuthToken,
    setStoredAuthToken,
    studentsApi,
} from "@/services/api";
import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
} from "react";
import { AppState, Platform } from "react-native";

export type RegisteredStudent = ApiStudent & {
  password?: string;
};

interface AuthContextType {
  registeredStudents: RegisteredStudent[];
  currentStudent: RegisteredStudent | null;
  hasBendaharaRegistered: boolean;
  isLoaded: boolean;
  lockoutRemainingSeconds: number;
  registerStudent: (
    student: Omit<RegisteredStudent, "id">,
    options?: { autoLogin?: boolean; deferSessionState?: boolean },
  ) => Promise<{
    success: boolean;
    message?: string;
    student?: RegisteredStudent;
  }>;
  loginStudent: (
    identifier: string,
    pass: string,
  ) => Promise<{
    success: boolean;
    message?: string;
    student?: RegisteredStudent;
    remainingSeconds?: number;
    attemptsLeft?: number;
  }>;
  updateStudent: (
    id: string,
    data: Partial<RegisteredStudent>,
  ) => Promise<{ success: boolean; message?: string }>;
  deleteStudent: (
    id: string,
  ) => Promise<{ success: boolean; message?: string }>;
  refreshStudents: () => Promise<void>;
  clearAllRegisteredStudents: () => Promise<void>;
  resetBendaharaAccount: () => Promise<void>;
  setCurrentStudent: (student: RegisteredStudent | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  registeredStudents: [],
  currentStudent: null,
  hasBendaharaRegistered: false,
  isLoaded: false,
  lockoutRemainingSeconds: 0,
  registerStudent: async () => ({ success: false }),
  loginStudent: async () => ({ success: false }),
  updateStudent: async () => ({ success: false }),
  deleteStudent: async () => ({ success: false }),
  refreshStudents: async () => {},
  clearAllRegisteredStudents: async () => {},
  resetBendaharaAccount: async () => {},
  setCurrentStudent: () => {},
  logout: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [registeredStudents, setRegisteredStudents] = useState<
    RegisteredStudent[]
  >([]);
  const [currentStudent, setCurrentStudentState] =
    useState<RegisteredStudent | null>(null);
  const [hasBendaharaRegistered, setHasBendaharaRegistered] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [lockoutRemainingSeconds, setLockoutRemainingSeconds] = useState(0);

  const refreshStudents = useCallback(async () => {
    try {
      const [bootstrapRes, studentsRes] = await Promise.all([
        authApi.bootstrap().catch(() => null),
        studentsApi.getAll(),
      ]);
      setRegisteredStudents(studentsRes.students);
      if (bootstrapRes) {
        setHasBendaharaRegistered(bootstrapRes.hasBendaharaRegistered);
      } else {
        setHasBendaharaRegistered(
          studentsRes.students.some((s) => s.role === "bendahara"),
        );
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await setStoredAuthToken(null);
        setCurrentStudentState(null);
        setRegisteredStudents([]);
      } else {
        console.error("Gagal menyegarkan data mahasiswa:", error);
      }
    }
  }, []);

  useEffect(() => {
    const bootstrapSession = async () => {
      try {
        const bootstrapRes = await authApi.bootstrap().catch(() => null);
        if (bootstrapRes) {
          setHasBendaharaRegistered(bootstrapRes.hasBendaharaRegistered);
        }

        const token = await getStoredAuthToken();
        if (token) {
          const meRes = await authApi.me();
          setCurrentStudentState(meRes.user);
          const studentsRes = await studentsApi.getAll();
          setRegisteredStudents(studentsRes.students);
          setHasBendaharaRegistered(
            studentsRes.students.some((s) => s.role === "bendahara"),
          );
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          await setStoredAuthToken(null);
        }
        setCurrentStudentState(null);
        setRegisteredStudents([]);
      } finally {
        setIsLoaded(true);
      }
    };

    bootstrapSession();
  }, []);

  useEffect(() => {
    if (lockoutRemainingSeconds <= 0) return;
    const interval = setInterval(() => {
      setLockoutRemainingSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [lockoutRemainingSeconds]);

  const setCurrentStudent = (student: RegisteredStudent | null) => {
    setCurrentStudentState(student);
  };

  const logout = useCallback(async () => {
    await setStoredAuthToken(null);
    setCurrentStudentState(null);
    setRegisteredStudents([]);
  }, []);

  // Jaga sesi login tetap aktif di web. Logout hanya dilakukan oleh aksi pengguna.
  useEffect(() => {
    if (!currentStudent || Platform.OS === "web") return;

    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "background") {
        logout();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [currentStudent, logout]);

  const registerStudent = async (
    studentData: Omit<RegisteredStudent, "id">,
    options: { autoLogin?: boolean; deferSessionState?: boolean } = {
      autoLogin: true,
    },
  ): Promise<{
    success: boolean;
    message?: string;
    student?: RegisteredStudent;
  }> => {
    const shouldAutoLogin = options?.autoLogin ?? true;
    const deferSessionState = options?.deferSessionState ?? false;
    const cleanName = studentData.name.trim();
    const cleanNim = studentData.nim.trim();
    const cleanUsername = studentData.username.trim().toLowerCase();
    const cleanPassword = (studentData.password || "").trim();

    try {
      if (!shouldAutoLogin) {
        // Mode Admin Bendahara menambahkan akun mahasiswa tanpa menimpa token bendahara
        const res = await studentsApi.create({
          name: cleanName,
          nim: cleanNim,
          username: cleanUsername,
          password: cleanPassword,
        });
        setRegisteredStudents((prev) => [...prev, res.student]);
        return { success: true, student: res.student };
      }

      const res = await authApi.register({
        name: cleanName,
        nim: cleanNim,
        username: cleanUsername,
        password: cleanPassword,
        role: studentData.role,
      });

      await setStoredAuthToken(res.token);
      if (res.user.role === "bendahara") {
        setHasBendaharaRegistered(true);
      }

      const studentsRes = await studentsApi.getAll().catch(() => null);
      if (studentsRes) {
        setRegisteredStudents(studentsRes.students);
      } else {
        setRegisteredStudents([res.user]);
      }

      if (!deferSessionState) {
        setCurrentStudentState(res.user);
      }

      return { success: true, student: res.user };
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Gagal mendaftarkan akun ke database.";
      return { success: false, message };
    }
  };

  const loginStudent = async (
    identifier: string,
    pass: string,
  ): Promise<{
    success: boolean;
    message?: string;
    student?: RegisteredStudent;
    remainingSeconds?: number;
    attemptsLeft?: number;
  }> => {
    try {
      const res = await authApi.login(identifier.trim(), pass.trim());
      await setStoredAuthToken(res.token);
      setLockoutRemainingSeconds(0);
      setCurrentStudentState(res.user);

      const studentsRes = await studentsApi.getAll().catch(() => null);
      if (studentsRes) {
        setRegisteredStudents(studentsRes.students);
        setHasBendaharaRegistered(
          studentsRes.students.some((s) => s.role === "bendahara"),
        );
      }

      return { success: true, student: res.user };
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.remainingSeconds) {
          setLockoutRemainingSeconds(error.remainingSeconds);
        }
        return {
          success: false,
          message: error.message,
          remainingSeconds: error.remainingSeconds,
          attemptsLeft: error.attemptsLeft,
        };
      }
      return {
        success: false,
        message: "Terjadi kesalahan saat masuk ke akun.",
      };
    }
  };

  const updateStudent = async (
    id: string,
    data: Partial<RegisteredStudent>,
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await studentsApi.update(id, {
        name: data.name?.trim(),
        nim: data.nim?.trim(),
        username: data.username?.trim().toLowerCase(),
        password: data.password?.trim() || undefined,
      });

      setRegisteredStudents((prev) =>
        prev.map((s) => (s.id === id ? res.student : s)),
      );

      if (currentStudent?.id === id) {
        setCurrentStudentState(res.student);
      }

      return { success: true };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Gagal memperbarui data akun.";
      return { success: false, message };
    }
  };

  const deleteStudent = async (
    id: string,
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      await studentsApi.remove(id);
      setRegisteredStudents((prev) => prev.filter((s) => s.id !== id));
      if (currentStudent?.id === id) {
        await logout();
      }
      return { success: true };
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Gagal menghapus akun mahasiswa.";
      return { success: false, message };
    }
  };

  const clearAllRegisteredStudents = async () => {
    await refreshStudents();
  };

  const resetBendaharaAccount = async () => {
    await refreshStudents();
  };

  return (
    <AuthContext.Provider
      value={{
        registeredStudents,
        currentStudent,
        hasBendaharaRegistered,
        isLoaded,
        lockoutRemainingSeconds,
        registerStudent,
        loginStudent,
        updateStudent,
        deleteStudent,
        refreshStudents,
        clearAllRegisteredStudents,
        resetBendaharaAccount,
        setCurrentStudent,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
