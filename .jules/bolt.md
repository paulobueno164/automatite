
## 2025-05-15 - [CRM Phone Lookup Optimization]
**Learning:** Using Prisma's `findMany` followed by an in-memory `.find()` causes O(N) performance and high memory usage, even when the underlying database field is indexed. Direct database queries (`findFirst`) are essential for scalability.
**Action:** Always prefer direct database lookups over loading collections into memory for filtering, especially for unique or semi-unique identifiers like phone numbers.

## 2025-05-20 - [Lazy Loading Integrations in Execution Context]
**Learning:** Pre-loading and decrypting all user integrations (AES-256-GCM) at the start of every automation run adds significant overhead, especially for flows that only use internal or AI actions. Moving to a lazy-loading pattern in the `EngineContext` avoids unnecessary DB queries and CPU-intensive decryption.
**Action:** Use a getter function in execution contexts to fetch external credentials only when an action requires them.

## 2025-05-22 - [N+1 Query Optimization in Execution Engine]
**Learning:** Batch processes (like the cron scheduler) and complex assistant tools often suffer from N+1 query patterns when they call generic execution functions that perform their own DB lookups. Hydrating relations like `user` at the top level and passing them down significantly reduces DB round-trips.
**Action:** Extend core functions (e.g., `runAutomation`) to accept optional pre-hydrated objects and update callers to pre-fetch these dependencies using Prisma's `include`.
