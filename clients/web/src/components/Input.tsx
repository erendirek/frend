import type { InputHTMLAttributes } from "react";
import clsx from "clsx";

export default function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={clsx(
        "rounded bg-surface-raised px-3 py-2 text-sm text-text-primary outline-none",
        className,
      )}
      {...props}
    />
  );
}
