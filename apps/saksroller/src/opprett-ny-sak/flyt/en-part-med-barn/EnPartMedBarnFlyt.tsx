import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Button, InlineMessage } from "@navikt/ds-react";
import { FormProvider, useForm } from "react-hook-form";
import { InnloggingsFeilError } from "../../../api/innloggingsfeil";
import Relasjonsmeldinger from "../../../felles/relasjon/Relasjonsmeldinger";
import { reellMottakerRegel, type Sakstype } from "../../../felles/saksregler";
import type { Diskresjonskode } from "../../../felles/sakvisning-schema";
import BarnSection from "../../barn/BarnSection";
import ParterSeksjon from "../../parter/ParterSeksjon";
import { hentForelderRolleLabel } from "../../parter/part-utils";
import LasterSkeleton from "../../skjema/LasterSkeleton";
import { useOpprettSakStart } from "../../skjema/OpprettSakStartContext";
import {
    type EnPartMedBarnRolle,
    FarskapsSkjemaSchema,
    type FarskapsSkjemaSchemaData,
    type ForelderPartRolle,
    finnOpprettSakAdvarsler,
    OppfostringsbidragSkjemaSchema,
    type PartISaken,
} from "../../skjema/opprett-sak-schema";
import RolleFlytSide from "../../skjema/RolleFlytSide";
import { useEnPartMedBarnFlyt } from "./useEnPartMedBarnFlyt";
import { useOppfostringsbidragKontroll } from "./useOppfostringsbidragKontroll";

type Flyttype = "FARSKAP" | "OPPFOSTRINGSBIDRAG";

const konfig: Record<
    Flyttype,
    {
        arbeidsfordeling: "FRS" | "OPS";
        rolle: ForelderPartRolle;
        schema: typeof FarskapsSkjemaSchema;
        sakstype: Extract<Sakstype, "Farskap" | "Oppfostringsbidrag">;
        beskrivelse?: string;
    }
> = {
    FARSKAP: {
        arbeidsfordeling: "FRS",
        rolle: "bidragsmottaker",
        schema: FarskapsSkjemaSchema,
        sakstype: "Farskap",
        beskrivelse: "Velg barnet saken gjelder. Den andre forelderen registreres når farskapet er avklart.",
    },
    OPPFOSTRINGSBIDRAG: {
        arbeidsfordeling: "OPS",
        rolle: "bidragspliktig",
        schema: OppfostringsbidragSkjemaSchema,
        sakstype: "Oppfostringsbidrag",
    },
};

/**
 * Farskap og oppfostringsbidrag: én kjent part og valgte barn, uten motpart.
 */
export default function EnPartMedBarnFlyt() {
    const { sakstype, partISaken } = useOpprettSakStart();

    if (sakstype !== "FARSKAP" && sakstype !== "OPPFOSTRINGSBIDRAG") {
        return null;
    }

    return <EnPartMedBarnSkjema type={sakstype} partISaken={partISaken} />;
}

function EnPartMedBarnSkjema({ type, partISaken }: { type: Flyttype; partISaken?: PartISaken }) {
    const { arbeidsfordeling, rolle, schema } = konfig[type];
    const form = useForm<FarskapsSkjemaSchemaData>({
        resolver: zodResolver(schema),
        defaultValues: {
            arbeidsfordeling,
            roller: lagStartroller(partISaken, rolle),
            valgteBarn: [],
            kategori: "Nasjonal",
        },
        mode: "onSubmit",
    });

    return (
        <FormProvider {...form}>
            {type === "OPPFOSTRINGSBIDRAG" ? <OppfostringsbidragInnhold /> : <EnPartMedBarnInnhold type={type} />}
        </FormProvider>
    );
}

function OppfostringsbidragInnhold() {
    const kontroll = useOppfostringsbidragKontroll();
    return <EnPartMedBarnInnhold type="OPPFOSTRINGSBIDRAG" kontroll={kontroll} />;
}

