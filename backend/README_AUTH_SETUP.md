# StudyOS — Authentication & Backend Architecture Guide

Welcome to the backend documentation for **StudyOS**. This guide is written for beginners to help you understand every part of the authentication system, prepare for viva questions, and maintain or extend your application with confidence.

---

## 1. Core Concepts Explained Simply

| Technology / Term | What It Does in StudyOS |
| :--- | :--- |
| **Frontend** | The visual user interface running in your browser (`index.html`, `login.html`, `signup.html`, CSS, and JavaScript). |
| **Backend** | The Node.js and Express server running on your machine that processes incoming requests, talks to the database, and enforces security. |
| **Express.js** | A lightweight web application framework for Node.js. It handles HTTP routes (like `/api/auth/login`), processes middleware, and serves files. |
| **MongoDB Atlas** | A managed cloud NoSQL database that holds your persistent data (such as users and active sessions). |
| **Mongoose** | An Object Data Modeling (ODM) library for MongoDB. It allows us to define structured schemas (e.g., `User` schema) with validation and pre-save hooks. |
| **bcryptjs** | A cryptographic hashing library. It converts plain-text passwords into irreversible, salted cryptographic hashes (e.g., `$2b$10$...`) so passwords are never stored in plain text. |
| **Sessions** | Server-side memory/database records tracking who is currently logged in. Even if a user refreshes the page, the server remembers them. |
| **Cookies (`studyos.sid`)** | A small, encrypted identifier stored by the browser with the `HttpOnly` flag. On every request, the browser sends this cookie to the server to prove identity. |
| **`.env`** | A configuration file storing environment variables (database connection string, port, session secret). It is kept out of Git to protect secrets. |

---

## 2. Project Folder Structure

```text
StudyOS/
├── backend/
│   ├── models/
│   │   └── User.js                 <-- Mongoose schema for user accounts & bcrypt hashing
│   ├── routes/
│   │   └── auth.js                 <-- Express endpoints: /signup, /login, /logout, /me
│   ├── .env                        <-- Private config (MONGODB_URI, SESSION_SECRET) [IGNORED BY GIT]
│   ├── .gitignore                  <-- Prevents node_modules/ and .env from being committed
│   ├── package.json                <-- Backend dependencies & scripts (start, dev, test)
│   ├── README_AUTH_SETUP.md        <-- This beginner-friendly learning guide
│   ├── server.js                   <-- Main Express server, session store, security & page routing
│   └── test-full-auth.js           <-- Automated 16-point authentication verification suite
├── js/
│   ├── auth.js                     <-- Client-side session guard for protected pages
│   ├── dashboard.js                <-- Dashboard logic
│   ├── folder.js                   <-- Folder workspace logic
│   ├── library.js                  <-- Library page logic
│   ├── login.js                    <-- Shared auth form helpers
│   └── notes.js                    <-- Smart Notes editor controller
├── .gitignore                      <-- Root Git ignore for sensitive environment files
├── dashboard.html                  <-- Main student dashboard [PROTECTED]
├── folder.html                     <-- Folder workspace [PROTECTED]
├── folder-notes.html               <-- Folder notes view [PROTECTED]
├── folder-resources.html           <-- Folder resources view [PROTECTED]
├── index.html                      <-- Public landing page [PUBLIC]
├── library.html                    <-- Subject library [PROTECTED]
├── login.html                      <-- Login page [PUBLIC]
├── notes.html                      <-- Full-page Smart Notes editor [PROTECTED]
└── signup.html                     <-- Account creation page [PUBLIC]
```

---

## 3. How Signup Works (Step by Step)

```mermaid
sequenceDiagram
    autonumber
    actor User as Student (Browser)
    participant Front as signup.html
    participant Server as Express Server
    participant DB as MongoDB Atlas

    User->>Front: Enters Name, Email, Username, Password
    Front->>Front: Validates fields & regex on client
    Front->>Server: POST /api/auth/signup (JSON)
    Server->>Server: Re-validates required formats
    Server->>DB: Query for existing email or username
    alt Duplicate Found
        Server-->>Front: 409 Conflict ("Email/Username already exists")
        Front-->>User: Displays error message
    else New Account
        Server->>Server: bcrypt hashes password ($2b$10$...)
        Server->>DB: Saves User document
        Server->>Server: Regenerates session (req.session.user)
        Server->>DB: Saves session record to sessions collection
        Server-->>Front: 201 Created + Sets studyos.sid Cookie
        Front->>Front: Saves non-sensitive profile to localStorage
        Front->>User: Redirects to dashboard.html
    end
```

