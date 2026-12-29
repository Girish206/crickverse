import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { isAxiosError } from "axios";
import { NoCricketAccessError, useAdminAuth } from "../context/AdminAuthContext";
import { apiClient } from "../api/client";
import type { ApiEnvelope } from "../api/types";
import { messageFor } from "../api/mutationErrors";
import { formatMobile, normalizeMobile } from "./cricket/mobile";
import { PRIVACY_URL, TERMS_URL } from "./cricket/legalLinks";
import InputComp from "./dms/components/InputComp";
import CustomButton from "./dms/components/CustomButton";
import { AuthShell } from "./AuthShell";
import { SignUpCaptcha, type Captcha } from "./SignUpCaptcha";
import { trackSignIn } from "../app-shell/updateTiming";

// What the API says comes after "Next" (runmitra-api lookupSignIn), with
// "choose" in place of its "password": an account that signs in already
// picks a code or its password. "code" and "reset": a code sent on WhatsApp
// or by email to sign in with, or to set a new password with.
// "verifyMobile" comes after Create Account or Set Password: the code the
// API sent on WhatsApp to confirm the number, before the account is made.
// "captcha" takes its place for a new number while the API can't send
// WhatsApp codes.
type Step =
  | "identify"
  | "choose"
  | "password"
  | "setPassword"
  | "register"
  | "code"
  | "reset"
  | "verifyMobile"
  | "captcha";
// Where a sign-in or reset code went (runmitra-api requestCode).
type CodeChannel = "whatsapp" | "email";

interface CodeSent {
  channel: CodeChannel;
  sentTo: string;
  // The other way it can be sent, if the account has one.
  alternative: CodeChannel | null;
  resendInSeconds: number;
}

const COPY: Record<Step, { heading: string; subtitle: string; submit: string; loading: string }> = {
  identify: {
    heading: "Welcome to RunMitra",
    subtitle: "Every ball. Every stat. Enter your mobile number to get started.",
    submit: "Next",
    loading: "Checking...",
  },
  choose: {
    heading: "Welcome Back",
    subtitle: "You already have an account. How would you like to sign in?",
    submit: "Sign in with code",
    loading: "Sending code...",
  },
  password: {
    heading: "Welcome Back",
    subtitle: "Enter your password to sign in.",
    submit: "Sign In",
    loading: "Signing in...",
  },
  // Confirmed with a WhatsApp code next (INVITE_COPY: with the invite code).
  setPassword: {
    heading: "Set Password",
    subtitle: "You've been added to a team. Set a password, then confirm your number with a code on WhatsApp.",
    submit: "Continue",
    loading: "Sending code...",
  },
  code: {
    heading: "Check Your Email",
    subtitle: "Enter the code we sent to sign in.",
    submit: "Verify and Sign In",
    loading: "Verifying...",
  },
  reset: {
    heading: "Reset Password",
    subtitle: "Enter the code we sent and choose a new password.",
    submit: "Set Password and Sign In",
    loading: "Saving...",
  },
  register: {
    heading: "Create Account",
    subtitle: "Join in — track your runs, wickets and every match you play.",
    // Always a second step: the WhatsApp code (or the captcha).
    submit: "Continue",
    loading: "Sending code...",
  },
  verifyMobile: {
    heading: "Check WhatsApp",
    subtitle: "Enter the code we sent on WhatsApp to confirm your number and create your account.",
    submit: "Verify and Create Account",
    loading: "Creating account...",
  },
  captcha: {
    heading: "One Last Step",
    subtitle: "Type the characters in the picture to finish creating your account.",
    submit: "Create Account",
    loading: "Creating account...",
  },
};

// Set Password with the invite code the organiser sent: for a number with no
// WhatsApp, or while the API can't send WhatsApp codes.
const INVITE_COPY = {
  heading: "Set Password",
  subtitle: "You've been added to a team. Enter the invite code your organiser sent and set a password.",
  submit: "Set Password",
  loading: "Saving...",
};

