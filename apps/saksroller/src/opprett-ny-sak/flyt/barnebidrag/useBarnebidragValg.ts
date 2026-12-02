import { TilgangsFeilError } from "@bidrag/api";
import type { PersonDto } from "@bidrag/api/PersonApi";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { type UseFormReturn, useFieldArray } from "react-hook-form";
import {
    hentForeldreinformasjonForBarnQueryOptions,
    hentPersonMotpartBarnRelasjonQueryOptions,
    InnloggingsFeilError,
} from "../../../api/person.api";
import { tilBarn } from "../../../felles/barn/barn-regler";
import { innsendingsvalgnøkkel } from "../../skjema/Innsendingsvisning";
import { useOpprettSakStart } from "../../skjema/OpprettSakStartContext";
import {
    type BarnebidragSkjemaData,
    type Barnkurv,
    BarnMedAlderSchema,
    type FarskapsSkjemaSchemaData,
} from "../../skjema/opprett-sak-schema";
import type { ForeldreTilBarn } from "./barnebidrag-forelderforslag";
import {
    erHelsøsken,
    foreldreEtterBarn,
    harEnSøskenflokk,
    harLåstStartperson,
    nullstillUkjenteForeldreUtenBarn,
    passerMedForeldre,
    utelukkerLåstForelder,
} from "./barnebidrag-valg";

class BarnvalgFeil extends Error {}

