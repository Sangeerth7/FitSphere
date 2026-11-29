import axios from "axios";

const BASE_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api/accounts/";
const STORAGE_KEYS = ["access", "refresh", "role", "username", "userId", "memberId", "trainerId"];

const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

let refreshPromise = null;

const clearSessionAndRedirect = () => {
  STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
  if (!window.location.pathname.startsWith("/login")) {
    window.location.assign("/login");
  }
};

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const url = originalRequest?.url || "";

    if (
      status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      url.includes("login/") ||
      url.includes("token/refresh/")
    ) {
      if (status === 401 && url.includes("token/refresh/")) {
        clearSessionAndRedirect();
      }
      return Promise.reject(error);
    }

    const refresh = localStorage.getItem("refresh");
    if (!refresh) {
      clearSessionAndRedirect();
      return Promise.reject(error);
    }

    originalRequest._retry = true;
    try {
      if (!refreshPromise) {
        refreshPromise = axios
          .post(`${BASE_URL}token/refresh/`, { refresh })
          .then((res) => {
            const nextAccess = res.data?.access;
            if (!nextAccess) {
              throw new Error("Missing access token in refresh response");
            }
            localStorage.setItem("access", nextAccess);
            if (res.data?.refresh) {
              localStorage.setItem("refresh", res.data.refresh);
            }
            return nextAccess;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }
      const nextAccess = await refreshPromise;
      originalRequest.headers = originalRequest.headers || {};
      originalRequest.headers.Authorization = `Bearer ${nextAccess}`;
      return api(originalRequest);
    } catch (refreshError) {
      clearSessionAndRedirect();
      return Promise.reject(refreshError);
    }
  },
);

export default api;
