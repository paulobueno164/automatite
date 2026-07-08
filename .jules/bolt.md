
## 2025-05-15 - [CRM Phone Lookup Optimization]
**Learning:** Using Prisma's `findMany` followed by an in-memory `.find()` causes O(N) performance and high memory usage, even when the underlying database field is indexed. Direct database queries (`findFirst`) are essential for scalability.
**Action:** Always prefer direct database lookups over loading collections into memory for filtering, especially for unique or semi-unique identifiers like phone numbers.

## 2025-05-20 - [Lazy Loading Integrations in Execution Context]
**Learning:** Pre-loading and decrypting all user integrations (AES-256-GCM) at the start of every automation run adds significant overhead, especially for flows that only use internal or AI actions. Moving to a lazy-loading pattern in the `EngineContext` avoids unnecessary DB queries and CPU-intensive decryption.
**Action:** Use a getter function in execution contexts to fetch external credentials only when an action requires them.

## 2025-05-25 - [Resolving N+1 Query in Batch Scheduling]
**Learning:** Calling a function that performs its own database lookup inside a loop (`runDueSchedules` -> `runAutomation`) creates an N+1 query bottleneck. Hydrating the necessary relations in the initial batch query and passing the objects down eliminates redundant database roundtrips.
**Action:** Design core execution functions to accept optional pre-fetched objects to support both standalone and optimized batch execution paths.