export function useBarnebidragValg(
    skjema: UseFormReturn<BarnebidragSkjemaData> | UseFormReturn<FarskapsSkjemaSchemaData>,
    foreldreTilBarn: ForeldreTilBarn[],
    lasterForeldre: boolean,
    kurver: Barnkurv[] = [],
    sakstype: "Barnebidrag" | "Oppfostringsbidrag" = "Barnebidrag",
) {
    // Begge skjemaene har samme roller, valgteBarn og kategori.
    const form = skjema as UseFormReturn<BarnebidragSkjemaData>;
    const erOppfostringsbidrag = sakstype === "Oppfostringsbidrag";
    const { replace } = useFieldArray({ control: form.control, name: "valgteBarn" });
    const queryClient = useQueryClient();
    const { låstIdent, partISaken } = useOpprettSakStart();
    const [leggerTil, setLeggerTil] = useState(false);
    const [valgsfeil, setValgsfeil] = useState<string>();
    const [fjernemelding, setFjernemelding] = useState<string>();
    const aktiv = useRef(true);
    const tillegging = useRef<symbol | null>(null);
    const endringsversjon = useRef(0);
    const innloggingsfeil = useRef(false);
    const valgNøkkel = () => innsendingsvalgnøkkel(form.getValues());
    useEffect(() => {
        let sist = innsendingsvalgnøkkel(form.getValues());
        const abonnement = form.watch(() => {
            const neste = innsendingsvalgnøkkel(form.getValues());
            if (neste !== sist) endringsversjon.current += 1;
            sist = neste;
        });
        return () => abonnement.unsubscribe();
    }, [form]);
    useEffect(() => {
        aktiv.current = true;
        return () => {
            aktiv.current = false;
        };
    }, []);

    const roller = form.watch("roller");
    const barn = form.watch("valgteBarn");
    const foreldrenøkkel = JSON.stringify(roller.map(({ type, ident, erKjent }) => [type, ident, erKjent]));
    const forrigeForeldre = useRef(foreldrenøkkel);
    const barnenøkkel = barn.map(({ ident }) => ident).join("|");
    const relasjonsnøkkel = JSON.stringify(foreldreTilBarn.map(({ foreldre }) => foreldre?.map(({ ident }) => ident)));

    useEffect(() => {
        if (
            forrigeForeldre.current === foreldrenøkkel ||
            leggerTil ||
            lasterForeldre ||
            roller.some((rolle) => (!erOppfostringsbidrag || rolle.type === "BP") && rolle.erKjent === undefined)
        )
            return;
        if (
            barn.some(({ ident }) => {
                const state = queryClient.getQueryState(hentForeldreinformasjonForBarnQueryOptions({ ident }).queryKey);
                return (
                    !state ||
                    state.fetchStatus === "fetching" ||
                    (state.status !== "success" && !(state.error instanceof TilgangsFeilError))
                );
            })
        )
            return;
        forrigeForeldre.current = foreldrenøkkel;
        const beholdt = barn.filter(
            (valgt, indeks) =>
                valgt.ident === låstIdent ||
                passerMedForeldre(
                    foreldreTilBarn[indeks]?.foreldre?.map(({ ident }) => ident) ?? [],
                    erOppfostringsbidrag ? roller.filter(({ type }) => type === "BP") : roller,
                ),
        );
        const begrenset =
            !erOppfostringsbidrag && roller.some((rolle) => rolle.erKjent === false) && beholdt.length > 1
                ? beholdt.filter(({ ident }, indeks) =>
                      beholdt.some((barn) => barn.ident === låstIdent)
                          ? ident === låstIdent
                          : indeks === beholdt.length - 1,
                  )
                : beholdt;
        if (begrenset.length !== barn.length) {
            replace(begrenset);
            const nåværende = form.getValues("roller");
            const nye = erOppfostringsbidrag
                ? nåværende
                : nullstillUkjenteForeldreUtenBarn(nåværende, begrenset, kurver, låstIdent);
            if (nye.some((rolle, indeks) => rolle !== nåværende[indeks])) {
                form.setValue("roller", nye, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
            }
            setFjernemelding(`${barn.length - begrenset.length} barn ble fjernet fordi foreldrevalget ble endret.`);
        }
    }, [
        form,
        queryClient,
        foreldrenøkkel,
        barnenøkkel,
        relasjonsnøkkel,
        lasterForeldre,
        leggerTil,
        låstIdent,
        roller,
        barn,
        foreldreTilBarn,
        replace,
        kurver,
        erOppfostringsbidrag,
    ]);

    const onLeggTilBarn = async (person: PersonDto, signal: AbortSignal): Promise<boolean> => {
        if (tillegging.current || (låstIdent && partISaken?.rolle.startsWith("barn_"))) return false;
        const operasjon = Symbol();
        tillegging.current = operasjon;
        const nøkkel = valgNøkkel();
        const versjon = endringsversjon.current;
        const gjeldende = () =>
            aktiv.current &&
            !signal.aborted &&
            tillegging.current === operasjon &&
            endringsversjon.current === versjon &&
            valgNøkkel() === nøkkel;
        const avbryt = () => {
            if (tillegging.current === operasjon) {
                tillegging.current = null;
                setLeggerTil(false);
            }
        };
        signal.addEventListener("abort", avbryt, { once: true });
        setLeggerTil(true);
        setValgsfeil(undefined);
        try {
            const validert = BarnMedAlderSchema.safeParse({ ...tilBarn(person), manuellLagtTil: true });
            if (!validert.success)
                throw new BarnvalgFeil(
                    "Kunne ikke kontrollere barnet. Barnet ble ikke lagt til, og tidligere valg er beholdt. Prøv igjen.",
                );
            const kandidat = validert.data;
            if (form.getValues("valgteBarn").some(({ ident }) => ident === kandidat.ident))
                throw new BarnvalgFeil("Barnet er allerede valgt.");
            const hentForeldre = async (ident: string) => {
                try {
                    return await queryClient.fetchQuery({
                        ...hentForeldreinformasjonForBarnQueryOptions({ ident }),
                        staleTime: 0,
                    });
                } catch (error) {
                    if (error instanceof TilgangsFeilError) return [];
                    throw error;
                }
            };
            const foreldre = await hentForeldre(kandidat.ident);
            if (!gjeldende()) return false;
            const identer = foreldre.map(({ ident }) => ident);
            const låstForelder = partISaken?.rolle.startsWith("barn_") ? null : låstIdent;
            if (utelukkerLåstForelder(identer, låstForelder))
                throw new BarnvalgFeil(
                    "Barnet har andre registrerte foreldre enn den låste startpersonen. Barnet ble ikke lagt til.",
                );
            await Promise.all(
                foreldre.map(({ ident }) =>
                    queryClient.fetchQuery({ ...hentPersonMotpartBarnRelasjonQueryOptions({ ident }), staleTime: 0 }),
                ),
            );
            if (!gjeldende()) return false;
            const nåværende = form.getValues("valgteBarn");
            const tidligereForeldre =
                identer.length === 2 ? await Promise.all(nåværende.map(({ ident }) => hentForeldre(ident))) : [];
            if (!gjeldende()) return false;
            const beholdt = nåværende.filter((_, indeks) =>
                erHelsøsken(identer, tidligereForeldre[indeks]?.map(({ ident }) => ident) ?? []),
            );
            const nåværendeRoller = form.getValues("roller");
            const tilpassedeRoller = foreldreEtterBarn(nåværendeRoller, identer, låstIdent);
            const nyeRoller = erOppfostringsbidrag
                ? nåværendeRoller.map((rolle, indeks) =>
                      rolle.type === "BP" && new Set(identer).size >= 2 ? (tilpassedeRoller[indeks] ?? rolle) : rolle,
                  )
                : tilpassedeRoller;
            innloggingsfeil.current = false;
            forrigeForeldre.current = JSON.stringify(
                nyeRoller.map(({ type, ident, erKjent }) => [type, ident, erKjent]),
            );
            form.setValue("roller", nyeRoller, { shouldDirty: true });
            replace([...beholdt, kandidat]);
            setFjernemelding(
                nåværende.length > beholdt.length
                    ? `${nåværende.length - beholdt.length} barn ble fjernet ved bytte av søskenflokk.`
                    : undefined,
            );
            return true;
        } catch (error) {
            if (!gjeldende()) return false;
            if (error instanceof InnloggingsFeilError) {
                innloggingsfeil.current = true;
                setValgsfeil(error.message);
                throw error;
            }
            if (error instanceof BarnvalgFeil) throw error;
            throw new Error(
                "Kunne ikke kontrollere relasjonene. Barnet ble ikke lagt til, og tidligere valg er beholdt. Prøv igjen.",
            );
        } finally {
            signal.removeEventListener("abort", avbryt);
            if (tillegging.current === operasjon) {
                tillegging.current = null;
                if (aktiv.current) setLeggerTil(false);
            }
        }
    };

    const kontrollerValg = () => {
        const roller = form.getValues("roller");
        const barn = form.getValues("valgteBarn");
        if (innloggingsfeil.current) {
            setValgsfeil(new InnloggingsFeilError().message);
            return false;
        }
        if (tillegging.current) {
            setValgsfeil("Barnet kontrolleres. Vent til oppslaget er ferdig.");
            return false;
        }
        const states = barn.map(({ ident }) =>
            queryClient.getQueryState<PersonDto[], Error>(
                hentForeldreinformasjonForBarnQueryOptions({ ident }).queryKey,
            ),
        );
        if (states.some((state) => !state || state.fetchStatus === "fetching" || state.status === "pending")) {
            setValgsfeil("Relasjonene kontrolleres. Vent til oppslaget er ferdig.");
            return false;
        }
        const feilState = states.find(
            (state) => state?.status === "error" && !(state.error instanceof TilgangsFeilError),
        );
        if (feilState) {
            setValgsfeil(
                feilState.error instanceof InnloggingsFeilError
                    ? feilState.error.message
                    : "Kunne ikke kontrollere relasjonene. Prøv igjen senere.",
            );
            return false;
        }
        const foreldre = states.flatMap((state) => (state?.status === "success" ? (state.data ?? []) : []));
        const relasjoner = foreldre.map(({ ident }) =>
            queryClient.getQueryState<unknown, Error>(hentPersonMotpartBarnRelasjonQueryOptions({ ident }).queryKey),
        );
        if (relasjoner.some((state) => state?.fetchStatus === "fetching")) {
            setValgsfeil("Relasjonene kontrolleres. Vent til oppslaget er ferdig.");
            return false;
        }
        const relasjonsfeil = relasjoner.find((state) => state?.status === "error");
        if (relasjonsfeil) {
            setValgsfeil(
                relasjonsfeil.error instanceof InnloggingsFeilError
                    ? relasjonsfeil.error.message
                    : "Kunne ikke kontrollere relasjonene. Prøv igjen senere.",
            );
            return false;
        }
        const feil = !harLåstStartperson(roller, barn, partISaken, låstIdent)
            ? "Den låste startpersonen må fortsatt være med i saken."
            : !harEnSøskenflokk(
                    barn,
                    states.map((state) =>
                        state?.status === "success" ? (state.data?.map(({ ident }) => ident) ?? []) : [],
                    ),
                )
              ? "Velg barn fra bare én registrert søskenflokk."
              : !erOppfostringsbidrag && roller.some((rolle) => rolle.erKjent === false) && barn.length > 1
                ? "Du kan bare velge ett barn når en forelder er ukjent."
                : undefined;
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
            if (!aktiv.current || versjon !== endringsversjon.current || nøkkel !== valgNøkkel()) return;
            innloggingsfeil.current = false;
            setValgsfeil(undefined);
        } catch (error) {
            if (aktiv.current && versjon === endringsversjon.current && nøkkel === valgNøkkel()) {
                setValgsfeil(
                    error instanceof InnloggingsFeilError
                        ? error.message
                        : "Kunne ikke kontrollere relasjonene. Prøv igjen senere.",
                );
            }
        } finally {
            if (tillegging.current === operasjon) {
                tillegging.current = null;
                if (aktiv.current) setLeggerTil(false);
            }
        }
    };
    return {
        leggerTil,
        valgsfeil,
        fjernemelding,
        onLeggTilBarn,
        kontrollerValg,
        kontrollerPåNytt,
        måKontrollereInnlogging: innloggingsfeil.current,
    };
}
