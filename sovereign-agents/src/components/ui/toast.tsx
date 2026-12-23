"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, XCircle, Bell, Zap } from "lucide-react";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type ToastKind = "success" | "error" | "info" | "notify" | "chain";
interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  body?: string;
}

const ToastCtx = createContext<{ toast: (t: Omit<Toast, "id">) => void }>({ toast: () => {} });
export const useToast = () => useContext(ToastCtx);

const icons: Record<ToastKind, ReactNode> = {
  success: <CheckCircle2 className="size-4 text-accent" />,
  error: <XCircle className="size-4 text-danger" />,
  info: <Info className="size-4 text-cyanx" />,
  notify: <Bell className="size-4 text-violet" />,
  chain: <Zap className="size-4 text-gold" />,
};

let nextId = 1;

/** Toast notifications announced to screen readers via aria-live (WCAG 4.1.3). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toast = useCallback((t: Omit<Toast, "id">) => {
    const id = nextId++;
    setToasts((prev) => [...prev.slice(-3), { ...t, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 4600);
  }, []);

  return (
    <ToastCtx.Provider value={{ toast }}>
      {children}
      {/* polite region for routine toasts */}
      <div aria-live="polite" aria-atomic="false" className="sr-only">
        {toasts.map((t) => (
          <p key={t.id}>{`${t.title}. ${t.body ?? ""}`}</p>
        ))}
      </div>
      <div className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--tabbar-h)+1rem)] right-auto z-[120] mx-auto flex w-full max-w-sm flex-col gap-3 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:mx-0">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, x: 40, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 30, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 380, damping: 28 }}
              role={t.kind === "error" ? "alert" : "status"}
              className="glass pointer-events-auto flex items-start gap-3 rounded-xl px-4 py-3.5 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)]"
            >
              <div className="mt-0.5">{icons[t.kind]}</div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-ink">{t.title}</div>
                {t.body && <div className="mt-0.5 text-xs leading-relaxed text-muted">{t.body}</div>}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}
