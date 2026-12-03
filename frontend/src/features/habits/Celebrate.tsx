import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";

const DOTS = 8;

/**
 * A small, one-shot "nice one" burst: a soft ring and a few dots around its parent (which must be `relative`).
 * Re-mount it (change its `key`) to play again. With reduced motion it renders nothing - the status text is enough.
 */
export function Celebrate({ tone = "success" }: { tone?: "success" | "spark" }) {
  const reduce = useReducedMotion();
  if (reduce) return null;
  const color = tone === "spark" ? "var(--spark)" : "var(--success)";
  return (
    <span className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
      <motion.span
        className="absolute size-6 rounded-full border-2"
        style={{ borderColor: color }}
        initial={{ scale: 0.4, opacity: 0.9 }}
        animate={{ scale: 2.4, opacity: 0 }}
        transition={{ duration: 0.7, ease: "easeOut" }}
      />
      {Array.from({ length: DOTS }, (_, i) => {
        const a = (i / DOTS) * Math.PI * 2;
        return (
          <motion.span
            key={i}
            className="absolute size-1.5 rounded-full"
            style={{ background: i % 2 ? "var(--spark)" : color }}
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{ x: Math.cos(a) * 26, y: Math.sin(a) * 26, opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.65, ease: "easeOut", delay: 0.05 }}
          />
        );
      })}
    </span>
  );
}

/** Gentle pop for the status label that appears after logging. */
export function PopIn({ children, play }: { children: ReactNode; play: boolean }) {
  const reduce = useReducedMotion();
  if (reduce || !play) return <>{children}</>;
  return (
    <motion.span
      className="inline-flex"
      initial={{ scale: 0.85, opacity: 0.4 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 18 }}
    >
      {children}
    </motion.span>
  );
}
