import { TilgangsFeilError } from "@bidrag/api";
import type { PersonDto } from "@bidrag/api/PersonApi";
import { useQueries } from "@tanstack/react-query";
import { useState } from "react";
import { type UseFormReturn, useFormContext } from "react-hook-form";
import {
    hentForeldreinformasjonForBarnQueryOptions,
    InnloggingsFeilError,
    useHentPersonMotpartBarnRelasjon,
} from "../../../api/person.api";
import { reellMottakerRegel, reellMottakerRegelUkjentBidragsmottaker } from "../../../felles/saksregler";
import { useBarnkurverMedSøsken } from "../../barn/useBarnkurverMedSøsken";
import { useFlowSubmission } from "../../innsending/useFlowSubmission";
import type { ForelderKortProps } from "../../parter/ParterSeksjon";
import { filtrerBortValgteForeldre } from "../../parter/part-utils";
import { useOpprettSakStart } from "../../skjema/OpprettSakStartContext";
import {
    type BarnebidragForelderRolle,
    type BarnebidragSkjemaData,
    type Barnkurv,
    erKjentPart,
    type ForelderPart,
    type ForelderPartRolle,
} from "../../skjema/opprett-sak-schema";
import { barnkurverForForeldre } from "./barnebidrag-barnkurver";
import { type ForeldreTilBarn, utledForelderforslag } from "./barnebidrag-forelderforslag";
import { harMotpartMedUlikeForelderroller } from "./barnebidrag-relasjonsvalidering";
import { rollerEtterValg, rolleSomPart, tilPart } from "./barnebidrag-roller";
import { nullstillUkjenteForeldreUtenBarn } from "./barnebidrag-valg";
import { useBarnebidragValg } from "./barnvalg/useBarnebidragValg";
import { finnTilgjengeligeForeldre, useBarnebidragRelasjonsregler } from "./useBarnebidragRelasjoner";

const IKKE_VALGT: ForelderPart = { ident: "", navn: "", erKjent: undefined, diskresjonskode: undefined };
const UKJENT: ForelderPart = { ...IKKE_VALGT, erKjent: false };
const FORELDERROLLER: ForelderPartRolle[] = ["bidragspliktig", "bidragsmottaker"];

function useBarnkurver(form: UseFormReturn<BarnebidragSkjemaData>) {
    const roller = form.watch("roller");
    const bidragspliktig = rolleSomPart(roller, "BP");
    const bidragsmottaker = rolleSomPart(roller, "BM");

    const kilde = bidragspliktig.ident || bidragsmottaker.ident;
    const { data, isPending } = useHentPersonMotpartBarnRelasjon(kilde ? { ident: kilde } : null);
    const relasjoner = data?.personensMotpartBarnRelasjon ?? [];
    const kildePart = roller.find((rolle) => rolle.ident === kilde);
    const barnkurver = barnkurverForForeldre(relasjoner, bidragspliktig, bidragsmottaker, {
        ident: kilde,
        visningsnavn: kildePart?.navn,
    });
    const lasterKurver = !!kilde && isPending;

    const registrerteForeldre = [
        ...(data?.person ? [data.person] : []),
        ...relasjoner.flatMap((relasjon) => (relasjon.motpart ? [relasjon.motpart] : [])),
    ];

    return {
        barnkurver,
        lasterKurver,
        registrerteForeldre,
        ugyldigForelderrelasjon: harMotpartMedUlikeForelderroller(relasjoner),
    };
}

function useForelderforslag(form: UseFormReturn<BarnebidragSkjemaData>) {
    const valgteBarn = form.watch("valgteBarn");
    const foreldreinfo = useQueries({
        queries: valgteBarn.map((barn) => hentForeldreinformasjonForBarnQueryOptions({ ident: barn.ident })),
    });
    const foreldreTilBarn: ForeldreTilBarn[] = valgteBarn.map((barn, index) => ({
        barn,
        foreldre: foreldreinfo[index]?.isError ? [] : foreldreinfo[index]?.data,
    }));
    const { forslag, feil } = utledForelderforslag({ foreldreTilBarn });
    const barnMedSkjultForelder = valgteBarn.filter(
        (_, index) => foreldreinfo[index]?.error instanceof TilgangsFeilError,
    );
    const barnMedInnloggingsfeil = valgteBarn
        .filter((_, index) => foreldreinfo[index]?.error instanceof InnloggingsFeilError)
        .map((barn) => barn.ident);
    const barnMedOppslagsfeil = valgteBarn
        .filter((_, index) => {
            const error = foreldreinfo[index]?.error;
            return (
                foreldreinfo[index]?.isError &&
                !(error instanceof TilgangsFeilError) &&
                !(error instanceof InnloggingsFeilError)
            );
        })
        .map((barn) => barn.ident);
    const lasterForeldre = foreldreinfo.some((query) => query.isFetching);
    return {
        foreldreTilBarn,
        forslag,
        forslagsfeil: feil,
        barnMedSkjultForelder,
        barnMedOppslagsfeil,
        barnMedInnloggingsfeil,
        lasterForeldre,
    };
}

