import { IdentitetFeilgrense } from "@bidrag/common";
import { SaksrollerVisning } from "@bidrag/saksroller";
import { BodyLong, Loader, VStack } from "@navikt/ds-react";
import { useFlag } from "@unleash/proxy-client-react";
import { Suspense } from "react";

import type { SakSideTittelHandle } from "~/routes/sak/sakSideTittel";
import type { Route } from "./+types/SaksrollerPage.ts";

export const handle: SakSideTittelHandle = { sakSideTittel: "Saksroller" };

export default function SaksrollerPage({ params }: Route.ComponentProps) {
    const visNyRollebilde = useFlag("bisys.ny_rollebilde");
    const saksnummer = params.saksnummer;
    const tabTitle = `Saksroller - ${saksnummer}`;

    if (!visNyRollebilde) {
        throw new Error("Saksroller er ikke tilgjengelig");
    }

    return (
        <>
            <title>{tabTitle}</title>
            <Suspense
                fallback={
                    <VStack align="center" justify="center" gap="space-12" minHeight="100vh">
                        <Loader size="2xlarge" title="Laster sak..." />
                        <BodyLong>Laster sak</BodyLong>
                    </VStack>
                }
            >
                <IdentitetFeilgrense nullstillNår={saksnummer}>
                    <SaksrollerVisning saksnummer={saksnummer} />
                </IdentitetFeilgrense>
            </Suspense>
        </>
    );
}
