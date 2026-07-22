import { QueryCache, QueryClient } from "@tanstack/react-query";

import { toast } from "./toast";

// A query's *first* load failure is already shown inline by the initiating
// component's own isError check (e.g. "Failed to load guilds."). Only toast
// when a query that already had data fails again in the background —
// that class of error has no other visible surface today.
export function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (_error, query) => {
        if (query.state.data !== undefined) {
          toast.error("Something went wrong loading the latest data.");
        }
      },
    }),
  });
}
