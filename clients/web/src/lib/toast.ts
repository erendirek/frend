import { useToastStore } from "../store/toastStore";

export const toast = {
  success: (title: string) => useToastStore.getState().addToast(title, "success"),
  error: (title: string) => useToastStore.getState().addToast(title, "error"),
};
