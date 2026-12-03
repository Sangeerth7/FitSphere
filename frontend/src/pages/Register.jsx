import { useState } from "react";
import { FiArrowRight, FiEye, FiEyeOff, FiLock, FiMail, FiUser } from "react-icons/fi";
import { Link, Navigate, useNavigate } from "react-router-dom";
import api from "../services/api";
import { homeForRole, isAuthenticated, saveTokens } from "../utils/auth";
import { errorText } from "../utils/response";

export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: "", email: "", password: "", confirmPassword: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

  if (isAuthenticated()) {
    return <Navigate to={homeForRole()} replace />;
  }

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!form.username.trim() || !form.password) {
      setError("Username and password are required.");
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      await api.post("register/", {
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      const { data } = await api.post("login/", {
        username: form.username.trim(),
        password: form.password,
      });
      saveTokens(data);
      navigate(homeForRole(data.role), { replace: true });
    } catch (err) {
      setError(errorText(err, "Registration failed. Check your details and try again."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1.08fr_1fr]">
      <div className="relative hidden overflow-hidden border-r border-[#e6ece8] bg-gradient-to-br from-[#d9f0ea] via-[#fbf7f2] to-[#fde5d8] p-12 lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -left-20 -top-20 h-72 w-72 rounded-full bg-[#2a9d8f]/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-24 right-8 h-80 w-80 rounded-full bg-[#f28466]/20 blur-2xl" />
        <div className="relative flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-[#2a9d8f] to-[#f28466] text-lg font-black text-white shadow-md">F</div>
          <div>
            <span className="font-display text-xl font-extrabold text-[#162623]">FitSphere</span>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#2a9d8f]">Wellness &amp; Gym Studio</p>
          </div>
        </div>
        <div className="relative">
          <span className="inline-flex items-center rounded-full bg-white/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#2a9d8f] shadow-sm">
            Member Onboarding
          </span>
          <h1 className="mt-4 font-display text-5xl font-extrabold leading-[1.06] tracking-tight text-[#162623]">
            Start your <span className="text-[#f28466]">training journey.</span>
          </h1>
          <p className="mt-4 max-w-md text-base leading-7 text-[#4c5e5a]">
            Create a member profile to join Silver, Gold, or Platinum plans, get your QR pass, and unlock personalized workout &amp; nutrition tracking.
          </p>
        </div>
        <p className="relative text-xs font-medium text-[#6b7d79]">FitSphere · Member Self-Registration</p>
      </div>

      <div className="flex min-h-screen items-center justify-center p-6 sm:p-12 lg:min-h-0">
        <div className="w-full max-w-[420px] rounded-3xl border border-[#e6ece8] bg-white/95 p-8 shadow-[0_18px_40px_-16px_rgba(22,38,35,0.12)] backdrop-blur-sm">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-[#2a9d8f] to-[#f28466] text-base font-black text-white">F</div>
            <span className="font-display text-xl font-extrabold text-[#162623]">FitSphere</span>
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#2a9d8f]">New member</p>
          <h2 className="mt-1.5 font-display text-3xl font-extrabold tracking-tight text-[#162623]">Create account</h2>
          <p className="mt-1.5 text-sm text-[#6b7d79]">Public sign-up creates a standard member profile.</p>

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
                  placeholder="choose a username"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  className="w-full border-0 bg-transparent py-3 text-sm text-[#162623] placeholder-[#9baba7] outline-none"
                />
              </div>
            </label>

            <label className="block text-[13px] font-semibold text-[#3f524e]">
              Email
              <div className="mt-1.5 flex items-center gap-2.5 rounded-2xl border border-[#dce6e2] bg-[#fbfaf8] px-3.5 transition focus-within:border-[#2a9d8f] focus-within:bg-white focus-within:ring-4 focus-within:ring-[#2a9d8f]/12">
                <FiMail size={15} className="shrink-0 text-[#7a8b87]" />
                <input
                  type="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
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
                  placeholder="minimum 6 characters"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full border-0 bg-transparent py-3 text-sm text-[#162623] placeholder-[#9baba7] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="shrink-0 p-1 text-[#7a8b87] hover:text-[#162623]"
                >
                  {showPass ? <FiEyeOff size={15} /> : <FiEye size={15} />}
                </button>
              </div>
            </label>

            <label className="block text-[13px] font-semibold text-[#3f524e]">
              Confirm password
              <div className="mt-1.5 flex items-center gap-2.5 rounded-2xl border border-[#dce6e2] bg-[#fbfaf8] px-3.5 transition focus-within:border-[#2a9d8f] focus-within:bg-white focus-within:ring-4 focus-within:ring-[#2a9d8f]/12">
                <FiLock size={15} className="shrink-0 text-[#7a8b87]" />
                <input
                  required
                  type={showPass ? "text" : "password"}
                  placeholder="re-enter password"
                  value={form.confirmPassword}
                  onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                  className="w-full border-0 bg-transparent py-3 text-sm text-[#162623] placeholder-[#9baba7] outline-none"
                />
              </div>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[#2a9d8f] py-3.5 text-sm font-bold text-white shadow-md shadow-[#2a9d8f]/25 transition hover:bg-[#21867a] disabled:opacity-60"
            >
              {loading ? "Creating account…" : <>Create member account <FiArrowRight size={16} /></>}
            </button>

            <p className="pt-2 text-center text-xs text-[#6b7d79]">
              Already registered?{" "}
              <Link to="/login" className="font-semibold text-[#2a9d8f] hover:underline">
                Sign in
              </Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
