# Halcyon Stadium — Security Specification

## 1. Data Invariants
- Every document under `/users/{userId}`, `/users/{userId}/private/{docId}`, and `/users/{userId}/bookings/{bookingId}` is strictly owned by `userId == request.auth.uid` with `request.auth.token.email_verified == true`.
- Public/PII separation: `email` lives exclusively in `/users/{userId}/private/info` and inside the owner-only `Booking` subcollection; never readable by other users.
- Path IDs (`userId`, `docId`, `bookingId`) must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.
- Bookings enforce strict key allowlisting (`hasAll` + `hasOnly`), bounded `seats` arrays (`1..4` items), positive numeric bounds, immutable `ownerId` / `createdAt` / `reference`, and `request.time` server timestamps.
- Once a booking transitions to terminal state `status: "cancelled"`, no further updates are allowed.
- No collection permits blanket `isSignedIn()` reads or deletes of another user's records.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read** of `/users/alice/bookings/HLC-123456` → `PERMISSION_DENIED`.
2. **Cross-user read** by `bob` of `/users/alice/bookings/HLC-123456` → `PERMISSION_DENIED`.
3. **Cross-user PII read** by `bob` of `/users/alice/private/info` → `PERMISSION_DENIED`.
4. **Unverified email write** creating a booking with `email_verified: false` → `PERMISSION_DENIED`.
5. **Identity spoofing** creating a booking under `/users/alice/bookings/b1` with `ownerId: "bob"` → `PERMISSION_DENIED`.
6. **Shadow ghost field** adding `{ isAdmin: true }` to a `Booking` create payload → `PERMISSION_DENIED`.
7. **ID poisoning** creating `/users/alice/bookings/bad..id..with..spaces` (or >128 chars) → `PERMISSION_DENIED`.
8. **Forged client timestamp** passing `createdAt` different from `request.time` → `PERMISSION_DENIED`.
9. **Array overflow** passing 10 items inside `booking.seats` (`> 4`) → `PERMISSION_DENIED`.
10. **Value poisoning** updating `status` from `"confirmed"` to `"free_vip"` or `total` to `-500` → `PERMISSION_DENIED`.
11. **Terminal state unlock** updating a booking whose existing `status` is `"cancelled"` back to `"confirmed"` → `PERMISSION_DENIED`.
12. **Blanket list scraping** querying `/users/alice/bookings` as `bob` → `PERMISSION_DENIED`.
