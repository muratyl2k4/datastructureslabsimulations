# CSE201 Data Structures — Complete Lab Analysis & Prelab-to-Lab Blueprint

This blueprint is distilled from a full, line-by-line analysis of **all 6 real CSE201 VPL labs** (`Lab04`, `Lab05`, `Lab06`, `Lab07`, `Lab08`, and `Lab10`). It captures both the **exact visual/structural format** and the **exact instructor authoring & testing DNA**, so when a new **Prelab PDF** is provided, we can accurately predict the lab's classes, interfaces, fields, deterministic rules, static application problems, edge cases, and unit-test traps.

---

## 1. Semester Progression & Cumulative Design

| Lab | Date | File | Main Topic | Interfaces / Classes | Allowed `java.util` | Core Focus |
|---|---|---|---|---|---|---|
| **Lab 4** | Oct 8 | `Lab04.java` | Recursion Toolkit | `Lab04` (10 static methods + `public static int powerCalls`) | `List`, `ArrayList` | Linear, halving (`exp / 2` verified via `powerCalls`), branching recursion. **Zero loops (`for`/`while`/`do`) or streams anywhere.** |
| **Lab 5** | Oct 15 | `Lab05.java` | Stacks and Queues, Two Ways | `MyList<E>`, `MyStack<E>`, `MyQueue<E>`, `Node<E>`, `ArrayStack<E>`, `LinkedStack<E>`, `LinkedQueue<E>` + 4 static problems (`isBalanced`, `applyBackspaces`, `evaluatePostfix`, `roundRobin`) | **None** | ADT polymorphism ("two ways" for stack); `null` elements allowed; fixed array (`(E[]) new Object[cap]`, cap `< 1 -> 1`, no resizing, clear popped cell to `null`); `LinkedQueue` `head` + `tail` (`tail = null` on last dequeue). |
| **Lab 6** | Oct 22 | `Lab06.java` | Complete Binary Trees, Two Ways | `MyList<E>`, `MyCompleteTree<E>`, `BinaryNode<E>`, `ArrayCompleteTree<E>`, `LinkedCompleteTree<E>` | `List`, `ArrayList`, `ArrayDeque` | Same tree on array (`2i+1`, `2i+2`, `(i-1)/2`) and linked `BinaryNode` (`element`, `parent`, `left`, `right`). BFS (`ArrayDeque` queue) vs DFS `preorder()` (**must use `ArrayDeque` stack, right then left**); recursive `inorder`/`postorder`/`height`/`countLeaves`; parent-walk `depth`. Every `child.parent == node` verified. |
| **Lab 7** | Nov 12 | `Lab07.java` | Priority Queues on Lists | `MyList<E>`, `MyPriorityQueue<E extends Comparable<E>>`, `Node<E>`, `SortedListPQ<E>`, `UnsortedListPQ<E>`, `ByLength` + 3 static problems (`pqSort`, `kLargest`, `byLength`) | `Comparator` | Two constructors (natural + `Comparator<E>`, `null -> natural`); single private `compare(E a, E b)`; **FIFO tie-breaking** for equal elements (`<=` in sorted insert, strict `<` in unsorted scan); `UnsortedListPQ.removeMin()` must update `tail`. |
| **Lab 8** | Nov 19 | `Lab08.java` | Heaps | `MyList<E>`, `MyPriorityQueue<E extends Comparable<E>>`, `ArrayHeapPQ<E>` + 3 static methods (`heapDown`, `heapify`, `heapSort`) | `Comparator` | Min-heap on array (`(E[]) new Comparable[cap]`); **required private methods** `compare`, `heapUp`, `heapDown`; **strict** bubbling (equal elements never swap, left child preferred on tie); exact internal array order tested; in-place max-heap `heapSort` with no second array. |
| **Lab 10** | Nov 26 | `Lab10.java` | Hash Maps with Linear Probing | `MyList<K>`, `MyMap<K, V>`, `HashEntry<K, V>`, `ProbeHashMap<K, V>`, provided `nextPrime(int)` + 2 static problems (`mostFrequentWord`, `hasPairWithSum`) | `Objects` | Prime table sizes (`nextPrime`); `Objects.hashCode` + `Math.floorMod` (never `%` or `Math.abs` due to `Integer.MIN_VALUE`); `DEFUNCT` tombstone reuse only after walking to empty/limit; walk capped at `table.length`; resize when `loadFactor() > 0.5` to `nextPrime(2 * length)` iterating index `0..n-1`, dropping tombstones. |

> **Clue from Lab 6 for upcoming labs:**
> *"In Week 9 a heap is exactly this tree plus an ordering rule, and it removes in almost the same way. In **Week 11 a binary search tree** decides where each element goes by comparing values, and there removing an element with two children needs real work."*
> Expect future labs (BST, AVL / Balanced Trees, Graphs, Sorting) to extend the exact same `MyList<E>` root interface and reuse `BinaryNode<E>` / `Node<E>` / `Comparator<E>` conventions!

---

## 2. How Prelabs Map to Labs (Prediction Formula)

Analyzing "A Note on the Prelab" in Labs 7, 8, and 10 reveals **exact transformation rules** this instructor uses when turning a Prelab into a 100-minute Lab:

1. **Textbook Abstraction Simplification:**
   - If the prelab/textbook uses `(key, value)` entries for a PQ/Heap, the lab simplifies to *"each element is its own key"* (`E extends Comparable<E>`), unless the ADT is inherently key-value (like `MyMap<K, V>` with `HashEntry<K, V>`).
   - If the prelab covers two variants (e.g., Separate Chaining vs Linear Probing in Lab 10, or In-order predecessor vs successor in BST removal), the lab **picks ONE deterministic variant** so internal state can be tested unambiguously, and puts the other variant into **"Something to Think About"**.
