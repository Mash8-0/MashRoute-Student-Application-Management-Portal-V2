import { useAuthStore } from '../store/authStore';
import { io } from 'socket.io-client';

// In production default to the page origin (Nginx proxies /socket.io to the
// backend), so live updates work even if VITE_SOCKET_URL wasn't set at build time.
const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (import.meta.env.DEV ? 'http://localhost:3001' : window.location.origin);

let socket = null;

export const getSocket = () => socket;

export const connectSocket = (user) => {
  if (socket) socket.disconnect();

  socket = io(SOCKET_URL, {
    withCredentials: true,
    auth: (callback) => callback({ token: useAuthStore.getState().accessToken }),
    autoConnect: true,
    reconnection: true,
    reconnectionDelay: 2000,
    reconnectionAttempts: 10,
  });

  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};
