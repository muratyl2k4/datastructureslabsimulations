# CSE201 Data Structures — VPL Lab Simulator

A lightweight, multi-user **Moodle VPL (Virtual Programming Lab)** simulator built for **CSE201 Data Structures** in Java. Includes an authentic split-pane VPL IDE, real `javac` / `java` compilation and execution, static contract verification, reflection-based internal invariant checks, and 100-point automated grading.

---

## Included Lab

### **Lab 11: AVL Trees** (`Lab11.java`)
Prepared directly from the **Session 11 Pre-Lab Review** (*Binary Search Trees and AVL Trees*):

- **Provided Interfaces (unchanged):** `MyList<E>`, `MySearchTree<E extends Comparable<E>>`
- **Part 1 — `AVLNode<E>`:** `element`, `left`, `right`, `height` (no parent pointers)
- **Part 2 — Layer 1 (BST):** recursive `insertNode`, `deleteNode` (3 cases using the **inorder successor**), `findMin`, `swap`, `contains`, `min`, `max`, `inorder`, `preorder`, `postorder`
- **Part 3 — Layer 2 (AVL Balancing):** `getHeight`, `updateHeight`, `balanceFactor`, `rotateRight`, `rotateLeft`, `balance` (LL, RR, LR, RL, equal-children `b == 0` single rotation, and cascading deletions)
- **Part 4 — Applications:** `Lab11.uniqueSorted(int[], MySearchTree<Integer>)` and `Lab11.inRange(MySearchTree<Integer>, int, int)`
- **100-Point Unit Test Suite:**
  - Reflection contract checks (top-level non-public classes, fields, constructors, required private methods)
  - Full recursive AVL invariant verification on every node (BST order, stored `height`, `|balanceFactor| <= 1`, `size()`)
  - Exact Pre-Lab traces (`1..7` sorted insert, Page 5–6 `insert(54)` LR double rotation, Page 7 `remove(12)` cascading two-rotation deletion, Page 6 `b == 0` deletion)
  - Partial-progress evaluation support (evaluate early after finishing Layer 1 or Layer 2!)
  - 500-element sorted insert + 250 deletion `O(log n)` stress test
  - Static source rules (no `package`, `java.util` whitelist limited to `List` and `ArrayList`, no `TreeSet`/`TreeMap`/`Arrays.sort`, no printing from required methods)

---

## Features

- **Authentic Moodle VPL UI:** Classic toolbar (`Save`, `Run`, `Evaluate`, `Console`, `Fullscreen`, font resize), Java syntax highlighting with code folding, live `Ln/Col` indicator, **draggable vertical middle splitter** between Editor and `▾ Description`, and a 100-minute lab timer.
- **Multi-User Ready:** Every student's code, auto-saved drafts, and submission history are stored privately in their own browser (`localStorage`), while `Run` and `Evaluate` execute statelessly in isolated temporary directories on the server.
- **Production Hardened:** Concurrency queue (`MAX_CONCURRENT_JOBS`), JVM memory limits, per-test timeouts, output truncation, per-IP rate limiting, and non-root read-only Docker image (`OpenJDK 21 + Node.js`).

---

## Run Locally

**Requirements:** Node.js 18+ and JDK 17+ (`javac` & `java`)

```bash
npm start
# Open http://localhost:3000
```

On Windows you can also double-click `start-vpl.bat`.

---

## Deploy with Docker / Cloud

### Render.com (Free Tier)
1. Fork or connect this repository on [render.com](https://render.com) → **New +** → **Blueprint** (or **Web Service**).
2. `render.yaml` and `Dockerfile` are detected automatically.
3. Click **Deploy** and share the generated URL.

### Docker (Any VPS / Cloud)
```bash
docker build -t cse201-vpl .
docker run -d --name cse201-vpl --restart unless-stopped -p 3000:3000 --memory 1g cse201-vpl
```

### Google Cloud Run
```bash
gcloud run deploy cse201-vpl --source . --region europe-west1 --allow-unauthenticated --memory 1Gi --port 3000
```

See [DEPLOY.md](./DEPLOY.md) for detailed deployment notes.

---

## Project Structure

```text
├── server.js                  # Zero-dependency Node.js HTTP server & REST API
├── Dockerfile                 # Hardened OpenJDK 21 + Node.js container (non-root)
├── render.yaml                # One-click Render Blueprint config
├── engine/
│   ├── javaRunner.js          # Isolated javac/java runner + concurrency queue
│   ├── staticChecker.js       # Comment/string-aware Java contract rule checker
│   └── VplTestRunner.java     # Reflection + timeout + stdout-capture test harness
├── public/                    # Moodle VPL frontend (HTML/CSS/JS)
└── labs/
    └── lab11/                 # Lab 11 metadata, rules, description, starter & tests
```
