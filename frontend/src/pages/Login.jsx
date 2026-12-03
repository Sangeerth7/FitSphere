import { useState } from "react";
import { FiArrowRight, FiEye, FiEyeOff, FiLock, FiUser } from "react-icons/fi";
import { Link, Navigate, useNavigate } from "react-router-dom";
import api from "../services/api";
import { homeForRole, isAuthenticated, saveTokens } from "../utils/auth";
import { errorText } from "../utils/response";
import Modal from "../components/ui/Modal";
import Alert from "../components/ui/Alert";
import Button from "../components/ui/Button";
import { Field } from "../components/ui/Field";

export default function Login() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

  // Forgot/Reset Password state
  const [resetOpen, setResetOpen] = useState(false);
  const [resetStep, setResetStep] = useState(1);
  const [resetIdentifier, setResetIdentifier] = useState("");
  const [resetUid, setResetUid] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [resetNewPw, setResetNewPw] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState("");
  const [resetMsg, setResetMsg] = useState("");

  if (isAuthenticated()) {
    return <Navigate to={homeForRole()} replace />;
  }

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const { data } = await api.post("login/", form);
      saveTokens(data);
      navigate(homeForRole(data.role), { replace: true });
    } catch (err) {
      setError(errorText(err, "Login failed. Check your credentials and try again."));
    } finally {
      setLoading(false);
    }
  };

  const requestReset = async (e) => {
    e.preventDefault();
    setResetBusy(true);
    setResetError("");
    setResetMsg("");
    try {
      const id = resetIdentifier.trim();
      const payload = id.includes("@") ? { email: id } : { username: id };
      const { data } = await api.post("password-reset/", payload);
      setResetMsg(data?.message || "Reset token dispatched. Enter the UID and token below.");
      setResetStep(2);
    } catch (err) {
      setResetError(errorText(err, "Could not request password reset."));
    } finally {
      setResetBusy(false);
    }
  };

  const confirmReset = async (e) => {
    e.preventDefault();
    setResetBusy(true);
    setResetError("");
    setResetMsg("");
    try {
      const { data } = await api.post("password-reset/confirm/", {
        uid: resetUid.trim(),
        token: resetToken.trim(),
        new_password: resetNewPw,
      });
      setResetMsg(data?.message || "Password reset! You can now sign in.");
      setResetStep(1);
      setResetUid("");
      setResetToken("");
      setResetNewPw("");
    } catch (err) {
      setResetError(errorText(err, "Could not reset password."));
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1.08fr_1fr]">
      <div className="relative hidden overflow-hidden border-r border-[#e6ece8] bg-gradient-to-br from-[#d9f0ea] via-[#fbf7f2] to-[#fde5d8] p-12 lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -left-20 -top-20 h-72 w-72 rounded-full bg-[#2a9d8f]/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-24 right-8 h-80 w-80 rounded-full bg-[#f28466]/20 blur-2xl" />

        <div className="relative flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-[#2a9d8f] to-[#f28466] text-lg font-black text-white shadow-md">
            F
          </div>
          <div>
            <span className="font-display text-xl font-extrabold text-[#162623]">FitSphere</span>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#2a9d8f]">Wellness &amp; Gym Studio</p>
          </div>
        </div>

        <div className="relative space-y-6">
          <div>
            <span className="inline-flex items-center rounded-full bg-white/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#2a9d8f] shadow-sm">
              Connected Gym Platform
            </span>
            <h1 className="mt-4 font-display text-5xl font-extrabold leading-[1.06] tracking-tight text-[#162623]">
              Your fitness journey{" "}
              <span className="text-[#2a9d8f]">starts here.</span>
            </h1>
            <p className="mt-4 max-w-md text-base leading-7 text-[#4c5e5a]">
              One unified space for front-desk QR check-ins, coaching splits, macro nutrition, class bookings, and online renewals.
            </p>
          </div>

          <div className="grid max-w-md grid-cols-2 gap-3">
            <div className="rounded-3xl border border-white/80 bg-white/85 p-4 shadow-sm backdrop-blur-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#2a9d8f]">Check-In Kiosk</p>
              <p className="mt-1 font-display text-lg font-extrabold text-[#162623]">QR Pass Ready</p>
              <p className="mt-0.5 text-xs text-[#7a8b87]">60s cooldown guard</p>
            </div>
            <div className="rounded-3xl border border-white/80 bg-white/85 p-4 shadow-sm backdrop-blur-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#f28466]">AI + Templates</p>
              <p className="mt-1 font-display text-lg font-extrabold text-[#162623]">Smart Splits</p>
              <p className="mt-0.5 text-xs text-[#7a8b87]">Workouts &amp; macros</p>
            </div>
          </div>
        </div>

        <p className="relative text-xs font-medium text-[#6b7d79]">FitSphere · Gym Management System · 2026</p>
      </div>

      <div className="flex min-h-screen items-center justify-center p-6 sm:p-12 lg:min-h-0">
        <div className="w-full max-w-[420px] rounded-3xl border border-[#e6ece8] bg-white/95 p-8 shadow-[0_18px_40px_-16px_rgba(22,38,35,0.12)] backdrop-blur-sm">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-[#2a9d8f] to-[#f28466] text-base font-black text-white">F</div>
            <span className="font-display text-xl font-extrabold text-[#162623]">FitSphere</span>
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#2a9d8f]">Welcome back</p>
          <h2 className="mt-1.5 font-display text-3xl font-extrabold tracking-tight text-[#162623]">Sign in</h2>
          <p className="mt-1.5 text-sm text-[#6b7d79]">Use the account created for your admin, trainer, or member role.</p>
          {error && (
            <div className="mt-5 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-rose-500" />
              {error}
            </div>
          )}
          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <label className="block text-[13px] font-semibold text-[#3f524e]">
              Username
              <div className="mt-1.5 flex items-center gap-2.5 rounded-2xl border border-[#dce6e2] bg-[#fbfaf8] px-3.5 transition focus-within:border-[#2a9d8f] focus-within:bg-white focus-within:ring-4 focus-within:ring-[#2a9d8f]/12">
                <FiUser size={15} className="shrink-0 text-[#7a8b87]" />
                <input
                  required
                  autoComplete="username"
                  placeholder="your username"
                  value={form.username}
                  onChange={(event) => setForm({ ...form, username: event.target.value })}
                  className="w-full border-0 bg-transparent py-3 text-sm text-[#162623] placeholder-[#9baba7] outline-none"
                />
              </div>
            </label>
            <label className="block text-[13px] font-semibold text-[#3f524e]">
              Password
              <div className="mt-1.5 flex items-center gap-2.5 rounded-2xl border border-[#dce6e2] bg-[#fbfaf8] px-3.5 transition focus-within:border-[#2a9d8f] focus-within:bg-white focus-within:ring-4 focus-within:ring-[#2a9d8f]/12">
                <FiLock size={15} className="shrink-0 text-[#7a8b87]" />
                <input
                  required
                  type={showPass ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="your password"
                  value={form.password}
                  onChange={(event) => setForm({ ...form, password: event.target.value })}
                  className="w-full border-0 bg-transparent py-3 text-sm text-[#162623] placeholder-[#9baba7] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((value) => !value)}
                  className="shrink-0 p-1 text-[#7a8b87] transition hover:text-[#162623]"
                  aria-label={showPass ? "Hide password" : "Show password"}
                >
                  {showPass ? <FiEyeOff size={15} /> : <FiEye size={15} />}
                </button>
              </div>
            </label>
            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[#2a9d8f] py-3.5 text-sm font-bold text-white shadow-md shadow-[#2a9d8f]/25 transition hover:bg-[#21867a] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Signing in…" : <>Get Started <FiArrowRight size={16} /></>}
            </button>
            <div className="flex items-center justify-between pt-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setResetError("");
                  setResetMsg("");
                  setResetStep(1);
                  setResetOpen(true);
                }}
                className="font-semibold text-[#f28466] hover:underline"
              >
                Forgot password?
              </button>
              <Link to="/register" className="font-semibold text-[#2a9d8f] hover:underline">
                Create member account
              </Link>
            </div>
          </form>
        </div>
      </div>

      {resetOpen && (
        <Modal
          title="Reset password"
          eyebrow={resetStep === 1 ? "Step 1 · Request reset" : "Step 2 · Enter token"}
          onClose={() => setResetOpen(false)}
          size="sm"
        >
          <div className="space-y-4">
            <Alert variant="success">{resetMsg}</Alert>
            <Alert>{resetError}</Alert>
            {resetStep === 1 ? (
              <form onSubmit={requestReset} className="space-y-4">
                <Field
                  label="Username or Email"
                  value={resetIdentifier}
                  onChange={(e) => setResetIdentifier(e.target.value)}
                  placeholder="member@example.com or username"
                  required
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setResetStep(2)}
                    className="text-xs font-semibold text-[#2a9d8f] hover:underline"
                  >
                    Already have a token?
                  </button>
                  <Button type="submit" loading={resetBusy}>Send reset token</Button>
                </div>
              </form>
            ) : (
              <form onSubmit={confirmReset} className="space-y-4">
                <Field label="UID" value={resetUid} onChange={(e) => setResetUid(e.target.value)} required />
                <Field label="Reset Token" value={resetToken} onChange={(e) => setResetToken(e.target.value)} required />
                <Field label="New Password" type="password" minLength={6} value={resetNewPw} onChange={(e) => setResetNewPw(e.target.value)} required />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setResetStep(1)}
                    className="text-xs font-semibold text-[#6b7d79] hover:underline"
                  >
                    Back
                  </button>
                  <Button type="submit" loading={resetBusy}>Confirm reset</Button>
                </div>
              </form>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
