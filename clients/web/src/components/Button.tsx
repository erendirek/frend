import type { ButtonHTMLAttributes } from "react";
import clsx from "clsx";

type ButtonVariant = "primary" | "secondary" | "destructive" | "destructive-link";

const variantClasses: Record<ButtonVariant, string> = {
  primary: "rounded bg-accent px-3 py-1 text-sm font-medium text-text-primary disabled:opacity-50",
  secondary: "px-3 py-1 text-sm text-text-muted",
  destructive:
    "rounded bg-danger px-3 py-1 text-sm font-medium text-text-primary disabled:opacity-50",
  "destructive-link": "text-sm text-danger-text hover:underline",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

export default function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return <button type={type} className={clsx(variantClasses[variant], className)} {...props} />;
}
