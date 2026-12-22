# Security Specification — École du Saint-Esprit

## 1. Data Invariants
1. Every document lives strictly under `/users/{userId}` and can only be read, queried, created, updated, or deleted by the authenticated owner whose `request.auth.uid == userId` with a verified email token (`request.auth.token.email_verified == true`).
2. Cross-user access is impossible on both single-document reads (`get`) and collection queries (`list`).
3. Every `ownerId` (or `uid`) field inside a document must match `request.auth.uid` on creation and remain immutable on update.
4. Every `createdAt` and `updatedAt` timestamp must match `request.time` (server timestamp) and `createdAt` is immutable on update.
5. Every string field is strictly bounded in length matching `firebase-blueprint.json`, every array field is bounded in size (`<= 8` items, first element type-checked), and every document ID matches `^[a-zA-Z0-9_-]+$` (`<= 128` chars).
6. No shadow/unexpected fields are allowed on creation (`keys().hasOnly(...)`) or update (`diff(existing()).affectedKeys().hasOnly(...)`).
7. Subcollection resources (`annotations`, `analyses`, `messages`) verify that the parent document (`books/{bookId}`, `conversations/{conversationId}`) exists and belongs to `request.auth.uid`.
8. Prayer status transitions lock answered prayers from arbitrary mutation except linking a `testimonyId` or reopening explicitly through allowed fields.
9. Reading plan progress (`readingPlans/{planId}`) and day notes/answers (`readingPlanNotes/{noteId}`) keep `planId`/`day`/`ownerId`/`createdAt` immutable, bound `completedDays`/`checkDates` to `<= 366` entries, `days` to `<= 31` entries, and `answers`/`feedbacks` to `<= 6` strings.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Cross-tenant read**: User B attempts `get /users/userA/gratitude/entry1` -> `PERMISSION_DENIED`.
2. **Cross-tenant list**: User B attempts `list /users/userA/prayers` -> `PERMISSION_DENIED`.
3. **Owner spoofing**: User A creates `/users/userA/goals/g1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Shadow field injection on create**: User A creates `/users/userA/goals/g2` with `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Shadow field injection on update**: User A updates `/users/userA/prayers/p1` with `verifiedBySystem: true` -> `PERMISSION_DENIED`.
6. **Client-forged timestamp**: User A creates `/users/userA/testimonies/t1` with `createdAt: "2020-01-01T00:00:00Z"` -> `PERMISSION_DENIED`.
7. **Immutable field tampering**: User A updates `/users/userA/goals/g1` attempting to modify `createdAt` or `ownerId` -> `PERMISSION_DENIED`.
8. **Invalid ID poisoning**: User A creates `/users/userA/goals/bad$id!with*chars` -> `PERMISSION_DENIED`.
9. **Oversized string DoS**: User A creates `/users/userA/gratitude/g1` with `thanks` of 25,000 characters -> `PERMISSION_DENIED`.
10. **Invalid enum value**: User A creates `/users/userA/prayers/p2` with `priority: "critical_override"` -> `PERMISSION_DENIED`.
11. **Unverified email token**: Caller with `email_verified: false` attempts to write `/users/userA/goals/g3` -> `PERMISSION_DENIED`.
12. **Orphaned subcollection write**: User A creates `/users/userA/books/missingBookId/annotations/a1` where parent book does not exist -> `PERMISSION_DENIED`.
