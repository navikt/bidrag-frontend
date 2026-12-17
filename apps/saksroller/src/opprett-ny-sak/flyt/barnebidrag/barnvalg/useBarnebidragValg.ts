import { TilgangsFeilError } from "@bidrag/api";
import type { PersonDto } from "@bidrag/api/PersonApi";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { type UseFormReturn, useFieldArray } from "react-hook-form";
import {
    type ForelderMedRolle,
    hentForeldreinformasjonForBarnQueryOptions,
    hentPersonMotpartBarnRelasjonQueryOptions,
    InnloggingsFeilError,
} from "../../../../api/person.api";
import { tilBarn } from "../../../../felles/barn/barn-regler";
import { barnMedStandardMottaker } from "../../../../felles/reell-mottaker/reell-mottaker-valg";
import { reellMottakerRegel } from "../../../../felles/saksregler";
import { innsendingsvalgnøkkel } from "../../../skjema/Innsendingsvisning";
import { useOpprettSakStart } from "../../../skjema/OpprettSakStartContext";
import {
    type BarnebidragSkjemaData,
    type Barnkurv,
    BarnMedAlderSchema,
    type FarskapsSkjemaSchemaData,
    type PartISaken,
} from "../../../skjema/opprett-sak-schema";
import type { ForeldreTilBarn } from "../barnebidrag-forelderforslag";
import {
    feilVedUliktAntallForeldre,
    foreldreEtterBarn,
    harMotstridendeForeldre,
    utelukkerLåstForelder,
} from "../barnebidrag-valg";
import { kontrollerBarnvalg } from "./kontrollerBarnvalg";
import { useSynkroniserBarnEtterForeldrevalg } from "./useSynkroniserBarnEtterForeldrevalg";

class BarnvalgFeil extends Error {}

async function hentForeldreForBarn(queryClient: QueryClient, ident: string): Promise<ForelderMedRolle[]> {
    try {
        return await queryClient.fetchQuery({
            ...hentForeldreinformasjonForBarnQueryOptions({ ident }),
            staleTime: 0,
        });
    } catch (error) {
        if (error instanceof TilgangsFeilError) return [];
        throw error;
    }
}

function validerKandidat(person: PersonDto, form: UseFormReturn<BarnebidragSkjemaData>) {
    const validert = BarnMedAlderSchema.safeParse({ ...tilBarn(person), manuellLagtTil: true });
    if (!validert.success)
        throw new BarnvalgFeil(
            "Kunne ikke kontrollere barnet. Barnet ble ikke lagt til, og tidligere valg er beholdt. Prøv igjen.",
        );
    const kandidat = validert.data;
    if (form.getValues("valgteBarn").some(({ ident }) => ident === kandidat.ident))
        throw new BarnvalgFeil("Barnet er allerede valgt.");
    return kandidat;
}

type BarnvalgGrunnlag =
    | {
          status: "klart";
          kandidat: ReturnType<typeof validerKandidat>;
          identer: string[];
          foreldre: ForelderMedRolle[];
          nåværende: BarnebidragSkjemaData["valgteBarn"];
          tidligereForeldre: ForelderMedRolle[][];
      }
    | { status: "avbrutt" };

