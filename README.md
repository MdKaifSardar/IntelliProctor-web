# 🌐 IntelliProctor Web Console

### The Central Management Hub for Large-Scale AI-Powered Recruitment

The **IntelliProctor Web Console** is a high-performance recruiter-first platform built on **Next.js 14**. It enables organizations to manage thousands of candidates, configure complex multi-stage interview pipelines, and review detailed behavior analytics synced from the secure proctoring sandbox.

---

## 🚀 Core Features

### 1. Job & Pipeline Management
*   **Multi-Stage Workflows**: Create job openings with custom interview stages (e.g., Screening, Technical 1, Final).
*   **AI Profiles**: Configure specific detection modules (Gaze, Object, Audio) and sensitivity thresholds for *each* stage independently.
*   **Time Control**: Set precise time limits and interview windows (Scheduled Start/End).

### 2. Candidate Command Center
*   **Real-time Tracking**: Monitor candidate progress from `INVITED` to `COMPLETED` with live status updates.
*   **Risk Scoring**: Instant visibility into AI-calibrated risk levels for every session.
*   **Detailed Timelines**: Drill down into specific behavioral anomalies with timestamped evidence.

### 3. Interview Architect & AI Copilot
*   **AI Question Copilot**: A specialized "Interview Architect" that assists in generating context-aware coding tasks, MCQs, and behavioral questions.
*   **Smart Context Routing**: The Copilot automatically resolves tagged questions, groups, and historical chat context to provide high-precision architectural advice.
*   **Group-First Architecture**: Organize vast question banks into logical groups for modular stage-based testing.
*   **Proctoring Configurator**: Visual management of YOLO-based face/object detection and audio monitoring sensitivity for specialized assessment environments.

### 4. Efficiency at Scale (Bulk Actions)
*   **Bulk Intelligence**: Perform actions on hundreds of candidates at once (Invite, Advance, Reject, Notify).
*   **Safe Advancement**: Strict validation ensures candidates are only moved to **ACTIVE** stages that are ready for assessment.
*   **Responsive Confirmations**: Mandatory double-confirmation modals for all critical bulk operations to prevent misclicks.

---

## 🛠️ Tech Stack

*   **Framework**: [Next.js 14](https://nextjs.org) (App Router, Server Actions)
*   **Styling**: [Tailwind CSS 4](https://tailwindcss.com) (Modern, utility-first CSS)
*   **State Management**: [Redux Toolkit](https://redux-toolkit.js.org)
*   **Database**: [Firebase Firestore](https://firebase.google.com/docs/firestore) (Admin SDK for secure server-side ops)
*   **Authentication**: [Firebase Auth](https://firebase.google.com/docs/auth)
*   **Icons**: [React Icons](https://react-icons.github.io/react-icons/) (HiOutline set)

---

## 📂 Architecture Overview

```text
src/
├── app/                  # Next.js App Router (Pages & Layouts)
├── components/           # UI Components (Modals, Skeletons, Navbar)
├── lib/
│   ├── actions/          # Server Actions (Candidate, Job, Interview, AI)
│   ├── ai/               # AI Engine (Intents, Prompts, Context Resolution)
│   ├── activity/         # Auth & Role-based utility functions
│   ├── db/               # Firebase Admin SDK initialization
│   └── models/           # Zod schemas & TypeScript interfaces
└── store/                # Redux store & organization-wide slices
```

---

## ⚙️ Environment Configuration

To run the web console locally, create a `.env.local` file with the following keys:

### 🔑 Server-Side (Admin)
`FIREBASE_SERVICE_ACCOUNT_KEY`: Your Firebase Service Account JSON (formatted as a single-line string).

### 🌐 Client-Side (Public)
`NEXT_PUBLIC_FIREBASE_API_KEY`: Found in Firebase Project Settings.
`NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`: `your-project.firebaseapp.com`
`NEXT_PUBLIC_FIREBASE_PROJECT_ID`: `your-project-id`

---

## 🏃 Getting Started

1.  **Install dependencies**:
    ```bash
    npm install
    ```
2.  **Run development server**:
    ```bash
    npm run dev
    ```
3.  **Build for production**:
    ```bash
    npm run build
    npm run start
    ```

---

## 🔒 Security Best Practices

*   **Zero Client-Side DB Writes**: All Firestore mutations are handled via **Next.js Server Actions** using the Admin SDK, ensuring client browsers never have direct write access.
*   **RBAC Enforcement**: The `requireRole` middleware prevents unauthorized access to organizational data based on user roles (`ORG_OWNER`, `ORG_ADMIN`, `HIRING_MANAGER`).
*   **Optimistic UI**: High-frequency actions (like pipeline updates) use optimistic rendering for a snappy feel while syncing with the backend.

---

<div align="center">

**[Main Project README](../README.md)** • **[Security Specs](SPEC.txt)**

</div>
