"use client";

import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import { Children, type ReactNode } from "react";
import { DURATION, EASE, STAGGER } from "@/lib/motion/tokens";

export { useReducedMotion };

type FadeInProps = Omit<HTMLMotionProps<"div">, "initial" | "animate" | "children"> & {
  children: ReactNode;
  delay?: number;
  y?: number;
};

/** Fades + lifts content in. Collapses to an instant render under reduced motion. */
export function FadeIn({ children, delay = 0, y = 8, ...rest }: FadeInProps) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DURATION.base, ease: EASE, delay }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/** Staggers its direct children in at 60ms intervals. */
export function Stagger({
  children,
  className,
  gap = STAGGER,
}: {
  children: ReactNode;
  className?: string;
  gap?: number;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : "hidden"}
      animate="show"
      variants={{ hidden: {}, show: { transition: { staggerChildren: gap } } }}
    >
      {Children.map(children, (child) => (
        <motion.div
          variants={{
            hidden: { opacity: 0, y: 8 },
            show: { opacity: 1, y: 0, transition: { duration: DURATION.base, ease: EASE } },
          }}
        >
          {child}
        </motion.div>
      ))}
    </motion.div>
  );
}
