import { useState, useEffect, useCallback, useRef } from "react";
import { X } from "lucide-react";

type ToastType = "success" | "error" | "info";

type ToastMessage = {
  id: number;
  text: string;
  type: ToastType;
};

let toastId = 0;
const listeners: Set<(msg: ToastMessage) => void> = new Set();

export const showToast = (text: string, type: ToastType = "info") => {
  const msg = { id: ++toastId, text, type };
  listeners.forEach(fn => fn(msg));
};

export const ToastContainer = () => {
  const [messages, setMessages] = useState<ToastMessage[]>([]);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const addMessage = useCallback((msg: ToastMessage) => {
    setMessages(prev => [...prev, msg]);
    const timer = setTimeout(() => {
      setMessages(prev => prev.filter(m => m.id !== msg.id));
    }, 4000);
    timersRef.current.push(timer);
  }, []);

  useEffect(() => {
    listeners.add(addMessage);
    return () => {
      listeners.delete(addMessage);
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
    };
  }, [addMessage]);

  const removeMessage = (id: number) => {
    setMessages(prev => prev.filter(m => m.id !== id));
  };

  return (
    <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2">
      {messages.map(msg => (
        <div
          key={msg.id}
          className={`ark-card px-4 py-2 text-sm flex items-center gap-3 animate-slide-in-right ${
            msg.type === "success" ? "border-green-500/50 text-green-300" :
            msg.type === "error" ? "border-red-500/50 text-red-300" :
            "border-[#5bb8c0]/50 text-[#5bb8c0]"
          }`}
        >
          <span>{msg.text}</span>
          <button onClick={() => removeMessage(msg.id)} className="text-gray-400 hover:text-white">
            <X className="w-3 h-3" />
          </button>
        </div>
      ))}
    </div>
  );
};