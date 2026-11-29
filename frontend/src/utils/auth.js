const KEYS = ["access", "refresh", "role", "username", "userId", "memberId", "trainerId"];

export const saveTokens = (data) => {
  localStorage.setItem("access", data.access);
  localStorage.setItem("refresh", data.refresh);
  localStorage.setItem("role", data.role);
  localStorage.setItem("username", data.username);
  localStorage.setItem("userId", data.user_id ?? "");
  localStorage.setItem("memberId", data.member_id ?? "");
  localStorage.setItem("trainerId", data.trainer_id ?? "");
};

export const logout = () => {
  KEYS.forEach((key) => localStorage.removeItem(key));
};

export const isAuthenticated = () => Boolean(localStorage.getItem("access"));

export const getRole = () => localStorage.getItem("role") || "";

export const getUsername = () => localStorage.getItem("username") || "User";

export const homeForRole = (role = getRole()) => {
  if (role === "admin") return "/";
  if (role === "trainer") return "/trainer";
  return "/member";
};
