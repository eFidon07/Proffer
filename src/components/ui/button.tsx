import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const variants = {
  primary: "bg-brand-600 text-white hover:bg-brand-700",
  secondary: "border border-line-strong/60 bg-white text-ink hover:border-line-strong hover:bg-panel",
  ghost: "text-ink hover:bg-brand-50",
  danger: "bg-danger text-white hover:bg-danger/90",
  "danger-quiet": "text-danger hover:bg-danger-soft",
  canary: "bg-canary-300 text-ink hover:bg-canary-200",
} as const;

const sizes = {
  sm: "h-8 px-2.5 text-[13px] gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-12 px-6 text-base gap-2",
  icon: "size-9 justify-center",
} as const;

interface Style {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
}

export const buttonClass = ({ variant = "primary", size = "md" }: Style = {}, extra?: string) =>
  cn(
    "inline-flex shrink-0 items-center justify-center rounded-md font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
    variants[variant],
    sizes[size],
    extra,
  );

export function Button({ variant, size, className, type = "button", ...props }: ComponentProps<"button"> & Style) {
  return <button type={type} className={buttonClass({ variant, size }, className)} {...props} />;
}

export function ButtonLink({ variant, size, className, ...props }: ComponentProps<typeof Link> & Style) {
  return <Link className={buttonClass({ variant, size }, className as string)} {...props} />;
}
