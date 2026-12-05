import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type PropsWithChildren, Suspense, useState } from "react";
import { MemoryRouter } from "react-router";
import { BidragCommonsProviderMock } from "./BidragCommonsProviderMock.tsx";

/** Router, QueryClient og Suspense rundt en story. Komponenter som henter med Suspense, venter innenfor rammen. */
export function StoryRamme({ children }: PropsWithChildren) {
    // Samme klient ved hver rendring, ellers starter et Suspense-oppslag på nytt i det uendelige.
    const [queryClient] = useState(
        () => new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } }),
    );

    return (
        <MemoryRouter>
            <QueryClientProvider client={queryClient}>
                <BidragCommonsProviderMock>
                    <Suspense fallback={null}>{children}</Suspense>
                </BidragCommonsProviderMock>
            </QueryClientProvider>
        </MemoryRouter>
    );
}
