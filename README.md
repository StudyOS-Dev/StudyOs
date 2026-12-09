# StudyOS 🎓 — Complete Architecture & Technical Documentation

StudyOS is a minimalist, distraction-free operating system and study suite designed for students. It combines **Subject Workspaces**, **Smart Notes**, **Interactive AI Flashcards**, **Resource & File Management**, and **AI-Assisted Study Chats**, backed by a production-grade **Node.js / Express** backend, **MongoDB Atlas** database, session-based authentication, and a modular **React + Vite** frontend for core interactive views.

---

## 📑 Table of Contents

1. [System Architecture Overview](#-system-architecture-overview)
2. [Project Directory & File Structure](#-project-directory--file-structure)
3. [Major Implementations by Layer](#-major-implementations-by-layer)
4. [Deep Dive: Feature Workflows & End-to-End Pipelines](#-deep-dive-feature-workflows--end-to-end-pipelines)
   - [4.1 Authentication & Session Lifecycle](#41-authentication--session-lifecycle)
   - [4.2 Subject & Folder Management (with Cascading Deletion)](#42-subject--folder-management-with-cascading-deletion)
   - [4.3 File & Resource Management (Multer + Mongoose Deep Dive)](#43-file--resource-management-multer--mongoose-deep-dive)
   - [4.4 Smart Notes & LocalStorage Migration](#44-smart-notes--localstorage-migration)
   - [4.5 AI Study Chat & Context Attachments](#45-ai-study-chat--context-attachments)
5. [Storage Architecture: Multer, Disk & Mongoose](#-storage-architecture-multer-disk--mongoose)
6. [Security, Route Guards & Headers](#-security-route-guards--headers)
7. [Automated Verification & CLI Utilities](#-automated-verification--cli-utilities)
8. [Quick Start & Setup Guide](#-quick-start--setup-guide)

---

## 🏛 System Architecture Overview

StudyOS follows a **modular Model-Route-Service architecture** separating presentation, API routing, business validation, and physical/database persistence.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        STUDYOS CLIENT LAYER                            │
│  React + Vite SPA (/react-app): Login, Signup, Notes, Flashcards       │
│  HTML Pages: index, dashboard, library, folder, folder-notes/resources │
│  Shared JS: auth.js, header-profile.js, notes/resources/chat services  │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ HTTP Requests (Fetch API + Session Cookie)
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        EXPRESS SERVER PIPELINE                         │
│  1. Helmet (Security Headers)                                         │
│  2. JSON & URL-Encoded Parsers (50 MB limit)                          │
│  3. Express-Session + MongoStore (backed by MongoDB sessions)          │
│  4. Origin Validation & Rate Limiting                                 │
│  5. Page Guard Middleware (requireAuth, redirectIfAuthenticated)       │
│  6. API Authentication Middleware (requireApiAuth -> HTTP 401)         │
└──────┬──────────────────────┬───────────────────────────┬──────────────┘
       │                      │                           │
       ▼                      ▼                           ▼
┌──────────────┐      ┌────────────────┐          ┌──────────────────────┐
│  Auth API    │      │  Folders API   │          │  Resources API       │
│  /api/auth   │      │  /api/folders  │          │  Multer Disk Storage │
└──────┬───────┘      └───────┬────────┘          └──────────┬───────────┘
       │                      │                              │
       ▼                      ▼                              ▼
┌──────────────┐      ┌────────────────┐          ┌──────────────────────┐
│Notes & Flash │      │   Chat API     │          │  Physical Disk       │
│/api/notes    │      │/api/conversations│         │  uploads/resources/  │
│/api/flashcards│     └───────┬────────┘          └──────────────────────┘
└──────┬───────┘              │
       └──────────────┬───────┘
                      ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        MONGODB ATLAS DATABASE                          │
│  Collections: users, folders, notes, flashcarddecks, resources,        │
│               conversations, sessions                                  │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 📂 Project Directory & File Structure

Here is the role of every key file in the repository:

### Root Directory
| File / Directory | Role & Implementation |
| :--- | :--- |
| `package.json` | Root workspace scripts (`install:all`, `build`, `start`, `dev:backend`, `dev:frontend`, `test:*`). |
| `server.js` | Root bootstrap entry point that delegates directly to `backend/server.js`. |
| `backend/` | Express.js server, API routes, Mongoose models, services, and `tests/`. |
| `frontend/` | Modular client layer cleanly split into `html/`, `js/`, and `react/`. |
| `README.md` | Master architectural and technical manual for StudyOS. |
| `.gitignore` | Prevents uploading environment files, node modules, build outputs (`dist/`), and uploads. |

---

### Frontend Architecture (`frontend/`)
#### 1. Classic HTML Pages (`frontend/html/`)
| Page | Purpose |
| :--- | :--- |
| `index.html` | Public landing page welcoming students; redirects authenticated users to `/dashboard.html`. |
| `dashboard.html` | Server-protected dashboard presenting quick access to subjects, recent notes, and folder links. |
| `library.html` | Server-protected subject/folder manager featuring modal dialogs for create, rename, and cascade delete. |
| `folder.html` | Unified folder hub displaying notes, resources, flashcard generation, and AI study conversations. |
| `folder-notes.html` | Filtered note management view focused on a single subject folder. |
| `folder-resources.html` | Resource library for a folder with drag-and-drop file upload, inline previews, and downloads. |
| `verify-email.html`, `forgot-password.html`, `reset-password.html` | Public email OTP verification and password reset pages. |

#### 2. Classic JavaScript (`frontend/js/`)
| File | Responsibility & Implementation |
| :--- | :--- |
| `auth.js` | Enforces client-side session checks, intercepts browser back/forward cache (bfcache) navigation via `pageshow`, and manages user sign-out. |
| `header-profile.js` | Renders the consistent top-right header user profile badge & account dropdown across non-React HTML pages. |
| `ui-system.js` | Global UI utilities: Toast alerts, confirmation/warning modal windows, dynamic theme application. |
| `folder-nav.js` | Manages folder switching menus, breadcrumb rendering, and folder link generation across views. |
| `notes-service.js` | Data client for notes used by `folder-notes.html` & `folder.html`: CRUD API calls, folder assignment, and localStorage migration. |
| `resources-service.js`| Data client for files: Client-side size & MIME verification, `FormData` multipart uploads, preview/download stream triggers. |
| `chat-service.js` | Data client for folder conversations: Fetching conversation history, posting user messages, attaching context, and flashcard deck generation. |
| `dashboard.js`, `library.js`, `folder.js`, `folder-notes.js`, `folder-resources.js` | Page controllers for the non-React HTML views. |

#### 3. React + Vite SPA (`frontend/react/src/`)
Built into `frontend/react/dist` and served by Express at `/react-app`:
| Directory / File | Responsibility & Implementation |
| :--- | :--- |
| `pages/` (`Login.jsx`, `Signup.jsx`, `Notes.jsx`, `Flashcards.jsx`) | The four migrated React pages rendered by `App.jsx` using React Router (`BrowserRouter`). |
| `components/auth/` | Shared authentication split layout (`AuthLayout.jsx`) and password input + strength bar (`PasswordField.jsx`). |
| `components/layout/` | Consistent StudyOS `Sidebar.jsx` (`280px` expanding to `320px` on hover), `AppHeader.jsx`, and top-right `HeaderUserProfile.jsx`. |
| `components/common/` | Reusable UI primitives such as `ConfirmDialog.jsx`. |
| `components/notes/` | Modular Notes editor workspace: `NotesLayout`, `NotesSidebar`, `NotesList`, `NoteCard`, `CreateNoteButton`, `NotesToolbar`, `NotesEditor`, `NotesAIAssistant`, and `NotesModals`. |
| `components/flashcards/` | Flashcard library & 3D study mode components: `DeckCard`, `CreateDeckModal`, `EditDeckModal`, and `FlashcardStudyView`. |
| `services/` | Fetch API wrappers (`api.js`, `authService.js`, `notesService.js`, `flashcardService.js`) preserving `same-origin` session cookies. |
| `context/` & `hooks/` | `AuthContext.jsx` and `useAuth.js` for session state synchronization. |
| `styles/` & `utils/` | Design tokens (`variables.css`), Tailwind styles & 3D flip utilities (`global.css`), `formatters.js`, `sanitize.js`, and `themes.js`. |

---

### Backend Core (`backend/`)
| File / Directory | Responsibility & Implementation |
| :--- | :--- |
| `server.js` | Main Express server setup: Initializes Helmet, CORS/origin checking, session store (`connect-mongo`), routes mounting, static serving, and page authorization guards. |
| `package.json` | Project dependencies (`express`, `mongoose`, `multer`, `bcryptjs`, `connect-mongo`, `helmet`, `express-rate-limit`) and NPM scripts. |
| `.env.example` | Template for environment variables (`PORT`, `MONGODB_URI`, `SESSION_SECRET`, `APP_ORIGIN`). |
| `check-db.js` | Terminal utility displaying users, password hashes, and active sessions in MongoDB Atlas. |

#### Middleware (`backend/middleware/`)
| File | Responsibility & Implementation |
| :--- | :--- |
| `auth.js` (`requireApiAuth`) | Intercepts JSON API requests: Validates `req.session.user.id`. Unlike HTML page guards that return 302 redirects, it returns a clean `HTTP 401 Unauthorized` JSON payload. |

#### Database Models (`backend/models/`)
| File | Schema Details & Indexes |
| :--- | :--- |
| `User.js` | Stores user credentials (`name`, `email`, `username`, `password`). Includes Mongoose `pre("save")` hook that automatically salts and hashes passwords using `bcryptjs` (cost factor 10), and a `comparePassword()` method. |
| `Folder.js` | Represents subject folders (`name`, `owner` referencing `User`, `lastAccessedAt`). Compound indexes: `{ owner: 1, createdAt: -1 }` and `{ owner: 1, lastAccessedAt: -1 }`. |
| `Note.js` | Represents notes (`_id` custom prefix `note_<uuid>`, `title`, `content` HTML up to 15MB, `folder` ref `Folder`, `owner` ref `User`). Compound indexes: `{ owner: 1, folder: 1, updatedAt: -1 }` and `{ owner: 1, updatedAt: -1 }`. |
| `FlashcardDeck.js` | Stores user flashcard decks (`title`, `subject`, `colorTheme`, optional `folderId` & `conversationId`, embedded `cards` with `question`, `answer`, `status`, `lastReviewedAt`). |
| `Resource.js` | Stores uploaded file metadata (`name`, `originalName`, `storageFilename` UUID, `mimeType`, `size` <= 25MB, `folder` ref `Folder`, `owner` ref `User`). Compound index: `{ owner: 1, folder: 1, createdAt: -1 }`. |
| `Conversation.js` | Manages folder study chats. Contains embedded `messages` array (`role`, `content`, `timestamp`, `isSimulated`) and `attachments` array (`type`, `itemId`, `name`, `mimeType`). Compound index: `{ owner: 1, folder: 1, updatedAt: -1 }`. |

#### API Routes (`backend/routes/`)
| File | Endpoints & Key Functionality |
| :--- | :--- |
| `auth.js` | Handles `/signup`, `/login`, `/logout`, and `/me`. Includes session regeneration (`req.session.regenerate`) to protect against session fixation. |
| `folders.js` | CRUD for folders (`POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `DELETE /:id`). Implements multi-entity cascade deletion. |
| `resources.js` | Multer file ingestion (`POST /folders/:folderId/resources`), metadata inspection (`GET /resources/:id`), binary preview streaming (`GET /resources/:id/preview`), binary downloads (`GET /resources/:id/download`), and file deletion (`DELETE /resources/:id`). |
| `notes.js` | Notes CRUD (`GET /`, `POST /`, `GET /:id`, `PUT / PATCH /:id`, `PATCH /:id/folder`, `DELETE /:id`) and batch import (`POST /migrate`). |
| `flashcards.js` | Flashcards CRUD (`GET /`, `POST /`, `POST /generate`, `GET /:id`, `PUT /:id`, `DELETE /:id`, `PATCH /:id/cards/:cardId/review`). |
| `chat.js` | Conversation orchestration: creation, history pagination, message appending (`POST /conversations/:id/messages`), auto-titling, and context attachment validation. |

#### Scripts & Utilities (`backend/scripts/`)
| File | Responsibility & Implementation |
| :--- | :--- |
| `cleanup-orphans.js` | Scans physical disk folder (`backend/uploads/resources/`) and checks every file against active MongoDB records. Can run in safe dry-run mode or permanent deletion mode (`--delete`). |

---

## 🛠 Major Implementations by Layer

### 1. Presentation & Client Service Layer
- **Decoupled API Clients**: Client code never talks directly to MongoDB; it interacts through specialized singleton services (`NotesService`, `ResourcesService`, `ChatService`).
- **Graceful Error Handling**: All API calls catch network or validation failures and route friendly error messages to `UISystem.showToast()`.
- **Client Pre-validation**: File sizes and extensions are checked in the browser before initiating network transfers, saving bandwidth and server compute.

### 2. Security & Session Layer
- **Stateful Server-Side Sessions**: Uses `express-session` with sessions stored in MongoDB Atlas via `connect-mongo`. Cookies are configured with `HttpOnly: true` (inaccessible to XSS), `SameSite: "lax"`, and `Secure: true` in production.
- **Cache Invalidation & Bfcache Defense**: All protected routes inject strict `Cache-Control: no-store, no-cache, must-revalidate, private, max-age=0` headers so sensitive notes or user screens cannot be viewed by clicking the browser's back button after logout.
- **Origin & Rate Verification**: Strict origin checking for POST requests prevents unauthorized cross-site invocations, and rate limiters protect authentication endpoints from brute force.

### 3. File Storage & Streaming Layer
- **Safe Disk Naming**: Files uploaded via `multer` are renamed using cryptographically secure UUIDs (`crypto.randomUUID() + ext`). The original user-provided filename is retained safely in the MongoDB document.
- **Path Traversal Prevention**: Every disk lookup verifies that the target path resolves strictly inside `backend/uploads/resources/` using `path.resolve` and `path.basename`.
- **Dual Delivery Modes**: Inline preview via `res.sendFile` (for PDF/images/text embedded in modals) and file download via `res.download` with RFC 5987 / RFC 6266 encoded `Content-Disposition`.

---

## 🔄 Deep Dive: Feature Workflows & End-to-End Pipelines

### 4.1 Authentication & Session Lifecycle

```
[User Form Input]
       │
       ▼ (POST /api/auth/signup or /api/auth/login)
[Express Server] ──► [authLimiter Rate Guard] ──► [Origin Validation]
       │
       ▼
[auth.js Route]
   ├── 1. Regex validation (Email, Username 3-20 chars, Strong Password)
   ├── 2. User Model Query (Mongoose: findOne by email or username)
   ├── 3. Password Verification (bcryptjs: comparePassword)
   ├── 4. Session Regeneration: req.session.regenerate() [Fixation Defense]
   ├── 5. Session Storage: req.session.user = { id, name, username, email }
   └── 6. MongoStore saves session to Atlas `sessions` collection
       │
       ▼
[Response: HTTP 200/201] + Set-Cookie: studyos.sid (HttpOnly, SameSite=Lax)
       │
       ▼
[Client Browser]: Redirects to /dashboard.html
```

---

### 4.2 Subject & Folder Management (with Cascading Deletion)

#### Creation & Fetching:
1. **Creation**: User creates "Physics 101" on `library.html`. Client calls `POST /api/folders` with `{ name: "Physics 101" }`.
2. **Persistence**: Server validates name length (1–100 characters), assigns `owner: req.session.user.id`, and saves to MongoDB.
3. **Retrieval**: `GET /api/folders` queries `Folder.find({ owner: userId }).sort({ createdAt: -1 })`.

#### Cascading Deletion Workflow:
When a user deletes a folder, StudyOS executes a strict **7-step data integrity cascade**:

```
[User clicks "Delete Folder"]
              │
              ▼ (DELETE /api/folders/:id)
   ┌────────────────────────────────────────────────────────┐
   │ Step 1: Verify folder ownership in MongoDB              │
   │ Step 2: Query all Resource documents belonging to folder│
   │ Step 3: Unlink & delete all physical files from disk    │
   │ Step 4: Delete all Resource documents from MongoDB     │
   │ Step 5: Prune conversation attachments referencing them │
   │ Step 6: Delete all Conversations inside this folder    │
   │ Step 7: PRESERVE NOTES: Update Note docs in folder to   │
   │         folder: null (Notes are unfiled, not deleted!) │
   │ Step 8: Delete the Folder document from MongoDB        │
   └────────────────────────────────────────────────────────┘
              │
              ▼
[Response: HTTP 200] { message: "Folder and contents deleted successfully." }
```

> [!IMPORTANT]
> **Note Preservation Policy**: Deleting a subject folder removes its conversations and resource files, but **user notes are safely converted to unfiled notes (`folder: null`)** so student notes are never accidentally lost.

---

### 4.3 File & Resource Management (Multer + Mongoose Deep Dive)

Here is exactly how a file moves from the student's computer into the physical filesystem and database:

#### Complete Upload Sequence:

```
[Student selects "Chapter1.pdf" (12 MB)]
               │
               ▼
[resources-service.js (Client)]
   ├── Check 1: Size <= 25 MB ? (12 MB <= 25 MB -> PASS)
   ├── Check 2: Extension in [.pdf, .png, .jpg, .webp, .txt, .md, .pptx, ...] ? (PASS)
   └── Constructs FormData: formData.append('file', file); formData.append('name', 'Chapter 1 Notes');
               │
               ▼ POST /api/folders/:folderId/resources
[backend/server.js]
   └── requireApiAuth verifies active session cookie -> Sets req.session.user
               │
               ▼
[backend/routes/resources.js]
   ├── 1. Pre-validation: Folder.findOne({ _id: folderId, owner: userId })
   │      (Ensures folder exists before any disk write occurs)
   │
   ├── 2. Multer Middleware Execution: upload.single("file")
   │      ├── Multer fileFilter checks MIME type & extension
   │      ├── Multer diskStorage computes destination: backend/uploads/resources/
   │      └── Multer computes filename: crypto.randomUUID() + ".pdf"
   │          (e.g., "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d.pdf")
   │
   ├── 3. Collision Resolution: getUniqueResourceName()
   │      If "Chapter 1 Notes" exists in folder -> renames to "Chapter 1 Notes (1)"
   │
   ├── 4. Mongoose Model Creation:
   │      const resource = new Resource({
   │        name: "Chapter 1 Notes",
   │        originalName: "Chapter1.pdf",
   │        storageFilename: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d.pdf",
   │        mimeType: "application/pdf",
   │        size: 12582912,
   │        folder: folderId,
   │        owner: userId
   │      });
   │
   ├── 5. Database Save: await resource.save();
   │      (If DB save fails: catch block unlinks disk file to prevent orphans)
   │
   └── 6. Serialized JSON response (toJSON strips _id, __v, storageFilename, owner)
               │
               ▼
[Client UI]: Displays new resource card with Preview and Download action buttons.
```

#### Binary Preview & Download Pipelines:
- **Preview (`GET /api/resources/:id/preview`)**:
  - Resolves disk file path safely.
  - Sets `Content-Type: application/pdf` and `Content-Disposition: inline; filename="Chapter 1 Notes.pdf"`.
  - Streams file to browser using `res.sendFile(filePath)` to render inside a viewer modal.
- **Download (`GET /api/resources/:id/download`)**:
  - Sets `Content-Disposition: attachment; filename="Chapter 1 Notes.pdf"`.
  - Initiates download prompt via `res.download(filePath, resource.name)`.

---

### 4.4 Smart Notes & LocalStorage Migration

#### Note Creation & Editing:
1. Notes can be created independently or inside a folder.
2. Rich text content is validated to stay within **15 MB** (protecting the 16 MB MongoDB BSON document ceiling).
3. Notes receive a custom prefixed ID: `note_` + `crypto.randomUUID()`.
4. Moving a note between folders uses `PATCH /api/notes/:id/folder` with `{ folderId: targetId || null }`.

#### Batch LocalStorage Migration:
For students upgrading from older offline versions of StudyOS:
1. `NotesService` checks browser `localStorage` for legacy notes.
2. If found, client calls `POST /api/notes/migrate` with the note array payload.
3. Server validates batch size (<= 500 notes).
4. Checks if note ID already exists (idempotent, prevents duplicate creation).
5. Resolves folder references: If the folder was deleted or missing, automatically re-assigns note to `folder: null` (unfiled).
6. Notes are saved to MongoDB Atlas, and client clears local storage flags.

---

### 4.5 AI Study Chat & Context Attachments

Conversations allow students to discuss course material with an AI study assistant scoped to a specific subject folder:

1. **Creating a Conversation**: `POST /api/folders/:folderId/conversations` creates a thread titled `"New Chat"`.
2. **Attaching Context**:
   - Students can attach notes or uploaded resources to the conversation via `PUT /api/conversations/:id/attachments`.
   - `validateAttachments` strictly checks that every attached note or resource exists, belongs to the current user, and belongs to the specified subject folder.
3. **Sending Messages**:
   - `POST /api/conversations/:id/messages` appends a message (`role: "user"` or `"assistant"`, `content: "..."`).
   - Uses atomic `$push: { messages: newMessage }` and `$inc: { messageCount: 1 }`.
4. **Auto-Titling**:
   - On the very first user message, if the title has not been manually changed, StudyOS generates a neat title from the first 32 characters of the prompt (e.g., *"Summarize Chapter 3..."*).

---

## 💾 Storage Architecture: Multer, Disk & Mongoose

| Component | Technology | Responsibility |
| :--- | :--- | :--- |
| **Physical Binary Storage** | `backend/uploads/resources/` (Local Filesystem) | High-performance storage for binaries (PDFs, images, slides). Preserves database bandwidth and reduces database storage costs. |
| **File Ingestion Engine** | `multer` (`diskStorage`) | Streams incoming multipart HTTP payloads directly to disk under safe UUID filenames, enforcing MIME types and size limits. |
| **Metadata & Structure Storage**| **MongoDB Atlas** via `mongoose` | Stores relationships, ownership references, user profiles, notes, chat transcripts, and session documents. |
| **Session Cache Store** | `connect-mongo` (`MongoStore`) | Manages user session state in the `sessions` MongoDB collection with automatic 24-hour expiration (`ttl`). |

---

## 🛡️ Security, Route Guards & Headers

1. **Server-Side Authentication**:
   - HTML routes check `req.session.user`. If missing, server issues a `302 Redirect` to `/login.html`.
   - API routes use `requireApiAuth` middleware, returning a `401 Unauthorized` JSON response.
2. **Reverse Route Protection**:
   - Logged-in users attempting to load `/login.html`, `/signup.html`, or `/index.html` are automatically forwarded to `/dashboard.html`.
3. **Helmet Security Headers**:
   - Disables sensitive headers (`X-Powered-By`), enforces `X-Content-Type-Options: nosniff`, and configures frame protection.
4. **Bfcache Defense**:
   - All protected pages send `Cache-Control: no-store, no-cache, must-revalidate, private, max-age=0`. Clicking "Back" in the browser after logging out will not expose cached notes or private documents.
5. **Path Traversal Shield**:
   - Disk access functions verify that target filenames do not contain `../` or unauthorized path characters using `path.basename` and path prefix containment.

---

## 🧪 Automated Verification & CLI Utilities

StudyOS includes a complete suite of automated test scripts and database management tools:

| Command | Suite / Script | What It Tests |
| :--- | :--- | :--- |
| `npm test` | `tests/test-full-auth.js` | 16-point auth verification: Bcrypt hashing, sessions, cookie flags, route protection, bfcache headers. |
| `npm run test:folders` | `tests/test-folders.js` | Folder CRUD operations, title validation, owner isolation, and query indexing. |
| `npm run test:resources` | `tests/test-resources.js` | Multer file uploads, MIME validation, 25MB cap, binary preview, and safe unlinking. |
| `npm run test:notes` | `tests/test-notes.js` | Note creation, editing, folder tagging, 15MB limit enforcement, and localStorage batch migration. |
| `npm run test:flashcards` | `tests/test-flashcards.js` | Flashcard auth guards, deck/card validation, generator service, and study progress calculation. |
| `npm run test:chat` | `tests/test-chat.js` | Conversation lifecycle, context attachment validation, message appending, and auto-titling. |
| `npm run test:phase5` | `tests/test-phase5.js` | System integrity: Multi-tenant folder deletion cascade, note preservation, and orphan scanning. |
| `npm run check-db` | `check-db.js` | Inspects live Atlas database: prints formatted table of users, password hashes, and active sessions. |
| `npm run cleanup:orphans`| `scripts/cleanup-orphans.js` | Cross-checks disk files against MongoDB `storageFilename` records. Add `--delete` to remove orphaned files. |

---

## 🚀 Quick Start & Setup Guide

### 1. Prerequisites
- **Node.js** (v18.x or higher)
- **MongoDB Atlas** cluster or a local MongoDB database instance

### 2. Configuration
Navigate to the `backend/` directory:
```powershell
cd backend
```

Create a `.env` file from the provided template:
```powershell
copy .env.example .env
```

Configure your `.env` settings:
```env
PORT=3000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/studyos?retryWrites=true&w=majority
SESSION_SECRET=your_super_secret_session_key_here
APP_ORIGIN=http://localhost:3000
```

### 3. Install Dependencies & Build Frontend
From the project root:
```powershell
npm run install:all
npm run build
```

### 4. Start the Application
Start Express serving APIs, classic HTML/JS, and the built React SPA (`frontend/react/dist`):
```powershell
npm start
```

Or run backend watch mode + Vite React dev server in parallel terminals:
```powershell
# Terminal 1 (Express backend)
npm run dev:backend

# Terminal 2 (Vite dev server with proxy for Express APIs & HTML pages)
npm run dev:frontend
```

Open your browser to **[http://localhost:3000](http://localhost:3000)** (production Express serving `frontend/react/dist`) or **[http://localhost:5173](http://localhost:5173)** (Vite dev mode).
