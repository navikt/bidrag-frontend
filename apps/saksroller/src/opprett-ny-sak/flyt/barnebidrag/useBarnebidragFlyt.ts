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
import { filtrerBortValgteForeldre, tilRolletype } from "../../parter/part-utils";
import { useOpprettSakStart } from "../../skjema/OpprettSakStartContext";
import {
    type BarnebidragForelderRolle,
    type BarnebidragSkjemaData,
    type Barnkurv,
    erKjentPart,
    type ForelderPart,
    type ForelderPartRolle,
} from "../../skjema/opprett-sak-schema";
import { barnkurverForForeldre, barnkurverMedUkjentForelder } from "./barnebidrag-barnkurver";
import { type ForeldreTilBarn, utledForelderforslag } from "./barnebidrag-forelderforslag";
import { harMotpartMedUlikeForelderroller } from "./barnebidrag-relasjonsvalidering";
import { rollerEtterValg, rolleSomPart, tilPart } from "./barnebidrag-roller";
import { nullstillUkjenteForeldreUtenBarn } from "./barnebidrag-valg";
import { useBarnebidragValg } from "./barnvalg/useBarnebidragValg";
import { finnTilgjengeligeForeldre, useBarnebidragRelasjonsregler } from "./useBarnebidragRelasjoner";

const IKKE_VALGT: ForelderPart = { ident: "", navn: "", erKjent: undefined, diskresjonskode: undefined };

const UKJENT: ForelderPart = { ...IKKE_VALGT, erKjent: false };

const FORELDERROLLER: ForelderPartRolle[] = ["bidragspliktig", "bidragsmottaker"];

