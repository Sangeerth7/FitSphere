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
    <div className="min-h-screen bg-[#f5f7f5] lg:grid lg:grid-cols-[1fr_1fr]">
      <div className="relative hidden overflow-hidden border-r border-[#e8ede9] bg-white p-12 lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#e8f5ee]" />
        <div className="pointer-events-none absolute bottom-10 right-10 h-40 w-40 rounded-full border border-[#d1ddd3]" />
        <div className="relative flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#3a7c59] text-lg font-black text-white">F</div>
          <div>
            <span className="font-display text-xl font-bold text-[#1a2e1f]">FitSphere</span>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#3a7c59]">Gym Management</p>
          </div>
        </div>
        <div className="relative">
          <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.2em] text-[#3a7c59]">Operations Platform</p>
          <h1 className="font-display text-5xl font-bold leading-[1.05] tracking-tight text-[#1a2e1f]">
            The gym, <span className="text-[#3a7c59]">in rhythm.</span>
          </h1>
          <p className="mt-5 max-w-sm text-base leading-7 text-[#6b7f72]">
            A shared workspace for the front desk, coaches, and members. Each login opens only the portal that role is allowed to use.
          </p>
          <ul className="mt-8 space-y-3">
            {["Admin operations for the whole gym", "Trainer plans, attendance, and AI coaching", "Member membership, workouts, diet, and progress"].map((feature) => (
              <li key={feature} className="flex items-center gap-2.5 text-sm text-[#4a5c4f]">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#3a7c59]" />
                {feature}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-[#8fa898]">FitSphere · Gym Management System · 2026</p>
      </div>

      <div className="flex min-h-screen items-center justify-center p-6 sm:p-12 lg:min-h-0">
        <div className="w-full max-w-[400px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#3a7c59] text-base font-black text-white">F</div>
            <span className="font-display text-xl font-bold text-[#1a2e1f]">FitSphere</span>
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#3a7c59]">Welcome back</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#1a2e1f]">Sign in to your account</h2>
          <p className="mt-2 text-sm text-[#6b7f72]">Use the username created for your admin, trainer, or member role.</p>
          {error && (
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-red-500" />
              {error}
            </div>
          )}
          <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
            <label className="block text-[13px] font-semibold text-[#4a5c4f]">
              Username
              <div className="mt-1.5 flex items-center gap-2.5 rounded-xl border border-[#d1ddd3] bg-white px-3.5 transition focus-within:border-[#3a7c59] focus-within:ring-2 focus-within:ring-[#3a7c59]/15">
                <FiUser size={15} className="shrink-0 text-[#8fa898]" />
                <input
                  required
                  autoComplete="username"
                  placeholder="your username"
                  value={form.username}
                  onChange={(event) => setForm({ ...form, username: event.target.value })}
                  className="w-full border-0 bg-transparent py-3 text-sm text-[#1a2e1f] placeholder-[#b8c9bb] outline-none"
                />
              </div>
            </label>
            <label className="block text-[13px] font-semibold text-[#4a5c4f]">
              Password
              <div className="mt-1.5 flex items-center gap-2.5 rounded-xl border border-[#d1ddd3] bg-white px-3.5 transition focus-within:border-[#3a7c59] focus-within:ring-2 focus-within:ring-[#3a7c59]/15">
                <FiLock size={15} className="shrink-0 text-[#8fa898]" />
                <input
                  required
                  type={showPass ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="your password"
                  value={form.password}
                  onChange={(event) => setForm({ ...form, password: event.target.value })}
                  className="w-full border-0 bg-transparent py-3 text-sm text-[#1a2e1f] placeholder-[#b8c9bb] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((value) => !value)}
                  className="shrink-0 p-1 text-[#8fa898] transition hover:text-[#4a5c4f]"
                  aria-label={showPass ? "Hide password" : "Show password"}
                >
                  {showPass ? <FiEyeOff size={15} /> : <FiEye size={15} />}
                </button>
              </div>
            </label>
            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#3a7c59] py-3.5 text-sm font-bold text-white shadow-sm shadow-[#3a7c59]/20 transition hover:bg-[#2d6347] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Signing in…" : <>Enter workspace <FiArrowRight size={16} /></>}
            </button>
            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={() => {
                  setResetError("");
                  setResetMsg("");
                  setResetStep(1);
                  setResetOpen(true);
                }}
                className="font-semibold text-[#3a7c59] hover:underline"
              >
                Forgot password?
              </button>
              <Link to="/register" className="font-semibold text-[#3a7c59] hover:underline">
                Create member account
              </Link>
            </div>
          </form>
          <p className="mt-8 text-center text-xs text-[#8fa898]">FitSphere Gym Management System · 2026</p>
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
                    className="text-xs font-semibold text-[#3a7c59] hover:underline"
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
                    className="text-xs font-semibold text-[#6b7f72] hover:underline"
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
