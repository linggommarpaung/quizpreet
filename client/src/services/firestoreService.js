
// client/src/services/firestoreService.js

import { 
    doc, 
    getDoc, 
    getDocs, 
    collection, 
    writeBatch, 
    query, 
    setDoc,
    where
} from "firebase/firestore";
import { db, isFirebaseConfigured } from "../firebase";
import {
    getDummyUserProgress,
    getDummyDailyPaths,
    saveDummyUnitCompletion
} from "../data/dummyData";

// ... (fungsi-fungsi lain tetap sama)

export const getUserProgress = async (userId) => {
    if (!userId) return null;
    // [DUMMY SEMENTARA] Collection `userProgress` sedang nonaktif di Firestore
    return getDummyUserProgress(userId);
};

export const getAllDailyPaths = async () => {
    // [DUMMY SEMENTARA] Collection `dailyPaths` sedang nonaktif di Firestore
    return getDummyDailyPaths();
};

export const saveUnitCompletion = async (userId, pathId, unitId) => {
    if (!userId || !pathId || !unitId) return;
    // [DUMMY SEMENTARA] Collection `userProgress` sedang nonaktif di Firestore
    saveDummyUnitCompletion(userId, pathId, unitId);
};

export const updateUserData = async (userId, dataToUpdate) => {
    if (!userId) return;
    try {
        const userDocRef = doc(db, "users", userId);
        const batch = writeBatch(db);
        batch.update(userDocRef, dataToUpdate);
        await batch.commit();
    } catch (error) {
        console.error("Error updating user data:", error);
        throw error;
    }
};

export const getAppName = async () => {
    if (!isFirebaseConfigured) {
        return "QuizPride";
    }
    try {
        const docRef = doc(db, "adminSetting", "appDetails");
        const docSnap = await getDoc(docRef);
        return (docSnap.exists() && docSnap.data().appName) ? docSnap.data().appName : "QuizPride";
    } catch (error) {
        console.error("Error getting app name:", error);
        return "QuizPride";
    }
};

export const updateAppName = async (newName) => {
    if (!newName) return;
    try {
        const docRef = doc(db, "adminSetting", "appDetails");
        await setDoc(docRef, { appName: newName }, { merge: true });
    } catch (error) {
        console.error("Error updating app name:", error);
        throw error;
    }
};

export const getUsersByRole = async (role) => {
    try {
        const usersRef = collection(db, "users");
        const q = query(usersRef, where("role", "==", role));
        const querySnapshot = await getDocs(q);
        const users = [];
        querySnapshot.forEach((doc) => {
            users.push({ id: doc.id, ...doc.data() });
        });
        return users;
    } catch (error) {
        console.error("Error getting users by role:", error);
        throw error;
    }
};