function EnPartMedBarnInnhold({
    type,
    kontroll,
}: {
    type: Flyttype;
    kontroll?: ReturnType<typeof useOppfostringsbidragKontroll>;
}) {
    const { arbeidsfordeling, sakstype, beskrivelse, rolle } = konfig[type];
    const { form, barnkurver, valgteBarn, onSubmit, innsending, status, lasterKurver, kurvfeil } = useEnPartMedBarnFlyt(
        { arbeidsfordeling, rolle, validering: kontroll },
    );
    const partISaken = form
        .watch("roller")
        .find((part) => part.type === (rolle === "bidragspliktig" ? "BP" : "BM")) ?? {
        ident: "",
        navn: "",
        erKjent: undefined,
    };
    const rolleIndex = form
        .getValues("roller")
        .findIndex((part) => part.type === (rolle === "bidragspliktig" ? "BP" : "BM"));
    const { låstIdent } = useOpprettSakStart();
    const settPart = (part: { ident: string; navn: string; diskresjonskode?: Diskresjonskode }) => {
        const type = rolle === "bidragspliktig" ? "BP" : "BM";
        const gjeldende = form.getValues("roller");
        if (
            gjeldende.some(
                (valgt) =>
                    valgt.type === type &&
                    valgt.ident === part.ident &&
                    valgt.erKjent === (part.ident ? true : undefined),
            )
        )
            return;
        form.setValue(
            "roller",
            form
                .getValues("roller")
                .map((eksisterende) =>
                    eksisterende.type === (rolle === "bidragspliktig" ? "BP" : "BM")
                        ? { ...eksisterende, ...part, erKjent: part.ident ? true : undefined }
                        : eksisterende,
                ),
            { shouldDirty: true, shouldValidate: form.formState.isSubmitted },
        );
    };
    const erOppfostring = type === "OPPFOSTRINGSBIDRAG";

    return (
        <RolleFlytSide
            onSubmit={onSubmit}
            status={{ ...status, partISakenNavn: status.partISakenNavn ?? "", lastetekst: "Henter barn..." }}
            prioritertFeil={
                kontroll?.relasjonsregler.harInnloggingsfeil || kontroll?.valg.måKontrollereInnlogging
                    ? new InnloggingsFeilError().message
                    : kontroll?.relasjonsregler.harOppslagsfeil
                      ? "Kunne ikke kontrollere relasjonene. Prøv igjen senere."
                      : undefined
            }
            meldinger={
                <>
                    <Meldinger kurvfeil={kurvfeil} erOppfostring={erOppfostring} valgteBarn={valgteBarn} />
                    {kontroll && (
                        <Relasjonsmeldinger
                            regler={kontroll.relasjonsregler}
                            ufullstendigeNavn={kontroll.ufullstendigRelasjon.map(({ navn }) => navn)}
                            annenForelderNavn={kontroll.annenForelder.map(({ navn }) => navn)}
                            skjultForelderNavn={kontroll.skjultForelder.map(({ navn }) => navn)}
                            handling="opprettes"
                        />
                    )}
                    {kontroll?.valg.valgsfeil && (
                        <Alert variant="error" size="small">
                            {kontroll.valg.valgsfeil}
                        </Alert>
                    )}
                    {kontroll?.valg.fjernemelding && (
                        <Alert variant="info" size="small">
                            {kontroll.valg.fjernemelding}
                        </Alert>
                    )}
                </>
            }
            innsending={innsending}
        >
            <ParterSeksjon
                tittel={hentForelderRolleLabel(rolle)}
                kort={[
                    {
                        rolle,
                        part: { ...partISaken, erKjent: partISaken.ident ? true : undefined },
                        kanSettesUkjent: false,
                        låst: !!låstIdent && partISaken.ident === låstIdent,
                        feil: rolleIndex >= 0 ? form.formState.errors.roller?.[rolleIndex]?.ident?.message : undefined,
                        onVelg: (person) =>
                            settPart({
                                ident: person.ident,
                                navn: person.visningsnavn,
                                diskresjonskode: person.diskresjonskode as Diskresjonskode,
                            }),
                        onUkjent: () => undefined,
                        onEndre: () => settPart({ ident: "", navn: "" }),
                    },
                ]}
            />
            {kontroll?.valg.måKontrollereInnlogging && (
                <Button
                    type="button"
                    size="small"
                    variant="secondary"
                    loading={kontroll.valg.leggerTil}
                    onClick={kontroll.valg.kontrollerPåNytt}
                >
                    Kontroller på nytt
                </Button>
            )}
            {lasterKurver ? (
                <LasterSkeleton tekst="Laster data..." />
            ) : (
                <BarnSection
                    form={form}
                    barnkurver={barnkurver}
                    lasterKurver={lasterKurver}
                    reellMottakerRegel={reellMottakerRegel(sakstype)}
                    beskrivelse={beskrivelse}
                    maksEttBarn={type === "FARSKAP"}
                    onLeggTilBarn={type === "OPPFOSTRINGSBIDRAG" ? kontroll?.valg.onLeggTilBarn : undefined}
                    advarsler={finnOpprettSakAdvarsler({ roller: form.watch("roller"), valgteBarn }, sakstype)}
                />
            )}
        </RolleFlytSide>
    );
}

function lagStartroller(partISaken: PartISaken | undefined, kjentRolle: ForelderPartRolle): EnPartMedBarnRolle[] {
    const kjentType = kjentRolle === "bidragspliktig" ? "BP" : "BM";
    const ukjentType = kjentType === "BP" ? "BM" : "BP";
    return [
        { ident: "", navn: "", ...partISaken, type: kjentType, erKjent: true },
        { ident: "", navn: "", type: ukjentType, erKjent: false },
    ];
}

function Meldinger({
    kurvfeil,
    erOppfostring,
    valgteBarn,
}: {
    kurvfeil: boolean;
    erOppfostring: boolean;
    valgteBarn: { reellMottakerType?: string }[];
}) {
    return (
        <>
            {kurvfeil && (
                <InlineMessage status="warning" size="small">
                    Kunne ikke hente forslag til barn. Du kan søke opp barn manuelt.
                </InlineMessage>
            )}
            {erOppfostring && valgteBarn.length > 0 && (
                <Alert variant="info" size="small">
                    Reell mottaker må velges for hvert barn før saken kan opprettes.
                </Alert>
            )}
            {erOppfostring && valgteBarn.some((b) => b.reellMottakerType === "barnet_selv") && (
                <Alert variant="warning" size="small">
                    Barnet selv kan ikke være reell mottaker i oppfostringsbidrag. Velg samhandler som kommune.
                </Alert>
            )}
        </>
    );
}
