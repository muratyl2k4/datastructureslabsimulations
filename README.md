# Data Structures Lab Simulations (VPL Platform)

A self-hosted, multi-user **Virtual Programming Lab (VPL)** simulation platform built for **Data Structures** coursework in Java. Designed to replicate the real **Moodle VPL** coding and automated grading experience — complete with a split-pane Java IDE, live compilation, static contract verification, reflection-based internal structure testing, and instant 100-point feedback.

---

## What This Platform Does

- **Authentic Moodle VPL Interface:**
  - Classic **Description / Submission / Edit (`Düzenle`) / Submission View** tabs.
  - Interactive Java code editor with syntax highlighting, code folding, live cursor position (`Ln/Col`), font resizing, fullscreen mode, and a **draggable vertical splitter** between the editor and lab specification.
  - Built-in **100-minute lab countdown timer** and `.java` file upload/download support.
- **Automated Java Grading Engine:**
  - Compiles and runs student code on real **JDK (`javac` / `java`)** inside isolated temporary directories.
  - **Static Contract Checker:** Strips comments/strings before enforcing lab-specific rules (no `package`, custom `java.util` import whitelists, forbidden loop/stream or library checks, unmodified starter interfaces).
  - **Reflection & Invariant Test Harness (`VplTestRunner`):** Verifies top-level class structure, exact field names/types, constructor signatures, internal data structure invariants, partial-progress credit, stdout hygiene (no unwanted prints), and per-test timeouts.
  - **Run Mode (`main()`):** Lets students compile and execute their own `main()` experiments with optional `stdin` input before evaluating.
- **Multi-User & Cloud Ready:**
  - Completely stateless backend — each student's drafts (with auto-save) and submission history live privately in their own browser (`localStorage`).
  - Concurrency job queue, JVM memory caps, output truncation, per-IP rate limiting, and a non-root read-only **Docker** image (`OpenJDK 21 + Node.js`).
- **Modular Lab Architecture:**
  - Adding a new lab requires only dropping a folder under `labs/<lab-id>/` containing `meta.json`, `rules.json`, `description.html`, `starter/LabXX.java`, and `tests/LabXXTest.java` — no server code changes needed.

---

## Available Simulations

| Lab | Topic | Status |
|---|---|---|
| **Lab 11** | AVL Trees (`MySearchTree`, `AVLNode`, `AVLTree`) | Active |
| *Upcoming Labs* | *New labs added continuously under `labs/`* | Planned |

---

## Quick Start (Local)

**Requirements:** Node.js 18+ and JDK 17+ (`javac` & `java`)

```bash
npm start
# Open http://localhost:3000
```

On Windows, you can also double-click `start-vpl.bat`.

---

## Deploy to Cloud

### Render.com (Free Tier)
1. Go to [render.com](https://render.com) → **New +** → **Blueprint** (or **Web Service**).
2. Connect this GitHub repository — `Dockerfile` and `render.yaml` are detected automatically.
3. Choose the **Free** plan and deploy.

### Docker (Any VPS / Cloud)
```bash
docker build -t ds-lab-sim .
docker run -d --name ds-lab-sim --restart unless-stopped -p 3000:3000 --memory 1g ds-lab-sim
```

### Google Cloud Run
```bash
gcloud run deploy ds-lab-sim --source . --region europe-west1 --allow-unauthenticated --memory 1Gi --port 3000
```

See [DEPLOY.md](./DEPLOY.md) for more deployment options.

---

## Project Architecture

```text
├── server.js                  # Zero-dependency Node.js HTTP server, API & rate limiter
├── Dockerfile                 # Hardened OpenJDK 21 + Node.js image (non-root vpl user)
├── render.yaml                # Render Blueprint deployment configuration
├── engine/
│   ├── javaRunner.js          # Isolated javac/java runner + concurrency queue
│   ├── staticChecker.js       # Comment/string-aware Java source contract checker
│   └── VplTestRunner.java     # Reflection, timeout & stdout-capture unit test runner
├── public/                    # Moodle VPL web interface (HTML, CSS, JS)
└── labs/
    └── <lab-id>/              # Plug-and-play lab modules
        ├── meta.json          # Lab title, file name, duration
        ├── rules.json         # Static contract rules & allowed imports
        ├── description.html   # Full lab specification
        ├── starter/           # Starter .java file with provided interfaces
        └── tests/             # 100-point automated Java test suite
```
