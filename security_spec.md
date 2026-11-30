# Security Specification (`security_spec.md`) — UsahaKu

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every user document lives under `/users/{userId}/...` where `userId == request.auth.uid`, `email_verified == true`, `hasActiveLicenseAccess() == true` (for both `get` and `list`), and `data.ownerId == request.auth.uid`. No cross-user reads or writes are permitted.
2. **Path ID Hardening**: All document IDs (`userId`, `productId`, `saleId`, `customerId`, `supplierId`, `purchaseId`, `historyId`, `recordId`, `entryId`, `orderId`, `whitelistId`) must match `^[a-zA-Z0-9_\-]+$` with length `1..128` (and license IDs match `^[A-Z0-9_\-]+$` with length `6..64`).
3. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` cannot be modified after creation. `createdAt == request.time` on creation and `updatedAt == request.time` on creation/update.
4. **No Ghost Fields**: Every `create` validates exact required and allowed key sets (`hasAll` + `hasOnly`). Every `update` validates `isValid[Entity](incoming())` and restricts `affectedKeys().hasOnly(...)` per action, including non-admin `accessGrants` re-activation.
5. **Terminal State Locking**: Cancelled sales (`status == 'dibatalkan'`) and cancelled orders (`status == 'dibatalkan'`) cannot be mutated after cancellation.
6. **Bounded Arrays, Strings, URLs & Numbers**: Strings have explicit `.size()` bounds; arrays (`items`, `produkDisediakan`) are bounded to `.size() <= 50`; `avatarUrl` only permits empty string, the bundled default avatar path, or `https?://` URLs; numeric fields reject `NaN`, `Infinity`, negative values, and absurd overflows (`<= 10^13` currency / `<= 10^9` quantities).
7. **Atomic License & Whitelist Plan Integrity**: Claiming a license or whitelist entry enforces `incoming().plan == source.plan`, `claimedByUid == userId` on both documents atomically via `getAfter`, and prevents re-claiming an already-claimed whitelist entry by another UID.
8. **Anti-Enumeration**: `licenses/{licenseId}` and `emailWhitelist/{whitelistId}` deny `get` when `resource == null` so non-admin users cannot probe existence vs claimed status.

## 2. Adversarial Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Read/Write**: `request.auth == null` reading `/users/u1/products/p1` -> DENIED.
2. **Unverified Email Write**: `request.auth.token.email_verified == false` creating a product -> DENIED.
3. **Cross-User Access**: User `u2` reading or writing `/users/u1/sales/s1` -> DENIED.
4. **Identity Spoofing**: User `u1` creating `/users/u1/products/p1` with `ownerId: "u2"` -> DENIED.
5. **Shadow / Ghost Field Injection**: Creating a `Product` with an extra `isAdmin: true` field -> DENIED (`hasOnly` rejects).
6. **Client Timestamp Forgery**: Creating a `Sale` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> DENIED.
7. **Immutable Field Tampering**: Updating `Product.createdAt` or `Product.ownerId` -> DENIED.
8. **ID Poisoning**: Creating a document with ID `../../../etc/passwd` or 500-char string -> DENIED (`isValidId`).
9. **String Resource Exhaustion**: Creating a `Product` with `nama` > 150 chars or `catatan` > 300 chars -> DENIED.
10. **Terminal State Bypass**: Updating a `Sale` whose `existing().status == 'dibatalkan'` -> DENIED.
11. **Orphaned StockHistory**: Creating a `StockHistory` referencing a non-existent `productId` -> DENIED (`existsAfter`).
12. **Blanket List Scraping**: Listing `/users/u1/customers`, `/licenses`, `/emailWhitelist`, or `/accessGrants` as a non-admin user -> DENIED.
13. **Unlicensed / Revoked Workspace List & Write**: Signed-in user without an active `/accessGrants/{uid}` (or with `status == 'revoked'`) listing or writing `/users/{uid}/customers` -> DENIED (`hasActiveLicenseAccess` on both `list` and `write`).
14. **License Stealing / Re-Claiming**: User `u2` claiming `/licenses/CODE1` whose `status == 'active'` or reading `/licenses/CODE1` claimed by `u1` -> DENIED.
15. **Self-Granted Access / Plan Escalation**: User with a `personal` license or whitelist creating `/accessGrants/{uid}` with `plan: 'pro'` or `grantedBy: 'admin'` -> DENIED (`incoming().plan == source.plan`).
16. **Whitelist Hijacking / Unsynced Claim**: User creating `/accessGrants/{uid}` with `grantedBy: 'whitelist'` without atomically updating `/emailWhitelist/{id}.claimedByUid == uid` -> DENIED (`getAfter` check).
17. **Whitelist & License Existence Probing**: Non-admin calling `get` on non-existent `/licenses/GUESS1` or `/emailWhitelist/{hashOfU2}` -> DENIED.
18. **Unsafe Avatar Scheme**: Updating `profile.avatarUrl` to `javascript:alert(1)` or `data:text/html,...` -> DENIED (`isSafeAvatarUrl`).
