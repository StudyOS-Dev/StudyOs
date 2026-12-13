const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const mongoose = require("mongoose");

async function runTests() {
  console.log("=========================================");
  console.log("       StudyOS Full Auth Test Suite      ");
  console.log("=========================================");

  // 1. Check MongoDB Atlas Connection
  console.log("\n[Test 1] Connecting to MongoDB Atlas...");
  await mongoose.connect(process.env.MONGODB_URI);
  console.log("  PASS: MongoDB Atlas connected to database:", mongoose.connection.name);

  // Clean up any test user if exists
  const User = require("../models/User");
  let testEmail = "test_studyos_" + Date.now() + "@example.com";
  const testUsername = "tester_" + Math.floor(Math.random() * 10000);
  const testPassword = "Password123@!";
  const otpService = require("../utils/otp");

  let exitCode = 0;
  try {
    // 2. Start server on an ephemeral port for testing
  console.log("\n[Test 2] Starting Express Application...");
  process.env.PORT = "3099";
  const server = require("../server");
  await new Promise((r) => setTimeout(r, 1500));

  const BASE_URL = "http://localhost:3099";

  let sessionCookie = null;

  async function apiRequest(endpoint, options = {}) {
    const headers = options.headers || {};
    if (sessionCookie) {
      headers["Cookie"] = sessionCookie;
    }
    headers["Origin"] = "http://localhost:3099";

    const res = await fetch(BASE_URL + endpoint, {
      ...options,
      headers
    });

    const setCookie = res.headers.get("set-cookie");
    if (setCookie) {
      sessionCookie = setCookie.split(";")[0];
    }

    let body = null;
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      body = await res.json();
    } else {
      body = await res.text();
    }

    return { status: res.status, headers: res.headers, body, redirected: res.redirected, url: res.url };
  }

  // 3. Test Landing Page Loads
  console.log("\n[Test 3] Loading Landing Page (GET /)...");
  const landingRes = await apiRequest("/");
  if (landingRes.status === 200 && landingRes.body.includes("StudyOS")) {
    console.log("  PASS: Landing page loaded successfully (HTML 200 OK)");
  } else {
    throw new Error("Landing page failed to load: status " + landingRes.status);
  }

  // 4. Test Protected Page Access When Logged Out
  console.log("\n[Test 4] Accessing Protected Page (GET /dashboard.html) while Logged Out...");
  const unauthDashRes = await fetch(BASE_URL + "/dashboard.html", { redirect: "manual" });
  if (unauthDashRes.status === 302 && unauthDashRes.headers.get("location").includes("login.html")) {
    console.log("  PASS: Unauthenticated user redirected to /login.html (302 Found)");
  } else {
    throw new Error("Expected 302 redirect to login.html, got " + unauthDashRes.status);
  }

  // 5. Test Weak Passwords & Mismatches
  console.log("\n[Test 5] Validating Weak Password Rejection...");
  const weakRes = await apiRequest("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Test User",
      email: testEmail,
      username: testUsername,
      password: "123",
      confirmPassword: "123"
    })
  });
  if (weakRes.status === 400 && weakRes.body.message.includes("8 characters")) {
    console.log("  PASS: Weak password rejected with 400 Bad Request");
  } else {
    throw new Error("Weak password not rejected properly: " + JSON.stringify(weakRes.body));
  }

  console.log("\n[Test 6] Validating Mismatched Password Rejection...");
  const mismatchRes = await apiRequest("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Test User",
      email: testEmail,
      username: testUsername,
      password: testPassword,
      confirmPassword: "WrongPassword123!"
    })
  });
  if (mismatchRes.status === 400 && mismatchRes.body.message.includes("Passwords do not match")) {
    console.log("  PASS: Mismatched passwords rejected with 400 Bad Request");
  } else {
    throw new Error("Mismatched password not rejected: " + JSON.stringify(mismatchRes.body));
  }

  // 6. Test Valid Signup & OTP Verification
  console.log("\n[Test 7] Creating a Valid New User via Signup...");
  const signupRes = await apiRequest("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Diya Garg",
      email: testEmail,
      username: testUsername,
      password: testPassword,
      confirmPassword: testPassword
    })
  });
  const requiresVerification = Boolean(signupRes.body && signupRes.body.needsVerification);
  if (signupRes.status === 201 && (requiresVerification || (signupRes.body.user && sessionCookie))) {
    console.log(
      requiresVerification
        ? "  PASS: User signed up successfully (201 Created, email OTP verification required)"
        : "  PASS: User signed up successfully (201 Created), session cookie received: " + sessionCookie.slice(0, 25) + "..."
    );
  } else {
    throw new Error("Signup failed: " + JSON.stringify(signupRes.body));
  }

  // 7. Verify Password Hash in MongoDB Atlas
  console.log("\n[Test 8] Verifying User Document in MongoDB Atlas...");
  const dbUser = await User.findOne({ email: testEmail });
  if (dbUser && dbUser.password && dbUser.password.startsWith("$2")) {
    console.log("  PASS: User saved in MongoDB Atlas. Password hash verified (bcrypt):", dbUser.password.slice(0, 20) + "...");
  } else {
    throw new Error("User document or bcrypt hash missing in MongoDB Atlas");
  }

  if (requiresVerification) {
    console.log("\n[Test 8b] Verifying Unverified Login Rejection & Email OTP Flow...");
    const blockedLogin = await apiRequest("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: testEmail, password: testPassword })
    });
    if (blockedLogin.status !== 403 || blockedLogin.body.code !== "EMAIL_NOT_VERIFIED") {
      throw new Error("Expected 403 EMAIL_NOT_VERIFIED before OTP verification, got: " + JSON.stringify(blockedLogin.body));
    }

    const testOtp = "654321";
    await User.updateOne(
      { _id: dbUser._id },
      {
        $set: {
          emailOtpHash: otpService.hashOtp(dbUser._id, testOtp),
          emailOtpExpires: new Date(Date.now() + 10 * 60 * 1000),
          emailOtpAttempts: 0
        }
      }
    );

    const verifyRes = await apiRequest("/api/auth/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: testEmail, otp: testOtp })
    });
    if (verifyRes.status !== 200 || verifyRes.body.verified !== true) {
      throw new Error("OTP verification failed: " + JSON.stringify(verifyRes.body));
    }

    const verifiedLogin = await apiRequest("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: testEmail, password: testPassword })
    });
    if (verifiedLogin.status !== 200 || !verifiedLogin.body.user || !sessionCookie) {
      throw new Error("Verified login failed to establish session: " + JSON.stringify(verifiedLogin.body));
    }
    console.log("  PASS: Unverified login blocked (403), OTP verified, and session established:", sessionCookie.slice(0, 25) + "...");
  }

  // 8. Test Duplicate Signup Rejection
  console.log("\n[Test 9] Testing Duplicate Email / Username Rejection...");
  const dupRes = await apiRequest("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Duplicate User",
      email: testEmail,
      username: testUsername + "_other",
      password: testPassword,
      confirmPassword: testPassword
    })
  });
  if (dupRes.status === 409 && dupRes.body.message.includes("already exists")) {
    console.log("  PASS: Duplicate registration rejected with 409 Conflict");
  } else {
    throw new Error("Duplicate not rejected properly: " + JSON.stringify(dupRes.body));
  }

  // 9. Test Session Persistence Across Page Refreshes
  console.log("\n[Test 10] Testing Session Survival on Page Refresh (GET /api/auth/me)...");
  const meRes = await apiRequest("/api/auth/me");
  if (meRes.status === 200 && meRes.body.authenticated === true && meRes.body.user.email === testEmail) {
    console.log("  PASS: Authenticated session confirmed with user email:", meRes.body.user.email);
  } else {
    throw new Error("Session not recognized on /api/auth/me: " + JSON.stringify(meRes.body));
  }

  // 10. Test Accessing Protected Page with Valid Session
  console.log("\n[Test 11] Accessing Protected Page (/dashboard.html) with Active Session...");
  const authDashRes = await fetch(BASE_URL + "/dashboard.html", {
    headers: { Cookie: sessionCookie },
    redirect: "manual"
  });
  const authDashText = await authDashRes.text();
  const cacheControl = authDashRes.headers.get("cache-control");
  if (authDashRes.status === 200 && authDashText.includes("StudyOS") && cacheControl && cacheControl.includes("no-store")) {
    console.log("  PASS: Protected dashboard loaded successfully (200 OK) with 'no-store' cache headers");
  } else {
    throw new Error("Protected dashboard failed to load or missing no-store header. Status: " + authDashRes.status);
  }

  // 10b. Test Authenticated User Redirected From Public /index.html
  console.log("\n[Test 11b] Verifying Authenticated User Is Blocked from /index.html...");
  const authIndexRes = await fetch(BASE_URL + "/index.html", {
    headers: { Cookie: sessionCookie },
    redirect: "manual"
  });
  if (authIndexRes.status === 302 && (authIndexRes.headers.get("location") || "").includes("dashboard.html")) {
    console.log("  PASS: Authenticated user blocked from /index.html and redirected to /dashboard.html (302 Found)");
  } else {
    throw new Error("Expected 302 redirect to dashboard.html, got " + authIndexRes.status);
  }

  // 11. Test Logout
  console.log("\n[Test 12] Logging Out (POST /api/auth/logout)...");
  const logoutRes = await apiRequest("/api/auth/logout", {
    method: "POST"
  });
  if (logoutRes.status === 200 && logoutRes.body.message.includes("Logged out")) {
    console.log("  PASS: Logout succeeded (200 OK)");
  } else {
    throw new Error("Logout failed: " + JSON.stringify(logoutRes.body));
  }

  // 12. Verify Session Invalidated
  console.log("\n[Test 13] Verifying Session Invalidation after Logout...");
  const postLogoutMe = await apiRequest("/api/auth/me");
  if (postLogoutMe.body.authenticated === false) {
    console.log("  PASS: Post-logout session is invalid (authenticated: false)");
  } else {
    throw new Error("Session was not invalidated after logout!");
  }

  // 12b. Verify Post-Logout Access to /dashboard.html is Blocked
  console.log("\n[Test 13b] Verifying Post-Logout Attempt to Re-enter /dashboard.html Is Blocked...");
  const postLogoutDash = await fetch(BASE_URL + "/dashboard.html", {
    headers: sessionCookie ? { Cookie: sessionCookie } : {},
    redirect: "manual"
  });
  if (postLogoutDash.status === 302 && (postLogoutDash.headers.get("location") || "").includes("login.html")) {
    console.log("  PASS: Post-logout access to /dashboard.html immediately blocked (302 -> /login.html)");
  } else {
    throw new Error("Post-logout request to /dashboard.html was not blocked: " + postLogoutDash.status);
  }

  // 13. Test Login with Incorrect Credentials
  console.log("\n[Test 14] Testing Login with Incorrect Password...");
  const badLogin = await apiRequest("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      identifier: testEmail,
      password: "WrongPassword999!"
    })
  });
  if (badLogin.status === 401 && badLogin.body.message.includes("Incorrect")) {
    console.log("  PASS: Incorrect credentials rejected with 401 Unauthorized");
  } else {
    throw new Error("Incorrect credentials not rejected: " + JSON.stringify(badLogin.body));
  }

  // 14. Test Login with Correct Credentials (Email)
  console.log("\n[Test 15] Testing Login with Email & Correct Password...");
  const goodLoginEmail = await apiRequest("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      identifier: testEmail,
      password: testPassword
    })
  });
  if (goodLoginEmail.status === 200 && goodLoginEmail.body.user) {
    console.log("  PASS: Login with email successful (200 OK)");
  } else {
    throw new Error("Login with email failed: " + JSON.stringify(goodLoginEmail.body));
  }

  // 15. Test Login with Correct Credentials (Username)
  await apiRequest("/api/auth/logout", { method: "POST" });
  console.log("\n[Test 16] Testing Login with Username & Correct Password...");
  const goodLoginUser = await apiRequest("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      identifier: testUsername,
      password: testPassword
    })
  });
  if (goodLoginUser.status === 200 && goodLoginUser.body.user) {
    console.log("  PASS: Login with username successful (200 OK)");
  } else {
    throw new Error("Login with username failed: " + JSON.stringify(goodLoginUser.body));
  }

  // Clean up test user
  console.log("\n=========================================");
  console.log("   ALL AUTH TESTS PASSED SUCCESSFULLY!  ");
  console.log("=========================================\n");
  } catch (err) {
    exitCode = 1;
    console.error("\n❌ TEST FAILED:", err);
  } finally {
    console.log("\n[Clean Up] Removing test user from MongoDB Atlas...");
    await User.deleteOne({ email: testEmail }).catch(() => {});
    console.log("  PASS: Cleaned up test user successfully.");
    await mongoose.disconnect().catch(() => {});
  }

  process.exit(exitCode);
}

runTests().catch((err) => {
  console.error("\n❌ TEST FAILED:", err);
  process.exit(1);
});