// Under the first step's button, what the app is for.
const PERKS = [
  { icon: "fa-baseball-bat-ball", title: "Live scoring", detail: "Ball by ball" },
  { icon: "fa-chart-line", title: "Your stats", detail: "Runs and wickets" },
  { icon: "fa-trophy", title: "MVP points", detail: "Every match" },
];

// RunMitra sign-in and sign-up on one screen: the email or mobile number
// first. Then an existing account picks how to sign in: a code (on
// WhatsApp, or by email) or its password. A team-added player who has no
// password yet sets one, and a new number gets name and password; either
// then confirms the number with a code sent to it on WhatsApp before the
// account is made. (A team-added player without WhatsApp can give the
// invite code their organiser sent instead.) An email is added later, from
// the profile. Signing in once keeps them signed in on this device.
export function AdminLoginPage() {
  const { login, loginWithCode, resetPassword, register } = useAdminAuth();
  const navigate = useNavigate();
  // The page they were sent here from (a shared link), only ever in-app.
  const from = (useLocation().state as { from?: string } | null)?.from;
  const backTo = from?.startsWith("/") && !from.startsWith("//") ? from : "/";

  const [step, setStep] = useState<Step>("identify");
  const [identifier, setIdentifier] = useState("");
  // The six digits the organiser who added them shared (set-password step,
  // when that's how they confirm the number).
  const [inviteCode, setInviteCode] = useState("");
  // Signing up is claiming a number an organiser added (Set Password), not
  // a new one; kept through the WhatsApp code step.
  const [claim, setClaim] = useState(false);
  // How a claim shows the number is theirs: a WhatsApp code, or the invite code.
  const [claimWith, setClaimWith] = useState<"whatsapp" | "invite">("whatsapp");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // The code, where it went (masked) and how, the other way it could go, and
  // the resend countdown.
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [sentVia, setSentVia] = useState<CodeChannel>("email");
  const [alternative, setAlternative] = useState<CodeChannel | null>(null);
  const [resendIn, setResendIn] = useState(0);
  // Who the last code was for (the number or email, as typed) and what for,
  // so coming back to it within the resend wait goes to that code instead of
  // asking for another.
  const [lastCode, setLastCode] = useState<{ for: string; purpose: "login" | "reset" } | null>(null);
  // The captcha step: the picture, what they typed, and whether asking for a
  // picture is under way or failed.
  const [captcha, setCaptcha] = useState<Captcha | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const [captchaFailed, setCaptchaFailed] = useState(false);
  // Only the latest request's picture is shown.
  const captchaRequest = useRef(0);

  const mobile = normalizeMobile(identifier);
  // The same person however the number was typed.
  const who = mobile ?? identifier.trim().toLowerCase();
  const hasLoginCode = lastCode?.for === who && lastCode.purpose === "login";
  const byInvite = step === "setPassword" && claimWith === "invite";
  const copy = byInvite ? INVITE_COPY : COPY[step];
  const usesCode = step === "code" || step === "reset" || step === "verifyMobile";
  const joining = step === "setPassword" || step === "register";
  const setsPassword = joining || step === "reset";
  // After the sign-up form, before the account is made.
  const confirming = step === "verifyMobile" || step === "captcha";

  // Until something's typed, a new build is switched to quietly, at once;
  // after that, once they're signed in (updateTiming.ts).
  const started = step !== "identify" || identifier.trim() !== "";
  useEffect(() => trackSignIn(started), [started]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  // A fresh picture: each one works for a single try.
  async function loadCaptcha() {
    const request = ++captchaRequest.current;
    setCaptcha(null);
    setCaptchaAnswer("");
    setCaptchaFailed(false);
    setCaptchaLoading(true);
    try {
      const { data } = await apiClient.get<ApiEnvelope<Captcha>>("/admin/cricket/sign-up/captcha");
      if (request === captchaRequest.current) setCaptcha(data.data);
    } catch {
      if (request === captchaRequest.current) setCaptchaFailed(true);
    } finally {
      if (request === captchaRequest.current) setCaptchaLoading(false);
    }
  }

  // Create Account while the API can't send WhatsApp codes: a new number has
  // nothing else to show a person is signing up, so the captcha comes next.
  // (Claiming an invite has the organiser's code, so it needs neither.)
  function askForCaptcha() {
    setErrors({});
    setStep("captcha");
    void loadCaptcha();
  }

  function goTo(next: Step) {
    setStep(next);
    setPassword("");
    setConfirm("");
    setErrors({});
    setError("");
    if (next === "setPassword") setClaim(true);
    if (next === "register") setClaim(false);
    // Another number: a claim starts with WhatsApp again.
    if (next === "identify") setClaimWith("whatsapp");
  }

  function validate() {
    const next: Record<string, string> = {};
    // The field asks for a mobile number, but an email still works.
    if (step === "identify" && !identifier.includes("@") && !mobile)
      next.identifier = "Enter your 10-digit mobile number";
    if (step === "password" && !password) next.password = "Enter your password";
    if (step === "register" && name.trim().length < 2) next.name = "Enter your name";
    if (byInvite && !/^\d{6}$/.test(inviteCode.trim())) next.inviteCode = "Enter the 6-digit invite code";
    if (usesCode && !/^\d{6}$/.test(code)) next.code = "Enter the 6-digit code";
    if (step === "captcha" && !captcha) next.captcha = "Wait for the picture, or tap the arrow for a new one";
    else if (step === "captcha" && !captchaAnswer.trim()) next.captcha = "Type the characters in the picture";
    if (setsPassword) {
      if (password.length < 8) next.password = "Use at least 8 characters";
      if (confirm !== password) next.confirm = "The passwords don't match";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function lookup() {
    const { data } = await apiClient.post<ApiEnvelope<{ step: Exclude<Step, "identify"> }>>(
      "/admin/cricket/sign-in/lookup",
      { identifier: identifier.trim() },
    );
    // An account that signs in already picks a code or its password.
    goTo(data.data.step === "password" ? "choose" : data.data.step);
  }

  // "Sign in with code" (and "Login with OTP" on the password step). Back
  // within the resend wait, the code sent then still works. When no code can
  // reach the account (no email, and WhatsApp off), the password is the way
  // in, with why above it.
  async function signInWithCode() {
    if (hasLoginCode && resendIn > 0) return goTo("code");
    setError("");
    setLoading(true);
    try {
      await requestCode("login");
      goTo("code");
    } catch (err) {
      const reason = isAxiosError(err) ? err.response?.data?.error?.code : undefined;
      if (reason === "CODE_COOLDOWN" && hasLoginCode) return goTo("code");
      if (reason === "NO_EMAIL" || reason === "EMAIL_OFF") goTo("password");
      setError(messageFor(err));
    } finally {
      setLoading(false);
    }
  }

  async function signIn() {
    try {
      await login(identifier, password);
      navigate(backTo, { replace: true });
    } catch (err) {
      // Added to a team by an organiser, but no password yet: set one.
      if (isAxiosError(err) && err.response?.data?.error?.code === "NO_PASSWORD") {
        goTo("setPassword");
        return;
      }
      setError(err instanceof NoCricketAccessError ? err.message : messageFor(err));
    }
  }

  // Asks the API for a code and keeps where it went. The API picks WhatsApp
  // or email unless `channel` asks for one (resending the same way, or "Send
  // by email instead").
  async function requestCode(purpose: "login" | "reset", channel?: CodeChannel) {
    const { data } = await apiClient.post<ApiEnvelope<CodeSent>>("/admin/auth/otp/request", {
      app: "cricket",
      email: identifier.trim(),
      purpose,
      channel,
    });
    setSentTo(data.data.sentTo);
    setSentVia(data.data.channel);
    setAlternative(data.data.alternative);
    setResendIn(data.data.resendInSeconds);
    setLastCode({ for: who, purpose });
    setCode("");
  }

  // Sends a code, then moves to where it's entered. An account it can't
  // reach stays put, with the server saying who can help instead.
  async function sendCode(next: "code" | "reset", channel?: CodeChannel) {
    setError("");
    setLoading(true);
    try {
      await requestCode(next === "reset" ? "reset" : "login", channel);
      if (step !== next) goTo(next);
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setLoading(false);
    }
  }

  // Sends the sign-up form. With no code yet, the API sends the code on
  // WhatsApp instead of making the account, and it's asked for next; sent
  // again with it, the account is made and they're signed in. A claim with
  // the invite code is made straight away.
  async function join(mobileCode?: string) {
    const toVerify = await register({
      // A claim keeps the name the organiser gave them.
      name: claim ? undefined : name.trim(),
      mobile: mobile!,
      mobileCode,
      password,
      inviteCode: claim && claimWith === "invite" ? inviteCode.trim() : undefined,
      captchaId: step === "captcha" ? captcha?.captchaId : undefined,
      captchaAnswer: step === "captcha" ? captchaAnswer.trim() : undefined,
    });
    if (!toVerify) {
      navigate(backTo, { replace: true });
      return;
    }
    setSentTo(toVerify.sentTo);
    setSentVia("whatsapp");
    setAlternative(null);
    setResendIn(toVerify.resendInSeconds);
    setCode("");
    setErrors({});
    setStep("verifyMobile");
  }

  // Create Account: the code is sent, unless the API can't send WhatsApp
  // codes just now and asks for the captcha instead.
  async function createAccount() {
    try {
      await join();
    } catch (err) {
      if (isAxiosError(err) && err.response?.data?.error?.code === "CAPTCHA") askForCaptcha();
      else throw err;
    }
  }

  // Set Password: a WhatsApp code confirms the number, unless the API can't
  // send one just now and asks for the invite code instead (its message says
  // so, above the invite code field).
  async function claimAccount() {
    try {
      await join();
    } catch (err) {
      if (claimWith === "whatsapp" && isAxiosError(err) && err.response?.data?.error?.code === "INVITE_CODE") {
        setClaimWith("invite");
      }
      throw err;
    }
  }

  // No WhatsApp on the number: back to Set Password, with the invite code.
  function switchToInviteCode() {
    setClaimWith("invite");
    changeDetails();
  }

  async function resendSignUpCode() {
    setError("");
    setLoading(true);
    try {
      await join();
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setLoading(false);
    }
  }

  // Back to the form they filled in, keeping what they typed.
  function changeDetails() {
    setStep(claim ? "setPassword" : "register");
    setErrors({});
    setError("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    // Nothing typed here: the code is sent (with its own loading and errors).
    if (step === "choose") return void signInWithCode();
    setError("");
    if (!validate()) return;
    setLoading(true);
    try {
      if (step === "identify") await lookup();
      else if (step === "password") await signIn();
      else if (step === "code") {
        await loginWithCode(identifier, code);
        navigate(backTo, { replace: true });
      } else if (step === "reset") {
        await resetPassword(identifier, code, password);
        navigate(backTo, { replace: true });
      } else if (step === "register") {
        await createAccount();
      } else if (step === "setPassword") {
        await claimAccount();
      } else {
        await join(step === "verifyMobile" ? code : undefined);
      }
    } catch (err) {
      setError(err instanceof NoCricketAccessError ? err.message : messageFor(err));
      // The picture may be used up now, so they get a new one either way.
      if (step === "captcha") void loadCaptcha();
    } finally {
      setLoading(false);
    }
  }

  const passwordIcon = `fa-solid ${showPassword ? "fa-eye" : "fa-eye-slash"}`;
  const togglePassword = () => setShowPassword((prev) => !prev);

  return (
    <AuthShell
      heading={step === "code" && sentVia === "whatsapp" ? "Check WhatsApp" : copy.heading}
      subtitle={copy.subtitle}
      longForm={step !== "identify" && step !== "choose" && step !== "password"}
    >
      <form onSubmit={handleSubmit} noValidate className="admin-login-form">
        {error && <div className="alert alert-danger admin-login-error text-center">{error}</div>}

        {step === "identify" ? (
          <InputComp
            // Plain text, not a number pad, so an email can still be typed.
            type="text"
            name="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            floating={true}
            required
            icon={`fa-solid ${identifier.includes("@") ? "fa-envelope" : "fa-mobile-screen"}`}
            iconPosition="right"
            label="Mobile number"
            error={errors.identifier}
          />
        ) : (
          <div className="admin-login-identity">
            <i className={`fa-solid ${mobile ? "fa-mobile-screen" : "fa-envelope"}`}></i>
            <span className="admin-login-identity-value">{mobile ? formatMobile(mobile) : identifier.trim()}</span>
            <button type="button" className="admin-login-identity-change" onClick={() => goTo("identify")}>
              Change
            </button>
            {/* Lets the browser's password manager pair the password with it. */}
            <input type="hidden" name="email" autoComplete="username" value={identifier.trim()} />
          </div>
        )}

        {step === "register" && (
          <InputComp
            type="text"
            name="name"
            autoComplete="name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            floating={true}
            required
            icon="fa-solid fa-user"
            iconPosition="right"
            label="Full name"
            error={errors.name}
          />
        )}

        {byInvite && (
          <InputComp
            type="text"
            name="inviteCode"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.replace(/\D/g, ""))}
            floating={true}
            required
            icon="fa-solid fa-key"
            iconPosition="right"
            label="Invite code"
            error={errors.inviteCode}
          />
        )}

        {usesCode && (
          <>
            <p className="admin-login-hint mt-0 mb-2">
              Code sent {sentVia === "whatsapp" ? "on WhatsApp " : ""}to {sentTo} (valid 10 min)
            </p>
            <InputComp
              type="text"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              floating={true}
              required
              icon="fa-solid fa-key"
              iconPosition="right"
              label="6-digit code"
              error={errors.code}
            />
          </>
        )}

        {step !== "identify" && step !== "choose" && step !== "code" && !confirming && (
          <InputComp
            key={step}
            type={showPassword ? "text" : "password"}
            name="password"
            label={step === "password" ? "Password" : step === "reset" ? "New password" : "Create a password"}
            autoComplete={step === "password" ? "current-password" : "new-password"}
            // Set Password's first field, unless the invite code comes first.
            autoFocus={step === "password" || (step === "setPassword" && !byInvite)}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            floating={true}
            required
            icon={passwordIcon}
            iconPosition="right"
            iconOnClick={togglePassword}
            error={errors.password}
          />
        )}

        {setsPassword && (
          <InputComp
            type={showPassword ? "text" : "password"}
            name="confirm"
            label="Confirm password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            floating={true}
            required
            icon="fa-solid fa-lock"
            iconPosition="right"
            error={errors.confirm}
          />
        )}

        {step === "captcha" && (
          <SignUpCaptcha
            captcha={captcha}
            failed={captchaFailed}
            onRefresh={() => void loadCaptcha()}
            value={captchaAnswer}
            onChange={setCaptchaAnswer}
            error={errors.captcha}
            disabled={loading || captchaLoading}
          />
        )}

        <CustomButton
          type="submit"
          rounded={true}
          className="w-100 mt-3"
          disabled={loading}
          loading={loading}
          loadingLabel={copy.loading}
        >
          {copy.submit} <i className="fa-solid fa-arrow-right ms-2"></i>
        </CustomButton>

        {step === "choose" && (
          <>
            <CustomButton
              variant="outline"
              rounded={true}
              className="w-100"
              disabled={loading}
              onClick={() => goTo("password")}
            >
              <i className="fa-solid fa-lock me-2" aria-hidden="true"></i> Sign in with password
            </CustomButton>
            <p className="admin-login-note">
              {mobile
                ? "The code comes on WhatsApp to this number."
                : "The code comes by email to this address."}
            </p>
          </>
        )}

        {step === "identify" && (
          <>
            <p className="admin-login-note">New here? Enter your mobile number to sign up.</p>
            <ul className="admin-login-perks">
              {PERKS.map(({ icon, title, detail }) => (
                <li key={title}>
                  <i className={`fa-solid ${icon}`} aria-hidden="true"></i>
                  <strong>{title}</strong>
                  <span>{detail}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        {step === "password" && (
          <div className="admin-login-links">
            <button type="button" disabled={loading} onClick={() => sendCode("reset")}>
              Forgot password?
            </button>
            <button type="button" disabled={loading} onClick={() => void signInWithCode()}>
              Login with OTP
            </button>
          </div>
        )}
        {step === "captcha" && (
          <div className="admin-login-links">
            <button type="button" disabled={loading} onClick={changeDetails}>
              Change details
            </button>
          </div>
        )}
        {usesCode && (
          <div className="admin-login-links">
            {step === "verifyMobile" ? (
              <button type="button" disabled={loading} onClick={changeDetails}>
                Change details
              </button>
            ) : (
              <button type="button" onClick={() => goTo("password")}>
                Login with password
              </button>
            )}
            <button
              type="button"
              disabled={loading || resendIn > 0}
              onClick={() =>
                step === "verifyMobile" ? resendSignUpCode() : sendCode(step === "reset" ? "reset" : "code", sentVia)
              }
            >
              {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
            </button>
          </div>
        )}
        {/* WhatsApp only reaches a number that has it, so the other way is offered once a resend is allowed. */}
        {usesCode && step !== "verifyMobile" && alternative && (
          <div className="admin-login-links justify-content-center mt-1">
            <button
              type="button"
              disabled={loading || resendIn > 0}
              onClick={() => sendCode(step === "reset" ? "reset" : "code", alternative)}
            >
              {alternative === "email" ? "Send by email instead" : "Send on WhatsApp instead"}
            </button>
          </div>
        )}
        {step === "reset" && (
          <p className="admin-login-hint">Setting a new password signs you out on your other devices.</p>
        )}
        {byInvite && (
          <>
            <p className="admin-login-hint">No code? Ask the organiser or captain who added you to send your invite.</p>
            <div className="admin-login-links justify-content-center mt-1">
              <button type="button" disabled={loading} onClick={() => setClaimWith("whatsapp")}>
                Get a code on WhatsApp instead
              </button>
            </div>
          </>
        )}
        {((step === "setPassword" && !byInvite) || step === "register") && (
          <p className="admin-login-hint">We'll send a code on WhatsApp to confirm this number is yours.</p>
        )}
        {step === "verifyMobile" &&
          (claim ? (
            <div className="admin-login-links justify-content-center mt-1">
              <button type="button" disabled={loading} onClick={switchToInviteCode}>
                No WhatsApp on this number? Use your invite code
              </button>
            </div>
          ) : (
            <p className="admin-login-hint">
              No WhatsApp on this number? Ask an organiser to add you to a team and send you an invite code.
            </p>
          ))}
        {(joining || confirming) && (
          <p className="admin-login-note admin-login-legal">
            By continuing, you agree to RunMitra's{" "}
            <a href={TERMS_URL} target="_blank" rel="noopener">
              Terms &amp; Conditions
            </a>{" "}
            and{" "}
            <a href={PRIVACY_URL} target="_blank" rel="noopener">
              Privacy Policy
            </a>
            .
          </p>
        )}
      </form>
    </AuthShell>
  );
}
