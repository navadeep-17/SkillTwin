/** Original SkillTwin explanations. URLs are further reading, not copied text. */
export type KnowledgeDocument = {
  id: string;
  title: string;
  skillSlug: "python" | "sql" | "javascript" | "rest-api";
  section: string;
  content: string;
  sourceUrl: string;
  sourceAttribution: string;
  contentLicense: string;
  version: string;
};

const original = "Original SkillTwin educational explanation; linked documentation is further reading, not the source of copied text.";
const license = "SkillTwin original content";
const python = "https://docs.python.org/3/tutorial/controlflow.html";
const sql = "https://www.postgresql.org/docs/current/tutorial-sql.html";
const javascript = "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide";
const rest = "https://developer.mozilla.org/en-US/docs/Glossary/REST";

const entries: Array<[string,string,KnowledgeDocument["skillSlug"],string,string,string]> = [
  ["rag-python-functions-v1","Python functions and arguments","python","Functions",
    "A function names a reusable operation. Parameters name inputs; arguments are the values supplied at a call site. A return statement provides a value to the caller, while a function without one returns None. Separate a calculation from printing so the caller can test or reuse its result. Example: def double(x): return x * 2; double(3) returns 6. An exercise is to write a function that converts minutes to seconds and test zero and a positive value.",python],
  ["rag-python-scope-v1","Python local scope","python","Scope",
    "Names assigned inside a function are local to that call unless explicitly declared otherwise. A local name can shadow an outer name without changing the outer value. Prefer passing inputs and returning results over relying on mutable global state. Example: count = 5; def add_one(count): return count + 1; calling add_one(count) yields 6 but the outer count remains 5. When debugging, ask which scope owns a name and whether a returned value was assigned by the caller.",python],
  ["rag-python-iteration-v1","Python iteration and comprehensions","python","Iteration",
    "Use a for loop when a sequence or iterable supplies values one at a time. A list comprehension creates a new list from a concise transformation and optional filter. Example: [n * n for n in range(5) if n % 2 == 0] produces squares of even values. Prefer a regular loop when branching or error handling would make a comprehension hard to read. A loop variable is not a substitute for checking input types and empty collections.",python],
  ["rag-python-errors-v1","Python exceptions and validation","python","Errors",
    "Validate the inputs you control before performing an operation that assumes a particular shape. Catch a narrow exception when you can recover; avoid catching every error and silently returning an invented success value. Example: int(text) can raise ValueError when text is not numeric. A parser can catch ValueError, return an explicit validation failure, and let the caller decide what to display. Tests should cover valid input, empty input and malformed input separately.",python],
  ["rag-sql-select-v1","SQL filtering and selection","sql","SELECT and WHERE",
    "SELECT chooses columns from rows; WHERE filters rows before grouping. Use parameters for user-supplied values rather than concatenating text into SQL. Example: SELECT id, name FROM users WHERE active = true returns only active rows and the requested columns. ORDER BY makes display order explicit; without it, row order is not guaranteed. A useful exercise is to filter orders by status, then sort by creation time and add a bounded LIMIT.",sql],
  ["rag-sql-joins-v1","SQL INNER and LEFT JOIN","sql","Joins",
    "A JOIN combines related rows using an ON condition. INNER JOIN returns combinations with a match on both sides. LEFT JOIN preserves each row on the left even when no right-side row matches; right-side columns are then NULL. Example: customers LEFT JOIN orders ON customers.id = orders.customer_id keeps customers with no orders. To find only customers without orders, test a right-side key with IS NULL. Qualify repeated column names to avoid ambiguity.","https://www.postgresql.org/docs/current/tutorial-join.html"],
  ["rag-sql-group-v1","SQL grouping and aggregates","sql","GROUP BY",
    "GROUP BY collects rows sharing selected keys so aggregate functions can summarize each group. COUNT(*) counts rows, while COUNT(column) ignores NULL values. WHERE filters individual rows before grouping; HAVING filters groups after aggregation. Example: SELECT customer_id, COUNT(*) FROM orders GROUP BY customer_id computes an order count per customer. If a query mixes a plain column and an aggregate, check that the plain column is grouped.",sql],
  ["rag-sql-transactions-v1","SQL transactions and consistency","sql","Transactions",
    "A transaction groups related changes into one unit that commits together or rolls back together. Use it when a partial update would leave business state inconsistent, such as recording an order without its line items. Constraints and unique keys also protect invariants when requests race. A transaction alone does not guarantee that two concurrent requests cannot both act on stale reads; consider row locks or conflict-aware writes for the specific invariant.",sql],
  ["rag-js-closures-v1","JavaScript closures","javascript","Closures",
    "A closure is a function that can access variables from the lexical scope where it was created, even after the outer call finishes. Example: function counter() { let n = 0; return () => ++n; } creates a function that retains its own n. Calling counter twice creates independent counters. Closures are useful for callbacks and encapsulated state, but shared mutable captured values can surprise code that runs later.",javascript],
  ["rag-js-async-v1","JavaScript promises and async functions","javascript","Async",
    "A Promise represents an operation that may settle later. An async function returns a Promise, and await pauses that function until the Promise settles. It does not block the entire event loop. Example: const response = await fetch(url); then check response.ok before reading JSON. Handle rejection and timeouts explicitly; an HTTP error response does not necessarily reject fetch. Independent requests can run concurrently with Promise.all when their results do not depend on one another.",javascript],
  ["rag-js-equality-v1","JavaScript values and equality","javascript","Values",
    "Use strict equality (===) when comparing values so JavaScript does not coerce types unexpectedly. For example, 0 === false is false, while loose equality considers them equal. Null and undefined are distinct values, and a missing property is not the same as an empty string. When parsing input, validate the expected type and range before using it in calculations. Prefer clear checks over relying on truthiness for numeric zero.",javascript],
  ["rag-js-arrays-v1","JavaScript array transformations","javascript","Arrays",
    "map creates a transformed array, filter keeps selected elements, and reduce combines elements into one result. Choose the operation that matches the intended output. Example: prices.filter(p => p > 0).map(p => p * 1.1) keeps positive prices and adds tax. These methods do not mutate the original array, but objects inside either array can still be shared references. A named loop may be clearer for multiple side effects.",javascript],
  ["rag-rest-resources-v1","REST resources and URLs","rest-api","Resources",
    "A REST-style API exposes identifiable resources and uses HTTP methods to express operations on them. A URL such as /tasks/42 identifies one task; /tasks identifies a collection. Keep representations and status codes consistent so clients can reason about outcomes. Resource-oriented design does not require every endpoint to map directly to one database table. Avoid putting secrets in URLs because URLs commonly appear in logs and browser history.",rest],
  ["rag-rest-methods-v1","REST methods and idempotency","rest-api","Methods",
    "GET retrieves a representation and should not change server state. PUT replaces a resource representation at a known URI; PATCH applies a partial change. Idempotency means repeating the same request has the same intended effect as one request, not necessarily the same response bytes. A retry of a create operation can duplicate work unless the API uses an idempotency key or another unique constraint. Define retry behavior before clients depend on it.","https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Methods"],
  ["rag-rest-status-v1","REST response status codes","rest-api","Status codes",
    "Status codes communicate the broad outcome of an HTTP request. A successful read commonly uses 200, creation may use 201, invalid input can use 400, unauthenticated access 401, forbidden access 403, and a missing resource 404. Use 409 when a request conflicts with current state, such as a stale version. A status code is not enough by itself: include a stable, safe application error code and avoid leaking internal details.","https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status"],
  ["rag-rest-pagination-v1","REST pagination and bounded results","rest-api","Pagination",
    "Collection endpoints should bound result size and define stable ordering. Cursor pagination uses a position in an ordered result set; offset pagination is simpler but may shift when rows are inserted or deleted. Return enough metadata for a client to request the next page without guessing. Always scope collection reads to the authenticated learner before applying pagination. A limit protects both response time and memory use, but does not replace authorization.",rest]
];

export const KNOWLEDGE_DOCUMENTS: readonly KnowledgeDocument[] = entries.map(
  ([id,title,skillSlug,section,content,sourceUrl]) => ({
    id,title,skillSlug,section,content,sourceUrl,
    sourceAttribution:original,contentLicense:license,version:"1.0.0"
  })
);

export function knowledgeDocument(id: string): KnowledgeDocument | null {
  return KNOWLEDGE_DOCUMENTS.find(document => document.id === id) ?? null;
}
