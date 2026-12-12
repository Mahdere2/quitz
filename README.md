# Quitz

Offline-first quiz and flashcard PWA with multi-schema JSON import, Leitner spaced repetition, URL-compressed sharing, and optional Firebase cloud sync.

**Live:** [leducisme.cv/quitz/](https://leducisme.cv/quitz/) · **Stack:** JavaScript, Vite, PWA (`vite-plugin-pwa`), Firebase, Lucide · **Author:** [Lê Đức](https://leducisme.cv)


<p align="center">
  <a href="https://leducisme.cv/quitz/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./docs/preview-dark.png" />
      <source media="(prefers-color-scheme: light)" srcset="./docs/preview-light.png" />
      <img alt="Quitz — Offline quiz and spaced-repetition PWA interface" src="./docs/preview-dark.png" width="100%" />
    </picture>
  </a>
</p>

---

## Core Capabilities

- **3-Way JSON Import** — Drag-and-drop `.json` files, paste raw JSON, or press `Ctrl + V` anywhere in the app.
- **Multi-Schema Auto-Detection** — Automatically parses multiple-choice and essay datasets, single topics, or nested topic arrays.
- **Spaced Repetition & Active Recall**
  - **Leitner Schedule**: Missed questions are scheduled at `10 min -> 1 day -> 3 days -> 7 days -> 14 days`, surfacing a due-review queue when items mature.
  - **Self-Graded Essay Flashcards**: Prompts recall before revealing key/supporting points (`-` / `+`) and tracks mastery.
  - Supports shuffling questions/options, quick 10-question library drills, and 10/20-item focused sessions.
- **Single-Link Sharing** — Cloud-saved quizzes share via short `?s=...` links; local-only quizzes compress directly into URL parameters without a backend.
- **Offline PWA & Optional Cloud Sync** — Installable on Android, iOS, and desktop with full offline `localStorage` fallback when Firebase is not configured.

## Local Development

```bash
npm install
npm run dev      # Start Vite dev server
npm run build    # Build production bundle into dist/
npm run preview  # Preview production build
```

## Optional Firebase Setup

1. Create a Firebase project and enable **Email/Password** and **Google** authentication plus **Firestore Database**.
2. Copy `.env.example` to `.env` and populate your `VITE_FIREBASE_*` keys.
3. Deploy Firestore security rules restricting private writes to `request.auth.uid == resource.data.ownerId` while allowing reads when `isPublic == true`.
4. To deploy with Firebase Hosting: `npm run deploy` (`npm run build && firebase deploy`).

## Project Structure

```text
src/
├── main.js               # App bootstrap and view routing
├── config/firebase.js    # Optional Firebase initialization (auto-disabled without .env)
├── core/
│   ├── quiz-parser.js    # Multi-format JSON parser
│   ├── quiz-engine.js    # Study session state machine
│   ├── store.js          # Reactive state store
│   └── storage/          # localStorage (offline-first) & Firestore sync
├── auth/                 # Firebase Auth & sign-in modal
├── pwa/install.js        # Install prompt & iOS guidance
└── ui/                   # Views, toast notifications, modals, theme, onboarding
```

## Supported JSON Schema

```json
{
  "type": "multiple_choice",
  "topic": "TOPIC_NAME",
  "questions": [
    {
      "id": "Q1",
      "question": "Question text?",
      "options": ["A. Option 1", "B. Option 2"],
      "answer": "A. Option 1"
    }
  ]
}
```

For essay drills, set `"type": "essay"` with `question` and `answer` (lines starting with `-` mark primary points; `+` marks supporting details).