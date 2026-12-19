import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/cn";

type Variant = "primary" | "accent" | "paper" | "blue" | "coral" | "ghost";

const VARIANTS: Record<Variant, string> = {
  primary: "btn-primary",
  accent: "btn-accent",
  paper: "btn-paper",
  blue: "btn-blue",
  coral: "btn-coral",
  ghost: "btn-ghost",
};

interface ActionLinkProps extends Omit<ComponentProps<typeof Link>, "className"> {
  variant?: Variant;
  className?: string;
  children: ReactNode;
  external?: boolean;
}

export function ActionLink({
  href,
  variant = "primary",
  className,
  children,
  external,
  ...rest
}: ActionLinkProps) {
  const classes = cn("btn", VARIANTS[variant], className);
  if (external) {
    return (
      <a
        href={String(href)}
        className={classes}
        target="_blank"
        rel="noreferrer noopener"
      >
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={classes} {...rest}>
      {children}
    </Link>
  );
}
