import * as Toast from "@radix-ui/react-toast";
import clsx from "clsx";

import { useToastStore } from "../store/toastStore";

export default function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  const removeToast = useToastStore((state) => state.removeToast);

  return (
    <Toast.Provider swipeDirection="right" duration={4000}>
      {toasts.map((item) => (
        <Toast.Root
          key={item.id}
          onOpenChange={(open) => {
            if (!open) {
              removeToast(item.id);
            }
          }}
          className={clsx(
            "rounded px-3 py-2 text-sm font-medium shadow-lg",
            item.variant === "success"
              ? "bg-surface-raised text-text-primary"
              : "bg-danger text-text-primary",
          )}
        >
          <Toast.Title>{item.title}</Toast.Title>
        </Toast.Root>
      ))}
      <Toast.Viewport className="fixed right-4 bottom-4 z-50 flex flex-col gap-2" />
    </Toast.Provider>
  );
}
