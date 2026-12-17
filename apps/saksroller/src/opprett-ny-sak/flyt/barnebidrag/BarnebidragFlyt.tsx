import { zodResolver } from "@hookform/resolvers/zod";
import { Button, LocalAlert } from "@navikt/ds-react";
import { FormProvider, useForm } from "react-hook-form";
import { useHentPersonMotpartBarnRelasjonSuspense } from "../../../api/person.api";
import { barnMedStandardMottaker } from "../../../felles/reell-mottaker/reell-mottaker-valg";
import Relasjonsmeldinger from "../../../felles/relasjon/Relasjonsmeldinger";
import { MYNDYG_BARN_ALDER, reellMottakerRegel } from "../../../felles/saksregler";
import BarnSection from "../../barn/BarnSection";
import BarnvalgFeilAlert from "../../barn/BarnvalgFeilAlert";
import BMUtenBarnAlert from "../../barn/BMUtenBarnAlert";
import ParterSeksjon from "../../parter/ParterSeksjon";
import { type OpprettSakStart, useOpprettSakStart } from "../../skjema/OpprettSakStartContext";
import {
    type BarnebidragForelderRolle,
    type BarnebidragSkjemaData,
    BarnebidragSkjemaSchema,
    type BarnMedAlder,
    type ForelderPart,
    finnOpprettSakAdvarsler,
    type PartISaken,
} from "../../skjema/opprett-sak-schema";
import RolleFlytSide from "../../skjema/RolleFlytSide";
import { harMotpartMedUlikeForelderroller } from "./barnebidrag-relasjonsvalidering";
import { tilPart } from "./barnebidrag-roller";
import { useBarnebidragFlyt } from "./useBarnebidragFlyt";

const IKKE_VALGT: ForelderPart = { ident: "", navn: "", erKjent: undefined };

function lagStartverdier(
    partISaken: PartISaken | undefined,
    alder: number | null,
    fødselsdato: string | undefined,
    medsendtForelder: OpprettSakStart["medsendtForelder"],
): BarnebidragSkjemaData {
    const søkt: ForelderPart = partISaken
        ? {
              ident: partISaken.ident,
              navn: partISaken.navn,
              erKjent: true,
              diskresjonskode: partISaken.diskresjonskode,
          }
        : IKKE_VALGT;
    const rolle = partISaken?.rolle;
    const erBarn = partISaken && erBarnRolle(partISaken);
    const forelder =
        medsendtForelder && medsendtForelder.person.ident !== partISaken?.ident
            ? tilPart(medsendtForelder.person)
            : IKKE_VALGT;

    return {
        roller: [
            {
                ...(rolle === "bidragspliktig" ? søkt : medsendtForelder?.rolle === "BP" ? forelder : IKKE_VALGT),
                type: "BP",
            },
            {
                ...(rolle === "bidragsmottaker" ? søkt : medsendtForelder?.rolle === "BM" ? forelder : IKKE_VALGT),
                type: "BM",
            },
        ] satisfies BarnebidragForelderRolle[],
        valgteBarn: erBarn ? [lagStartbarn(partISaken, alder, fødselsdato)] : [],
        kategori: "Nasjonal",
    };
}

function lagStartbarn(part: PartISaken, alder: number | null, fødselsdato: string | undefined): BarnMedAlder {
    const barnetsAlder = alder ?? 0;
    const erMyndig = part.rolle === "barn_over_18" || barnetsAlder >= MYNDYG_BARN_ALDER;
    return barnMedStandardMottaker(
        {
            ident: part.ident,
            navn: part.navn,
            fødselsdato,
            alder: barnetsAlder,
            erMyndig,
            manuellLagtTil: true,
            diskresjonskode: part.diskresjonskode,
        },
        reellMottakerRegel("Barnebidrag")(erMyndig),
    );
}

/**
 * Én flyt for barnebidrag, uansett om saken startes fra en forelder eller fra barnet.
 */
export default function BarnebidragFlyt() {
    const { partISaken } = useOpprettSakStart();

    if (!partISaken || erBarnRolle(partISaken)) return <BarnebidragSkjema partISaken={partISaken} />;
    return <BarnebidragForForelder partISaken={partISaken} />;
}

function erBarnRolle({ rolle }: PartISaken) {
    return rolle === "barn_over_18" || rolle === "barn_under_18";
}

