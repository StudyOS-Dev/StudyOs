/**
 * StudyOS - Client-side Session Guard & Auth Management
 *
 * Verifies authentication against the Express / MongoDB Atlas session backend.
 * Protects pages from unauthorized access, back-navigation leaks, and bfcache.
 * Server session is the sole source of truth for authentication state.
 */

// Shared in-flight promise to deduplicate concurrent verifyAuthSession calls
let authVerificationPromise = null;
let isLoggingOut = false;

/**
 * Verify authentication session with the server (/api/auth/me).
 *
 * States handled:
 * - Authenticated: stores user in localStorage, dispatches event, returns true.
 * - Unauthenticated (confirmed by server): clears auth storage, redirects to login.html, returns false.
 * - Server Error (5xx) / Offline (network error): does NOT redirect or clear session; returns null.
 */
async function verifyAuthSession() {
  if (authVerificationPromise) {
    return authVerificationPromise;
  }

  authVerificationPromise = (async () => {
    try {
      const res = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          Accept: "application/json"
        }
      });

      if (res.ok) {
        const data = await res.json();
        if (data.authenticated && data.user) {
          localStorage.setItem("currentUser", JSON.stringify(data.user));
          cleanupLegacyBrowserStorage(data.user);
          window.dispatchEvent(
            new CustomEvent("studyos:authenticated", { detail: data.user })
          );
          return true;
        } else {
          // Server explicitly reported session is unauthenticated / expired
          localStorage.removeItem("currentUser");
          sessionStorage.clear();
          window.location.replace("login.html");
          return false;
        }
      } else if (res.status === 401) {
        // Explicitly unauthorized response
        localStorage.removeItem("currentUser");
        sessionStorage.clear();
        window.location.replace("login.html");
        return false;
      } else {
        // Server returned an error (500, 502, 503, etc.) - do not assume logged out
        console.error("StudyOS Auth: Server error verifying session (status " + res.status + ")");
        window.dispatchEvent(
          new CustomEvent("studyos:auth-error", { detail: { status: res.status } })
        );
        return null;
      }
    } catch (err) {
      // Network connectivity failure / offline - do not assume logged out
      console.warn("StudyOS Auth: Network connection error verifying session:", err.message);
      window.dispatchEvent(
        new CustomEvent("studyos:auth-error", { detail: { message: err.message } })
      );
      return null;
    } finally {
      authVerificationPromise = null;
    }
  })();

  return authVerificationPromise;
}

/**
 * Handles unified server-side logout request.
 * Awaits server completion before redirecting.
 */
async function handleLogout(e) {
  if (e) e.preventDefault();
  if (isLoggingOut) return;
  isLoggingOut = true;

  const targetBtn = e && e.currentTarget ? e.currentTarget : null;
  if (targetBtn) {
    targetBtn.style.pointerEvents = "none";
  }

  try {
    const res = await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      }
    });

    if (res.ok || res.status === 401) {
      // Invalidation confirmed by server, or session was already unauthenticated
      localStorage.removeItem("currentUser");
      sessionStorage.clear();
      window.location.replace("login.html");
    } else if (res.status === 403) {
      // Origin validation rejection - strictly NOT treated as a successful logout
      let errMsg = "Request origin is not allowed.";
      try {
        const data = await res.json();
        if (data && data.message) errMsg = data.message;
      } catch (_) {}
      console.error("StudyOS Auth: Logout rejected by origin validation (403):", errMsg);
      const originErr = "Logout failed: " + errMsg + " Please verify you are using an authorized address (e.g., http://localhost:3000).";
      if (window.StudyOSUI) {
        window.StudyOSUI.toast(originErr, "error", 5000);
      } else {
        console.error(originErr);
      }
      if (targetBtn) targetBtn.style.pointerEvents = "";
      isLoggingOut = false;
    } else if (res.status >= 500) {
      // Server-side session destruction failure
      let errMsg = "Server error during session invalidation.";
      try {
        const data = await res.json();
        if (data && data.message) errMsg = data.message;
      } catch (_) {}
      console.error("StudyOS Auth: Server failed to destroy session (5xx):", errMsg);

      // Server cleared the client cookie but failed in session store.
      // Clear client-side storage and provide a clear recovery path to avoid trapping user.
      localStorage.removeItem("currentUser");
      sessionStorage.clear();
      let proceed = true;
      if (window.StudyOSUI) {
        proceed = await window.StudyOSUI.confirm({
          title: "Session Notice",
          message: errMsg + " Your local session has been cleared. Would you like to proceed to the login page?",
          confirmText: "Go to Login",
          cancelText: "Stay Here",
          icon: "logout"
        });
      }
      if (proceed) {
        window.location.replace("login.html");
      } else {
        if (targetBtn) targetBtn.style.pointerEvents = "";
        isLoggingOut = false;
      }
    } else {
      // Other unexpected client or status error
      let errMsg = "Logout failed.";
      try {
        const data = await res.json();
        if (data && data.message) errMsg = data.message;
      } catch (_) {}
      console.error("StudyOS Auth: Unexpected response during logout (" + res.status + "):", errMsg);
      if (window.StudyOSUI) {
        window.StudyOSUI.toast("Logout failed: " + errMsg, "error");
      } else {
        console.error("Logout failed: " + errMsg);
      }
      if (targetBtn) targetBtn.style.pointerEvents = "";
      isLoggingOut = false;
    }
  } catch (err) {
    console.error("StudyOS Auth: Network error during logout:", err);
    const netErr = "Could not connect to the authentication server to log out. Please check your network connection.";
    if (window.StudyOSUI) {
      window.StudyOSUI.toast(netErr, "error");
    } else {
      console.error(netErr);
    }
    if (targetBtn) targetBtn.style.pointerEvents = "";
    isLoggingOut = false;
  }
}

