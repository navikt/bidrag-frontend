import type { HjemmelEgetTiltak, VarsletHjemmel } from "@bidrag/api/BidragBehandlingApiV1";
import { BodyShort, Checkbox, HStack, Label, VStack } from "@navikt/ds-react";
import { useState } from "react";
import { MonthPicker } from "../../../../common/components/date-picker/MonthPicker";
import { useBehandlingProvider } from "../../../../common/context/BehandlingContext";
import { useGetBehandlingV2 } from "../../../../common/hooks/useApiData";
import { dateOrNull } from "../../../../utils/date-utils";
import {
    hjemlerSomKanVarsles,
    medVarsletHjemmel,
    tilFørsteDagIMåneden,
    tilÅrMåned,
    utenVarsletHjemmel,
} from "../../../helpers/varsletHjemmelHelpers";
import { useOnUpdateVarsletHjemmel } from "../../../hooks/useOnUpdateVarsletHjemmel";

/**
 * Hjemlene partene er varslet om for ett barn, når Nav har tatt opp bidraget etter forskotteringsloven § 3.
 * Et revurderingsbarn i en forholdsmessig fordeling kan bare ha varsel om barnelova § 75 andre ledd.
 * Når barna vurderes samlet, lagres valget for alle søknadsbarna i samme sak, med hjemlene som kan varsles for hvert barn.
 * Hver hjemmel gjelder fra måneden saksbehandler oppgir, og lagres når saksbehandler endrer den.
 */
