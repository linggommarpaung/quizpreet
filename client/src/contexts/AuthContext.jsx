// client/src/contexts/AuthContext.jsx

import React, { useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth, db, storage } from '../config/firebaseConfig';
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH, sanitizeUsernameInput } from '../constants/username';
import { isValidLearningLevel, saveLocalLearningLevel } from '../constants/learningLevel';
import { fetchSystemControlsOnce } from '../services/appSettingsService';
import {
  GoogleAuthProvider,
  EmailAuthProvider,
  signInWithPopup,
  signOut as firebaseSignout,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  fetchSignInMethodsForEmail,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  updateProfile,
  deleteUser,
} from 'firebase/auth';
import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
  listAll,
  deleteObject,
} from 'firebase/storage';
import {
  doc,
  setDoc,
  getDoc,
  serverTimestamp,
  updateDoc,
  collection,
  query,
  where,
  getDocs,
  deleteDoc,
  orderBy,
  limit,
} from 'firebase/firestore';
import toast from 'react-hot-toast';

const AuthContext = React.createContext();

export function useAuth() {
  return useContext(AuthContext);
}

// Membuat username unik dari 1 kata pertama nama lengkap + angka acak (maks 15 karakter)
const generateBaseUsername = (fullName = '', email = '') => {
  const source = (fullName || email.split('@')[0] || 'user').trim();
  const maxPrefixLen = Math.max(1, USERNAME_MAX_LENGTH - 4);
  const firstWord = source
    .split(/\s+/)[0]
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, maxPrefixLen);
  const prefix = firstWord || 'user';
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}${digits}`.slice(0, USERNAME_MAX_LENGTH);
};

const generateUniqueUsername = async (fullName, email) => {
  const usersRef = collection(db, 'users');
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generateBaseUsername(fullName, email);
    try {
      const snap = await getDocs(query(usersRef, where('username', '==', candidate), limit(1)));
      if (snap.empty) return candidate;
    } catch {
      return candidate;
    }
  }
  const suffix = Date.now().toString().slice(-3);
  const fallbackBase = generateBaseUsername(fullName, email).slice(0, USERNAME_MAX_LENGTH - suffix.length);
  return `${fallbackBase}${suffix}`;
};

// Mengambil nama lengkap dari bagian sebelum '@' pada email (mis. budi.santoso@... -> Budi Santoso)
const getNameFromEmail = (email = '') => {
  const localPart = (email || '').split('@')[0] || '';
  const cleaned = localPart.replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Pelajar';
  return cleaned
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

const isGoogleAccount = (user) =>
  Boolean(user?.providerData?.some((provider) => provider?.providerId === 'google.com'));

const isUserAccountVerified = (user, forceVerified = false) =>
  Boolean(forceVerified || user?.emailVerified || isGoogleAccount(user));

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const inFlightUserDocsRef = useRef(new Map());
  const navigate = useNavigate();

  // Sinkronisasi level pengguna berdasarkan streak
  const syncUserLevel = useCallback(async (user, userData) => {
    const currentStreak = userData.streak || 0;
    const currentLevel = userData.level || 1;
    const calculatedLevel = Math.floor(currentStreak / 100) + 1;

    if (currentLevel !== calculatedLevel) {
      const userDocRef = doc(db, 'users', user.uid);
      try {
        await updateDoc(userDocRef, { level: calculatedLevel });
        return { ...userData, level: calculatedLevel };
      } catch (error) {
        console.error('Gagal menyinkronkan level pengguna:', error);
        return userData;
      }
    }
    return userData;
  }, []);

  // Buat atau perbarui dokumen pengguna sesuai skema terbaru di Firestore `users/{uid}`
  const handleUserDocument = useCallback(async (user, fullName = null, options = {}) => {
    if (!user) return null;

    // Cegah pembuatan dokumen ganda saat onAuthStateChanged & signInWithGoogle berjalan bersamaan
    const existingPromise = inFlightUserDocsRef.current.get(user.uid);
    if (existingPromise) {
      return existingPromise;
    }

    const { forceVerified = false } = options;
    const isGoogle = isGoogleAccount(user);
    const verified = isUserAccountVerified(user, forceVerified);

    const task = (async () => {
      const userDocRef = doc(db, 'users', user.uid);
      const userDoc = await getDoc(userDocRef);

      if (!userDoc.exists()) {
        // Cegah pendaftaran pengguna baru bila Admin menonaktifkan pendaftaran
        const sysControls = await fetchSystemControlsOnce();
        if (!sysControls.allowRegistration) {
          try {
            await firebaseSignout(auth);
          } catch {
            // Abaikan bila sesi sudah bersih
          }
          return { _registrationClosed: true };
        }

        // Khusus login Google, nama lengkap & username diambil dari email sesuai ketentuan
        const resolvedName = (
          isGoogle
            ? getNameFromEmail(user.email)
            : fullName || user.displayName || getNameFromEmail(user.email)
        ).trim();
        const username = await generateUniqueUsername(resolvedName, user.email);
        const photoURL =
          user.photoURL ||
          `https://ui-avatars.com/api/?name=${encodeURIComponent(resolvedName)}&background=1d90f5&color=fff`;

        const initialData = {
          uid: user.uid,
          name: resolvedName,
          username,
          email: user.email,
          emailVerified: verified,
          photoURL,
          activeBorder: 'default',
          ownedBorders: ['default'],
          createdAt: serverTimestamp(),
          role: 'regular',
          exp: 0,
          koin: 0,
          level: 1,
          likes: 0,
          score: 0,
          streak: 0,
          bio: '',
          tags: [],
          showFollowCounts: false,
          followersCount: 0,
          followingCount: 0,
          isOnline: verified,
          surveyCompleted: false,
        };

        try {
          await setDoc(userDocRef, initialData);
          if (isGoogle && auth.currentUser) {
            updateProfile(auth.currentUser, { displayName: resolvedName }).catch(() => {});
          }
          return { ...initialData, _isNewUser: true };
        } catch (error) {
          console.error('Gagal membuat dokumen pengguna:', error);
          toast.error('Gagal menyimpan data pengguna.');
          return null;
        }
      } else {
        const existingData = userDoc.data();
        const updates = {
          emailVerified: verified,
          isOnline: verified,
        };
        // Migrasi halus jika dokumen lama masih memakai displayName tanpa field name
        if (!existingData.name) {
          updates.name =
            existingData.displayName ||
            (isGoogle ? getNameFromEmail(user.email) : user.displayName || getNameFromEmail(user.email));
        }
        if (!existingData.activeBorder) {
          updates.activeBorder = 'default';
        }
        if (!Array.isArray(existingData.ownedBorders)) {
          updates.ownedBorders = ['default'];
        }
        await updateDoc(userDocRef, updates);
        return { ...existingData, ...updates, _isNewUser: false };
      }
    })();

    inFlightUserDocsRef.current.set(user.uid, task);
    try {
      return await task;
    } finally {
      inFlightUserDocsRef.current.delete(user.uid);
    }
  }, []);

  const refreshUserData = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    const userDocRef = doc(db, 'users', user.uid);
    const userDoc = await getDoc(userDocRef);
    if (userDoc.exists()) {
      const userData = userDoc.data();
      const syncedUserData = await syncUserLevel(user, userData);
      setCurrentUser({
        ...user,
        ...syncedUserData,
        name: syncedUserData.name || syncedUserData.displayName || user.displayName || '',
      });
    }
  }, [syncUserLevel]);

  const signOut = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (uid) {
      updateDoc(doc(db, 'users', uid), {
        isOnline: false,
        lastSeen: serverTimestamp(),
      }).catch(() => {});
    }
    try {
      await firebaseSignout(auth);
      setCurrentUser(null);
      setIsEmailVerified(false);
      navigate('/');
      toast.success('Anda berhasil keluar.');
    } catch {
      toast.error('Gagal keluar.');
    }
  }, [navigate]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          await user.reload();
        } catch (reloadErr) {
          console.warn('Gagal reload status auth:', reloadErr?.code || reloadErr?.message);
        }

        const userDocRef = doc(db, 'users', user.uid);
        let userDoc;
        try {
          userDoc = await getDoc(userDocRef);
        } catch (error) {
          console.error('Gagal mengambil dokumen pengguna:', error);
          setLoading(false);
          return;
        }

        if (isUserAccountVerified(user)) {
          setIsEmailVerified(true);
          let userData;
          if (userDoc.exists()) {
            userData = userDoc.data();
            if (!userData.emailVerified) {
              updateDoc(userDocRef, { emailVerified: true, isOnline: true }).catch(() => {});
              userData = { ...userData, emailVerified: true, isOnline: true };
            }
          } else {
            const savedData = await handleUserDocument(user, null, {
              forceVerified: isGoogleAccount(user),
            });
            if (savedData?._registrationClosed) {
              setCurrentUser(null);
              setIsEmailVerified(false);
              setLoading(false);
              return;
            }
            userData = savedData || (await getDoc(userDocRef)).data() || {};
          }

          const syncedUserData = await syncUserLevel(user, userData);
          setCurrentUser({
            ...user,
            ...syncedUserData,
            emailVerified: true,
            name:
              syncedUserData.name ||
              syncedUserData.displayName ||
              (isGoogleAccount(user) ? getNameFromEmail(user.email) : user.displayName || ''),
          });
        } else {
          setIsEmailVerified(false);
          setCurrentUser(user);
        }
      } else {
        setCurrentUser(null);
        setIsEmailVerified(false);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [handleUserDocument, syncUserLevel]);

  // Cek ulang apakah email sudah diverifikasi saat pengguna menekan tombol "Lanjut"
  const checkEmailVerification = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return false;
    try {
      await user.reload();
      if (!auth.currentUser?.emailVerified) {
        return false;
      }

      const verifiedUser = auth.currentUser;
      const userData = await handleUserDocument(verifiedUser);
      const finalData = userData || {};
      setIsEmailVerified(true);
      setCurrentUser({
        ...verifiedUser,
        ...finalData,
        name: finalData.name || finalData.displayName || verifiedUser.displayName || '',
      });
      navigate('/dashboard');
      return true;
    } catch (error) {
      console.error('Gagal memeriksa status verifikasi email:', error);
      toast.error('Gagal memeriksa status verifikasi. Coba lagi.');
      return false;
    }
  }, [handleUserDocument, navigate]);

  const updateUserProfile = useCallback(
    async ({ name, username, bio, tags }) => {
      if (!currentUser) throw new Error('Tidak ada pengguna yang login.');
      const trimmedName = (name ?? currentUser.name ?? '').trim();
      const trimmedUsername = sanitizeUsernameInput(username ?? currentUser.username ?? '');

      if (trimmedUsername.length < USERNAME_MIN_LENGTH) {
        const error = new Error(`Username minimal ${USERNAME_MIN_LENGTH} karakter.`);
        toast.error(error.message);
        throw error;
      }

      if (trimmedUsername && trimmedUsername !== (currentUser.username || '').toLowerCase()) {
        const usersRef = collection(db, 'users');
        const q = query(usersRef, where('username', '==', trimmedUsername));
        const querySnapshot = await getDocs(q);
        const takenByOther = querySnapshot.docs.some((docSnap) => docSnap.id !== currentUser.uid);
        if (takenByOther) {
          const error = new Error('Username sudah digunakan.');
          toast.error(error.message);
          throw error;
        }
      }

      const payload = {
        name: trimmedName,
        username: trimmedUsername,
      };
      if (typeof bio === 'string') {
        payload.bio = bio.trim().slice(0, 160);
      }
      if (Array.isArray(tags)) {
        payload.tags = tags.filter((t) => typeof t === 'string' && t.trim()).slice(0, 3);
      }

      const userDocRef = doc(db, 'users', currentUser.uid);
      await updateDoc(userDocRef, payload);
      if (auth.currentUser) {
        await updateProfile(auth.currentUser, { displayName: trimmedName });
      }
      await refreshUserData();
    },
    [currentUser, refreshUserData]
  );

  const updateLearningLevel = useCallback(
    async (nextLevel) => {
      if (!isValidLearningLevel(nextLevel)) return;
      const cleanLevel = String(nextLevel).trim().toLowerCase();
      saveLocalLearningLevel(currentUser?.uid, cleanLevel);
      setCurrentUser((prev) => (prev ? { ...prev, learningLevel: cleanLevel } : prev));
      if (!currentUser?.uid) return;
      try {
        await updateDoc(doc(db, 'users', currentUser.uid), { learningLevel: cleanLevel });
      } catch (error) {
        console.warn('Jalur belajar tersimpan lokal, gagal sinkron ke Firestore:', error?.message || error);
      }
    },
    [currentUser?.uid]
  );

  const updateProfilePicture = useCallback(
    async (file, onProgress) => {
      if (!currentUser) throw new Error('Tidak ada pengguna yang login.');
      const fileRef = ref(storage, `avatars/${currentUser.uid}/${file.name}`);
      const uploadTask = uploadBytesResumable(fileRef, file);

      return new Promise((resolve, reject) => {
        uploadTask.on(
          'state_changed',
          (snapshot) => {
            const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
            if (onProgress) onProgress(progress);
          },
          (error) => {
            console.error('Upload gagal:', error);
            reject(error);
          },
          async () => {
            const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
            await updateProfile(auth.currentUser, { photoURL: downloadURL });
            const userDocRef = doc(db, 'users', currentUser.uid);
            await updateDoc(userDocRef, { photoURL: downloadURL });
            await refreshUserData();
            resolve();
          }
        );
      });
    },
    [currentUser, refreshUserData]
  );

  const getLeaderboardData = useCallback(async () => {
    const usersRef = collection(db, 'users');
    const q = query(usersRef, orderBy('score', 'desc'), limit(100));
    try {
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
    } catch (error) {
      console.error('Error getting leaderboard data: ', error);
      toast.error('Gagal mengambil data papan peringkat.');
      return [];
    }
  }, []);

  const value = useMemo(
    () => ({
      currentUser,
      authProviders: (auth.currentUser?.providerData || []).map((p) => p.providerId),
      loading,
      isEmailVerified,
      refreshUserData,
      checkEmailVerification,
      signOut,
      updateUserProfile,
      updateLearningLevel,
      updateProfilePicture,
      getLeaderboardData,
      updateUserData: async (uid, data) => {
        const userDocRef = doc(db, 'users', uid);
        try {
          await updateDoc(userDocRef, data);
          await refreshUserData();
        } catch (error) {
          console.error('Gagal memperbarui data pengguna:', error);
          toast.error('Gagal memperbarui data pengguna.');
        }
      },
      resendVerificationEmail: async () => {
        if (auth.currentUser) {
          try {
            await sendEmailVerification(auth.currentUser);
            toast.success('Email verifikasi baru telah dikirim!');
          } catch {
            toast.error('Gagal mengirim ulang email verifikasi. Tunggu sebentar lalu coba lagi.');
          }
        }
      },
      signUpWithEmail: async (email, password, fullName) => {
        try {
          const sysControls = await fetchSystemControlsOnce();
          if (!sysControls.allowRegistration) {
            return { status: 'registration_closed' };
          }
          const cleanName = fullName.trim();
          const userCredential = await createUserWithEmailAndPassword(auth, email, password);
          const user = userCredential.user;
          await updateProfile(user, { displayName: cleanName });
          await handleUserDocument(user, cleanName);
          await sendEmailVerification(user);
          setIsEmailVerified(false);
          setCurrentUser(user);
          toast.success('Email verifikasi telah dikirim! Cek kotak masuk kamu.');
          return { status: 'verify_sent', email: user.email };
        } catch (error) {
          if (error.code === 'auth/email-already-in-use') {
            toast.error('Email ini sudah terdaftar. Silakan login.');
          } else {
            toast.error(error.message || 'Gagal mendaftar.');
          }
          return { status: 'error', error };
        }
      },
      signInWithEmail: async (email, password) => {
        try {
          const userCredential = await signInWithEmailAndPassword(auth, email, password);
          const user = userCredential.user;
          await user.reload();

          if (!auth.currentUser?.emailVerified) {
            setIsEmailVerified(false);
            setCurrentUser(auth.currentUser || user);
            return { status: 'unverified', email: user.email };
          }

          await handleUserDocument(auth.currentUser);
          await refreshUserData();
          setIsEmailVerified(true);
          navigate('/dashboard');
          return { status: 'verified' };
        } catch {
          toast.error('Email atau password salah.');
          return { status: 'error' };
        }
      },
      signInWithGoogle: async () => {
        try {
          const googleProvider = new GoogleAuthProvider();
          googleProvider.setCustomParameters({ prompt: 'select_account' });
          const result = await signInWithPopup(auth, googleProvider);
          const user = result.user;

          const emailDerivedName = getNameFromEmail(user.email);
          const savedData = await handleUserDocument(user, emailDerivedName, {
            forceVerified: true,
          });
          if (savedData?._registrationClosed) {
            setCurrentUser(null);
            setIsEmailVerified(false);
            return { status: 'registration_closed' };
          }
          const isNewUser = Boolean(savedData?._isNewUser);
          const cleanSavedData = savedData ? { ...savedData } : {};
          delete cleanSavedData._isNewUser;

          setIsEmailVerified(true);
          setCurrentUser({
            ...user,
            ...cleanSavedData,
            emailVerified: true,
            isOnline: true,
            name: cleanSavedData.name || emailDerivedName,
          });

          const greetLabel = cleanSavedData.username || cleanSavedData.name || emailDerivedName;
          if (isNewUser) {
            toast.success(`Selamat datang, ${greetLabel}!`);
          } else {
            toast.success(`Selamat datang kembali, ${greetLabel}!`);
          }
          navigate('/dashboard');
          return { status: 'verified', isNewUser };
        } catch (error) {
          if (error.code === 'auth/account-exists-with-different-credential') {
            const email = error.customData?.email;
            const credential = GoogleAuthProvider.credentialFromError(error);
            if (email && credential) {
              const methods = await fetchSignInMethodsForEmail(auth, email);
              if (methods[0] === 'password') {
                toast.error('Email ini sudah terdaftar dengan password. Silakan login dengan email & password.');
                return;
              }
            }
            toast.error('Email ini sudah terdaftar dengan metode login lain.');
          } else if (error.code === 'auth/popup-blocked') {
            toast.error('Popup Google diblokir browser. Izinkan popup untuk melanjutkan.');
          } else if (error.code === 'auth/unauthorized-domain') {
            toast.error('Domain ini belum diizinkan di Firebase Console (Authorized Domains).');
          } else if (error.code === 'auth/operation-not-allowed') {
            toast.error('Login Google belum diaktifkan di Firebase Console.');
          } else if (
            error.code !== 'auth/popup-closed-by-user' &&
            error.code !== 'auth/cancelled-popup-request'
          ) {
            console.error('Google Sign-In error:', error);
            toast.error('Gagal masuk dengan Google.');
          }
        }
      },
      sendPasswordReset: async (email) => {
        try {
          await sendPasswordResetEmail(auth, email);
          toast.success('Link reset password telah dikirim ke email Anda.');
        } catch {
          toast.error('Gagal mengirim email reset.');
        }
      },
      deleteAccount: async ({ password = '' } = {}) => {
        const user = auth.currentUser;
        if (!user) throw new Error('Pengguna tidak ditemukan.');
        const providers = (user.providerData || []).map((p) => p.providerId);
        const hasPassword = providers.includes('password');
        const hasGoogle = providers.includes('google.com');

        try {
          // 1. Verifikasi ulang identitas terlebih dahulu agar tidak menghapus dokumen Firestore bila sesi kedaluwarsa
          if (password && hasPassword) {
            const credential = EmailAuthProvider.credential(user.email, password);
            await reauthenticateWithCredential(user, credential);
          } else if (hasGoogle) {
            await reauthenticateWithPopup(user, new GoogleAuthProvider());
          } else if (hasPassword) {
            const missingPasswordErr = new Error('Masukkan kata sandi Anda untuk konfirmasi.');
            missingPasswordErr.code = 'custom/missing-password';
            throw missingPasswordErr;
          }

          // 2. Bersihkan foto profil di Storage (best-effort agar tidak memblokir penghapusan akun)
          try {
            const userStorageRef = ref(storage, `avatars/${user.uid}`);
            const listResult = await listAll(userStorageRef);
            const deletePromises = listResult.items.map((itemRef) => deleteObject(itemRef));
            await Promise.all(deletePromises);
          } catch (storageErr) {
            console.warn('Gagal membersihkan foto profil saat hapus akun:', storageErr?.code || storageErr?.message);
          }

          // 3. Hapus dokumen Firestore lalu hapus akun Auth
          await deleteDoc(doc(db, 'users', user.uid));
          await deleteUser(user);
          navigate('/');
          toast.success('Akun Anda telah dihapus.');
        } catch (error) {
          console.error('Gagal menghapus akun:', error);
          if (error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
            toast.error('Kata sandi salah. Akun tidak dihapus.');
          } else if (error.code === 'custom/missing-password') {
            toast.error(error.message);
          } else if (error.code === 'auth/popup-closed-by-user' || error.code === 'auth/cancelled-popup-request') {
            toast.error('Verifikasi ulang dibatalkan. Akun tidak dihapus.');
          } else if (error.code === 'auth/requires-recent-login') {
            toast.error('Sesi terlalu lama. Silakan keluar, login ulang, lalu coba hapus akun lagi.');
          } else if (error.code === 'permission-denied') {
            toast.error('Izin Firestore ditolak. Pastikan aturan Firestore terbaru sudah di-deploy.');
          } else {
            toast.error('Gagal menghapus akun.');
          }
          throw error;
        }
      },
    }),
    [
      currentUser,
      loading,
      isEmailVerified,
      refreshUserData,
      checkEmailVerification,
      signOut,
      handleUserDocument,
      navigate,
      updateUserProfile,
      updateLearningLevel,
      updateProfilePicture,
      getLeaderboardData,
    ]
  );

  return <AuthContext.Provider value={value}>{!loading && children}</AuthContext.Provider>;
}
