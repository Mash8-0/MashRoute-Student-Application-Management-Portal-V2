import axios from "axios";
import { beginRequestActivity } from "../store/requestActivity";
import { useAuthStore } from "../store/authStore";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api/v1",
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

// Attach access token to every request
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (
    config.activity !== false &&
    !String(config.url).includes("/notifications")
  ) {
    config._finishActivity = beginRequestActivity();
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    response.config._finishActivity?.();
    return response;
  },
  (error) => {
    error.config?._finishActivity?.();
    return Promise.reject(error);
  },
);

let isRefreshing = false;
let failedQueue = [];
const isPublicAuthRequest = (url = '') => /\/(?:auth\/(?:login|logout|refresh|forgot-password|reset-password)|register(?:-company)?)(?:[/?]|$)/.test(url);

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) =>
    error ? prom.reject(error) : prom.resolve(token),
  );
  failedQueue = [];
};

// Auto-refresh access token on 401
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const session = useAuthStore.getState();
    if (error.response?.status === 401 && original && !original._retry &&
        session.isAuthenticated && !isPublicAuthRequest(original.url)) {
      // Every waiting request retries at most once, including queued callers.
      original._retry = true;
      // A late 401 may arrive after another request has already refreshed.
      const sentToken = original.headers?.Authorization;
      if (session.accessToken && sentToken !== `Bearer ${session.accessToken}`) {
        original.headers.Authorization = `Bearer ${session.accessToken}`;
        return api(original);
      }
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            original.headers.Authorization = `Bearer ${token}`;
            return api(original);
          })
          .catch((err) => Promise.reject(err));
      }
      isRefreshing = true;

      try {
        const res = await axios.post(
          `${import.meta.env.VITE_API_URL || "/api/v1"}/auth/refresh`,
          {},
          { withCredentials: true },
        );
        const newToken = res.data.data.accessToken;
        if (!newToken) throw new Error('The session could not be renewed');
        const current = useAuthStore.getState();
        if (!current.isAuthenticated || current.user?.id !== session.user?.id || current.user?.tenantId !== session.user?.tenantId)
          throw new Error('The signed-in account changed');
        useAuthStore.getState().setAccessToken(newToken);
        processQueue(null, newToken);
        original.headers.Authorization = `Bearer ${newToken}`;
        return api(original);
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        const current = useAuthStore.getState();
        if (current.user?.id === session.user?.id && current.user?.tenantId === session.user?.tenantId) {
          current.logout();
          window.location.assign('/login?session=expired');
        }
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  },
);

export default api;
