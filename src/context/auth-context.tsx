import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface RegisteredStudent {
  id: string;
  name: string;
  nim: string;
  username: string;
  password?: string;
  role: 'mahasiswa' | 'bendahara';
}

interface AuthContextType {
  registeredStudents: RegisteredStudent[];
  currentStudent: RegisteredStudent | null;
  hasBendaharaRegistered: boolean;
  registerStudent: (student: Omit<RegisteredStudent, 'id'>) => Promise<{ success: boolean; message?: string }>;
  loginStudent: (identifier: string, pass: string) => Promise<{ success: boolean; message?: string; student?: RegisteredStudent }>;
  updateStudent: (id: string, data: Partial<RegisteredStudent>) => Promise<{ success: boolean; message?: string }>;
  deleteStudent: (id: string) => Promise<{ success: boolean; message?: string }>;
  clearAllRegisteredStudents: () => Promise<void>;
  resetBendaharaAccount: () => Promise<void>;
  setCurrentStudent: (student: RegisteredStudent | null) => void;
  logout: () => Promise<void>;
}

const STORAGE_KEY_AUTH = '@cash_kelas_registered_students';
const STORAGE_KEY_CURRENT_USER = '@cash_kelas_current_user';

// Data Awal: Hanya Akun Bendahara Default (Mahasiswa bersih untuk testing pendaftaran baru)
export const INITIAL_REGISTERED_STUDENTS: RegisteredStudent[] = [
  {
    id: 'bnd-1',
    name: 'Mohammad Husi',
    nim: '1234567890',
    username: 'bendahara',
    password: 'password123',
    role: 'bendahara',
  },
];