export function useBarnebidragFlyt() {
    const form = useFormContext<BarnebidragSkjemaData>();

    const roller = form.watch("roller");
    const bidragspliktig = rolleSomPart(roller, "BP");
    const bidragsmottaker = rolleSomPart(roller, "BM");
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
    const tilgjengeligeForeldre = finnTilgjengeligeForeldre([...registrerteForeldre, ...forslag], roller);

    const { kort, settPart } = useForelderkort({
        form,
        tilgjengeligeForeldre,
        harSkjultForelder: barnMedSkjultForelder.length > 0,
    });
    const { onBarnValgEndret, onKurvByttet } = useKurvendringer(form, settPart);

    const { relasjonsregler, ufullstendigRelasjon, annenForelder } = useBarnebidragRelasjonsregler({
        foreldreTilBarn,
        bidragspliktig,
        bidragsmottaker,
        barnMedSkjultForelder,
        barnMedOppslagsfeil: søsken.oppslagsfeil ? identer(valgteBarn) : barnMedOppslagsfeil,
        barnMedInnloggingsfeil: søsken.innloggingsfeil ? identer(valgteBarn) : barnMedInnloggingsfeil,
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

    const [partISaken, motpart] = partISakenOgMotpart(bidragspliktig, bidragsmottaker);

    return {
        form,
        barnkurver,
        lasterKurver,
        manuellTittel: tittelForBarnUtenKurv(bidragspliktig, bidragsmottaker),
        onKurvByttet,
        onBarnValgEndret,
        onLeggTilBarn: valg.onLeggTilBarn,
        valgsfeil: valg.valgsfeil,
        kontrollerPåNytt: valg.kontrollerPåNytt,
        måKontrollereInnlogging: valg.måKontrollereInnlogging,
        kontrollerer: valg.leggerTil,
        reellMottakerRegel: reellMottakerRegelFor(bidragsmottaker),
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

function useBarnkurver(form: UseFormReturn<BarnebidragSkjemaData>) {
    const roller = form.watch("roller");
    const bidragspliktig = rolleSomPart(roller, "BP");
    const bidragsmottaker = rolleSomPart(roller, "BM");

    const kilde = bidragspliktig.ident || bidragsmottaker.ident;
    const { data, isPending } = useHentPersonMotpartBarnRelasjon(kilde ? { ident: kilde } : null);
    const relasjoner = data?.personensMotpartBarnRelasjon ?? [];
    const kildePart = roller.find((rolle) => rolle.ident === kilde);
    const bmMedKjentBp = bidragspliktig.ident && bidragsmottaker.ident ? bidragsmottaker.ident : "";
    const bmRelasjoner = useHentPersonMotpartBarnRelasjon(bmMedKjentBp ? { ident: bmMedKjentBp } : null);
    const barnkurver = [
        ...barnkurverForForeldre(relasjoner, bidragspliktig, bidragsmottaker, {
            ident: kilde,
            visningsnavn: kildePart?.navn,
        }),
        ...(bmMedKjentBp
            ? barnkurverMedUkjentForelder(bmRelasjoner.data?.personensMotpartBarnRelasjon ?? [], {
                  ident: bmMedKjentBp,
                  visningsnavn: bidragsmottaker.navn,
              })
            : []),
    ];
    const lasterKurver = (!!kilde && isPending) || (!!bmMedKjentBp && bmRelasjoner.isPending);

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

function useForelderkort({
    form,
    tilgjengeligeForeldre,
    harSkjultForelder,
}: {
    form: UseFormReturn<BarnebidragSkjemaData>;
    tilgjengeligeForeldre: PersonDto[];
    harSkjultForelder: boolean;
}) {
    const { låstIdent } = useOpprettSakStart();
    const [redigerer, setRedigerer] = useState<ForelderPartRolle>();
    const roller = form.watch("roller");
    const bidragspliktig = rolleSomPart(roller, "BP");
    const bidragsmottaker = rolleSomPart(roller, "BM");

    const erLåstRolle = (type: "BP" | "BM") =>
        form.getValues("roller").some((eksisterende) => eksisterende.type === type && eksisterende.ident === låstIdent);
    const settRoller = (nye: BarnebidragForelderRolle[]) =>
        form.setValue("roller", nye, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });

    const settPart = (rolle: ForelderPartRolle, part: ForelderPart) => {
        const type = tilRolletype(rolle);
        if (erLåstRolle(type)) return;
        settRoller(
            form
                .getValues("roller")
                .map((eksisterende) => (eksisterende.type === type ? { ...part, type } : eksisterende)),
        );
    };
    const velg = (rolle: ForelderPartRolle, person: PersonDto) => {
        if (person.ident === låstIdent || erLåstRolle(tilRolletype(rolle))) return;
        const gjeldende = form.getValues("roller");
        const nye = rollerEtterValg(gjeldende, rolle, person);
        if (nye === gjeldende) return;
        settRoller(nye);
        setRedigerer(undefined);
    };

    const kort = FORELDERROLLER.map((rolle): ForelderKortProps => {
        const type = tilRolletype(rolle);
        const part = rolleSomPart(roller, type);
        return {
            rolle,
            part,
            forslag: filtrerBortValgteForeldre(
                tilgjengeligeForeldre,
                redigerer === rolle ? [part] : [bidragspliktig, bidragsmottaker],
            ).filter((f) => f.ident !== låstIdent),
            låst: !!låstIdent && part.ident === låstIdent,
            harSkjultForelder,
            feil: form.formState.errors.roller?.[finnRolleIndex(roller, type)]?.ident?.message,
            onVelg: (person) => velg(rolle, person),
            onUkjent: () => {
                settPart(rolle, UKJENT);
                setRedigerer(undefined);
            },
            onEndre: () => {
                setRedigerer(rolle);
                settPart(rolle, IKKE_VALGT);
            },
        };
    });

    return { kort, settPart };
}

function finnRolleIndex(roller: BarnebidragForelderRolle[], type: "BP" | "BM") {
    return roller.findIndex((rolle) => rolle.type === type);
}

function partFraKurv(kurv: Barnkurv, kjentIdent: string): ForelderPart | undefined {
    if (kurv.forelder?.ident === kjentIdent) return kurv.motpart ? tilPart(kurv.motpart as PersonDto) : UKJENT;
    if (kurv.motpart?.ident === kjentIdent && kurv.forelder) return tilPart(kurv.forelder as PersonDto);
    return undefined;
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

function useKurvendringer(
    form: UseFormReturn<BarnebidragSkjemaData>,
    settPart: (rolle: ForelderPartRolle, part: ForelderPart) => void,
) {
    const { låstIdent } = useOpprettSakStart();
    const onBarnValgEndret = (kurver: Barnkurv[]) => {
        const nåværende = form.getValues("roller");
        const nye = nullstillUkjenteForeldreUtenBarn(nåværende, form.getValues("valgteBarn"), kurver, låstIdent);
        if (nye.some((rolle, indeks) => rolle !== nåværende[indeks])) {
            form.setValue("roller", nye, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
        }
    };
    const onKurvByttet = (kurv: Barnkurv | null) => {
        const roller = form.getValues("roller");
        const bidragspliktig = rolleSomPart(roller, "BP");
        const kjentIdent = bidragspliktig.ident || rolleSomPart(roller, "BM").ident;
        if (!kurv || !kjentIdent) return;
        const part = partFraKurv(kurv, kjentIdent);
        if (part) settPart(bidragspliktig.ident ? "bidragsmottaker" : "bidragspliktig", part);
    };
    return { onBarnValgEndret, onKurvByttet };
}

function identer(barn: { ident: string }[]): string[] {
    return barn.map(({ ident }) => ident);
}

function reellMottakerRegelFor(bidragsmottaker: ForelderPart) {
    return bidragsmottaker.erKjent === false
        ? reellMottakerRegelUkjentBidragsmottaker
        : reellMottakerRegel("Barnebidrag");
}

function partISakenOgMotpart(
    bidragspliktig: ForelderPart,
    bidragsmottaker: ForelderPart,
): [ForelderPart, ForelderPart] {
    return bidragspliktig.ident ? [bidragspliktig, bidragsmottaker] : [bidragsmottaker, bidragspliktig];
}
