import {
  ArrowLeft,
  ArrowRight,
  Check,
  Gem,
  Heart,
  ShieldCheck,
  X,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { api } from "../lib/Store";
import { CountryPhoneInput } from "./CountryPhoneInput";
import { nationalPhone, type CountryCode } from "../../shared/phone";
export function LoginModal({
  onClose,
  onLogin,
  beforeLogin,
}: {
  onClose: () => void;
  onLogin: (user: any) => void;
  beforeLogin?: () => Promise<void>;
}) {
  const [country, setCountry] = useState<CountryCode>("IN"),
    [phone, setPhone] = useState(""),
    [verifiedPhone, setVerifiedPhone] = useState(""),
    [otp, setOtp] = useState(""),
    [step, setStep] = useState<"phone" | "otp">("phone"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [demo, setDemo] = useState(""),
    [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const old = document.body.style.overflow;
    const previous = document.activeElement as HTMLElement;
    document.body.style.overflow = "hidden";
    dialog.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const nodes = dialog.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled),input,a[href]",
        );
        if (!nodes?.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = old;
      document.removeEventListener("keydown", key);
      previous?.focus({ preventScroll: true });
    };
  }, []);
  const requestCode = async (number: string) => {
    const response = await api("/auth/request-otp", {
      method: "POST",
      body: JSON.stringify({ phone: number }),
    });
    setDemo(response.demoCode || "");
  };
  const resend = async () => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await requestCode(verifiedPhone);
      setOtp("");
      setNotice(demo ? "Use the verification code shown below." : "A new verification code has been sent.");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (step === "phone") {
        const number = nationalPhone(phone, country);
        if (!number) {
          setError("Enter a valid phone number for the selected country.");
          return;
        }
        await requestCode(number);
        setVerifiedPhone(number);
        setStep("otp");
      } else {
        // Finish saving the guest bag before the server merges it into the account.
        await beforeLogin?.();
        const user = await api("/auth/verify-otp", {
          method: "POST",
          body: JSON.stringify({ phone: verifiedPhone, otp }),
        });
        onLogin(user);
        onClose();
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      className="login-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialog}
        className="account-dialog"
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-title"
      >
        <aside className="account-art">
          <img
            src="/assets/signature-turquoise.jpeg"
            alt="Handcrafted turquoise pendant"
          />
          <div>
            <span>YOUR CRYSMONA</span>
            <h2>
              A world of gems.
              <br />A story of your own.
            </h2>
            <p>
              Save the pieces you love, follow your orders, and find your next
              keepsake.
            </p>
          </div>
        </aside>
        <section className="account-form">
          <button
            className="login-close"
            aria-label="Close login"
            onClick={onClose}
          >
            <X />
          </button>
          <Gem className="account-gem" />
          <span className="eyebrow">
            A LITTLE CLOSER TO SOMETHING BEAUTIFUL
          </span>
          <h2 id="login-title">
            {step === "phone" ? "Welcome to Crysmona" : "Check your phone"}
          </h2>
          <p>
            {step === "phone"
              ? "Sign in with your mobile number."
              : demo
                ? "Use code " + demo + " to sign in with " + verifiedPhone + "."
                : "Enter the six-digit code for " + verifiedPhone + "."}
          </p>
          <form onSubmit={submit}>
            {step === "phone" ? (
              <div className="login-phone-field">
                <CountryPhoneInput country={country} onCountry={setCountry} value={phone} onChange={setPhone} />
              </div>
            ) : (
              <label>
                Verification code
                <input
                  autoFocus
                  required
                  className="account-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                />
              </label>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="demo-notice" role="status">
                {notice}
              </p>
            )}
            <button className="account-submit" disabled={busy}>
              {busy
                ? "PLEASE WAIT…"
                : step === "phone"
                  ? "CONTINUE WITH PHONE"
                  : "VERIFY & SIGN IN"}
              <ArrowRight />
            </button>
          </form>
          {step === "otp" && (
            <>
              <button
                className="account-back"
                onClick={() => {
                  setStep("phone");
                  setOtp("");
                  setError("");
                  setNotice("");
                }}
              >
                <ArrowLeft /> Change phone number
              </button>
              <button
                type="button"
                className="account-back"
                disabled={busy}
                onClick={resend}
              >
                Resend code
              </button>
              {demo && (
                <p className="demo-notice">
                  Temporary sign-in · Use code <b>{demo}</b>. No SMS is sent.
                </p>
              )}
            </>
          )}
          <div className="account-benefits">
            <span>
              <Heart /> Your saved favourites
            </span>
            <span>
              <Check /> Easy order tracking
            </span>
          </div>
          <small className="account-assurance">
            <ShieldCheck /> Your personal collection, all in one place.
          </small>
        </section>
      </div>
    </div>
  );
}
