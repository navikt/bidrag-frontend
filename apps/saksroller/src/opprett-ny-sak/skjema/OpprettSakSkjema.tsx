import { IdentitetFeilgrense } from "@bidrag/common";
import { type ComponentProps, Suspense } from "react";
import { RedigeringsvisningProvider } from "../../felles/RedigeringsRamme";
import BarnebidragFlyt from "../flyt/barnebidrag/BarnebidragFlyt";
import EktefellebidragFlyt from "../flyt/ektefellebidrag/EktefellebidragFlyt";
import EnPartMedBarnFlyt from "../flyt/en-part-med-barn/EnPartMedBarnFlyt";
import LasterSkeleton from "./LasterSkeleton";
import { OpprettSakStartProvider } from "./OpprettSakStartContext";

const flytkomponenter = {
    BARNEBIDRAG: BarnebidragFlyt,
    EKTEFELLEBIDRAG: EktefellebidragFlyt,
    FARSKAP: EnPartMedBarnFlyt,
    OPPFOSTRINGSBIDRAG: EnPartMedBarnFlyt,
} as const;

/**
 * Skjemaet for valgt sakstype. Siden starter tom, mens modalen fylles ut fra startpersonen.
 * Gi ny `key` for å starte skjemaet på nytt.
 */
export default function OpprettSakSkjema(props: Omit<ComponentProps<typeof OpprettSakStartProvider>, "children">) {
    const FlytKomponent = flytkomponenter[props.start.sakstype];

    return (
        <OpprettSakStartProvider {...props}>
            <RedigeringsvisningProvider>
                <IdentitetFeilgrense>
                    <Suspense fallback={<LasterSkeleton tekst="Laster data..." />}>
                        <FlytKomponent />
                    </Suspense>
                </IdentitetFeilgrense>
            </RedigeringsvisningProvider>
        </OpprettSakStartProvider>
    );
}
