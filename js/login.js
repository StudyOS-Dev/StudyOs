/**
 * StudyOS - Login & Signup Client Controller
 * Connects login/signup forms to the Express backend (/api/auth)
 */

document.addEventListener("DOMContentLoaded", () => {
  // --- SIGNUP LOGIC ---
  const signupName = document.getElementById("signup-name");
  const signupEmail = document.getElementById("signup-email");
  const signupUsername = document.getElementById("signup-username");
  const signupPassword = document.getElementById("signup-password");
  const signupConfirm = document.getElementById("signup-confirm");
  const btnSignup = document.getElementById("btn-signup");
  const signupError = document.getElementById("signup-error");

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z\d\s]).{8,}$/;

  function showSignupError(msg) {
    if (signupError) {
      signupError.textContent = msg;
      signupError.style.display = "block";
      signupError.classList.remove("hidden");
    }
  }

  function clearSignupError() {
    if (signupError) {
      signupError.style.display = "none";
      signupError.classList.add("hidden");
    }
  }

  if (btnSignup) {
    btnSignup.addEventListener("click", async () => {
      clearSignupError();

      const name = signupName ? signupName.value.trim() : "";
      const email = signupEmail ? signupEmail.value.trim().toLowerCase() : "";
      const username = signupUsername ? signupUsername.value.trim().toLowerCase() : "";
      const password = signupPassword ? signupPassword.value : "";
      const confirm = signupConfirm ? signupConfirm.value : "";

      if (!name || !email || !username || !password || !confirm) {
        return showSignupError("All fields are required.");
      }
      if (!emailRegex.test(email)) {
        return showSignupError("Please enter a valid email address.");
      }
      if (!usernameRegex.test(username)) {
        return showSignupError("Username must be 3–20 characters using only letters, numbers, or underscores.");
      }
      if (!passwordRegex.test(password)) {
        return showSignupError("Password must be at least 8 characters with uppercase, lowercase, a number, and a special character.");
      }
      if (password !== confirm) {
        return showSignupError("Passwords do not match.");
      }

      btnSignup.disabled = true;
      const originalText = btnSignup.innerHTML;
      btnSignup.innerHTML = 'Creating account... <span class="material-symbols-outlined text-[18px]">sync</span>';

      try {
        const response = await fetch("/api/auth/signup", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json"
          },
          body: JSON.stringify({ name, email, username, password, confirmPassword: confirm })
        });

        const data = await response.json();

        if (!response.ok) {
          showSignupError(data.message || "Signup failed. Please try again.");
          btnSignup.disabled = false;
          btnSignup.innerHTML = originalText;
          return;
        }

        localStorage.setItem("currentUser", JSON.stringify(data.user));
        window.location.href = "dashboard.html";
      } catch (err) {
        console.error("Signup error:", err);
        showSignupError("Could not connect to the authentication server. Please ensure the backend is running.");
        btnSignup.disabled = false;
        btnSignup.innerHTML = originalText;
      }
    });
  }

  // --- LOGIN LOGIC ---
  const formLogin = document.getElementById("form-login");
  const loginEmail = document.getElementById("email");
  const loginPassword = document.getElementById("password");
  const btnLogin = document.getElementById("btn-login");
  const loginError = document.getElementById("login-error");

  function showLoginError(msg) {
    if (loginError) {
      loginError.textContent = msg;
      loginError.style.display = "block";
      loginError.classList.remove("hidden");
    }
  }

  function clearLoginError() {
    if (loginError) {
      loginError.style.display = "none";
      loginError.classList.add("hidden");
    }
  }

  async function handleLogin(e) {
    if (e) e.preventDefault();
    if (btnLogin && btnLogin.disabled) return;

    clearLoginError();

    const identifier = loginEmail ? loginEmail.value.trim() : "";
    const password = loginPassword ? loginPassword.value : "";

    if (!identifier || !password) {
      return showLoginError("Email/username and password are required.");
    }

    if (btnLogin) {
      btnLogin.disabled = true;
      const originalText = btnLogin.innerHTML;
      btnLogin.innerHTML = 'Logging in... <span class="material-symbols-outlined text-[18px]">sync</span>';

      try {
        const response = await fetch("/api/auth/login", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json"
          },
          body: JSON.stringify({ identifier, password })
        });

        const data = await response.json();

        if (!response.ok) {
          showLoginError(data.message || "Incorrect email/username or password. Please try again.");
          btnLogin.disabled = false;
          btnLogin.innerHTML = originalText;
          return;
        }

        localStorage.setItem("currentUser", JSON.stringify(data.user));
        window.location.href = "dashboard.html";
      } catch (err) {
        console.error("Login error:", err);
        showLoginError("Could not connect to the authentication server. Please ensure the backend is running.");
        btnLogin.disabled = false;
        btnLogin.innerHTML = originalText;
      }
    }
  }

  if (btnLogin) {
    btnLogin.addEventListener("click", handleLogin);
  }

  if (formLogin) {
    formLogin.addEventListener("submit", handleLogin);
    formLogin.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleLogin(e);
      }
    });
  }
});
