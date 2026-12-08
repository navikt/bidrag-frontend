import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Button, InlineMessage } from "@navikt/ds-react";
import { FormProvider, type UseFormReturn, useForm } from "react-hook-form";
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

type Oppfostringskontroll = ReturnType<typeof useOppfostringsbidragKontroll>;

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

function lagStartroller(partISaken: PartISaken | undefined, kjentRolle: ForelderPartRolle): EnPartMedBarnRolle[] {
    const kjentType = kjentRolle === "bidragspliktig" ? "BP" : "BM";
    const ukjentType = kjentType === "BP" ? "BM" : "BP";
    return [
        { ident: "", navn: "", ...partISaken, type: kjentType, erKjent: true },
        { ident: "", navn: "", type: ukjentType, erKjent: false },
    ];
}

function OppfostringsbidragInnhold() {
    const kontroll = useOppfostringsbidragKontroll();
    return <EnPartMedBarnInnhold type="OPPFOSTRINGSBIDRAG" kontroll={kontroll} />;
}

function EnPartMedBarnInnhold({ type, kontroll }: { type: Flyttype; kontroll?: Oppfostringskontroll }) {
    const { arbeidsfordeling, sakstype, beskrivelse, rolle } = konfig[type];
    const { form, barnkurver, valgteBarn, onSubmit, innsending, status, lasterKurver, kurvfeil } = useEnPartMedBarnFlyt(
        { arbeidsfordeling, rolle, validering: kontroll },
    );
    const { partISaken, rolleIndex, settPart } = useKjentPart(form, rolle);
    const { låstIdent } = useOpprettSakStart();

    return (
        <RolleFlytSide
            onSubmit={onSubmit}
            status={{ ...status, partISakenNavn: status.partISakenNavn ?? "", lastetekst: "Henter barn..." }}
            prioritertFeil={prioritertFeilForKontroll(kontroll)}
            meldinger={
                <>
                    <Kurvfeil kurvfeil={kurvfeil} />
                    {kontroll && <Kontrollmeldinger kontroll={kontroll} />}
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

function useKjentPart(form: UseFormReturn<FarskapsSkjemaSchemaData>, rolle: ForelderPartRolle) {
    const type = rolle === "bidragspliktig" ? "BP" : "BM";
    const partISaken = form.watch("roller").find((part) => part.type === type) ?? {
        ident: "",
        navn: "",
        erKjent: undefined,
    };
    const rolleIndex = form.getValues("roller").findIndex((part) => part.type === type);
    const settPart = (part: { ident: string; navn: string; diskresjonskode?: Diskresjonskode }) => {
        const erKjent = part.ident ? true : undefined;
        const roller = form.getValues("roller");
        const erUendret = roller.some(
            (valgt) => valgt.type === type && valgt.ident === part.ident && valgt.erKjent === erKjent,
        );
        if (erUendret) return;
        form.setValue(
            "roller",
            roller.map((eksisterende) =>
                eksisterende.type === type ? { ...eksisterende, ...part, erKjent } : eksisterende,
            ),
            { shouldDirty: true, shouldValidate: form.formState.isSubmitted },
        );
    };
    return { partISaken, rolleIndex, settPart };
}

function prioritertFeilForKontroll(kontroll: Oppfostringskontroll | undefined): string | undefined {
    if (kontroll?.relasjonsregler.harInnloggingsfeil || kontroll?.valg.måKontrollereInnlogging)
        return new InnloggingsFeilError().message;
    if (kontroll?.relasjonsregler.harOppslagsfeil) return "Kunne ikke kontrollere relasjonene. Prøv igjen senere.";
    return undefined;
}

function Kurvfeil({ kurvfeil }: { kurvfeil: boolean }) {
    if (!kurvfeil) return null;
    return (
        <InlineMessage status="warning" size="small">
            Kunne ikke hente forslag til barn. Du kan søke opp barn manuelt.
        </InlineMessage>
    );
}

function Kontrollmeldinger({ kontroll }: { kontroll: Oppfostringskontroll }) {
    return (
        <>
            <Relasjonsmeldinger
                regler={kontroll.relasjonsregler}
                ufullstendigeNavn={kontroll.ufullstendigRelasjon.map(({ navn }) => navn)}
                annenForelderNavn={kontroll.annenForelder.map(({ navn }) => navn)}
                skjultForelderNavn={kontroll.skjultForelder.map(({ navn }) => navn)}
                handling="opprettes"
            />
            {kontroll.valg.valgsfeil && (
                <Alert variant="error" size="small">
                    {kontroll.valg.valgsfeil}
                </Alert>
            )}
        </>
    );
}
