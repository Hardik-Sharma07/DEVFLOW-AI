import { io, type Socket } from 'socket.io-client';
import { API_URL } from './api';
import { useAuthStore } from '@/store/auth-store';

let socket: Socket | null = null;

/** Lazily creates one authenticated socket per session (shared app-wide). */
export function getSocket(): Socket | null {
  const token = useAuthStore.getState().accessToken;
  if (!token) return null;

  if (!socket) {
    socket = io(API_URL, {
      transports: ['websocket', 'polling'],
      auth: { token },
    });
  } else if ((socket.auth as { token?: string }).token !== token) {
    socket.auth = { token };
    socket.disconnect().connect();
  }
  return socket;
}

export function disconnectSocket(): void {
  socket?.disconnect();
  socket = null;
}