/**
 * Tittel for barn som ikke finnes blant felles barn. Skiller mellom forelder som ikke er valgt ennå
 * og forelder som er satt til ukjent.
 */
export function tittelForBarnUtenKurv(bidragspliktig: ForelderPart, bidragsmottaker: ForelderPart): string {
    const status = (part: ForelderPart) => (part.erKjent === false ? "ukjent" : part.ident ? "valgt" : "ikke valgt");
    const bp = status(bidragspliktig);
    const bm = status(bidragsmottaker);
    if (bp === "ikke valgt" && bm === "ikke valgt") return "Foreldre ikke valgt";
    if (bm === "ikke valgt") return "Bidragsmottaker ikke valgt";
    if (bp === "ikke valgt") return "Bidragspliktig ikke valgt";
    if (bm === "ukjent") return "Med ukjent bidragsmottaker";
    if (bp === "ukjent") return "Med ukjent bidragspliktig";
    return "Ikke registrert som felles barn";
}

function partFraKurv(kurv: Barnkurv, kjentIdent: string): ForelderPart | undefined {
    if (kurv.forelder?.ident === kjentIdent) return kurv.motpart ? tilPart(kurv.motpart as PersonDto) : UKJENT;
    if (kurv.motpart?.ident === kjentIdent && kurv.forelder) return tilPart(kurv.forelder as PersonDto);
    return undefined;
}

