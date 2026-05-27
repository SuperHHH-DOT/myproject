import { useEffect, useRef, useCallback } from "react";
import { WS_URL } from "@/config";

type MessageHandler = (data: any) => void;

export function useWebSocket(roomId: string | undefined, currentUser: any) {
  const wsRef = useRef<WebSocket | null>(null);
  const handlersRef = useRef<Map<string, Set<MessageHandler>>>(new Map());
  const reconnectAttemptRef = useRef(0);
  const maxReconnectDelay = 30000;

  const sendMessage = useCallback((data: object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    }
  }, []);

  const addHandler = useCallback((type: string, handler: MessageHandler) => {
    if (!handlersRef.current.has(type)) {
      handlersRef.current.set(type, new Set());
    }
    handlersRef.current.get(type)!.add(handler);
    return () => {
      handlersRef.current.get(type)?.delete(handler);
    };
  }, []);

  useEffect(() => {
    if (!roomId) return;
    let mounted = true;
    let reconnectTimer: ReturnType<typeof setTimeout>;

    const connect = () => {
      if (!mounted) return;

      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!mounted) return;
        reconnectAttemptRef.current = 0;
        ws.send(JSON.stringify({ type: "subscribe", roomId }));
      };

      ws.onmessage = (evt) => {
        if (!mounted) return;
        try {
          const data = JSON.parse(evt.data);
          const type = data.type || (data.sender ? "chat" : "unknown");
          handlersRef.current.get(type)?.forEach((h) => h(data));
          handlersRef.current.get("all")?.forEach((h) => h(data));
        } catch {
          // 忽略解析失败的消息
        }
      };

      ws.onclose = () => {
        if (!mounted) return;
        const delay = Math.min(
          1000 * Math.pow(2, reconnectAttemptRef.current),
          maxReconnectDelay
        );
        reconnectAttemptRef.current++;
        reconnectTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        // 错误后 onclose 会触发重连
      };
    };

    connect();

    return () => {
      mounted = false;
      clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [roomId]);

  useEffect(() => {
    if (currentUser && roomId && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "subscribe", roomId }));
    }
  }, [currentUser, roomId]);

  return { sendMessage, addHandler, wsRef };
}
