import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

const API_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:8000/api/accounts/';
const STORAGE_KEYS = [
  'access', 'refresh', 'role', 'username', 'userId', 'memberId', 'trainerId',
];

const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

let refreshPromise = null;

api.interceptors.request.use(async (config) => {
  try {
    const token = await AsyncStorage.getItem('access');
    if (token) config.headers.Authorization = `Bearer ${token}`;
  } catch {}
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const url = originalRequest?.url || '';

    if (
      status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      url.includes('login/') ||
      url.includes('token/refresh/')
    ) {
      if (status === 401 && url.includes('token/refresh/')) {
        await AsyncStorage.multiRemove(STORAGE_KEYS);
      }
      return Promise.reject(error);
    }

    const refresh = await AsyncStorage.getItem('refresh');
    if (!refresh) {
      await AsyncStorage.multiRemove(STORAGE_KEYS);
      return Promise.reject(error);
    }

    originalRequest._retry = true;
    try {
      if (!refreshPromise) {
        refreshPromise = axios
          .post(`${API_URL}token/refresh/`, { refresh }, { timeout: 15000 })
          .then(async (res) => {
            const nextAccess = res.data?.access;
            if (!nextAccess) {
              throw new Error('Missing access token in refresh response');
            }
            await AsyncStorage.setItem('access', nextAccess);
            if (res.data?.refresh) {
              await AsyncStorage.setItem('refresh', res.data.refresh);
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
      await AsyncStorage.multiRemove(STORAGE_KEYS);
      return Promise.reject(refreshError);
    }
  }
);

export default api;
