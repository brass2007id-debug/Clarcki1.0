# Security Specification — Clínica Aura

## Data Invariants
1. **PII Isolation**: `/users/{userId}` and `/appointments/{appointmentId}` contain patient PII (`patientName`, `patientEmail`, `phone`) and may ONLY be read or listed by `ownerId == request.auth.uid`.
2. **Double-Booking Prevention without PII Leakage**: `/bookedSlots/{slotId}` stores only `{ ownerId, doctorId, date, time, appointmentId, createdAt }`. Signed-in patients can query `/bookedSlots` to check availability, but only the slot owner can delete their own slot.
3. **Immutable Ownership & Creation Time**: `ownerId` and `createdAt` cannot be modified after creation.
4. **Terminal State Locking**: Once an appointment reaches `status == 'cancelada'`, no further updates are permitted.
5. **Server Timestamps Only**: `createdAt` and `updatedAt` must equal `request.time`.
6. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated read on `/appointments/{id}` -> PERMISSION_DENIED.
2. Cross-user `get` on another patient's `/appointments/{id}` -> PERMISSION_DENIED.
3. Unscoped `list` on `/appointments` without `ownerId == request.auth.uid` -> PERMISSION_DENIED.
4. Shadow field injection (`isAdmin: true`) in `/users/{uid}` or `/appointments/{id}` -> PERMISSION_DENIED.
5. Identity spoofing (`ownerId: "victim_uid"`) during appointment creation -> PERMISSION_DENIED.
6. Unverified email write (`email_verified: false`) -> PERMISSION_DENIED.
7. Invalid document ID (`../bad/id` or > 128 chars) -> PERMISSION_DENIED.
8. Client-forged `createdAt` timestamp (`createdAt != request.time`) -> PERMISSION_DENIED.
9. Reopening a cancelled appointment (`cancelada` -> `confirmada`) -> PERMISSION_DENIED.
10. Overwriting `ownerId` or `reason` during reschedule update -> PERMISSION_DENIED.
11. Deleting another user's `/bookedSlots/{slotId}` -> PERMISSION_DENIED.
12. Invalid `doctorId` outside allowed catalog enum -> PERMISSION_DENIED.
