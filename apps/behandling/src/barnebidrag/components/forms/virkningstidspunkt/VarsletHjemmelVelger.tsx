import type { HjemmelEgetTiltak, VarsletHjemmel } from "@bidrag/api/BidragBehandlingApiV1";
import { BodyShort, Checkbox, HStack, Label, VStack } from "@navikt/ds-react";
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
 * Når barna vurderes samlet, lagres valget for alle søknadsbarna.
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
    // Søknadstypen kan være ulik mellom barna i en forholdsmessig fordeling, så den vurderes for hvert barn.
    // Når barna vurderes samlet, vises valget for det første barnet som er tatt opp etter forskotteringsloven.
    const barnMedVarsletHjemmel = behandling.virkningstidspunktV3.barn.filter(
        (b) => !b.rolle.erRevurdering && b.erTattOppEtterForskotteringsloven,
    );
    const barn = gjelderAlleBarn
        ? barnMedVarsletHjemmel[0]
        : barnMedVarsletHjemmel.find(({ rolle }) => rolle.id === rolleId);

    if (!barn) {
        return null;
    }

    const varsletHjemmel = barn.varsletHjemmel ?? [];
    const virkningstidspunkt = dateOrNull(barn.virkningstidspunkt);
    const førsteMåned = tilÅrMåned(virkningstidspunkt ?? new Date());
    const iDag = new Date();
    const sisteMåned = virkningstidspunkt && virkningstidspunkt > iDag ? virkningstidspunkt : iDag;

    const lagre = (nyVarsletHjemmel: VarsletHjemmel[]) => {
        oppdaterVarsletHjemmel.mutation.mutate(
            { idRolle: gjelderAlleBarn ? null : rolleId, varsletHjemmel: nyVarsletHjemmel },
            {
                onSuccess: (response) => {
                    oppdaterVarsletHjemmel.queryClientUpdater((currentData) => ({ ...currentData, ...response }));
                },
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
                Bidraget er tatt opp etter forskotteringsloven § 3 og kan bare endres i perioder med forskudd, og ikke
                høyere enn forskuddet. Velg hjemlene partene er varslet om i tillegg.
            </BodyShort>
            {hjemlerSomKanVarsles.map(({ hjemmel, tittel, beskrivelse }) => {
                const lagret = varsletHjemmel.find((varslet) => varslet.hjemmel === hjemmel);
                return (
                    <HStack key={hjemmel} gap="space-16" align="start" wrap={false}>
                        <Checkbox
                            size="small"
                            checked={lagret !== undefined}
                            readOnly={lesemodus}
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
                                readonly={lesemodus}
                                onChange={(dato) => onGjelderFra(hjemmel, dato)}
                            />
                        )}
                    </HStack>
                );
            })}
        </VStack>
    );
};
