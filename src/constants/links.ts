/**
 * Public pages on the PRM website that the app links to. They must open
 * signed out — App Store and Play reviewers check them. Backend side:
 * docs/implementation/BACKEND-CHANGES.md §18.
 */
const SITE = "https://www.ninjaprm.com.au";

export const LINKS = {
  privacy: `${SITE}/privacy`,
  terms: `${SITE}/terms`,
  support: `${SITE}/support`,
  deleteAccount: `${SITE}/account/delete`,
} as const;

export const SUPPORT_EMAIL = "support@ninjaprm.com.au";