export const VarsletHjemmelVelger = ({
    rolleId,
    gjelderAlleBarn = false,
}: {
    rolleId: number;
    gjelderAlleBarn?: boolean;
}) => {
    const { lesemodus, setSaveErrorState } = useBehandlingProvider();
    const behandling = useGetBehandlingV2();
    const oppdaterVarsletHjemmel = useOnUpdateVarsletHjemmel();
    const [hjemlerMedUgyldigMåned, setHjemlerMedUgyldigMåned] = useState<HjemmelEgetTiltak[]>([]);
    // Hvilke hjemler som kan varsles, er ulikt mellom barna i en forholdsmessig fordeling.
    // Når barna vurderes samlet, vises valget for det første barnet i saken som er tatt opp etter forskotteringsloven.
    const saksnummer = behandling.virkningstidspunktV3.barn.find(({ rolle }) => rolle.id === rolleId)?.rolle.saksnummer;
    const barnMedVarsletHjemmel = behandling.virkningstidspunktV3.barn.filter(
        (b) => (b.hjemlerSomKanVarsles ?? []).length > 0,
    );
    const barnISaken = barnMedVarsletHjemmel.filter(({ rolle }) => rolle.saksnummer === saksnummer);
    const barn = gjelderAlleBarn
        ? (barnISaken.find(({ rolle }) => !rolle.erRevurdering) ?? barnISaken[0])
        : barnMedVarsletHjemmel.find(({ rolle }) => rolle.id === rolleId);

    if (!barn) {
        return null;
    }

    const varsletHjemmel = barn.varsletHjemmel ?? [];
    // Hver lagring erstatter hele listen. Valgene låses derfor til svaret på forrige lagring har oppdatert listen.
    const kanIkkeEndres = lesemodus || oppdaterVarsletHjemmel.mutation.isPending;
    const hjemlerForBarnet = hjemlerSomKanVarsles.filter(({ hjemmel }) => barn.hjemlerSomKanVarsles.includes(hjemmel));
    const virkningstidspunkt = dateOrNull(barn.virkningstidspunkt);
    const førsteMåned = tilÅrMåned(virkningstidspunkt ?? new Date());
    const iDag = new Date();
    const sisteMåned = virkningstidspunkt && virkningstidspunkt > iDag ? virkningstidspunkt : iDag;

    const lagre = (nyVarsletHjemmel: VarsletHjemmel[]) => {
        oppdaterVarsletHjemmel.mutation.mutate(
            gjelderAlleBarn
                ? { idRolle: null, saksnummer, varsletHjemmel: nyVarsletHjemmel }
                : { idRolle: rolleId, varsletHjemmel: nyVarsletHjemmel },
            {
                onError: () => {
                    setSaveErrorState({
                        error: true,
                        retryFn: () => lagre(nyVarsletHjemmel),
                    });
                },
            },
        );
    };

    const onVelg = (hjemmel: HjemmelEgetTiltak, valgt: boolean) =>
        lagre(
            valgt
                ? medVarsletHjemmel(varsletHjemmel, hjemmel, førsteMåned)
                : utenVarsletHjemmel(varsletHjemmel, hjemmel),
        );

    // Et tomt eller ugyldig felt lagres ikke, og den lagrede måneden gjelder fortsatt. Feltet viser derfor en feilmelding.
    const onValiderGjelderFra = (hjemmel: HjemmelEgetTiltak, erGyldig: boolean) =>
        setHjemlerMedUgyldigMåned((ugyldige) =>
            erGyldig ? ugyldige.filter((ugyldig) => ugyldig !== hjemmel) : [...new Set([...ugyldige, hjemmel])],
        );

    const onGjelderFra = (hjemmel: HjemmelEgetTiltak, dato: Date | undefined) => {
        if (!dato || Number.isNaN(dato.getTime())) return;
        const gjelderFra = tilÅrMåned(dato);
        const lagret = varsletHjemmel.find((varslet) => varslet.hjemmel === hjemmel);
        if (lagret?.gjelderFra === gjelderFra) return;
        lagre(medVarsletHjemmel(varsletHjemmel, hjemmel, gjelderFra));
    };

    return (
        <VStack gap="space-8" className="pt-2 pb-2 w-[550px]">
            <Label size="small">Varslet hjemmel</Label>
            <BodyShort size="small">
                {barn.rolle.erRevurdering
                    ? "Barnet er med i saken på grunn av forholdsmessig fordeling. Bidraget kan bare endres når partene er varslet om forholdsmessig fordeling."
                    : "Bidraget er tatt opp etter forskotteringsloven § 3 og kan bare endres i perioder med forskudd, og ikke høyere enn forskuddet. Velg hjemlene partene er varslet om i tillegg."}
            </BodyShort>
            {hjemlerForBarnet.map(({ hjemmel, tittel, beskrivelse }) => {
                const lagret = varsletHjemmel.find((varslet) => varslet.hjemmel === hjemmel);
                return (
                    <HStack key={hjemmel} gap="space-16" align="start" wrap={false}>
                        <Checkbox
                            size="small"
                            checked={lagret !== undefined}
                            readOnly={kanIkkeEndres}
                            description={beskrivelse}
                            onChange={(event) => onVelg(hjemmel, event.target.checked)}
                        >
                            {tittel}
                        </Checkbox>
                        {lagret && (
                            <MonthPicker
                                label="Gjelder fra"
                                placeholder="DD.MM.ÅÅÅÅ"
                                defaultValue={tilFørsteDagIMåneden(lagret.gjelderFra)}
                                fieldValue={tilFørsteDagIMåneden(lagret.gjelderFra)}
                                fromDate={virkningstidspunkt ?? sisteMåned}
                                toDate={sisteMåned}
                                readonly={kanIkkeEndres}
                                error={
                                    hjemlerMedUgyldigMåned.includes(hjemmel)
                                        ? `Måneden er ikke gyldig. Hjemmelen gjelder fortsatt fra ${lagret.gjelderFra}.`
                                        : undefined
                                }
                                onValidate={(validering) => onValiderGjelderFra(hjemmel, validering.isValidMonth)}
                                onChange={(dato) => onGjelderFra(hjemmel, dato)}
                            />
                        )}
                    </HStack>
                );
            })}
        </VStack>
    );
};