// 1. Verify session immediately and attach listeners on DOMContentLoaded
verifyAuthSession();

document.addEventListener("DOMContentLoaded", () => {
  setupLogoutListeners();
});

// 2. CRITICAL: Handle Back/Forward Cache (bfcache) navigation
// When a user logs out and clicks the browser Back button, browsers fire 'pageshow'
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    verifyAuthSession();
  }
});

// 3. Attach Logout listeners to all logout triggers
function setupLogoutListeners() {
  const logoutButtons = document.querySelectorAll(
    "#logout, #logout-btn, [data-action='logout']"
  );
  logoutButtons.forEach((btn) => {
    btn.removeEventListener("click", handleLogout);
    btn.addEventListener("click", handleLogout);
  });
}

/**
 * Safely cleans up obsolete browser storage from earlier StudyOS phases:
 * - Legacy client chat history (studyos_chats_<email>) now persisted in MongoDB.
 * - Legacy client folders (localStorage.folders) now persisted in MongoDB.
 * - Legacy client resources IndexedDB ('studyos_resources_db') now persisted in MongoDB & filesystem.
 *
 * Explicitly preserves:
 * - 'currentUser' (active session metadata)
 * - 'studyos_notes_<email>' (local notes cache / offline notes)
 * - 'studyos_notes_backup_<email>' (safety backup of pre-migration notes)
 * - 'studyos_notes_migrated_<email>' (migration status flag)
 * - Session cookies ('studyos.sid')
 */
function cleanupLegacyBrowserStorage(user) {
  try {
    if (typeof localStorage !== "undefined") {
      // 1. Remove legacy chat history key
      if (user && user.email) {
        const legacyChatKey = "studyos_chats_" + user.email;
        if (localStorage.getItem(legacyChatKey) !== null) {
          localStorage.removeItem(legacyChatKey);
        }
      }

      // Also clean any un-namespaced legacy chat keys if present
      if (localStorage.getItem("studyos_chats") !== null) {
        localStorage.removeItem("studyos_chats");
      }

      // 2. Remove legacy client-side folders array
      if (localStorage.getItem("folders") !== null) {
        localStorage.removeItem("folders");
      }
    }

    // 3. Delete obsolete IndexedDB resource database ('studyos_resources_db')
    if (typeof window !== "undefined" && window.indexedDB && typeof window.indexedDB.deleteDatabase === "function") {
      try {
        const req = window.indexedDB.deleteDatabase("studyos_resources_db");
        req.onerror = function() {
          // Non-critical; silently ignored
        };
        req.onsuccess = function() {
          // Successfully purged legacy resources database
        };
      } catch (idbErr) {
        // Silently ignore if blocked or unavailable in private browsing
      }
    }
  } catch (err) {
    console.warn("StudyOS Auth: Non-critical notice during legacy storage cleanup:", err.message);
  }
}

// Expose public auth utilities on window for use by application scripts
window.StudyOSAuth = {
  verifyAuthSession,
  handleLogout,
  cleanupLegacyBrowserStorage,
  getCurrentUser: () => {
    try {
      return JSON.parse(localStorage.getItem("currentUser"));
    } catch (_) {
      return null;
    }
  }
};