2. **Exact Prelab Trace Reuse:**
   - Worked Examples in the lab directly mirror the exact numerical sequences and step-by-step traces from the prelab (e.g., Lab 8's `[4, 5, 6, 15, 9, 7, 20]` + insert `2` + `removeMin` = Prelab pp. 3–4; Lab 8's `[9, 4, 7, 1, 8, 2, 6, 3]` = Prelab pp. 5–6; Lab 10's `13, 26, 5, 18, 39` in table of size 13 = Prelab §§2–5).
   - **Rule for generating from a Prelab:** Extract EVERY worked example sequence, tree, key list, and diagram from the user's prelab PDF and use those **exact examples** as the Lab's Worked Examples and Unit Tests!
3. **Fixing Every Ambiguity ("The <Topic> Rules"):**
   - Whenever two valid implementations could differ (tie-breaking, which child to pick, duplicate handling, predecessor vs successor on 2-child BST delete, resize trigger `>` vs `>=`, traversal order on resize), the lab adds an explicit **"Rules"** table fixing the exact choice so tests can inspect internal fields (`data`, `table`, `root`, `head`, `tail`) directly.
4. **Always Paired with 2–4 Static Application Problems ("Using Your <Structure>"):**
   - After building the ADT, the last part always adds 2–4 clean `public static` methods on `LabXX` that take the **ADT interface** (`MyStack`, `MyQueue`, `MyPriorityQueue`, `MyMap`, `MyBST`, etc.) as their **last parameter** (already constructed, empty, never `null`).
   - Classic textbook/interview problems directly matching the ADT:
     - Stack/Queue → balanced brackets, backspaces, postfix eval, round-robin scheduling
     - Priority Queue → `pqSort`, `kLargest`, stable `byLength`
     - Heap → `heapDown`, `heapify`, `heapSort`
     - Hash Map → `mostFrequentWord`, `hasPairWithSum`
     - (Likely for BST/Trees → `bstSort` / `kthSmallest` / `rangeSearch` / `isValidBST` / `lca` / `height` / `diameter`)
5. **100-Minute Pacing:**
   - Every lab is calibrated to **100 minutes**, split into 6–8 milestones in `Suggested Order and Timing`, always ending with `Re-read the rules below and evaluate`.

---

## 3. Exact Authoring Voice & Formatting Conventions

- **British English spelling** throughout: `Behaviour` (table column header!), `centre`, `practise`, `modelling`.
- **Table Headers:** Teal (`#0f5c5c` / `#0d5c56`), crisp white text:
  - Field tables: `Field | Meaning`
  - Constructor tables: `Constructor | Behaviour`
  - Method tables: `Method | Behaviour`
  - Example tables: `Call | Result` or `Calls | Returns | <field> afterwards | size`
  - Timing table: `Minutes | Work`
- **Mandatory Callouts & Micro-Sections:**
  - Yellow/Amber `The Grading Contract` box (always states: never reads stdout, exact names/types/fields, exact internal state where relevant, non-compiling = 0 points).
  - `Java rule: a method that implements an interface method must be declared public.`
  - Generic array warning whenever `new E[...]` is needed (`(E[]) new Object[capacity]` vs `(E[]) new Comparable[capacity]` vs `(HashEntry<K, V>[]) new HashEntry[n]`).
  - **"Three mistakes to avoid"** / **"Two situations need care"** highlighting exact common bugs (`Objects.hash` vs `Objects.hashCode`, `%` vs `Math.floorMod`, `Math.abs(Integer.MIN_VALUE)`, forgetting `tail`, swapping equal elements, popping postfix operands backwards, `new Class<>(Comparator.reverseOrder())` type inference failure).
  - **"Before you write it, answer this for yourself"** and **"Something to Think About"** conceptual prompts.
  - `Required Edge Cases` bullet list.
  - Blue/Teal `Before Submission` (`Confirm that:`) checklist.
  - `Requested files` exact starter code listing.

---

## 4. Test Suite Design Formula (100 Points)

Every generated `<LabXX>Test.java` enforces all 5 layers:
1. **Static Source Rules (`rules.json`)**: No `package`, exact `java.util` whitelist, loop/stream ban if applicable, unmodified starter interfaces/methods.
2. **Reflection Contract Tests (~10–15 pts)**: Top-level non-public classes, `implements` checks, exact field names & types, exact constructor parameter orders, required private methods (`compare`, `heapUp`, `heapDown`, `hash`, `resize`, etc.).
3. **Prelab Worked Example & Internal Layout Tests (~25–35 pts)**: Step-by-step verification of every example from the prelab/spec, reading internal fields (`table`, `data`, `head`, `tail`, `root`, `parent`, `size`) after operations.
4. **Edge-Case & Trap Tests (~20–25 pts)**: Empty structure, `null` inputs/keys/values, `capacity <= 0`, full array, single-element removal, reuse after emptying, duplicate/equal tie-breaking (using custom `Comparator`), wrap-around / all-tombstone walk limit, no-exception guarantee.
5. **Static Problem Methods (~20–30 pts) + No-Stdout Check (3 pts)**: Exercises every static method with provided ADT implementation(s) (confirming input arrays are never mutated) and asserts zero `System.out` prints during tests.