async function hentBarnvalgGrunnlag({
    person,
    form,
    queryClient,
    gjeldende,
    partISaken,
    låstIdent,
    erOppfostringsbidrag,
    vedInnloggingsfeil,
}: {
    person: PersonDto;
    form: UseFormReturn<BarnebidragSkjemaData>;
    queryClient: QueryClient;
    gjeldende: () => boolean;
    partISaken: PartISaken | undefined;
    låstIdent: string | null;
    erOppfostringsbidrag: boolean;
    vedInnloggingsfeil: (error: InnloggingsFeilError) => void;
}): Promise<BarnvalgGrunnlag> {
    try {
        const kandidat = validerKandidat(person, form);
        const foreldre = await hentForeldreForBarn(queryClient, kandidat.ident);
        if (!gjeldende()) return { status: "avbrutt" };
        const identer = foreldre.map(({ ident }) => ident);
        const låstForelder = partISaken?.rolle.startsWith("barn_") ? null : låstIdent;
        if (utelukkerLåstForelder(identer, låstForelder))
            throw new BarnvalgFeil(
                "Barnet har andre registrerte foreldre enn den låste startpersonen. Barnet ble ikke lagt til.",
            );
        await Promise.all(
            foreldre.map(({ ident }) =>
                queryClient.fetchQuery({
                    ...hentPersonMotpartBarnRelasjonQueryOptions({ ident }),
                    staleTime: 0,
                }),
            ),
        );
        if (!gjeldende()) return { status: "avbrutt" };
        const nåværende = form.getValues("valgteBarn");
        const tidligereForeldre = erOppfostringsbidrag
            ? []
            : await Promise.all(nåværende.map(({ ident }) => hentForeldreForBarn(queryClient, ident)));
        if (!gjeldende()) return { status: "avbrutt" };
        return { status: "klart", kandidat, identer, foreldre, nåværende, tidligereForeldre };
    } catch (error) {
        if (!gjeldende()) return { status: "avbrutt" };
        if (error instanceof InnloggingsFeilError) {
            vedInnloggingsfeil(error);
            throw error;
        }
        if (error instanceof BarnvalgFeil) throw error;
        throw new Error(
            "Kunne ikke kontrollere relasjonene. Barnet ble ikke lagt til, og tidligere valg er beholdt. Prøv igjen.",
        );
    }
}

function beregnNyeValg(
    nåværende: BarnebidragSkjemaData["valgteBarn"],
    nåværendeRoller: BarnebidragSkjemaData["roller"],
    identer: string[],
    låstIdent: string | null,
    erOppfostringsbidrag: boolean,
) {
    const beholdt = erOppfostringsbidrag ? [] : nåværende;
    const tilpassedeRoller = foreldreEtterBarn(nåværendeRoller, identer, låstIdent);
    const nyeRoller = erOppfostringsbidrag
        ? nåværendeRoller.map((rolle, indeks) =>
              rolle.type === "BP" && new Set(identer).size >= 2 ? (tilpassedeRoller[indeks] ?? rolle) : rolle,
          )
        : tilpassedeRoller;
    return { beholdt, nyeRoller };
}