1. **Client Submission:** The user fills out `signup.html` and clicks **Create Account**.
2. **Client Validation:** Checks that all fields are filled, email is valid, username is 3–20 characters, password meets requirements (uppercase, lowercase, number, special char), and passwords match.
3. **API Request:** Sends a `POST /api/auth/signup` request with `credentials: 'same-origin'`.
4. **Server Validation & Duplicate Check:** The server independently verifies the input and checks if the email or username is already registered.
5. **Password Hashing:** `models/User.js` runs a Mongoose `pre("save")` hook to hash the password with `bcryptjs`.
6. **Session Creation & Fixation Defense:** The server calls `req.session.regenerate()` to issue a fresh session ID, stores `{ id, name, username, email }` in the session, and writes it to MongoDB Atlas.
7. **Cookie & Redirect:** Express sends back the `studyos.sid` cookie with `HttpOnly` and `SameSite=Lax`. The frontend redirects the user to `dashboard.html`.

---

## 4. How Login Works (Step by Step)

1. **User Input:** The student enters their email or username and password in `login.html`.
2. **Request:** The frontend sends `POST /api/auth/login` with `{ identifier, password }`.
3. **Database Query:** The server queries MongoDB with `$or: [{ email: identifier }, { username: identifier }]`.
4. **Password Verification:** If found, the server calls `bcrypt.compare(password, user.password)`. If either the user is missing or the password doesn't match, a generic `"Incorrect email/username or password"` error is returned (preventing username enumeration).
5. **Session Regeneration:** The server generates a new session ID and assigns `req.session.user`.
6. **Cookie & Redirect:** The server responds with `200 OK`, sets the session cookie, and the frontend navigates to `dashboard.html`.

---

## 5. Sessions vs. User Records: What's the Difference?

| Feature | User Records (`users` collection) | Session Records (`sessions` collection) |
| :--- | :--- | :--- |
| **Purpose** | Stores long-term user accounts. | Stores temporary login states. |
| **Lifespan** | Permanent (until the account is deleted). | Temporary (expires after 24 hours or on logout). |
| **Contents** | Name, email, username, bcrypt password hash. | Session ID, expiration time, active user reference. |
| **Security Role** | Verifies credentials at login time. | Verifies identity on every subsequent page visit. |

> **Why Not Store Passwords in LocalStorage?**  
> `localStorage` is accessible to any JavaScript running on the page (vulnerable to XSS). Passwords should **never** be stored in `localStorage`. Only non-sensitive public display data (like `currentUser.name`) is kept in `localStorage` for visual presentation.

---

## 6. Important Backend Files

### `backend/server.js`
- Loads `.env` configuration.
- Sets up security headers via `helmet({ contentSecurityPolicy: false })` (allowing Tailwind CDN and Google Fonts).
- Configures `express-session` backed by `connect-mongo`.
- **Server-Side Route Protection (`requireAuth`):** Redirects unauthenticated visitors trying to open `/dashboard.html`, `/library.html`, `/notes.html`, etc. to `/login.html`.
- **Reverse Route Protection (`redirectIfAuthenticated`):** Blocks authenticated users from visiting public guest pages (`/`, `/index.html`, `/login.html`, `/signup.html`) and redirects them straight to `/dashboard.html`.
- **Anti-Back-Navigation Caching Defense:** Sets `Cache-Control: no-store, no-cache, must-revalidate, private, max-age=0` on all protected routes to disable browser back-forward cache (bfcache), preventing post-logout back-button leaks.
- Mounts `/api/auth` routes with rate limiting (100 requests per 15 minutes).
- Serves static assets (`/js`, `/css`, `/images`).

### `backend/models/User.js`
- Mongoose schema for users.
- Validates field constraints (e.g., username regex, email format).
- Contains the `pre('save')` hook that runs `bcrypt.hash()` before writing to MongoDB.
- Includes `comparePassword()` helper method.
- Automatically removes `password` from any JSON responses.

### `backend/routes/auth.js`
- `POST /api/auth/signup`: Account creation and initial session setup.
- `POST /api/auth/login`: Credential validation and session regeneration.
- `POST /api/auth/logout`: Calls `req.session.destroy()` and clears `studyos.sid` cookie.
- `GET /api/auth/me`: Returns `{ authenticated: true, user: ... }` for session verification.

