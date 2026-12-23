"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";

interface InViewProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}

export function InView({ children, className, delay = 0 }: InViewProps) {
  const reduced = useReducedMotion();
  if (reduced) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.32, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
