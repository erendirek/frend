import type { ButtonHTMLAttributes } from "react";
import clsx from "clsx";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  "aria-label": string;
}

export default function IconButton({ className, type = "button", ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      className={clsx(
        "rounded px-1 text-text-muted hover:bg-surface-raised hover:text-text-primary",
        className,
      )}
      {...props}
    />
  );
}