### `js/auth.js`
- Runs on protected pages (`dashboard.html`, `library.html`, `notes.html`, `folder*.html`).
- **Instant Guard:** Immediately redirects unauthenticated visitors to `login.html` before rendering.
- **Bfcache Defense:** Listens for the `pageshow` event to catch browser history "Back" button presses after logout and immediately verify the session with `/api/auth/me`.
- **Clean Logout:** Uses `window.location.replace("login.html")` so the dashboard URL is removed from the browser history stack.
- Contacts `GET /api/auth/me` to ensure the session is active on the server.
- Synchronizes `localStorage.currentUser` for UI components.
- Binds to any `#logout` buttons in navigation to execute clean server logouts.

---

## 7. Required Environment Variables

Your `backend/.env` file requires these variables:

```env
# Port on which StudyOS runs
PORT=3000

# Environment mode: development or production
NODE_ENV=development

# Frontend origin allowed to post to /api/auth
APP_ORIGIN=http://localhost:3000

# MongoDB Atlas connection string (use %40 in place of any @ in your password)
MONGODB_URI=mongodb+srv://<USERNAME>:<ENCODED_PASSWORD>@<CLUSTER>.mongodb.net/studyos?retryWrites=true&w=majority

# Secret key used to sign session cookies (random 64-character hex string)
SESSION_SECRET=<RANDOM_64_CHAR_HEX_KEY>
```

> **Note on Passwords with Special Characters:**  
> If your MongoDB Atlas password contains an `@` symbol, encode it as `%40` in the connection string.

---

## 8. How to Install & Run the Server

Open PowerShell in the project directory:

```powershell
# 1. Navigate to the backend folder
cd c:\Users\ASUS\StudyOs\backend

# 2. Install dependencies (only needed once)
npm install

# 3. Start server in development mode (with auto-restart on changes)
npm run dev

# Alternatively, start in standard mode:
npm start
```

Once running, open your browser to:
👉 **`http://localhost:3000`**

---

## 9. How to Test Signup, Login, and Logout

1. **Signup:**
   - Open `http://localhost:3000/signup.html`.
   - Enter your name, email, username, and a strong password (e.g. `StudyOS2026!`).
   - Click **Create Account**. You will be logged in and redirected to `dashboard.html`.
2. **Session Persistence:**
   - On `dashboard.html`, press **F5** to refresh the page.
   - You should remain logged in without getting kicked back to login.
3. **Logout:**
   - Click **Logout** in the left sidebar navigation.
   - You will be logged out and returned to `login.html`.
4. **Protected Route Check:**
   - While logged out, try typing `http://localhost:3000/dashboard.html` in your address bar.
   - The server will immediately redirect you to `/login.html`.
5. **Login:**
   - On `login.html`, enter your registered username or email and password.
   - Click **Log In**. You will enter the dashboard.

---

## 10. How to Run Automated Tests

A 16-point automated test suite is built into the backend. Run it anytime:

```powershell
cd c:\Users\ASUS\StudyOs\backend
npm test
```

This verifies:
- Atlas connection.
- Landing page load.
- Protected page redirection for guests.
- Password strength validation.
- Password mismatch rejection.
- Valid user registration.
- Bcrypt hash storage in MongoDB.
- Duplicate email/username rejection.
- Session persistence (`/api/auth/me`).
- Authenticated access to dashboard.
- Successful logout and session destruction.
- Rejection of invalid passwords.
- Login via email and username.

---

## 11. How to Inspect Users, Sessions & Everything in MongoDB

You have 4 easy ways to check your registered users and database records:

### Method 1: Instant Terminal Inspector (`npm run check-db`) — ⭐ Recommended

You can inspect your live MongoDB Atlas database right from PowerShell without opening a browser:

```powershell
cd c:\Users\ASUS\StudyOs\backend
npm run check-db
```

This immediately queries your live cloud database and prints a clean, formatted table of:
- **Connected Database name** (`studyos`)
- **Available Collections** (`users`, `sessions`)
- **All registered users:** ID, Full Name, Username, Email, Bcrypt password hash, and Registration timestamp
- **Active sessions:** Session ID, active logged-in user, and expiration timestamp

---

### Method 2: MongoDB Atlas Cloud Web Dashboard

