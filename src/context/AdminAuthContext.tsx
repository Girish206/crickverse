import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient, getAdminToken, SESSION_ENDED, setAdminToken } from "../api/client";
import { forgetMatches } from "../api/hooks/cricket/matchLists";
import { startPhonePush } from "../api/hooks/cricket/useCricketPush";
import { stopPushHere } from "../api/pushOff";
import type { ApiEnvelope } from "../api/types";

// RunMitra signs in with the shared Girish Creations account (same API,
// same /admin/auth/login), but only accounts with cricket access get in.
// Players can also sign themselves up. Sessions are "remembered" (long-lived
// tokens, renewed each time the app opens), so nobody signs in every visit.
interface AdminIdentity {
  sub: string;
  // Null for an account with no email: it signs in with its mobile number.
  email: string | null;
  name: string | null;
  isOwner: boolean;
  // Organiser: manages players, tournaments and scoring.
  isSuperAdmin: boolean;
  // Player access (super admins always have it).
  hasCricketAccess: boolean;
}

interface RegisterInput {
  name?: string;
  mobile: string;
  // Optional: where sign-in and password-reset codes go. Saved only once
  // it's confirmed with `emailCode`.
  email?: string;
  // The code the API emailed to `email` when the form was first sent.
  emailCode?: string;
  password: string;
  inviteCode?: string;
  // A new number with no email: the captcha picture and what they typed.
  captchaId?: string;
  captchaAnswer?: string;
}

// Where the API sent the code confirming the sign-up email: no account yet,
// until the form is sent again with that code.
export interface EmailToVerify {
  sentTo: string;
  expiresInMinutes: number;
  resendInSeconds: number;
}

interface AdminAuthContextValue {
  isAuthenticated: boolean;
  admin: AdminIdentity | null;
  // `identifier` is a mobile number or an email address.
  login: (identifier: string, password: string) => Promise<void>;
  // Sign in with a code sent to the account (WhatsApp or email).
  loginWithCode: (identifier: string, code: string) => Promise<void>;
  // Sets a new password using a code sent to the account, and signs in.
  resetPassword: (identifier: string, code: string, newPassword: string) => Promise<void>;
  // Signs in with the new account, or returns where the code confirming
  // the email went (nothing is created until it's sent with the code).
  register: (input: RegisterInput) => Promise<EmailToVerify | null>;
  // Signs in with a token the API just issued (e.g. after a profile edit,
  // which changes the name and mobile it carries).
  applyToken: (token: string) => void;
  // `everywhere` also ends the account's sessions on every other device.
  logout: (options?: { everywhere?: boolean }) => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | undefined>(undefined);

function decodeAdminFromToken(token: string): AdminIdentity | null {
  try {
    // JWT segments are base64url ("-"/"_", no padding); atob() only accepts
    // standard base64 and throws on those characters.
    const segment = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(segment.padEnd(Math.ceil(segment.length / 4) * 4, "=")));
    if (typeof payload.exp === "number" && payload.exp * 1000 < Date.now()) return null;
    const isSuperAdmin = Boolean(payload.isSuperAdmin || payload.isOwner);
    return {
      sub: payload.sub,
      email: payload.email ?? null,
      name: payload.name ?? null,
      isOwner: Boolean(payload.isOwner),
      isSuperAdmin,
      hasCricketAccess: Boolean(payload.hasCricketAccess || isSuperAdmin),
    };
  } catch {
    return null;
  }
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [admin, setAdmin] = useState<AdminIdentity | null>(() => {
    const token = getAdminToken();
    const identity = token ? decodeAdminFromToken(token) : null;
    if (token && !identity?.hasCricketAccess) setAdminToken(null);
    return identity?.hasCricketAccess ? identity : null;
  });

