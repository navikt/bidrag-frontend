import { Vedtakstype } from "@bidrag/api/BidragBehandlingApiV1";
import { type PropsWithChildren, useMemo, useState } from "react";
import { useParams } from "react-router";
import text from "../../common/constants/texts";
import { BehandlingProvider } from "../../common/context/BehandlingContext";
import { useBehandlingV2 } from "../../common/hooks/useApiData";

import { STEPS, STEPS as SærligeutgifterSteps } from "../constants/steps";
import { SærligeutgifterStepper } from "../enum/SærligeutgifterStepper";

export type InntektTables =
    | `småbarnstillegg.${string}`
    | `utvidetBarnetrygd.${string}`
    | `årsinntekter.${string}`
    | `barnetillegg.${string}`
    | `kontantstøtte.${string}`;

type HusstandsbarnTables = "andreVoksneIHusstanden" | "sivilstand" | "newBarn" | `husstandsmedlem.${string}`;

export type PageErrorsOrUnsavedState = {
    utgifter: {
        error: boolean;
        openFields?: {
            utgifterList: boolean;
        };
    };
    boforhold: {
        error: boolean;
        openFields?: { [_key in HusstandsbarnTables]: boolean };
    };
    inntekt: {
        error: boolean;
        openFields?: {
            [_key in InntektTables]: boolean;
        };
    };
};

function SærligeugifterProviderWrapper({ children }: PropsWithChildren) {
    const { behandlingId, vedtakId } = useParams<{
        behandlingId?: string;
        vedtakId?: string;
    }>();
    const behandling = useBehandlingV2(behandlingId, vedtakId);
    const [pageErrorsOrUnsavedState, setPageErrorsOrUnsavedState] = useState<PageErrorsOrUnsavedState>({
        utgifter: { error: false },
        boforhold: { error: false },
        inntekt: { error: false },
    });
    const formSteps = { defaultStep: SærligeutgifterStepper.UTGIFT, steps: SærligeutgifterSteps };

    function getPageErrorTexts(): { title: string; description: string } {
        return {
            title: text.varsel.statusIkkeLagret,
            description: text.varsel.statusIkkeLagretDescription,
        };
    }

    const harInntektsdata = !!behandling.inntekterV2?.some(
        (inntekt) =>
            inntekt.inntekter.barnetillegg.length > 0 ||
            inntekt.inntekter.utvidetBarnetrygd.length > 0 ||
            inntekt.inntekter.kontantstøtte.length > 0 ||
            inntekt.inntekter.månedsinntekter.length > 0 ||
            inntekt.inntekter.småbarnstillegg.length > 0 ||
            inntekt.inntekter.årsinntekter.length > 0,
    );
    const harBoforholdsdata =
        behandling.boforhold.husstandsmedlem.length > 0 ||
        behandling.boforhold.andreVoksneIHusstanden.length > 0 ||
        behandling.boforhold.sivilstand.length > 0 ||
        behandling.boforhold.beregnetBoforhold.length > 0;

    const sideMenu = [
        {
            step: SærligeutgifterStepper.UTGIFT,
            visible: true,
            interactive: true,
        },
        {
            step: SærligeutgifterStepper.INNTEKT,
            visible: true,
            interactive: harInntektsdata ||
                behandling.vedtakstype !== Vedtakstype.OPPHOR &&
                !behandling.lesemodus?.erManuellVedtak &&
                (behandling.utgift.avslag === undefined || behandling.utgift.avslag === null)
        },
        {
            step: SærligeutgifterStepper.BOFORHOLD,
            visible: true,
            interactive:harBoforholdsdata ||
                behandling.vedtakstype !== Vedtakstype.OPPHOR &&
                !behandling.lesemodus?.erManuellVedtak &&
                (behandling.utgift.avslag === undefined || behandling.utgift.avslag === null),
        },
        {
            step: SærligeutgifterStepper.RIMELIG_Å_INNVILGE,
            visible: true,
            interactive:
                behandling.vedtakstype !== Vedtakstype.OPPHOR &&
                (behandling.utgift.avslag === undefined || behandling.utgift.avslag === null) &&
                !!behandling.utgift.rimeligÅInnvilge?.barnetsInntektErOverGrensen,
        },
        {
            step: SærligeutgifterStepper.VEDTAK,
            visible: true,
            interactive: true,
        },
    ];

    const value = useMemo(
        () => ({
            formSteps,
            getPageErrorTexts,
            pageErrorsOrUnsavedState,
            setPageErrorsOrUnsavedState,
            sideMenu,
            stepsIndex: STEPS,
        }),
        [
            JSON.stringify(pageErrorsOrUnsavedState),
            behandling.vedtakstype,
            behandling.utgift.avslag,
            behandling.utgift.rimeligÅInnvilge?.barnetsInntektErOverGrensen,
            JSON.stringify(sideMenu),
        ],
    );

    return <BehandlingProvider props={value}>{children}</BehandlingProvider>;
}

export { SærligeugifterProviderWrapper };
