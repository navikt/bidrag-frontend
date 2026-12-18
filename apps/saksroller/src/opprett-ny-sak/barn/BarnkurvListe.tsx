import { Accordion, BodyShort, Checkbox, CheckboxGroup, HGrid, HStack, Skeleton, VStack } from "@navikt/ds-react";
import { type ReactNode, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { BarnKortInnhold } from "../../felles/person/BarnKort";
import { KortRamme } from "../../felles/person/PersonRolleKort";
import { barnMedStandardMottaker } from "../../felles/reell-mottaker/reell-mottaker-valg";
import type { ReellMottakerRegel } from "../../felles/saksregler";
import LåstPartTag from "../parter/LåstPartTag";
import { useOpprettSakStart } from "../skjema/OpprettSakStartContext";
import type { Barnkurv, BarnMedAlder } from "../skjema/opprett-sak-schema";
import { begrensTilSisteIdent, begrensTilSisteValg, beregnBarnkurvValg, finnKurvbytte } from "./barnkurv-valg";
import { BarnReellMottaker } from "./ReellMottakerInline";

type Props = {
    barnkurver: Barnkurv[];
    laster?: boolean;
    manuellTittel?: string;
    form: UseFormReturn<{ valgteBarn: BarnMedAlder[] }>;
    reellMottakerRegel: ReellMottakerRegel;
    onKurvByttet?: (kurv: Barnkurv | null) => void;
    onBarnValgEndret?: (kurver: Barnkurv[]) => void;
    maksEttBarn?: boolean;
    enSøskenflokk?: boolean;
};

/**
 * Alle barn som kan være med i saken, som valg i én liste: registrerte barn per motpart
 * og barn som er lagt til manuelt. Et manuelt lagt til barn som finnes i en barnkurv, vises der sammen med
 * søsknene sine. Ellers vises det under «Med ukjent forelder» så lenge det er valgt.
 *
 * `onKurvByttet` kalles når valget går over til en annen barnkurv, eller med `null` når ingen
 * barn er valgt. Med `maksEttBarn` erstatter et nytt valg det forrige.
 */
export default function BarnkurvListe({
    barnkurver,
    laster = false,
    manuellTittel,
    form,
    reellMottakerRegel,
    onKurvByttet,
    onBarnValgEndret,
    maksEttBarn,
    enSøskenflokk = false,
}: Props) {
    const valgteBarn = form.watch("valgteBarn") || [];
    const { låstIdent } = useOpprettSakStart();
    const [åpneKurver, settÅpneKurver] = useState<string[]>([]);
    const låstBarn = enSøskenflokk && valgteBarn.find((barn) => barn.ident === låstIdent);
    const låstKurvId = låstBarn
        ? (barnkurver.find(
              (kurv) => !!kurv.forelder?.ident && !!kurv.motpart && kurv.barn.some((barn) => barn.ident === låstIdent),
          )?.id ?? "låst-barn-uten-kurv")
        : null;

    const velgIKurv = (valgteIdenter: string[], kurvId: string) => {
        if (låstKurvId && låstKurvId !== kurvId) return;

        const nåværendeBarn = form.getValues("valgteBarn") || [];
        const erUkjentKurv = barnkurver.some((kurv) => kurv.id === kurvId && !kurv.motpart);
        const identer =
            erUkjentKurv && maksEttBarn ? begrensTilSisteIdent(valgteIdenter, nåværendeBarn, låstIdent) : valgteIdenter;
        const valg = beregnBarnkurvValg(barnkurver, nåværendeBarn, identer, kurvId, enSøskenflokk);
        if (!valg) return;

        const nyeValg = maksEttBarn ? begrensTilSisteValg(valg.valgteBarn, nåværendeBarn) : valg.valgteBarn;
        const valgteBarnMedStandardMottakerForNye = nyeValg.map((barn) =>
            nåværendeBarn.some((valgt) => valgt.ident === barn.ident)
                ? barn
                : barnMedStandardMottaker(barn, reellMottakerRegel(barn.erMyndig)),
        );
        form.setValue("valgteBarn", valgteBarnMedStandardMottakerForNye);
        settÅpneKurver([kurvId]);
        const kurvbytte = finnKurvbytte(valg.kurv, valg.aktivKurv, nyeValg);
        if (kurvbytte !== undefined) onKurvByttet?.(kurvbytte);
        onBarnValgEndret?.(barnkurver);
    };

    const kurverMedKjentPlassering = barnkurver.filter((kurv) => kurv.motpart || !laster);
    const valgteKurvIder = kurverMedKjentPlassering
        .filter((kurv) => kurv.barn.some((barn) => valgteBarn.some((valgt) => valgt.ident === barn.ident)))
        .map((kurv) => kurv.id);
    const bareEnKurv = kurverMedKjentPlassering.length === 1;

    const kurvÅpning = (id: string) => ({
        open: bareEnKurv || valgteKurvIder.includes(id) || åpneKurver.includes(id),
        onOpenChange: (open: boolean) => {
            if ((bareEnKurv || valgteKurvIder.includes(id)) && !open) return;
            settÅpneKurver((åpne) =>
                open ? [...åpne.filter((kurvId) => kurvId !== id), id] : åpne.filter((kurvId) => kurvId !== id),
            );
        },
    });

    const gruppe = {
        form,
        valgteBarn,
        reellMottakerRegel,
    };

    const ukjenteKurver = barnkurver.filter((kurv) => !kurv.motpart);
    const antallUkjente = ukjenteKurver.length;
    const ukjentNummer = (nummer: number) => (antallUkjente > 1 ? ` ${nummer}` : "");

    return (
        <VStack gap="space-16">
            <Accordion as="section" aria-label="Søskenflokker" size="small" indent={false}>
                {kurverMedKjentPlassering.map((kurv) => (
                    <BarnGruppe
                        key={kurv.id}
                        {...gruppe}
                        {...kurvÅpning(kurv.id)}
                        {...barnkurvVisning(
                            kurv,
                            valgteBarn,
                            manuellTittel,
                            ukjentNummer(ukjenteKurver.indexOf(kurv) + 1),
                        )}
                        barn={kurv.barn}
                        disabled={låstKurvId !== null && låstKurvId !== kurv.id}
                        onChange={(identer) => velgIKurv(identer, kurv.id)}
                        visVelgAlle={!maksEttBarn}
                    />
                ))}
            </Accordion>
            {laster && (
                <VStack gap="space-8" role="status" aria-live="polite">
                    <BodyShort size="small" textColor="subtle">
                        Henter barn...
                    </BodyShort>
                    <Skeleton variant="rounded" height="8rem" />
                </VStack>
            )}
        </VStack>
    );
}

function barnkurvVisning(
    kurv: Barnkurv,
    valgteBarn: BarnMedAlder[],
    manuellTittel: string | undefined,
    ukjentNummer: string,
) {
    const harValgtBarn = kurv.barn.some((barn) => valgteBarn.some((valgtBarn) => valgtBarn.ident === barn.ident));
    if (!kurv.forelder?.ident && !kurv.motpart && manuellTittel && harValgtBarn) {
        return { tittel: manuellTittel, legend: manuellTittel };
    }

    const motpartNavn = kurv.motpart?.visningsnavn ?? "ukjent forelder";
    return {
        tittel: <BarnkurvTittel kurv={kurv} motpartNavn={motpartNavn} ukjentNummer={ukjentNummer} />,
        legend: `Velg barn med ${motpartNavn}`,
    };
}

function BarnkurvTittel({
    kurv,
    motpartNavn,
    ukjentNummer,
}: {
    kurv: Barnkurv;
    motpartNavn: string;
    ukjentNummer: string;
}) {
    return (
        <>
            <span className="personnavn">
                {kurv.forelder?.visningsnavn || kurv.forelder?.ident || "Ukjent forelder"}
            </span>
            {" og "}
            <span className="personnavn">{motpartNavn}</span>
            {!kurv.motpart && ukjentNummer}
        </>
    );
}

type BarnGruppeProps = {
    tittel?: ReactNode;
    legend: string;
    barn: BarnMedAlder[];
    onChange: (valgteIdenter: string[]) => void;
    form: Props["form"];
    valgteBarn: BarnMedAlder[];
    reellMottakerRegel: ReellMottakerRegel;
    visVelgAlle: boolean;
    disabled?: boolean;
    open: boolean;
    onOpenChange: (open: boolean) => void;
};

function BarnGruppe({
    tittel,
    legend,
    barn,
    onChange,
    form,
    valgteBarn,
    reellMottakerRegel,
    visVelgAlle,
    disabled = false,
    open,
    onOpenChange,
}: BarnGruppeProps) {
    const valgteIdenter = barn.filter((b) => valgteBarn.some((v) => v.ident === b.ident)).map((b) => b.ident);
    const { låstIdent } = useOpprettSakStart();
    const valgbareIdenter = barn.filter((b) => b.ident !== låstIdent).map((b) => b.ident);
    const valgteValgbareIdenter = valgteIdenter.filter((ident) => valgbareIdenter.includes(ident));
    const alleValgbareErValgt = valgbareIdenter.length > 0 && valgteValgbareIdenter.length === valgbareIdenter.length;
    const noenValgbareErValgt = valgteValgbareIdenter.length > 0 && !alleValgbareErValgt;

    return (
        <Accordion.Item open={open} onOpenChange={onOpenChange}>
            <Accordion.Header>{tittel ?? legend}</Accordion.Header>
            <Accordion.Content>
                <VStack gap="space-16">
                    {visVelgAlle && valgbareIdenter.length > 1 && (
                        <Checkbox
                            size="small"
                            checked={alleValgbareErValgt}
                            indeterminate={noenValgbareErValgt}
                            disabled={disabled}
                            aria-label={`Velg alle: ${legend}`}
                            onChange={() =>
                                onChange(
                                    alleValgbareErValgt
                                        ? valgteIdenter.filter((ident) => ident === låstIdent)
                                        : barn.map((b) => b.ident),
                                )
                            }
                        >
                            Velg alle
                        </Checkbox>
                    )}
                    <CheckboxGroup legend={legend} hideLegend value={valgteIdenter} onChange={onChange} size="small">
                        <HGrid columns={{ xs: 1, lg: 2, xl: 3 }} gap="space-16" align="start">
                            {barn
                                .toSorted((a, b) =>
                                    b.fødselsdato && a.fødselsdato ? b.fødselsdato.localeCompare(a.fødselsdato) : 0,
                                )
                                .map((b) => {
                                    const låst = b.ident === låstIdent;
                                    return (
                                        <KortRamme key={b.ident}>
                                            <VStack gap="space-16">
                                                <HStack align="start" gap="space-8" wrap={false}>
                                                    <BarnKortInnhold
                                                        barn={b}
                                                        tags={låst && <LåstPartTag />}
                                                        headingActions={
                                                            <Checkbox
                                                                value={b.ident}
                                                                hideLabel
                                                                readOnly={låst}
                                                                disabled={disabled}
                                                            >
                                                                Velg {b.navn ?? b.ident}
                                                            </Checkbox>
                                                        }
                                                    />
                                                </HStack>
                                                <BarnReellMottaker
                                                    form={form}
                                                    barn={b}
                                                    barnIndex={valgteBarn.findIndex((v) => v.ident === b.ident)}
                                                    regel={reellMottakerRegel}
                                                    valgt={valgteIdenter.includes(b.ident)}
                                                />
                                            </VStack>
                                        </KortRamme>
                                    );
                                })}
                        </HGrid>
                    </CheckboxGroup>
                </VStack>
            </Accordion.Content>
        </Accordion.Item>
    );
}
