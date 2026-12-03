import { TilgangsFeilError } from "@bidrag/api";
import type { QueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { hentForeldreinformasjonForBarnQueryOptions } from "../../../../api/person.api";
import type { BarnebidragSkjemaData, Barnkurv } from "../../../skjema/opprett-sak-schema";
import type { ForeldreTilBarn } from "../barnebidrag-forelderforslag";
import { beholdBarnEtterForeldrevalg, nullstillUkjenteForeldreUtenBarn } from "../barnebidrag-valg";

type Parametere = {
    form: UseFormReturn<BarnebidragSkjemaData>;
    queryClient: QueryClient;
    foreldreTilBarn: ForeldreTilBarn[];
    lasterForeldre: boolean;
    leggerTil: boolean;
    låstIdent: string | null;
    kurver: Barnkurv[];
    erOppfostringsbidrag: boolean;
    replace: (barn: BarnebidragSkjemaData["valgteBarn"]) => void;
};

export function useSynkroniserBarnEtterForeldrevalg({
    form,
    queryClient,
    foreldreTilBarn,
    lasterForeldre,
    leggerTil,
    låstIdent,
    kurver,
    erOppfostringsbidrag,
    replace,
}: Parametere) {
    const roller = form.watch("roller");
    const barn = form.watch("valgteBarn");
    const foreldrenøkkel = JSON.stringify(roller.map(({ type, ident, erKjent }) => [type, ident, erKjent]));
    const forrigeForeldre = useRef(foreldrenøkkel);
    const [fjernemelding, setFjernemelding] = useState<string>();

    useEffect(
        function synkroniserBarnEtterForeldrevalg() {
            if (forrigeForeldre.current === foreldrenøkkel || leggerTil || lasterForeldre) return;

            const manglerForeldrekunnskap = roller.some(
                (rolle) => (!erOppfostringsbidrag || rolle.type === "BP") && rolle.erKjent === undefined,
            );
            if (manglerForeldrekunnskap) return;

            const venterPåBarnasForeldre = barn.some(({ ident }) => {
                const state = queryClient.getQueryState(hentForeldreinformasjonForBarnQueryOptions({ ident }).queryKey);
                return (
                    !state ||
                    state.fetchStatus === "fetching" ||
                    (state.status !== "success" && !(state.error instanceof TilgangsFeilError))
                );
            });
            if (venterPåBarnasForeldre) return;

            forrigeForeldre.current = foreldrenøkkel;
            const beholdt = beholdBarnEtterForeldrevalg(
                barn,
                foreldreTilBarn.map(({ foreldre }) => foreldre?.map(({ ident }) => ident) ?? []),
                roller,
                låstIdent,
                erOppfostringsbidrag,
            );
            if (beholdt.length === barn.length) return;

            replace(beholdt);
            const nåværende = form.getValues("roller");
            const nye = erOppfostringsbidrag
                ? nåværende
                : nullstillUkjenteForeldreUtenBarn(nåværende, beholdt, kurver, låstIdent);
            if (nye.some((rolle, indeks) => rolle !== nåværende[indeks])) {
                form.setValue("roller", nye, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
            }
            setFjernemelding(`${barn.length - beholdt.length} barn ble fjernet fordi foreldrevalget ble endret.`);
        },
        [
            form,
            queryClient,
            foreldrenøkkel,
            lasterForeldre,
            leggerTil,
            låstIdent,
            roller,
            barn,
            foreldreTilBarn,
            replace,
            kurver,
            erOppfostringsbidrag,
        ],
    );

    return { forrigeForeldre, fjernemelding, setFjernemelding };
}
