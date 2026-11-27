import { useMutation } from "@tanstack/react-query";

import { REVIEW_LOGIN_SECRET } from "@/constants/env";
import { apiFetch } from "@/lib/api-client";

/**
 * Account-level calls (BACKEND-CHANGES §18).
 */

/**
 * Permanently delete the signed-in account: `DELETE /api/v1/me`.
 * The server cancels the subscription, deletes every row and file, and emails
 * a confirmation. 409 (`admin_account`, `sms_default_user`) carries a message
 * meant for the user. The caller signs out locally on success.
 */
export function useDeleteAccount() {
  return useMutation({
    mutationFn: () =>
      apiFetch<{ deleted: true }>("/api/v1/me", { method: "DELETE" }),
  });
}

/**
 * Reviewer sign-in without the email step: `POST /api/reviewer-login`.
 * Returns the raw Set-Cookie string, the same thing the magic-link deep link
 * carries in `?cookie=`. 404 means the server has the bypass turned off (or
 * the email/secret don't match).
 */
export async function reviewerLogin(email: string): Promise<string> {
  const res = await apiFetch<{ cookie?: string }>("/api/reviewer-login", {
    method: "POST",
    body: JSON.stringify({ email, secret: REVIEW_LOGIN_SECRET }),
  });
  if (!res?.cookie) throw new Error("No session came back. Please try again.");
  return res.cookie;
}
