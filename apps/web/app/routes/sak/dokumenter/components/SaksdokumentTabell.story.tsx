import { BidragCommonsProviderMock } from "@bidrag/common/playwright/testing/BidragCommonsProviderMock.tsx";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, useState } from "react";
import { MemoryRouter } from "react-router";
import { journalposter } from "./DokumentTre.story";
import { useDokumentState } from "./hooks/useDokumentState";
import { SaksdokumentTabell } from "./SaksdokumentTabell";

function Tabell() {
    const { data, menyState } = useDokumentState(journalposter);

    return (
        <div style={{ width: 900 }}>
            <SaksdokumentTabell
                journalposter={data.journalposter}
                dokumenter={data.dokumenter}
                sakRoller={[]}
                menyState={menyState}
                harBlandingFarBid={data.harBlandingFarBid}
            />
        </div>
    );
}

export const TabellMedVedlegg = () => {
    // Samme klient ved hver rendring, ellers starter et Suspense-oppslag på nytt i det uendelige.
    const [queryClient] = useState(
        () => new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } }),
    );

    return (
        <MemoryRouter>
            <QueryClientProvider client={queryClient}>
                <BidragCommonsProviderMock>
                    <Suspense fallback={null}>
                        <Tabell />
                    </Suspense>
                </BidragCommonsProviderMock>
            </QueryClientProvider>
        </MemoryRouter>
    );
};
