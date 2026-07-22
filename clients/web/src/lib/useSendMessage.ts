import type { InfiniteData } from "@tanstack/react-query";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { components } from "@frend/api-client";

import { apiClient } from "./apiClient";
import { messagesQueryKey, type Message } from "./useMessages";

interface SendMessageContext {
  previous: InfiniteData<Message[]> | undefined;
  optimisticId: string;
}

// Optimistic send: the composer sees the message instantly, then it's
// reconciled once the POST resolves. The real message may also arrive first
// via the gateway's MESSAGE_CREATE broadcast (see lib/gateway.ts) — either
// order converges to exactly one copy, because onSuccess only ever removes
// the optimistic placeholder once the real message id is confirmed present.
export function useSendMessage(channelId: string) {
  const queryClient = useQueryClient();
  const key = messagesQueryKey(channelId);

  return useMutation<Message, Error, string, SendMessageContext>({
    mutationFn: async (content: string) => {
      const { data, error } = await apiClient.POST("/channels/{channel_id}/messages", {
        params: { path: { channel_id: channelId } },
        body: { content },
      });
      if (error || !data) {
        throw new Error("Failed to send message");
      }
      return data;
    },

    onMutate: async (content) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<InfiniteData<Message[]>>(key);

      // Current user id comes from the ["me"] Query cache, never from
      // authStore — authStore only ever holds tokens, per ADR 0004.
      const currentUser = queryClient.getQueryData<components["schemas"]["UserProfile"]>(["me"]);
      const optimisticId = `optimistic-${crypto.randomUUID()}`;
      const optimisticMessage: Message = {
        id: optimisticId,
        channel_id: channelId,
        user_id: currentUser?.id ?? "",
        username: currentUser?.username ?? "",
        content,
        created_at: new Date().toISOString(),
      };

      queryClient.setQueryData<InfiniteData<Message[]>>(key, (old) => {
        if (!old) {
          return old;
        }
        const [firstPage, ...restPages] = old.pages;
        return { ...old, pages: [[optimisticMessage, ...firstPage], ...restPages] };
      });

      return { previous, optimisticId };
    },

    onSuccess: (serverMessage, _content, context) => {
      queryClient.setQueryData<InfiniteData<Message[]>>(key, (old) => {
        if (!old) {
          return old;
        }
        const alreadyHasReal = old.pages.some((page) =>
          page.some((m) => m.id === serverMessage.id),
        );
        return {
          ...old,
          pages: old.pages.map((page) =>
            alreadyHasReal
              ? page.filter((m) => m.id !== context.optimisticId)
              : page.map((m) => (m.id === context.optimisticId ? serverMessage : m)),
          ),
        };
      });
    },

    onError: (_error, _content, context) => {
      if (context) {
        queryClient.setQueryData(key, context.previous);
      }
    },
  });
}
