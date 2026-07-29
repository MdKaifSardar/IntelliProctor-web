# 🌐 IntelliProctor Web Console

### The Central Management Hub for Large-Scale AI-Powered Recruitment

[![Next.js](https://img.shields.io/badge/Framework-Next.js%2014-black?style=for-the-badge&logo=next.js)](https://nextjs.org)
[![Tailwind CSS](https://img.shields.io/badge/Styling-Tailwind%20CSS%204-06B6D4?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com)
[![Redux](https://img.shields.io/badge/State-Redux%20Toolkit-764ABC?style=for-the-badge&logo=redux)](https://redux-toolkit.js.org)
[![Firebase](https://img.shields.io/badge/Database-Firebase%20Admin-FFCA28?style=for-the-badge&logo=firebase)](https://firebase.google.com)
[![TypeScript](https://img.shields.io/badge/Language-TypeScript-3178C6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org)

The **IntelliProctor Web Console** is an enterprise-grade, high-performance recruiter-first platform built on **Next.js 14** using **React Server Actions** and **Redux state management**. It serves as the orchestration layer for managing organizations, constructing multi-stage interview pipelines, creating customized coding tests, and analyzing real-time proctoring reports powered by client-side computer vision.

---

## 🗺️ System Architecture Overview

```mermaid
graph TD
    User([User: Admin / HM / Candidate]) -->|Firebase Auth| WebConsole[IntelliProctor Web Console]

    subgraph Web App [Next.js App Router]
        WebConsole --> Pages[App Routes: /org, /hm, /candidate, /dashboard]
        Pages --> ReduxStore[Redux State Management]
        Pages -->|Client Components| Preflight[System Preflight Checks]
        Pages -->|Client Components| ProctoringWorkspace[AI Proctoring Workspace]
    end

    subgraph Client-Side AI & Guards
        ProctoringWorkspace -->|Webcam Stream| MediaPipeEngine[MediaPipe FaceLandmarker]
        ProctoringWorkspace -->|Visibility API| BrowserGuard[Browser Event Guard]
        ProctoringWorkspace -->|Microphone Stream| AudioMonitor[Audio Noise Tracker]

        MediaPipeEngine -->|Face Count / Gaze Metrics| ViolationBuffer[Violation Buffer]
        BrowserGuard -->|Tab Switches / Fullscreen Exits| ViolationBuffer
        AudioMonitor -->|Noise Alerts| ViolationBuffer
    end

    subgraph Server-Side Core
        Pages -->|Server Actions 'use server'| ServerActions[Next.js Server Actions]
        ServerActions -->|RBAC Validation| AuthActivity[Auth & Role Resolvers]
        ServerActions -->|Firebase Admin SDK| Firestore[(Firestore Database)]

        ViolationBuffer -->|Periodic Batched Flush| ServerActions
    end

    subgraph Code Execution
        ProctoringWorkspace -->|Code Runs / Submits| CompileEngine[Compiler Session Updater]
        CompileEngine -->|Submit Job| Judge0[Judge0 API]
        Judge0 -->|Callback with HMAC signature| CallbackApi[Next.js API Callback]
        CallbackApi -->|Verify Signature & Update Session| Firestore
    end
```

---

## 🚀 Core Features & Capabilities

### 🔐 1. Authentication & Enterprise-Grade RBAC

- **Firebase Authentication & Cookies**: Security relies on Firebase Authentication, utilizing HTTP-only session cookies with 14-day persistence for secure, server-side token verification (Firebase Admin SDK).
- **Cascading Role-Based Access Control**: Strict role validation (`ORG_OWNER`, `ORG_ADMIN`, `HIRING_MANAGER`, `CANDIDATE`) is enforced at the Server Action layer. Candidates have zero access to admin actions and are scoped strictly to their invited interview sessions.
- **Multi-Org Membership Management**: Users can belong to multiple organizations and switch between workspaces seamlessly using a unified **Hub View**.

### 💼 2. Job & Interview Stage Pipeline Builder

- **Multi-Round Job Management**: Create job vacancies (e.g., _Senior Backend Engineer_) containing multiple stages/rounds (e.g., screening, technical round 1, system design).
- **Custom Stage Configuration**: Set unique duration limits, start/end scheduled windows, and grace periods (buffer times) independently for each interview stage.
- **Granular Proctoring Profiles**: Toggle and configure proctoring modules for each interview:
  - _Gaze and Eye Tracking_ (sensitivity tolerances, look-away intervals)
  - _Forbidden Object Detection_ (detection confidence thresholds)
  - _Multiple Face / Absence Detection_ (face absence timeouts)
  - _Audio Monitoring_ (noise decibel thresholds)
  - _Tab Switching & Fullscreen Limits_ (numeric tolerances before automatic kick-out)

### 📐 3. Group-First Question Architect & Bank

- **Semantic Question Grouping**: Questions are never flat; they are strictly scoped to logical "Groups" (`groups` subcollection) mapping to specific evaluation areas (e.g., _Algorithmic Coding_, _Database Normalization_, _Behavioral Systems_).
- **Hierarchical Difficulty Tagging**: Questions support strict tagging (`easy` | `medium` | `hard`) and automatically sort within their group views based on difficulty levels and custom ordering.
- **Zero-Ghost Cascading Deletions**: Deleting a question group invokes a transaction that cleans up all associated questions, grading models, and secret keys, avoiding orphaned documents.
- **Defensive UI Synchronizations**: Question manager updates utilize local React state mutations after Server Action successes to skip heavy `loadData()` reloads, providing a snappy experience.
- **Randomization Blueprints**: Configure randomized question selectors dynamically capped by group lengths to guarantee balanced test distributions.

### 🪄 4. AI Interview Architect (Copilot)

- **Context-Aware Question Generator**: Generate coding problems, MCQs, and behavioral questions tailored to target job specifications.
- **Smart Context Routing**: Resolves tagged groups and prompt logs automatically to suggest questions matching the organization's historic evaluation style.

### 👥 5. Candidate Management & Bulk Operations

- **CSV Import Engine**: Import hundreds of candidate emails in bulk via `.csv` file upload. Uses **Zod validation** on the backend and executes Firestore batch writes (up to 500 records per batch) with duplicate detection reporting.
- **Advanced Pipelines**: Advance, invite, reject, or notify multiple candidates at once.
- **Progress Tracking HUD**: Monitor real-time status flows: `INVITED` → `UPCOMING` → `JOINABLE` → `IN_PROGRESS` → `COMPLETED` | `FLAGGED` | `TERMINATED` | `MISSED`.

### 🛡️ 6. System Preflight Checks (Pre-Interview Check)

- **Device Permissions Checking**: Ensures webcam and microphone permissions are granted before starting the test.
- **Hardware Capabilities Scan**: Checks camera presence, speaker configurations, and audio level thresholds.
- **Browser Boundary Check**: Verifies that the candidate is running a compatible browser, prompts to enter fullscreen mode, and verifies screen-sharing configuration if required.

### 👁️ 7. Web-Based Client-Side AI Proctoring

- **MediaPipe Gaze Tracking**: Runs a singleton `MediaPipeFaceLandmarker` engine (GPU-accelerated, CPU-fallback) inside the browser. It tracks facial yaw/pitch angles and flags candidate looking-away events in real time.
- **Ambient Noise Level Tracker**: Samples audio inputs and triggers alerts when noise exceeds configured decibel parameters.
- **Browser Security Guard**:
  - _Tab Switch Monitoring_: Listens to Visibility API events; switching tabs immediately logs a violation and triggers warnings.
  - _Fullscreen Enforcement_: Detects fullscreen exit attempts. Exceeding visibility/fullscreen tolerances triggers automated session termination (kick-out).
  - _Copy-Paste Prevention_: Blocks copy/paste actions to prevent copy-pasting of answers.
- **Memory Violation Buffering**: Violations are stored in a memory-efficient local buffer (`ViolationBuffer`) and flushed to Firestore in batches every 30 seconds (or immediately on critical violations/session end) to prevent database write bottlenecks.

### 💻 8. Integrated Coding IDE & Compiler Engine

- **Multi-Language Support**: Supports Python, C++, C, Java, and Javascript/Typescript.
- **Multi-Tab Console**: Interactive terminal containing Console logs, Test Cases, and compiler execution summaries.
- **Multi-File Code Caching**: Auto-saves and caches starter code adjustments per language independently, letting candidates swap languages without losing progress.
- **Judge0 Remote Compiler & Callback System**: Executes code securely against Judge0. Integrates an HMAC SHA-256 signature verification (`generateCallbackSignature`) on API callbacks to prevent execution spoofing.
- **Auto-Recovery State Handler**: If the candidate refreshes the page, the workspace immediately resumes state tracking and reconnects to active compiler polling.

### 📈 9. Review Workspace & Behavioral Reports

- **Overall Risk Grading**: The system compiles a color-coded overall risk score (Low, Medium, High) based on AI evaluations.
- **Timeline of Risk Events**: Generates a timeline showing exact timestamps, severity levels, and screenshots/incident details for every proctoring violation.
- **Hiring Manager Assigned Views**: Hiring Managers only see jobs assigned to them, keeping organizational evaluations secure and focused.

---

## 🛠️ Tech Stack & Design Decisions

| Technology             | Purpose            | Implementation Details                                           |
| :--------------------- | :----------------- | :--------------------------------------------------------------- |
| **Next.js 14**         | Core Framework     | App Router (Server Actions, static routing, layouts)             |
| **Tailwind CSS 4**     | Styling            | Utility-first CSS, dark/light theme tokens, responsive layouts   |
| **Redux Toolkit**      | State Manager      | Scoped modules (`auth`, `organization`, `job`, `theme`, etc.)    |
| **Firebase Admin SDK** | Secure Database    | Server-side only reads/writes (eliminating client Firestore SDK) |
| **Firebase Auth**      | User Management    | Long-lived session cookies, secure server-side decoding          |
| **MediaPipe Tasks**    | Computer Vision    | FaceLandmarker task (WASM loading via CDN, GPU/CPU modes)        |
| **Zod**                | Validation         | Input sanitation on server actions and API inputs                |
| **Judge0 API**         | Remote Compilation | Sandbox code execution with secure callback validation           |

---

## 📂 Project Structure

```text
src/
├── app/                      # Next.js App Router (Pages, Layouts & APIs)
│   ├── api/                  # API endpoints (Auth, Judge0 Callback, Start Session)
│   ├── candidate/            # Candidate Session preflight and web proctored test space
│   ├── dashboard/            # Candidate home dashboard, calendar and notification views
│   ├── hm/                   # Hiring Manager dashboard (scoped jobs, reviews)
│   ├── hub/                  # Unified multi-organization workspace switch board
│   ├── org/                  # Admin console (Jobs, Members, Custom Questions bank)
│   └── page.tsx              # Landing landing selector page
├── components/               # Reusable UI elements (Webcam widget, confirmation modals)
├── lib/                      # Core business logic
│   ├── actions/              # Next.js Server Actions ("use server" RPCs)
│   ├── activity/             # Server-side authentication and RBAC validators
│   ├── ai/                   # AI Prompt engineering & context routers
│   ├── compiler/             # Compiler adapter interfaces and evaluation states
│   ├── db/                   # Firebase Admin SDK setups and Firestore adapters
│   ├── models/               # Zod validation schemas & TS definitions
│   └── proctoring/           # Browser guards, MediaPipe and violation buffering
└── store/                    # Redux store configurations & slices
```

---

## ⚙️ Environment Configuration

To run the IntelliProctor Console locally, populate a `.env.local` file with the following variables:

```ini
# Firebase Admin Credentials (JSON format compressed into a single line)
FIREBASE_SERVICE_ACCOUNT_KEY='{"type":"service_account","project_id":"..."}'

# Public Client Firebase Keys
NEXT_PUBLIC_FIREBASE_API_KEY="AIzaSyA..."
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="intelliproctor-xxxx.firebaseapp.com"
NEXT_PUBLIC_FIREBASE_PROJECT_ID="intelliproctor-xxxx"

# Code Execution Credentials (Judge0)
JUDGE0_CALLBACK_SECRET="generate_a_secure_random_string_here"
NEXT_PUBLIC_JUDGE0_API_URL="https://api.judge0.com"
```

---

## 🏃 Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Launch Local Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) inside your web browser.

### 3. Build & Run for Production

```bash
npm run build
npm start
```

---

## 🔒 Security & Architecture Principles

1. **Zero Client-Side Write Access**: The frontend web application does **not** initialize the Firebase Firestore client-side SDK. All database operations occur inside Next.js Server Actions using the Admin SDK, removing security rule exploits and guaranteeing data isolation.
2. **Cryptographic Signatures (Judge0)**: Code execution returns via a secure webhook API. All callback jobs require a signed HMAC signature computed with `JUDGE0_CALLBACK_SECRET`. The application verifies this signature using timing-safe comparisons before updating Firestore records.
3. **Zod Guardrails**: Every Server Action validates incoming data structures through Zod parser models, protecting business workflows from payload injections.
4. **Hardware & Focus Verification**: The proctoring system triggers immediate session failures or logs high-severity flags if candidates disable permissions mid-exam or violate focus limits.

---

<div align="center">
