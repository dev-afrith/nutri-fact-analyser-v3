# NutriFact Analyzer Firestore Security Specification

## 1. Data Invariants
1. **Strict Owner Isolation & Email Verification**: Every user profile (`/users/{userId}`) and private subcollection (`/foodLogs`, `/waterLogs`, `/chatMessages`) is readable and writable **only** by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`). No blanket `isSignedIn()` reads are permitted anywhere.
2. **Master Gate Relational Integrity**: Subcollection writes (`foodLogs`, `waterLogs`, `chatMessages`) require the parent `/users/{userId}` document to exist via `exists(/databases/$(database)/documents/users/$(userId))`.
3. **Immutable Ownership & Temporal Integrity**: `uid` and `createdAt` cannot be spoofed or altered after creation; `createdAt` and `updatedAt` are validated against server `request.time`.
4. **Bounded Strings, Lists & Numeric Ranges**: Every string field enforces `.size()`, arrays are capped (`foodPreferences <= 25`, `allergies <= 30`) with element-type checks, and document IDs match `^[a-zA-Z0-9_\\-]+$`.
5. **Anti-Update-Gap**: All `create` writes enforce strict `hasAll` + `hasOnly`, and all `update` writes validate both `isValid*` helpers and `affectedKeys().hasOnly(...)`.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read/write to `/users/{uid}`.
2. Cross-user read/list/write to `/users/{otherUid}/foodLogs/{logId}`.
3. Unverified email write (`email_verified == false`).
4. UID spoofing (`incoming().uid != request.auth.uid`).
5. Shadow/ghost field injection (`isAdmin: true`, `role: 'superadmin'`).
6. Oversized document ID (`> 128` chars or invalid path chars).
7. Oversized profile name (`> 80` chars) or chat text (`> 6000` chars).
8. Unbounded allergy array (`> 30` elements) or non-string element injection.
9. Client-forged `createdAt` or `updatedAt` timestamp (`!= request.time`).
10. Updating immutable `uid` or `createdAt` fields on `/users/{uid}`.
11. Orphaned `foodLogs` write when parent `/users/{uid}` does not exist.
12. Invalid date format on `waterLogs/{dateKey}` or out-of-range water intake (`ml < 0 || ml > 20000`).
