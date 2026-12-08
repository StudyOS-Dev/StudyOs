const dns = require("dns");
const net = require("net");
const nodemailer = require("nodemailer");

/**
 * Escapes HTML special characters for safe interpolation inside email templates.
 * @param {string} value
 * @returns {string}
 */
function escapeHtml(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

/**
 * Resolves a hostname to its IPv4 address so Nodemailer v10 avoids broken IPv6 paths.
 * Falls back to the original hostname if lookup fails or input is already an IP.
 * @param {string} hostname
 * @returns {Promise<string>}
 */
async function resolveIpv4Host(hostname) {
  if (!hostname || net.isIP(hostname)) return hostname;
  try {
    const result = await dns.promises.lookup(hostname, { family: 4 });
    return result && result.address ? result.address : hostname;
  } catch (_) {
    return hostname;
  }
}

/**
 * Creates a configured Nodemailer SMTP transporter from environment variables.
 * - Uses `secure: true` on port 465; `secure: false` with `requireTLS: true` on 587/other ports.
 * - Sets `family: 4`, explicit timeouts, and TLS SNI `servername` for IPv4 connections.
 */
function createTransporter({ resolvedHost } = {}) {
  const configuredHost = (process.env.EMAIL_HOST || "").trim();
  const port = Number(process.env.EMAIL_PORT || 587);
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;

  if (!configuredHost || !Number.isFinite(port) || port <= 0 || !user || !pass) {
    throw new Error(
      "Email service is not configured. Missing EMAIL_HOST, EMAIL_PORT, EMAIL_USER, or EMAIL_PASS."
    );
  }

  const isSecure = port === 465;

  return nodemailer.createTransport({
    host: resolvedHost || configuredHost,
    servername: configuredHost,
    port,
    secure: isSecure,
    requireTLS: !isSecure,
    family: 4,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    tls: {
      servername: configuredHost
    },
    auth: {
      user,
      pass
    }
  });
}

/**
 * Sends an email via the configured SMTP transporter and handles network/SMTP failures
 * gracefully so routes can return a clean response and log a dev fallback when non-production.
 */
async function deliverEmail({ to, subject, text, html, devFallbackMessage }) {
  const from = (process.env.EMAIL_FROM || process.env.EMAIL_USER || "").trim();

  try {
    if (!from) {
      throw new Error("Email service is not configured. Missing EMAIL_FROM.");
    }

    const configuredHost = (process.env.EMAIL_HOST || "").trim();
    const resolvedHost = await resolveIpv4Host(configuredHost);
    const transporter = createTransporter({ resolvedHost });

    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text,
      html
    });

    return { sent: true, messageId: info && info.messageId ? info.messageId : null };
  } catch (mailErr) {
    const isDev = process.env.NODE_ENV !== "production";
    console.error("StudyOS Mailer: Failed to send email:", {
      code: mailErr.code || "SMTP_ERROR",
      message: mailErr.message
    });

    if (isDev && devFallbackMessage) {
      console.warn(devFallbackMessage);
    }

    return {
      sent: false,
      loggedFallback: isDev,
      errorCode: mailErr.code || "SMTP_ERROR"
    };
  }
}

/**
 * Sends a password reset email with both HTML and plain-text bodies.
 * Catches SMTP/network errors gracefully and logs the reset URL in development.
 */
