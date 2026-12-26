import { isDemo } from ".";
import { request } from "./http";

/**
 * Every sign-in related request, in one place.
 * Tokens come from the links in your emails: /reset-password?token=…, /confirm-email?token=…
 * and /accept-invitation?token=…
 */

export interface Invitation {
  email: string;
  /** Prefills the name field. Send an empty string if unknown. */
  name: string;
  business: string;
  /** Team role, or null when an admin invited someone to open their own account. */
  role: "Editor" | "Viewer" | null;
}

export interface AuthApi {
  signIn(input: { email: string; password: string; admin: boolean }): Promise<void>;
  signUp(input: { name: string; business: string; email: string; password: string }): Promise<void>;
  signOut(): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  changePassword(input: { current: string; password: string }): Promise<void>;
  /** Deletes the account, and the business if this person owns it. */
  deleteAccount(password: string): Promise<void>;
  resetPassword(input: { token: string; password: string }): Promise<void>;
  confirmEmail(token: string): Promise<void>;
  resendConfirmation(email: string): Promise<void>;
  getInvitation(token: string): Promise<Invitation>;
  acceptInvitation(input: { token: string; name: string; password: string }): Promise<void>;
}

/** The link is wrong, used or expired. Any other failure is worth retrying. */
export const isBadLink = (e: unknown) => [400, 404, 410].includes((e as { status?: number })?.status ?? 0);

const post = (path: string, body?: unknown) =>
  request<void>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

const httpAuth: AuthApi = {
  signIn: ({ admin, ...body }) => post(admin ? "/admin/sign-in" : "/auth/sign-in/email", body),
  signUp: ({ business, ...body }) => post("/auth/sign-up/email", { ...body, businessName: business }),
  signOut: () => post("/auth/sign-out", {}),
  requestPasswordReset: (email) => post("/auth/request-password-reset", { email }),
  // Other devices are signed out, in case the old password had leaked.
  changePassword: ({ current, password }) =>
    post("/auth/change-password", { currentPassword: current, newPassword: password, revokeOtherSessions: true }),
  deleteAccount: (password) => post("/account/delete", { password }),
  resetPassword: ({ token, password }) => post("/auth/reset-password", { token, newPassword: password }),
  confirmEmail: (token) => request(`/auth/verify-email?token=${encodeURIComponent(token)}`),
  resendConfirmation: (email) => post("/auth/send-verification-email", { email }),
  getInvitation: (token) => request(`/auth/invitations/${encodeURIComponent(token)}`),
  acceptInvitation: ({ token, ...body }) => post(`/auth/invitations/${encodeURIComponent(token)}/accept`, body),
};

/* Demo: any details work, and the token "expired" shows the failed state. */
const wait = () => new Promise<void>((r) => setTimeout(r, 400));
const checkToken = async (token: string) => {
  await wait();
  if (token === "expired") throw Object.assign(new Error("This link has expired."), { status: 410 });
};

const demoAuth: AuthApi = {
  signIn: wait,
  signUp: wait,
  signOut: wait,
  requestPasswordReset: wait,
  changePassword: wait,
  deleteAccount: wait,
  resetPassword: ({ token }) => checkToken(token),
  confirmEmail: checkToken,
  resendConfirmation: wait,
  async getInvitation(token) {
    await checkToken(token);
    return { email: "accounts@lumenworks.example", name: "", business: "Lumen Works", role: "Viewer" };
  },
  acceptInvitation: ({ token }) => checkToken(token),
};

export const auth = isDemo ? demoAuth : httpAuth;