export function useBarnebidragValg(
    skjema: UseFormReturn<BarnebidragSkjemaData> | UseFormReturn<FarskapsSkjemaSchemaData>,
    foreldreTilBarn: ForeldreTilBarn[],
    lasterForeldre: boolean,
    kurver: Barnkurv[] = [],
    sakstype: "Barnebidrag" | "Oppfostringsbidrag" = "Barnebidrag",
) {
    const form = skjema as UseFormReturn<BarnebidragSkjemaData>;
    const erOppfostringsbidrag = sakstype === "Oppfostringsbidrag";
    const erBidrag = sakstype === "Barnebidrag";
    const { replace } = useFieldArray({ control: form.control, name: "valgteBarn" });
    const queryClient = useQueryClient();
    const { låstIdent, partISaken } = useOpprettSakStart();
    const [leggerTil, setLeggerTil] = useState(false);
    const [valgsfeil, setValgsfeil] = useState<string>();
    const tillegging = useRef<symbol | null>(null);
    const endringsversjon = useRef(0);
    const forrigeValgnøkkel = useRef<string | null>(null);
    const innloggingsfeil = useRef(false);
    const valgNøkkel = () => innsendingsvalgnøkkel(form.getValues());
    const erGjeldendeValg = (versjon: number, nøkkel: string) =>
        versjon === endringsversjon.current && nøkkel === valgNøkkel();
    useEffect(
        function registrerSkjemaendringer() {
            forrigeValgnøkkel.current = innsendingsvalgnøkkel(form.getValues());
            const abonnement = form.watch(() => {
                const neste = innsendingsvalgnøkkel(form.getValues());
                if (neste !== forrigeValgnøkkel.current) endringsversjon.current += 1;
                forrigeValgnøkkel.current = neste;
            });
            return () => abonnement.unsubscribe();
        },
        [form],
    );

    const { forrigeForeldre } = useSynkroniserBarnEtterForeldrevalg({
        form,
        queryClient,
        foreldreTilBarn,
        lasterForeldre,
        leggerTil,
        låstIdent,
        kurver,
        erOppfostringsbidrag,
        replace,
    });

    const onLeggTilBarn = async (person: PersonDto, signal: AbortSignal): Promise<boolean> => {
        if (tillegging.current || (låstIdent && partISaken?.rolle.startsWith("barn_"))) return false;
        const operasjon = Symbol();
        tillegging.current = operasjon;
        const nøkkel = valgNøkkel();
        const versjon = endringsversjon.current;
        const gjeldende = () => !signal.aborted && tillegging.current === operasjon && erGjeldendeValg(versjon, nøkkel);
        const avbryt = () => {
            if (tillegging.current !== operasjon) return;
            tillegging.current = null;
            setLeggerTil(false);
        };
        const ryddTillegging = () => {
            signal.removeEventListener("abort", avbryt);
            if (tillegging.current !== operasjon) return;
            tillegging.current = null;
            setLeggerTil(false);
        };
        signal.addEventListener("abort", avbryt, { once: true });
        setLeggerTil(true);
        setValgsfeil(undefined);
        try {
            const grunnlag = await hentBarnvalgGrunnlag({
                person,
                form,
                queryClient,
                gjeldende,
                partISaken,
                låstIdent,
                erOppfostringsbidrag,
                vedInnloggingsfeil: (error) => {
                    innloggingsfeil.current = true;
                    setValgsfeil(error.message);
                },
            });
            if (!gjeldende() || grunnlag.status === "avbrutt") return false;
            const { kandidat, identer, foreldre, nåværende, tidligereForeldre } = grunnlag;
            if (!erOppfostringsbidrag && harMotstridendeForeldre([...tidligereForeldre, foreldre]))
                throw new BarnvalgFeil("Velg barn fra bare én registrert søskenflokk.");
            const antallForeldreFeil = erBidrag && feilVedUliktAntallForeldre([...tidligereForeldre, foreldre]);
            if (antallForeldreFeil) throw new BarnvalgFeil(antallForeldreFeil);
            const nåværendeRoller = form.getValues("roller");
            const { beholdt, nyeRoller } = beregnNyeValg(
                nåværende,
                nåværendeRoller,
                identer,
                låstIdent,
                erOppfostringsbidrag,
            );
            innloggingsfeil.current = false;
            forrigeForeldre.current = JSON.stringify(
                nyeRoller.map(({ type, ident, erKjent }) => [type, ident, erKjent]),
            );
            form.setValue("roller", nyeRoller, { shouldDirty: true });
            replace([...beholdt, barnMedStandardMottaker(kandidat, reellMottakerRegel(sakstype)(kandidat.erMyndig))]);
            return true;
        } finally {
            ryddTillegging();
        }
    };

    const kontrollerValg = () => {
        const feil = kontrollerBarnvalg({
            form,
            queryClient,
            innloggingsfeil,
            tillegging,
            partISaken,
            låstIdent,
            erBidrag,
        });
        setValgsfeil(feil);
        return !feil;
    };
    const kontrollerPåNytt = async () => {
        if (tillegging.current) return;
        const operasjon = Symbol();
        tillegging.current = operasjon;
        const nøkkel = valgNøkkel();
        const versjon = endringsversjon.current;
        setLeggerTil(true);
        try {
            const barn = form.getValues("valgteBarn");
            if (barn.length > 0) {
                await Promise.all(
                    barn.map(({ ident }) =>
                        queryClient.fetchQuery({
                            ...hentForeldreinformasjonForBarnQueryOptions({ ident }),
                            staleTime: 0,
                        }),
                    ),
                );
            } else {
                const ident = form.getValues("roller").find((rolle) => rolle.erKjent && rolle.ident)?.ident;
                if (!ident) return;
                await queryClient.fetchQuery({ ...hentPersonMotpartBarnRelasjonQueryOptions({ ident }), staleTime: 0 });
            }
            if (!erGjeldendeValg(versjon, nøkkel)) return;
            innloggingsfeil.current = false;
            setValgsfeil(undefined);
        } catch (error) {
            if (erGjeldendeValg(versjon, nøkkel)) {
                setValgsfeil(
                    error instanceof InnloggingsFeilError
                        ? error.message
                        : "Kunne ikke kontrollere relasjonene. Prøv igjen senere.",
                );
            }
        } finally {
            if (tillegging.current === operasjon) {
                tillegging.current = null;
                setLeggerTil(false);
            }
        }
    };
    return {
        leggerTil,
        valgsfeil,
        onLeggTilBarn,
        kontrollerValg,
        kontrollerPåNytt,
        måKontrollereInnlogging: innloggingsfeil.current,
    };
}
