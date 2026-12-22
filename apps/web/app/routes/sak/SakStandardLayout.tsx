// routes/sak/SakStandardLayout.tsx

import { HGrid, Loader, Page } from "@navikt/ds-react";
import { Suspense } from "react";
import { Outlet, useParams } from "react-router";
import SakMeny from "~/routes/sak/SakMeny.tsx";
import { useSakMenyKollapset } from "~/routes/sak/SakMenyKollapset.tsx";

export default function SakStandardLayout() {
    const { saksnummer = "" } = useParams();
    const [menyKollapset, setMenyKollapset] = useSakMenyKollapset();
    const menykolonne = menyKollapset ? "max-content" : "14rem";
    return (
        <HGrid
            columns={`${menykolonne} minmax(0, 1fr)`}
            gap="space-32"
            marginBlock="space-32 space-0"
            paddingInline="space-16"
            minWidth="0"
        >
            <SakMeny saksnummer={saksnummer} kollapset={menyKollapset} onKollapsetChange={setMenyKollapset} />
            <Page.Block width="2xl">
                <Suspense fallback={<Loader size="medium" />}>
                    <Outlet />
                </Suspense>
            </Page.Block>
        </HGrid>
    );
}