  // Once per app open: swap the stored token for a fresh one, so the
  // session slides forward and picks up any change to the account (a new
  // name, organiser access). A token the API rejects signs out (client.ts).
  useEffect(() => {
    const opened = getAdminToken();
    if (!opened) return;
    apiClient
      .post<ApiEnvelope<{ token: string }>>("/admin/auth/refresh", { remember: true })
      .then(({ data }) => {
        const identity = decodeAdminFromToken(data.data.token);
        // Signed out, or a newer token, meanwhile: leave that.
        if (!identity?.hasCricketAccess || getAdminToken() !== opened) return;
        setAdminToken(data.data.token);
        setAdmin(identity);
      })
      .catch(() => undefined);
  }, []);

  // The Android app: this account's notifications come to this phone.
  const accountId = admin?.sub;
  useEffect(() => {
    if (accountId) startPhonePush().catch((err) => console.warn("Couldn't turn on phone alerts", err));
  }, [accountId]);

  // The API turned the session down (api/client.ts): sign out here, without
  // a page load, so the routes can send them on from where they are.
  useEffect(() => {
    const ended = () => {
      void stopPushHere(null);
      queryClient.clear();
      forgetMatches();
      setAdmin(null);
    };
    window.addEventListener(SESSION_ENDED, ended);
    return () => window.removeEventListener(SESSION_ENDED, ended);
  }, [queryClient]);

  // Same source as a page reload: the response's `admin` carries `id`, not
  // the `sub` the rest of the app reads.
  function signInWith(token: string, clearCache: boolean) {
    const identity = decodeAdminFromToken(token);
    if (!identity?.hasCricketAccess) {
      throw new NoCricketAccessError();
    }
    setAdminToken(token);
    if (clearCache) {
      queryClient.clear();
      forgetMatches();
    }
    setAdmin(identity);
  }

  async function login(identifier: string, password: string) {
    const { data } = await apiClient.post<ApiEnvelope<{ token: string }>>("/admin/auth/login", {
      app: "cricket",
      email: identifier.trim(),
      password,
      remember: true,
    });
    signInWith(data.data.token, true);
  }

  async function loginWithCode(identifier: string, code: string) {
    const { data } = await apiClient.post<ApiEnvelope<{ token: string }>>("/admin/auth/otp/login", {
      app: "cricket",
      email: identifier.trim(),
      code,
      remember: true,
    });
    signInWith(data.data.token, true);
  }

  async function resetPassword(identifier: string, code: string, newPassword: string) {
    const { data } = await apiClient.post<ApiEnvelope<{ token: string }>>("/admin/auth/password/reset", {
      app: "cricket",
      email: identifier.trim(),
      code,
      newPassword,
      remember: true,
    });
    signInWith(data.data.token, true);
  }

  async function register(input: RegisterInput) {
    const { data } = await apiClient.post<ApiEnvelope<{ token?: string; verifyEmail?: EmailToVerify }>>(
      "/admin/cricket/register",
      input,
    );
    if (data.data.verifyEmail) return data.data.verifyEmail;
    signInWith(data.data.token!, true);
    return null;
  }

  function applyToken(token: string) {
    signInWith(token, false);
  }

  async function logout({ everywhere = false } = {}) {
    if (everywhere) await apiClient.post("/admin/auth/logout", { everywhere: true });
    void stopPushHere(everywhere ? null : getAdminToken());
    setAdminToken(null);
    queryClient.clear();
    forgetMatches();
    setAdmin(null);
  }

  return (
    <AdminAuthContext.Provider
      value={{
        isAuthenticated: admin !== null,
        admin,
        login,
        loginWithCode,
        resetPassword,
        register,
        applyToken,
        logout,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

// A valid Girish Creations account that hasn't been given RunMitra access.
export class NoCricketAccessError extends Error {
  constructor() {
    super("This account doesn't have RunMitra access yet. Ask your organiser to turn it on.");
  }
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error("useAdminAuth must be used within AdminAuthProvider");
  }
  return ctx;
}