1. Open your browser and go to [MongoDB Atlas](https://cloud.mongodb.com/).
2. Log in with your MongoDB credentials.
3. In the left navigation menu, click **Database** (under "Deployment").
4. On your cluster card, click the green **Browse Collections** button.
5. In the database list on the left, locate and click **`studyos`**:
   - **Click `users` collection:**
     You will see every registered student document:
     ```json
     {
       "_id": { "$oid": "6ade233b6dd810e4294372e8" },
       "name": "diya",
       "email": "diya123@gmail.com",
       "username": "diya_123",
       "password": "$2b$10$W9E5G5QF...",
       "createdAt": { "$date": "2026-10-25T15:41:47.000Z" },
       "updatedAt": { "$date": "2026-10-25T15:41:47.000Z" },
       "__v": 0
     }
     ```
   - **Click `sessions` collection:**
     You will see active session cookies managed by `connect-mongo`. When a user logs out, their record is removed automatically.

---

### Method 3: MongoDB Compass (Desktop GUI)

If you have **MongoDB Compass** installed on your computer:
1. Open MongoDB Compass.
2. Paste your `MONGODB_URI` from `backend/.env` into the connection bar.
3. Click **Connect**.
4. Click on the **`studyos`** database in the left sidebar to view the `users` and `sessions` collections with visual search, filters, and edit capabilities.

---

### Method 4: Browser API Verification (`/api/auth/me`)

While the backend server is running (`npm start`), you can check the currently logged-in user in your browser:
1. Open your browser to: **`http://localhost:3000/api/auth/me`**
2. If you are logged in, the server returns your active user details:
   ```json
   {
     "authenticated": true,
     "user": {
       "id": "6ade233b6dd810e4294372e8",
       "name": "diya",
       "username": "diya_123",
       "email": "diya123@gmail.com"
     }
   }
   ```
3. If logged out, it returns: `{"authenticated": false}`.

---

### Explanation of Document Fields in MongoDB

| Field | Meaning |
| :--- | :--- |
| `_id` | Unique 24-character hex ObjectId automatically generated by MongoDB. |
| `name` | The student's full name as entered during signup. |
| `email` | The student's email address (indexed as unique, stored lowercase). |
| `username` | The student's unique login handle (indexed as unique, 3–20 chars). |
| `password` | The salted bcrypt hash. Starts with `$2b$10$...`. Plain-text passwords are never stored. |
| `createdAt` | ISO timestamp marking when the account was created. |
| `updatedAt` | ISO timestamp marking when the user record was last modified. |
| `__v` | Internal Mongoose version key used for document revision tracking. |

---

## 12. Common Errors and Solutions

### 1. `Invalid connection string`
- **Cause:** Your password contains a raw `@`, `:`, or other delimiter that confuses the URI parser.
- **Solution:** Replace `@` with `%40` in `backend/.env`.

### 2. `MongooseServerSelectionError` / Connection Timeout
- **Cause:** Your current IP address is not whitelisted in MongoDB Atlas.
- **Solution:** In Atlas, go to **Network Access** > **Add IP Address** > Choose **Add Current IP Address** or `0.0.0.0/0` (Allow Access from Anywhere for development).

### 3. `EADDRINUSE: address already in use :::3000`
- **Cause:** An earlier Node process is still running on port 3000.
- **Solution:** In PowerShell, kill existing node processes:
  ```powershell
  Stop-Process -Name node -Force
  ```

### 4. `Cannot find module '...'`
- **Cause:** Dependencies were not installed in the `backend/` directory.
- **Solution:**
  ```powershell
  cd c:\Users\ASUS\StudyOs\backend
  npm install
  ```

---

## 13. Files to Edit When Adding New Features

- **Adding a new database collection (e.g. Notes, Flashcards):**
  - Create `backend/models/Note.js`.
  - Create `backend/routes/notes.js`.
  - Mount it in `backend/server.js`: `app.use("/api/notes", noteRoutes)`.
- **Modifying the user profile:**
  - Update `backend/models/User.js`.
  - Update public fields returned in `backend/routes/auth.js`.
- **Adding a new protected HTML page:**
  - Add the filename to the `protectedHtmlPages` set in `backend/server.js`.
  - Add `<script src="js/auth.js"></script>` to the new page.

---

## 14. What Is Complete & What Remains

### Completed:
- Full-stack login and signup connected to MongoDB Atlas.
- Bcrypt password hashing and validation.
- Server-side MongoDB session store (`connect-mongo`).
- Cookie handling (`HttpOnly`, `SameSite=Lax`).
- Protected page server redirects.
- Client-side auth guard (`js/auth.js`) and logout.
- 16-point automated test suite (`npm test`).
- Zero visual or styling alterations to existing frontend pages.

### Future Scope (After Tuesday's Submission):
- Password reset email flow (`Forgot password?`).
- OAuth / Google Sign-In integration.
- Notes API connected to MongoDB rather than `localStorage`.

