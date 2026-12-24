import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type { BookingRecord } from '../types/stadium';

function clampString(value: string, maxLen: number, fallback = ''): string {
  const trimmed = value.trim();
  return (trimmed.length > 0 ? trimmed : fallback).slice(0, maxLen);
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export async function syncUserProfile(user: User): Promise<void> {
  const uid = user.uid;
  const profilePath = `users/${uid}`;
  const profileRef = doc(db, 'users', uid);

  const displayName = clampString(user.displayName || user.email || 'Guest', 120, 'Guest');
  const photoUrl =
    typeof user.photoURL === 'string' && user.photoURL.trim().length > 0
      ? user.photoURL.trim().slice(0, 500)
      : undefined;

  let existingProfile: { displayName?: string; photoUrl?: string } | null = null;
  try {
    const snap = await getDoc(profileRef);
    if (snap.exists()) {
      existingProfile = snap.data() as { displayName?: string; photoUrl?: string };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  try {
    if (!existingProfile) {
      await setDoc(profileRef, {
        uid,
        displayName,
        ...(photoUrl ? { photoUrl } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (
      existingProfile.displayName !== displayName ||
      (photoUrl !== undefined && existingProfile.photoUrl !== photoUrl)
    ) {
      await updateDoc(profileRef, {
        displayName,
        ...(photoUrl ? { photoUrl } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existingProfile ? OperationType.UPDATE : OperationType.CREATE,
      profilePath,
    );
  }

  const email = user.email ? clampString(user.email, 254) : '';
  if (email.length >= 3) {
    const privatePath = `users/${uid}/private/info`;
    const privateRef = doc(db, 'users', uid, 'private', 'info');
    let existingEmail: string | null = null;
    try {
      const snap = await getDoc(privateRef);
      if (snap.exists()) {
        existingEmail = String(snap.data().email ?? '');
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, privatePath);
    }

    try {
      if (existingEmail === null) {
        await setDoc(privateRef, {
          uid,
          email,
          updatedAt: serverTimestamp(),
        });
      } else if (existingEmail !== email) {
        await updateDoc(privateRef, {
          email,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(
        error,
        existingEmail === null ? OperationType.CREATE : OperationType.UPDATE,
        privatePath,
      );
    }
  }
}

export async function loadUserBookings(uid: string): Promise<BookingRecord[]> {
  const path = `users/${uid}/bookings`;
  try {
    const q = query(
      collection(db, 'users', uid, 'bookings'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snapshot = await getDocs(q);
    const results: BookingRecord[] = [];
    for (const docSnap of snapshot.docs) {
      const data = docSnap.data();
      if (data.status === 'cancelled') continue;
      if (!Array.isArray(data.seats) || data.seats.length === 0) continue;
      results.push({
        reference: String(data.reference ?? docSnap.id),
        holderName: String(data.holderName ?? ''),
        holderEmail: String(data.holderEmail ?? ''),
        sectionNumber: String(data.sectionNumber ?? ''),
        sectionLabel: String(data.sectionLabel ?? ''),
        priceBandLabel: String(data.priceBandLabel ?? ''),
        pricePerSeat: Number(data.pricePerSeat ?? 0),
        seats: data.seats.map((s: { id: string; row: number; seatNumber: number }) => ({
          id: String(s.id),
          row: Number(s.row),
          seatNumber: Number(s.seatNumber),
        })),
        subtotal: Number(data.subtotal ?? 0),
        bookingFee: Number(data.bookingFee ?? 0),
        total: Number(data.total ?? 0),
        vipUpgraded: Boolean(data.vipUpgraded),
        purchasedAt: String(data.purchasedAt ?? new Date().toISOString()),
      });
    }
    results.sort((a, b) => a.purchasedAt.localeCompare(b.purchasedAt));
    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserBooking(uid: string, record: BookingRecord): Promise<void> {
  const ref = record.reference.trim().toUpperCase();
  if (!/^HLC-[0-9]{6}$/.test(ref)) {
    throw new Error('Invalid booking reference format.');
  }
  const path = `users/${uid}/bookings/${ref}`;
  const seats = record.seats.slice(0, 4).map((s) => ({
    id: clampString(s.id, 40),
    row: Math.round(clampNumber(s.row, 1, 25)),
    seatNumber: Math.round(clampNumber(s.seatNumber, 1, 30)),
  }));
  if (seats.length === 0) {
    throw new Error('Booking must contain at least one seat.');
  }

  try {
    await setDoc(doc(db, 'users', uid, 'bookings', ref), {
      ownerId: uid,
      reference: ref,
      holderName: clampString(record.holderName, 120, 'Guest'),
      holderEmail: clampString(record.holderEmail, 254, 'guest@example.com'),
      sectionNumber: clampString(record.sectionNumber, 8, '101'),
      sectionLabel: clampString(record.sectionLabel, 80, 'Lower tier'),
      priceBandLabel: clampString(record.priceBandLabel, 40, 'Lower side'),
      pricePerSeat: clampNumber(record.pricePerSeat, 1, 5000),
      seats,
      subtotal: clampNumber(record.subtotal, 0, 20000),
      bookingFee: clampNumber(record.bookingFee, 0, 5000),
      total: clampNumber(record.total, 0, 25000),
      vipUpgraded: Boolean(record.vipUpgraded),
      status: 'confirmed',
      purchasedAt: clampString(record.purchasedAt, 40, new Date().toISOString()),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserBookings(uid: string, references: string[]): Promise<void> {
  for (const ref of references) {
    const cleanRef = ref.trim().toUpperCase();
    if (!/^HLC-[0-9]{6}$/.test(cleanRef)) continue;
    const path = `users/${uid}/bookings/${cleanRef}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'bookings', cleanRef));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }
}