export function useBarnebidragFlyt() {
    const form = useFormContext<BarnebidragSkjemaData>();
    const { låstIdent } = useOpprettSakStart();

    const roller = form.watch("roller");
    const bidragspliktig = rolleSomPart(roller, "BP");
    const bidragsmottaker = rolleSomPart(roller, "BM");
    const [redigerer, setRedigerer] = useState<ForelderPartRolle>();
    const valgteBarn = form.watch("valgteBarn");

    const { barnkurver, lasterKurver, registrerteForeldre, ugyldigForelderrelasjon } = useBarnkurver(form);
    const {
        foreldreTilBarn,
        forslag,
        forslagsfeil,
        barnMedSkjultForelder,
        barnMedOppslagsfeil,
        barnMedInnloggingsfeil,
        lasterForeldre,
    } = useForelderforslag(form);
    const søsken = useBarnkurverMedSøsken(barnkurver, valgteBarn, true);
    const valg = useBarnebidragValg(form, foreldreTilBarn, lasterForeldre, søsken.barnkurver);
    const onBarnValgEndret = (kurver: Barnkurv[]) => {
        const nåværende = form.getValues("roller");
        const nye = nullstillUkjenteForeldreUtenBarn(nåværende, form.getValues("valgteBarn"), kurver, låstIdent);
        if (nye.some((rolle, indeks) => rolle !== nåværende[indeks])) {
            form.setValue("roller", nye, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
        }
    };
    const tilgjengeligeForeldre = finnTilgjengeligeForeldre([...registrerteForeldre, ...forslag], roller);

    const settPart = (rolle: ForelderPartRolle, part: ForelderPart) => {
        const type = rolle === "bidragspliktig" ? "BP" : "BM";
        if (
            form
                .getValues("roller")
                .some((eksisterende) => eksisterende.type === type && eksisterende.ident === låstIdent)
        )
            return;
        form.setValue(
            "roller",
            form
                .getValues("roller")
                .map((eksisterende) => (eksisterende.type === type ? { ...part, type } : eksisterende)),
            { shouldDirty: true, shouldValidate: form.formState.isSubmitted },
        );
    };
    const velg = (rolle: ForelderPartRolle, person: PersonDto) => {
        if (person.ident === låstIdent) return;
        const type = rolle === "bidragspliktig" ? "BP" : "BM";
        if (
            form
                .getValues("roller")
                .some((eksisterende) => eksisterende.type === type && eksisterende.ident === låstIdent)
        )
            return;
        const gjeldende = form.getValues("roller");
        const nye = rollerEtterValg(gjeldende, rolle, person);
        if (nye === gjeldende) return;
        form.setValue("roller", nye, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
        setRedigerer(undefined);
    };
    const onKurvByttet = (kurv: Barnkurv | null) => {
        const kjentIdent = bidragspliktig.ident || bidragsmottaker.ident;
        if (!kurv || !kjentIdent) return;
        const part = partFraKurv(kurv, kjentIdent);
        if (part) settPart(bidragspliktig.ident ? "bidragsmottaker" : "bidragspliktig", part);
    };

    const { relasjonsregler, ufullstendigRelasjon, annenForelder } = useBarnebidragRelasjonsregler({
        foreldreTilBarn,
        bidragspliktig,
        bidragsmottaker,
        barnMedSkjultForelder,
        barnMedOppslagsfeil: søsken.oppslagsfeil ? valgteBarn.map(({ ident }) => ident) : barnMedOppslagsfeil,
        barnMedInnloggingsfeil: søsken.innloggingsfeil ? valgteBarn.map(({ ident }) => ident) : barnMedInnloggingsfeil,
    });

    const { onSubmit, sakStatus, innsending } = useFlowSubmission({
        form,
        roller,
        valgteBarn,
        kanFortsette: () => {
            const relasjonerOk = relasjonsregler.kanFortsette();
            return valg.kontrollerValg() && relasjonerOk;
        },
        lasterRelasjoner: lasterForeldre || søsken.laster || valg.leggerTil,
    });

    const kort = FORELDERROLLER.map(
        (rolle): ForelderKortProps => ({
            rolle,
            part: rolleSomPart(roller, rolle === "bidragspliktig" ? "BP" : "BM"),
            forslag: filtrerBortValgteForeldre(
                tilgjengeligeForeldre,
                redigerer === rolle
                    ? [rolleSomPart(roller, rolle === "bidragspliktig" ? "BP" : "BM")]
                    : [bidragspliktig, bidragsmottaker],
            ).filter((f) => f.ident !== låstIdent),
            låst: !!låstIdent && rolleSomPart(roller, rolle === "bidragspliktig" ? "BP" : "BM").ident === låstIdent,
            harSkjultForelder: barnMedSkjultForelder.length > 0,
            feil: form.formState.errors.roller?.[finnRolleIndex(roller, rolle === "bidragspliktig" ? "BP" : "BM")]
                ?.ident?.message,
            onVelg: (person) => velg(rolle, person),
            onUkjent: () => {
                settPart(rolle, UKJENT);
                setRedigerer(undefined);
            },
            onEndre: () => {
                setRedigerer(rolle);
                settPart(rolle, IKKE_VALGT);
            },
        }),
    );

    const [partISaken, motpart]: [ForelderPart, ForelderPart] = bidragspliktig.ident
        ? [bidragspliktig, bidragsmottaker]
        : [bidragsmottaker, bidragspliktig];

    return {
        form,
        barnkurver,
        lasterKurver: lasterKurver || lasterForeldre,
        manuellTittel: tittelForBarnUtenKurv(bidragspliktig, bidragsmottaker),
        onKurvByttet,
        onBarnValgEndret,
        onLeggTilBarn: valg.onLeggTilBarn,
        valgsfeil: valg.valgsfeil,
        kontrollerPåNytt: valg.kontrollerPåNytt,
        måKontrollereInnlogging: valg.måKontrollereInnlogging,
        kontrollerer: valg.leggerTil,
        fjernemelding: valg.fjernemelding,
        reellMottakerRegel:
            bidragsmottaker.erKjent === false
                ? reellMottakerRegelUkjentBidragsmottaker
                : reellMottakerRegel("Barnebidrag"),
        kort,
        onSubmit,
        innsending,
        meldinger: {
            ugyldigForelderrelasjon,
            barnMedSkjultForelder,
            forslagsfeil,
            bidragsmottakerUtenBarn: erKjentPart(bidragsmottaker) && foreldreTilBarn.length === 0,
        },
        relasjonsregler,
        barnMedUfullstendigRelasjon: ufullstendigRelasjon,
        barnMedAnnenForelder: annenForelder,
        status: {
            ...sakStatus,
            partISakenNavn: partISaken.navn ?? "",
            motpartNavn: motpart.navn,
        },
    };
}

function finnRolleIndex(roller: BarnebidragForelderRolle[], type: "BP" | "BM") {
    return roller.findIndex((rolle) => rolle.type === type);
}
