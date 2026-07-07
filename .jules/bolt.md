
## 2025-05-15 - [CRM Phone Lookup Optimization]
**Learning:** Using Prisma's `findMany` followed by an in-memory `.find()` causes O(N) performance and high memory usage, even when the underlying database field is indexed. Direct database queries (`findFirst`) are essential for scalability.
**Action:** Always prefer direct database lookups over loading collections into memory for filtering, especially for unique or semi-unique identifiers like phone numbers.

## 2025-05-20 - [Lazy Loading Integrations in Execution Context]
**Learning:** Pre-loading and decrypting all user integrations (AES-256-GCM) at the start of every automation run adds significant overhead, especially for flows that only use internal or AI actions. Moving to a lazy-loading pattern in the `EngineContext` avoids unnecessary DB queries and CPU-intensive decryption.
**Action:** Use a getter function in execution contexts to fetch external credentials only when an action requires them.

## 2026-07-07 - [N+1 Query Optimization in Flow Engine]
**Learning:** Batching initial database queries to include relations (e.g., 'include: { user: true }') and passing these hydrated objects to downstream execution functions significantly reduces the number of DB round-trips in loop-based tasks like scheduled automation runs.
**Action:** When iterating over records to trigger actions, pre-fetch all required related data and update execution signatures to accept these pre-fetched objects optionally.
