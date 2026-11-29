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
          <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.2em] text-[#3a7c59]">Member Onboarding</p>
          <h1 className="font-display text-5xl font-bold leading-[1.05] tracking-tight text-[#1a2e1f]">
            Start your <span className="text-[#3a7c59]">training journey.</span>
          </h1>
          <p className="mt-5 max-w-sm text-base leading-7 text-[#6b7f72]">
            Create a member account to enroll in Silver, Gold, or Platinum plans, track body measurements, and follow personalized workouts &amp; diet plans.
          </p>
        </div>
        <p className="relative text-xs text-[#8fa898]">FitSphere · Member Self-Registration</p>
      </div>

      <div className="flex min-h-screen items-center justify-center p-6 sm:p-12 lg:min-h-0">
        <div className="w-full max-w-[400px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#3a7c59] text-base font-black text-white">F</div>
            <span className="font-display text-xl font-bold text-[#1a2e1f]">FitSphere</span>
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#3a7c59]">New member</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#1a2e1f]">Create your account</h2>
          <p className="mt-2 text-sm text-[#6b7f72]">Public sign-up creates a standard member profile.</p>

          {error && (
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-red-500" />
              {error}
            </div>
          )}

          <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
            <label className="block text-[13px] font-semibold text-[#4a5c4f]">
              Username
              <div className="mt-1.5 flex items-center gap-2.5 rounded-xl border border-[#d1ddd3] bg-white px-3.5 transition focus-within:border-[#3a7c59] focus-within:ring-2 focus-within:ring-[#3a7c59]/15">
                <FiUser size={15} className="shrink-0 text-[#8fa898]" />
                <input
                  required
                  placeholder="choose a username"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  className="w-full border-0 bg-transparent py-3 text-sm text-[#1a2e1f] placeholder-[#b8c9bb] outline-none"
                />
              </div>
            </label>

            <label className="block text-[13px] font-semibold text-[#4a5c4f]">
              Email
              <div className="mt-1.5 flex items-center gap-2.5 rounded-xl border border-[#d1ddd3] bg-white px-3.5 transition focus-within:border-[#3a7c59] focus-within:ring-2 focus-within:ring-[#3a7c59]/15">
                <FiMail size={15} className="shrink-0 text-[#8fa898]" />
                <input
                  type="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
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
                  placeholder="minimum 6 characters"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full border-0 bg-transparent py-3 text-sm text-[#1a2e1f] placeholder-[#b8c9bb] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="shrink-0 p-1 text-[#8fa898] hover:text-[#4a5c4f]"
                >
                  {showPass ? <FiEyeOff size={15} /> : <FiEye size={15} />}
                </button>
              </div>
            </label>

            <label className="block text-[13px] font-semibold text-[#4a5c4f]">
              Confirm password
              <div className="mt-1.5 flex items-center gap-2.5 rounded-xl border border-[#d1ddd3] bg-white px-3.5 transition focus-within:border-[#3a7c59] focus-within:ring-2 focus-within:ring-[#3a7c59]/15">
                <FiLock size={15} className="shrink-0 text-[#8fa898]" />
                <input
                  required
                  type={showPass ? "text" : "password"}
                  placeholder="re-enter password"
                  value={form.confirmPassword}
                  onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                  className="w-full border-0 bg-transparent py-3 text-sm text-[#1a2e1f] placeholder-[#b8c9bb] outline-none"
                />
              </div>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#3a7c59] py-3.5 text-sm font-bold text-white shadow-sm shadow-[#3a7c59]/20 transition hover:bg-[#2d6347] disabled:opacity-60"
            >
              {loading ? "Creating account…" : <>Create member account <FiArrowRight size={16} /></>}
            </button>

            <p className="pt-2 text-center text-xs text-[#6b7f72]">
              Already registered?{" "}
              <Link to="/login" className="font-semibold text-[#3a7c59] hover:underline">
                Sign in
              </Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