function BarnebidragForForelder({ partISaken }: { partISaken: PartISaken }) {
    const { data } = useHentPersonMotpartBarnRelasjonSuspense({ ident: partISaken.ident });
    const relasjoner = data?.personensMotpartBarnRelasjon ?? [];

    if (harMotpartMedUlikeForelderroller(relasjoner)) {
        return <ForelderRelasjonFeil navn={partISaken.navn} />;
    }

    return <BarnebidragSkjema partISaken={partISaken} />;
}

function ForelderRelasjonFeil({ navn }: { navn: string }) {
    return (
        <LocalAlert status="error" size="small" as="div">
            <LocalAlert.Header>
                <LocalAlert.Title>Ulike forelderroller</LocalAlert.Title>
            </LocalAlert.Header>
            <LocalAlert.Content>
                Samme motpart er registrert med flere forelderroller (f.eks. både mor og far) for{" "}
                <span className="personnavn">{navn}</span>. Kontakt support for å få hjelp.
            </LocalAlert.Content>
        </LocalAlert>
    );
}

function BarnebidragSkjema({ partISaken }: { partISaken?: PartISaken }) {
    const { partISakenAlder, startperson, medsendtForelder } = useOpprettSakStart();
    const form = useForm<BarnebidragSkjemaData>({
        resolver: zodResolver(BarnebidragSkjemaSchema),
        defaultValues: lagStartverdier(
            partISaken,
            partISakenAlder,
            startperson?.fødselsdato ?? undefined,
            medsendtForelder,
        ),
        mode: "onSubmit",
    });

    return (
        <FormProvider {...form}>
            <BarnebidragFlytInnhold />
        </FormProvider>
    );
}

function BarnebidragFlytInnhold() {
    const {
        form,
        barnkurver,
        lasterKurver,
        manuellTittel,
        onKurvByttet,
        onBarnValgEndret,
        onLeggTilBarn,
        valgsfeil,
        kontrollerPåNytt,
        måKontrollereInnlogging,
        kontrollerer,
        reellMottakerRegel,
        kort,
        onSubmit,
        innsending,
        meldinger,
        relasjonsregler,
        barnMedUfullstendigRelasjon,
        barnMedAnnenForelder,
        status,
    } = useBarnebidragFlyt();
    if (meldinger.ugyldigForelderrelasjon) {
        return <ForelderRelasjonFeil navn={status.partISakenNavn} />;
    }

    return (
        <RolleFlytSide
            onSubmit={onSubmit}
            status={status}
            harFlytfeil={relasjonsregler.harInnsendingsfeil || måKontrollereInnlogging || !!valgsfeil}
            meldinger={
                <>
                    {meldinger.forslagsfeil && (
                        <LocalAlert status="warning" size="small" as="div" role="status">
                            <LocalAlert.Header>
                                <LocalAlert.Title as="div">{meldinger.forslagsfeil}</LocalAlert.Title>
                            </LocalAlert.Header>
                        </LocalAlert>
                    )}
                    <Relasjonsmeldinger
                        regler={relasjonsregler}
                        ufullstendigeNavn={barnMedUfullstendigRelasjon.map((barn) => barn.navn || barn.ident)}
                        annenForelderNavn={barnMedAnnenForelder.map((barn) => barn.navn || barn.ident)}
                        skjultForelderNavn={meldinger.barnMedSkjultForelder.map((barn) => barn.navn || barn.ident)}
                        handling="opprettes"
                    />
                    {meldinger.bidragsmottakerUtenBarn && <BMUtenBarnAlert />}
                    <BarnvalgFeilAlert melding={valgsfeil} harInnloggingsfeil={relasjonsregler.harInnloggingsfeil} />
                </>
            }
            innsending={innsending}
        >
            <ParterSeksjon
                kort={kort}
                beskrivelse={
                    kort.some((k) => k.part.erKjent === undefined)
                        ? "Velg barn nedenfor for å få forslag til foreldre."
                        : undefined
                }
            />
            {måKontrollereInnlogging && (
                <Button
                    type="button"
                    size="small"
                    variant="secondary"
                    loading={kontrollerer}
                    onClick={kontrollerPåNytt}
                >
                    Kontroller på nytt
                </Button>
            )}
            <BarnSection
                form={form}
                barnkurver={barnkurver}
                lasterKurver={lasterKurver}
                manuellTittel={manuellTittel}
                reellMottakerRegel={reellMottakerRegel}
                onKurvByttet={onKurvByttet}
                onBarnValgEndret={onBarnValgEndret}
                onLeggTilBarn={onLeggTilBarn}
                advarsler={finnOpprettSakAdvarsler(
                    { roller: form.watch("roller"), valgteBarn: form.watch("valgteBarn") },
                    "Barnebidrag",
                )}
            />
        </RolleFlytSide>
    );
}
