import { QueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

export function useTestQueryClient() {
    return useMemo(
        () =>
            new QueryClient({
                defaultOptions: {
                    queries: { retry: false, retryDelay: 0, staleTime: Infinity },
                    mutations: { retry: false },
                },
            }),
        [],
    );
}