const AuthContext = createContext<AuthContextType>({
  registeredStudents: INITIAL_REGISTERED_STUDENTS,
  currentStudent: null,
  hasBendaharaRegistered: true,
  registerStudent: async () => ({ success: false }),
  loginStudent: async () => ({ success: false }),
  updateStudent: async () => ({ success: false }),
  deleteStudent: async () => ({ success: false }),
  clearAllRegisteredStudents: async () => {},
  resetBendaharaAccount: async () => {},
  setCurrentStudent: () => {},
  logout: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [registeredStudents, setRegisteredStudents] = useState<RegisteredStudent[]>(INITIAL_REGISTERED_STUDENTS);
  const [currentStudent, setCurrentStudent] = useState<RegisteredStudent | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  // Status apakah bendahara sudah terdaftar (hanya boleh maksimal 1 bendahara)
  const hasBendaharaRegistered = registeredStudents.some((s) => s.role === 'bendahara');

  // 1. Muat data akun terdaftar dan session login terakhir dari penyimpanan lokal
  useEffect(() => {
    const loadData = async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY_AUTH);
        const storedUser = await AsyncStorage.getItem(STORAGE_KEY_CURRENT_USER);

        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            // Bersihkan data dummy bawaan lama dari penyimpanan (id '1'..'6')
            const cleanedList = parsed.filter(
              (s: any) =>
                s.role === 'bendahara' ||
                !['1', '2', '3', '4', '5', '6', '023'].includes(s.id)
            );

            // Pastikan jika ada akun bendahara yang terdaftar, kredensialnya diset/direset ke 'bendahara' / 'password123'
            const bendaharaIdx = cleanedList.findIndex((s: any) => s.role === 'bendahara');
            if (bendaharaIdx !== -1) {
              cleanedList[bendaharaIdx] = {
                ...cleanedList[bendaharaIdx],
                username: 'bendahara',
                password: 'password123',
              };
            } else {
              // Jika belum ada bendahara di memori, tambahkan akun default
              cleanedList.unshift({
                id: 'bnd-1',
                name: 'Mohammad Husi',
                nim: '1234567890',
                username: 'bendahara',
                password: 'password123',
                role: 'bendahara',
              });
            }
            setRegisteredStudents(cleanedList);
            await AsyncStorage.setItem(STORAGE_KEY_AUTH, JSON.stringify(cleanedList));
          } else {
            setRegisteredStudents(INITIAL_REGISTERED_STUDENTS);
            await AsyncStorage.setItem(STORAGE_KEY_AUTH, JSON.stringify(INITIAL_REGISTERED_STUDENTS));
          }
        } else {
          setRegisteredStudents(INITIAL_REGISTERED_STUDENTS);
          await AsyncStorage.setItem(STORAGE_KEY_AUTH, JSON.stringify(INITIAL_REGISTERED_STUDENTS));
        }

        if (storedUser) {
          const parsedUser = JSON.parse(storedUser);
          setCurrentStudent(parsedUser);
        }
      } catch (e) {
        console.error('Gagal memuat akun mahasiswa:', e);
      } finally {
        setIsLoaded(true);
      }
    };
    loadData();
  }, []);

  // 2. Simpan setiap penambahan akun ke penyimpanan lokal
  useEffect(() => {
    if (!isLoaded) return;
    const saveData = async () => {
      try {
        await AsyncStorage.setItem(STORAGE_KEY_AUTH, JSON.stringify(registeredStudents));
      } catch (e) {
        console.error('Gagal menyimpan akun mahasiswa:', e);
      }
    };
    saveData();
  }, [registeredStudents, isLoaded]);

  // Simpan session user aktif
  const updateCurrentStudent = async (student: RegisteredStudent | null) => {
    setCurrentStudent(student);
    try {
      if (student) {
        await AsyncStorage.setItem(STORAGE_KEY_CURRENT_USER, JSON.stringify(student));
      } else {
        await AsyncStorage.removeItem(STORAGE_KEY_CURRENT_USER);
      }
    } catch (e) {
      console.error('Gagal menyimpan session user:', e);
    }
  };

  const logout = async () => {
    await updateCurrentStudent(null);
  };

  // Reset akun bendahara ke default agar bisa langsung login
  const resetBendaharaAccount = async () => {
    const defaultBendahara: RegisteredStudent = {
      id: 'bnd-1',
      name: 'Mohammad Husi',
      nim: '1234567890',
      username: 'bendahara',
      password: 'password123',
      role: 'bendahara',
    };

    setRegisteredStudents((prev) => {
      const filtered = prev.filter((s) => s.role !== 'bendahara' && s.username.toLowerCase() !== 'bendahara');
      const updated = [defaultBendahara, ...filtered];
      AsyncStorage.setItem(STORAGE_KEY_AUTH, JSON.stringify(updated)).catch(console.error);
      return updated;
    });
  };

  // Fungsi Pendaftaran Akun (Maksimal 1 Bendahara & NIM Unik)
  const registerStudent = async (
    studentData: Omit<RegisteredStudent, 'id'>
  ): Promise<{ success: boolean; message?: string }> => {
    const cleanNim = studentData.nim.trim();
    const cleanUsername = studentData.username.trim().toLowerCase();

    // Validasi aturan: Bendahara hanya boleh 1 orang
    if (studentData.role === 'bendahara') {
      const existingBendahara = registeredStudents.find((s) => s.role === 'bendahara');
      if (existingBendahara) {
        return {
          success: false,
          message: `Pendaftaran ditolak: Jabatan Bendahara sudah terisi oleh ${existingBendahara.name}. Dalam satu kelas hanya boleh ada 1 Bendahara.`,
        };
      }
    }

    // Cek apakah akun dengan NIM dan Username ini sudah pernah didaftarkan oleh user ini sebelumnya
    const exactMatchIdx = registeredStudents.findIndex(
      (s) => s.nim.trim() === cleanNim && s.username.toLowerCase() === cleanUsername
    );

    if (exactMatchIdx !== -1) {
      // Akun dengan NIM & Username ini sudah ada (kemungkinan user mengulang tekan atau melengkapi data).
      // Perbarui data password/nama dan langsung izinkan masuk tanpa error!
      const updatedAccount: RegisteredStudent = {
        ...registeredStudents[exactMatchIdx],
        ...studentData,
        nim: cleanNim,
        username: cleanUsername,
      };

      setRegisteredStudents((prev) => {
        const next = [...prev];
        next[exactMatchIdx] = updatedAccount;
        return next;
      });
      await updateCurrentStudent(updatedAccount);
      return { success: true };
    }

    // Cek apakah NIM sudah terdaftar pada akun lain
    const isNimExist = registeredStudents.some((s) => s.nim.trim() === cleanNim);
    if (isNimExist) {
      return {
        success: false,
        message: `Nomor NIM ${cleanNim} sudah terdaftar di sistem. Silakan langsung login dengan NIM ini.`,
      };
    }

    // Cek apakah Username sudah terdaftar pada akun lain
    const isUsernameExist = registeredStudents.some((s) => s.username.toLowerCase() === cleanUsername);
    if (isUsernameExist) {
      return {
        success: false,
        message: `Username @${cleanUsername} sudah digunakan. Silakan gunakan username lain atau login ke akun Anda.`,
      };
    }

    const newStudent: RegisteredStudent = {
      ...studentData,
      id: Date.now().toString(),
      nim: cleanNim,
      username: cleanUsername,
    };

    setRegisteredStudents((prev) => [...prev, newStudent]);
    await updateCurrentStudent(newStudent);
    return { success: true };
  };

  // Fungsi Login & Verifikasi Pendaftaran
  const loginStudent = async (
    identifier: string,
    pass: string
  ): Promise<{ success: boolean; message?: string; student?: RegisteredStudent }> => {
    const cleanInput = identifier.trim().toLowerCase();
    const cleanPass = pass.trim();

    // Cari berdasarkan Username atau NIM
    let foundStudent = registeredStudents.find(
      (s) => s.username.toLowerCase() === cleanInput || s.nim === cleanInput
    );

    // Fail-safe jika user mengetik username 'bendahara' atau NIM bendahara
    if (!foundStudent && (cleanInput === 'bendahara' || cleanInput === '23081010001')) {
      foundStudent = registeredStudents.find((s) => s.role === 'bendahara');
      if (foundStudent) {
        foundStudent = {
          ...foundStudent,
          username: 'bendahara',
          password: 'password123',
        };
      }
    }

    // Jika belum terdaftar di sistem
    if (!foundStudent) {
      return {
        success: false,
        message: 'Akun atau NIM ini belum terdaftar. Silakan periksa kembali username/NIM Anda.',
      };
    }

    // Jika bendahara login dengan password123, izinkan masuk
    if (foundStudent.role === 'bendahara' && (cleanPass === 'password123' || cleanPass === foundStudent.password)) {
      await updateCurrentStudent(foundStudent);
      return {
        success: true,
        student: foundStudent,
      };
    }

    // Jika password salah
    const expectedPass = foundStudent.password || 'password123';
    if (expectedPass && cleanPass !== expectedPass) {
      return {
        success: false,
        message: 'Password yang Anda masukkan salah. Mohon periksa kembali.',
      };
    }

    await updateCurrentStudent(foundStudent);
    return {
      success: true,
      student: foundStudent,
    };
  };

  const updateStudent = async (id: string, data: Partial<RegisteredStudent>): Promise<{ success: boolean; message?: string }> => {
    try {
      // Periksa jika NIM atau username baru sudah terpakai oleh akun lain
      if (data.nim) {
        const cleanNim = data.nim.trim();
        const exist = registeredStudents.some((s) => s.id !== id && s.nim.trim() === cleanNim);
        if (exist) {
          return { success: false, message: 'NIM tersebut sudah terdaftar pada akun lain.' };
        }
      }

      if (data.username) {
        const cleanUsername = data.username.toLowerCase().trim();
        const exist = registeredStudents.some((s) => s.id !== id && s.username.toLowerCase().trim() === cleanUsername);
        if (exist) {
          return { success: false, message: 'Username tersebut sudah digunakan oleh akun lain.' };
        }
      }

      const updated = registeredStudents.map((s) => {
        if (s.id === id) {
          return {
            ...s,
            ...data,
            name: data.name !== undefined ? data.name.trim() : s.name,
            nim: data.nim !== undefined ? data.nim.trim() : s.nim,
            username: data.username !== undefined ? data.username.toLowerCase().trim() : s.username,
          };
        }
        return s;
      });

      setRegisteredStudents(updated);
      await AsyncStorage.setItem(STORAGE_KEY_AUTH, JSON.stringify(updated));

      // Jika user yang diubah sedang login, update juga currentStudent
      if (currentStudent && currentStudent.id === id) {
        const updatedCurrent = updated.find((s) => s.id === id) || null;
        if (updatedCurrent) {
          await updateCurrentStudent(updatedCurrent);
        }
      }

      return { success: true };
    } catch (e) {
      return { success: false, message: 'Gagal memperbarui data mahasiswa.' };
    }
  };

  const deleteStudent = async (id: string): Promise<{ success: boolean; message?: string }> => {
    try {
      const filtered = registeredStudents.filter((s) => s.id !== id);
      setRegisteredStudents(filtered);
      await AsyncStorage.setItem(STORAGE_KEY_AUTH, JSON.stringify(filtered));

      // Jika user yang dihapus sedang login, logout
      if (currentStudent && currentStudent.id === id) {
        await logout();
      }

      return { success: true };
    } catch (e) {
      return { success: false, message: 'Gagal menghapus akun mahasiswa.' };
    }
  };

  const clearAllRegisteredStudents = async () => {
    try {
      const defaultOnly = INITIAL_REGISTERED_STUDENTS;
      setRegisteredStudents(defaultOnly);
      await AsyncStorage.setItem(STORAGE_KEY_AUTH, JSON.stringify(defaultOnly));
      if (currentStudent && currentStudent.role !== 'bendahara') {
        await logout();
      }
    } catch (e) {
      console.error('Gagal mereset daftar mahasiswa:', e);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        registeredStudents,
        currentStudent,
        hasBendaharaRegistered,
        registerStudent,
        loginStudent,
        updateStudent,
        deleteStudent,
        clearAllRegisteredStudents,
        resetBendaharaAccount,
        setCurrentStudent: updateCurrentStudent,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
