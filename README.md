# StudyOS 🎓

A minimalist, distraction-free operating system and study suite for students, featuring Smart Notes, Subject Library, and secure authentication backed by Node.js, Express, and MongoDB Atlas.

---

## 🚀 Quick Start Guide

### 1. Configure Environment Variables

1. Go to the `backend/` folder:
   ```powershell
   cd c:\Users\ASUS\StudyOs\backend
   ```
2. Ensure you have your `.env` file set up (copy `.env.example` if on a new clone):
   ```powershell
   cp .env.example .env
   ```
3. Fill in your `MONGODB_URI` and `SESSION_SECRET` in `backend/.env`.

### 2. Install Dependencies & Start Server

```powershell
npm install
node server.js
```

Or run in development watch mode:
```powershell
npm run dev
```

The application is now accessible at:
👉 **[http://localhost:3000](http://localhost:3000)**

---

## 🔍 How to Check MongoDB Users & Database Records

You can inspect your live database records in **4 different ways**:

### 1. Instant Terminal Inspector (Fastest) ⭐

Run this command in the `backend/` folder:

```powershell
cd c:\Users\ASUS\StudyOs\backend
npm run check-db
```

This prints a formatted table directly in your terminal:
- All registered users (`name`, `username`, `email`, bcrypt hash preview, registration time)
- Database connection status and collection names (`users`, `sessions`)
- Active sessions and session expiration dates

### 2. MongoDB Atlas Web Console

1. Go to [MongoDB Atlas](https://cloud.mongodb.com/) and sign in.
2. In the left menu, click **Database** under **Deployment**.
3. Click the green **Browse Collections** button on your cluster.
4. Select the **`studyos`** database:
   - **`users`**: Contains all registered user accounts with encrypted bcrypt passwords.
   - **`sessions`**: Contains active session records managed by `connect-mongo`.

### 3. MongoDB Compass (Desktop App)

1. Open MongoDB Compass.
2. Paste the `MONGODB_URI` from `backend/.env`.
3. Click **Connect** and select the **`studyos`** database.

### 4. In Browser (Current Session Verification)

Open your browser to:
👉 **`http://localhost:3000/api/auth/me`**
- If logged in, it returns your user object `{ authenticated: true, user: { ... } }`.
- If logged out, it returns `{ authenticated: false }`.

---

## 🧪 Testing the Authentication System

Run the automated 16-point test suite anytime:

```powershell
cd c:\Users\ASUS\StudyOs\backend
npm test
```

This validates:
- Cloud database connection to MongoDB Atlas.
- Weak password and password mismatch rejections.
- Account creation with unique email and username enforcement.
- Bcrypt password hashing (`$2b$10$...`).
- Server-side sessions and cookie security (`studyos.sid`, `HttpOnly`, `SameSite=Lax`).
- Server-side route protection (redirecting unauthorized visitors to `/login.html`).
- Reverse route protection (blocking authenticated users from `/index.html`, `/login.html`, `/signup.html`).
- Bfcache defense (`Cache-Control: no-store` prevents post-logout back-button leaks).
- Login with either email or username.
- Logout and session invalidation.

---

## 🛡️ Privacy & Git Safety Check

> [!NOTE]
> **Is it safe to `git push` this repository?**  
> **YES.** Your privacy and credentials are fully protected:
> - `backend/.env` is strictly ignored by `.gitignore` and **will never be committed or pushed**.
> - `backend/node_modules/` is excluded.
> - A safe `backend/.env.example` template is provided for reviewers and collaborators.
> - Old temporary testing scripts in `scratch/` have been completely removed.
> - No hardcoded secrets, connection strings, or personal passwords exist in any tracked code files.

---

## 📂 Project Structure

```text
StudyOS/
├── backend/
│   ├── models/
│   │   └── User.js              # Mongoose user schema with bcrypt hashing hook
│   ├── routes/
│   │   └── auth.js              # /signup, /login, /logout, /me API routes
│   ├── check-db.js              # Terminal database inspector utility (npm run check-db)
│   ├── server.js                # Express server, session store, security headers & page routing
│   ├── test-full-auth.js        # 16-point automated verification suite (npm test)
│   ├── README_AUTH_SETUP.md     # In-depth viva preparation & architecture documentation
│   ├── .env.example             # Safe environment variable template for Git
│   ├── .gitignore               # Backend Git isolation rules
│   └── package.json             # Backend dependencies & npm scripts
├── js/
│   ├── auth.js                  # Client-side session guard & bfcache listener
│   ├── dashboard.js             # Dashboard interactions
│   ├── folder.js                # Folder workspace management
│   ├── library.js               # Subject library controller
│   └── notes.js                 # Smart Notes full-page editor logic
├── index.html                   # Public landing page
├── login.html                   # Login page (email/username, black input text, eye toggle)
├── signup.html                  # Signup page (name, email, username, pw, eye toggle)
├── dashboard.html               # Student dashboard [Protected]
├── notes.html                   # Smart Notes full-page writing workspace [Protected]
├── library.html                 # Subject library [Protected]
├── .gitignore                   # Root Git privacy & ignore rules
└── README.md                    # Main project guide
```

---

For in-depth viva explanations and common question preparations, see [backend/README_AUTH_SETUP.md](backend/README_AUTH_SETUP.md).
