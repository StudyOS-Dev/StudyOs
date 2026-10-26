/**
 * StudyOS - Client-side Session Guard & Auth Management
 *
 * Verifies authentication against the Express / MongoDB Atlas session backend.
 * Protects pages from unauthorized access, back-navigation leaks, and bfcache.
 */

// Immediate synchronous check: if no active profile, redirect immediately before rendering
if (!localStorage.getItem("currentUser")) {
  window.location.replace("login.html");
}

async function verifyAuthSession() {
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
        return true;
      }
    }
  } catch (err) {
    console.warn("StudyOS Auth verification error:", err.message);
  }

  // Not authenticated or session expired on server
  localStorage.removeItem("currentUser");
  sessionStorage.clear();
  window.location.replace("login.html");
  return false;
}

// 1. Verify session on standard page load
document.addEventListener("DOMContentLoaded", () => {
  verifyAuthSession();
  setupLogoutListeners();
});

// 2. CRITICAL: Handle Back/Forward Cache (bfcache) navigation
// When a user logs out and clicks the browser Back button, browsers fire 'pageshow'
window.addEventListener("pageshow", (event) => {
  if (event.persisted || !localStorage.getItem("currentUser")) {
    verifyAuthSession();
  }
});

// 3. Attach Logout listeners to all logout triggers
function setupLogoutListeners() {
  const logoutButtons = document.querySelectorAll("#logout, #logout-btn, [data-action='logout']");
  logoutButtons.forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.preventDefault();
      try {
        await fetch("/api/auth/logout", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json"
          }
        });
      } catch (err) {
        console.error("Logout request failed:", err);
      } finally {
        localStorage.removeItem("currentUser");
        sessionStorage.clear();
        // Replace current history entry so user cannot click 'Back' to return to dashboard
        window.location.replace("login.html");
      }
    });
  });
}
