# Security Specification (`security_spec.md`) — UsahaKu

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every user document lives under `/users/{userId}/...` where either `userId == request.auth.uid` (for admin or standard registration) or an active `/accessGrants/{request.auth.uid}` issued from an Admin-reset replacement ID explicitly sets `workspaceUid == userId`, and `data.ownerId == userId`. No cross-user reads or writes are permitted.
2. **Path ID Hardening**: All document IDs (`userId`, `productId`, `saleId`, `customerId`, `supplierId`, `purchaseId`, `historyId`, `recordId`, `entryId`, `orderId`, `noteId`) must match `^[a-zA-Z0-9_\-]+$` with length `1..128`, and registration IDs (`regId`) must match `^[A-Z0-9_\-]+$` with length `4..64`.
3. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` cannot be modified after creation. `createdAt == request.time` on creation and `updatedAt == request.time` on creation/update.
4. **No Ghost Fields**: Every `create` validates exact required and allowed key sets (`hasAll` + `hasOnly`). Every `update` validates `isValid[Entity](incoming())` and restricts `affectedKeys().hasOnly(...)` per action.
5. **Terminal State Locking**: Cancelled sales (`status == 'dibatalkan'`) and cancelled orders (`status == 'dibatalkan'`) cannot be mutated after cancellation.
6. **Bounded Arrays, Strings, URLs & Numbers**: Strings have explicit `.size()` bounds; arrays (`items`, `produkDisediakan`) are bounded to `.size() <= 50`; `avatarUrl` only permits empty string, `avatar:<character>:<theme>` presets, `https://` URLs (`<= 500` chars, no `@` userinfo or private hosts), or compressed raster `data:image/(png|jpeg|jpg|webp);base64,...` strings (`<= 120000` chars); numeric fields reject `NaN`, `Infinity`, negative values, and overflows (`<= 10^13` currency / `<= 10^9` quantities).
7. **Atomic Registration Activation & Workspace Integrity**: Activating a `pending` `/registrations/{regId}` enforces `incoming().plan == source.plan`, `claimedByUid == userId`, `passwordSet == true`, synchronous `/accessGrants/{userId}` creation via `getAfter`/`existsAfter`, strict matching of `accessGrants/{userId}.workspaceUid` against the Admin-issued `registrations/{regId}.workspaceUid` (defaulting strictly to `userId` when empty), and prevents non-admins from mutating `resetVersion` or `workspaceUid`.
8. **Single-Claim Admin Bootstrap & Zero Public Admin Config**: `/admins/{userId}` and `/adminConfig/setup` can be created ONLY once when `!exists(/adminConfig/setup)`, never read by non-admins, and never deleted.
9. **Anti-Enumeration**: `registrations/{regId}` denies `get` when `resource == null` or when `claimedByUid` belongs to another UID, and restricts `list` strictly to `isAdmin()`.

## 2. Adversarial Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Read/Write**: `request.auth == null` reading `/users/u1/products/p1` or `/registrations/REG-1234` -> DENIED.
2. **Cross-User Access**: User `u2` reading or writing `/users/u1/sales/s1` -> DENIED.
3. **Identity Spoofing**: User `u1` creating `/users/u1/products/p1` with `ownerId: "u2"` -> DENIED.
4. **Shadow / Ghost Field Injection**: Creating a `Product` or `RegistrationRecord` with an extra `isAdmin: true` field -> DENIED (`hasOnly` rejects).
5. **Client Timestamp Forgery**: Creating a `Sale` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> DENIED.
6. **Immutable Field Tampering**: Updating `Product.createdAt` or `Product.ownerId` -> DENIED.
7. **ID Poisoning**: Creating a document with ID `../../../etc/passwd` or 500-char string -> DENIED (`isValidId`).
8. **String Resource Exhaustion**: Creating a `Product` with `nama` > 150 chars, `catatan` > 300 chars, or a `Note` with `isi` > 250000 chars -> DENIED.
9. **Terminal State Bypass**: Updating a `Sale` whose `existing().status == 'dibatalkan'` -> DENIED.
10. **Orphaned StockHistory**: Creating a `StockHistory` referencing a non-existent `productId` -> DENIED (`existsAfter`).
11. **Blanket List Scraping**: Listing `/users/u1/customers`, `/registrations`, `/admins`, `/adminConfig`, or `/accessGrants` as a non-admin user -> DENIED.
12. **Unregistered / Revoked Workspace Access**: Signed-in user without an active `/accessGrants/{uid}` (or with `status == 'revoked'`) listing or writing `/users/{uid}/customers` -> DENIED.
13. **Registration Stealing / Re-Claiming**: User `u2` claiming `/registrations/REG1` whose `status == 'active'` or `claimedByUid == 'u1'` -> DENIED.
14. **Self-Granted Access / Plan Escalation**: User with a `personal` registration creating `/accessGrants/{uid}` with `plan: 'pro'` or `grantedBy: 'admin'` -> DENIED.
15. **Second Admin Hijack**: Any user attempting to create `/admins/{uid}` or `/adminConfig/setup` after `/adminConfig/setup` already exists -> DENIED.
16. **Unsafe Avatar Scheme**: Updating `profile.avatarUrl` to `javascript:alert(1)` or `data:text/html,...` -> DENIED (`isSafeAvatarUrl`).
17. **Reset Workspace Hijack**: User `u2` registering a standard registration ID (`workspaceUid: ''`) and setting `/accessGrants/u2.workspaceUid = 'u1'`, or updating `/accessGrants/u2.workspaceUid` directly -> DENIED.
