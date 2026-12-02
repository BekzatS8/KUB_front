"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Веб-сокет открытого чата (мессенджер, 02.12.2026).
// В отличие от старого useWebSocket: не переподключается на каждое новое
// сообщение (обработчик хранится в ref), сам восстанавливает связь после
// обрыва и раз в 30 с шлёт «ping» — сотрудник остаётся «в сети».

const PING_MS = 30_000;

export function useChatSocket(chatId: number | null, onEvent: (data: any) => void) {
  const wsRef = useRef<WebSocket | null>(null);
  const handlerRef = useRef(onEvent);
  const [connected, setConnected] = useState(false);
  handlerRef.current = onEvent;

  useEffect(() => {
    if (!chatId) return;
    const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
    if (!token) return;

    let stopped = false;
    let retry = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;

    const connect = () => {
      const base = process.env.NEXT_PUBLIC_WS_BASE_URL || "wss://api.kubcrm.kz";
      const ws = new WebSocket(`${base}/chats/${chatId}/ws?token=${encodeURIComponent(token)}`);
      wsRef.current = ws;
      ws.onopen = () => {
        retry = 0;
        setConnected(true);
        pingTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "ping" }));
        }, PING_MS);
      };
      ws.onmessage = (event) => {
        try {
          handlerRef.current(JSON.parse(event.data));
        } catch {
          /* не JSON — пропускаем */
        }
      };
      ws.onclose = () => {
        setConnected(false);
        if (pingTimer) clearInterval(pingTimer);
        pingTimer = null;
        if (stopped) return;
        retry += 1;
        reconnectTimer = setTimeout(connect, Math.min(15_000, 1000 * 2 ** Math.min(retry, 4)));
      };
      ws.onerror = () => ws.close();
    };

    connect();
    return () => {
      stopped = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      wsRef.current?.close();
      wsRef.current = null;
      setConnected(false);
    };
  }, [chatId]);

  const send = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  return { connected, send };
}