async function sendPasswordResetEmail({ to, name, rawToken }) {
  const fallbackBaseUrl = (process.env.APP_ORIGIN || `http://localhost:${process.env.PORT || 3000}`).trim();
  const clientUrl = (process.env.CLIENT_URL || fallbackBaseUrl).trim().replace(/\/+$/, "");

  const resetUrl = `${clientUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
  const displayName = (name || "there").trim();
  const safeName = escapeHtml(displayName);
  const safeResetUrl = escapeHtml(resetUrl);

  const subject = "Reset your StudyOS password";

  const text = [
    `Hi ${displayName},`,
    "",
    "We received a request to reset the password for your StudyOS account.",
    "Use the link below to set a new password. This link expires in 15 minutes and can only be used once:",
    "",
    resetUrl,
    "",
    "If you did not request a password reset, you can safely ignore this email—your password will remain unchanged.",
    "",
    "— The StudyOS Team"
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset your StudyOS password</title>
</head>
<body style="margin:0;padding:0;background-color:#0b1326;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#dae2fd;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0b1326;padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#171f33;border:1px solid #2d3449;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px 20px;border-bottom:1px solid #222a3d;">
              <span style="display:inline-block;font-size:18px;font-weight:700;color:#b8c3ff;letter-spacing:-0.01em;">StudyOS</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#dae2fd;">Reset your password</h1>
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#c4c5d9;">
                Hi ${safeName},
              </p>
              <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#c4c5d9;">
                We received a request to reset the password for your StudyOS account. Click the button below to choose a new password.
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px;">
                <tr>
                  <td style="border-radius:10px;background-color:#2e5bff;">
                    <a href="${safeResetUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:600;color:#efefff;text-decoration:none;border-radius:10px;">
                      Reset Password
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#8e90a2;">
                This link expires in <strong style="color:#dae2fd;">15 minutes</strong> and can only be used once.
              </p>
              <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#8e90a2;">
                If the button doesn't work, copy and paste this link into your browser:
              </p>
              <p style="margin:0 0 24px;font-size:12px;line-height:1.5;word-break:break-all;color:#b8c3ff;">
                <a href="${safeResetUrl}" target="_blank" rel="noopener noreferrer" style="color:#b8c3ff;text-decoration:underline;">${safeResetUrl}</a>
              </p>
              <p style="margin:0;padding-top:16px;border-top:1px solid #222a3d;font-size:13px;line-height:1.6;color:#8e90a2;">
                If you didn't request a password reset, you can safely ignore this email. Your password will remain unchanged.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return deliverEmail({
    to,
    subject,
    text,
    html,
    devFallbackMessage: `[StudyOS Dev Fallback] Email delivery unavailable; open this reset URL to continue locally:\n  ${resetUrl}`
  });
}

/**
 * Sends a 6-digit email verification OTP for newly registered accounts.
 * Logs the code to console only in non-production environments if SMTP fails.
 */
async function sendVerificationOtpEmail({ to, name, otp }) {
  const displayName = (name || "there").trim();
  const safeName = escapeHtml(displayName);
  const safeOtp = escapeHtml(String(otp));

  const subject = "Verify your StudyOS email address";

  const text = [
    `Hi ${displayName},`,
    "",
    "Welcome to StudyOS! Use the 6-digit verification code below to confirm your email address:",
    "",
    `  ${otp}`,
    "",
    "This code is valid for 10 minutes and can only be used once.",
    "",
    "If you did not sign up for StudyOS, you can safely ignore this email.",
    "",
    "— The StudyOS Team"
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Verify your StudyOS email address</title>
</head>
<body style="margin:0;padding:0;background-color:#0b1326;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#dae2fd;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0b1326;padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#171f33;border:1px solid #2d3449;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px 20px;border-bottom:1px solid #222a3d;">
              <span style="display:inline-block;font-size:18px;font-weight:700;color:#b8c3ff;letter-spacing:-0.01em;">StudyOS</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#dae2fd;">Verify your email</h1>
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#c4c5d9;">
                Hi ${safeName},
              </p>
              <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#c4c5d9;">
                Thanks for signing up for StudyOS! Enter the 6-digit verification code below to verify your email address.
              </p>
              <div style="margin:0 0 24px;padding:18px 24px;background-color:#0b1326;border:1px solid #2d3449;border-radius:12px;text-align:center;">
                <span style="display:inline-block;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:0.32em;color:#b8c3ff;">${safeOtp}</span>
              </div>
              <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#8e90a2;">
                This code is valid for <strong style="color:#dae2fd;">10 minutes</strong> and can only be used once.
              </p>
              <p style="margin:0;padding-top:16px;border-top:1px solid #222a3d;font-size:13px;line-height:1.6;color:#8e90a2;">
                If you did not sign up for StudyOS, you can safely ignore this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return deliverEmail({
    to,
    subject,
    text,
    html,
    devFallbackMessage: `[StudyOS Dev Fallback] Email delivery unavailable; verification OTP for ${to}: ${otp}`
  });
}

module.exports = {
  createTransporter,
  resolveIpv4Host,
  sendPasswordResetEmail,
  sendVerificationOtpEmail
};
