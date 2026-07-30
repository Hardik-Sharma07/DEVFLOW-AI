'use client';

import { useEffect, useRef } from 'react';
import { getSocket } from '@/lib/socket';

/** Subscribes to a socket event for the lifetime of the component. */
export function useSocketEvent<T>(event: string, handler: (payload: T) => void): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const listener = (payload: T) => handlerRef.current(payload);
    socket.on(event, listener);
    return () => {
      socket.off(event, listener);
    };
  }, [event]);
}

/** Joins a project room while mounted (enables presence, board & chat events). */
export function useProjectRoom(projectId: string | undefined): void {
  useEffect(() => {
    if (!projectId) return;
    const socket = getSocket();
    if (!socket) return;
    const join = () => socket.emit('project:join', { projectId });
    join();
    socket.on('connect', join);
    return () => {
      socket.off('connect', join);
      socket.emit('project:leave', { projectId });
    };
  }, [projectId]);
}
