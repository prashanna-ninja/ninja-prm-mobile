/**
 * Public runtime config.
 *
 * `EXPO_PUBLIC_*` vars are read from `.env` at BUILD time and inlined into the
 * JS bundle. They are NOT secret — never put an API key or signing secret here.
 *
 * Set this in `.env` at the project root (copy `.env.example`), then restart
 * Metro with the cache cleared: `npx expo start -c`.
 */
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? "";

/**
 * App Store / Play reviewer sign-in (docs/features/FEAT-06-ACCOUNT-AND-REVIEW.md).
 * When BOTH are set at build time, typing REVIEW_EMAIL on the login screen
 * calls POST /api/reviewer-login instead of emailing a magic link.
 *
 * The secret ends up in the JS bundle, so treat it as known to anyone with the
 * app. The real gate is the server's REVIEW_LOGIN_ENABLED: off → 404, even for
 * builds already on phones. Both values are set in eas.json (preview +
 * production); rotate the secret there and on Vercel after approval.
 */
export const REVIEW_EMAIL = (process.env.EXPO_PUBLIC_REVIEW_EMAIL ?? "").trim().toLowerCase();
export const REVIEW_LOGIN_SECRET = process.env.EXPO_PUBLIC_REVIEW_LOGIN_SECRET ?? "";
export const REVIEW_LOGIN_ENABLED = !!REVIEW_EMAIL && !!REVIEW_LOGIN_SECRET;

if (__DEV__) {
  // One line in the Metro log answers "why did the reviewer get a magic link?":
  // these are inlined when the bundle is built, so a stale bundle or a
  // missing EXPO_PUBLIC_ prefix shows up here as `reviewer=off`.
  console.log(
    `[env] api=${API_BASE_URL || "(unset)"} reviewer=${REVIEW_LOGIN_ENABLED ? `on (${REVIEW_EMAIL})` : "off"}`,
  );
}

if (!API_BASE_URL) {
  console.warn(
    "[env] EXPO_PUBLIC_API_BASE_URL is not set. Copy .env.example to .env and " +
      "restart with `npx expo start -c`. Auth and API calls will fail until then.",
  );
}
