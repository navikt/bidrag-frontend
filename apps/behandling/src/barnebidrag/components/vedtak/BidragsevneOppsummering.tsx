import type {
    DelberegningBidragsevneDto,
    ForholdsmessigFordelingBidragTilFordeling,
    ForholdsmessigFordelingBidragTilFordelingBarn,
    ResultatBarnebidragsberegningPeriodeDto,
    ResultatRolle,
} from "@bidrag/api/BidragBehandlingApiV1";
import { CalculatorIcon } from "@navikt/aksel-icons";
import { InfoCard, List } from "@navikt/ds-react";
import { formatterBeløpForBeregning } from "../../../utils/number-utils";

type Fordelingstotal = Pick<ForholdsmessigFordelingBidragTilFordeling, "sumBidragTilFordeling">;

type Periode = Pick<ResultatBarnebidragsberegningPeriodeDto, "periode" | "løperBidrag" | "erOpphør"> & {
    beregningsdetaljer?: {
        delberegningBidragsevne?: Pick<DelberegningBidragsevneDto, "bidragsevne" | "sumInntekt25Prosent"> | null;
        forholdsmessigFordeling?: {
            beregningFordelingAvBidragSjekkEvnesprekk?: Fordelingstotal | null;
            beregningFordelingAvBidrag: Fordelingstotal & {
                bidragTilFordelingAlle: (Pick<ForholdsmessigFordelingBidragTilFordelingBarn, "erSøknadsbarn"> & {
                    barn: Pick<ResultatRolle, "erRevurderingsbarn">;
                })[];
            };
        } | null;
    } | null;
};

type ResultatBarn = { barn: Pick<ResultatRolle, "erRevurderingsbarn">; perioder: Periode[] };

export function BidragsevneOppsummering({ resultatBarn }: { resultatBarn: ResultatBarn[] }) {
    const oppsummering = hentOppsummering(resultatBarn);
    if (!oppsummering) return null;

    return (
        <InfoCard data-color="neutral">
            <InfoCard.Header icon={<CalculatorIcon aria-hidden />}>
                <InfoCard.Title as="h3">Summen av BPs andel av U og evne</InfoCard.Title>
            </InfoCard.Header>
            <InfoCard.Content>
                <List as="ul">
                    <List.Item>
                        Summen av BPs andel av underholdskostnaden (U) er{" "}
                        {formatterBeløpForBeregning(oppsummering.sumAndelAvU)}&nbsp;kr.
                    </List.Item>
                    <List.Item>
                        BPs bidragsevne er {formatterBeløpForBeregning(oppsummering.bidragsevne)}&nbsp;kr.
                    </List.Item>
                </List>
            </InfoCard.Content>
        </InfoCard>
    );
}

function hentOppsummering(resultatBarn: ResultatBarn[]) {
    // Totalen for siste løpende søknadsperiode dekker alle løpende søknadsbarn.
    const løpendePerioder = resultatBarn
        .filter(({ barn }) => !barn.erRevurderingsbarn)
        .flatMap(({ perioder }) => perioder)
        .filter(({ periode, løperBidrag, erOpphør }) => periode.til == null && løperBidrag && !erOpphør)
        .sort((a, b) => b.periode.fom.localeCompare(a.periode.fom));
    // Eldre perioder kan ha andre beløp og er ikke et alternativ hvis tall mangler.
    const nyesteMåned = løpendePerioder[0]?.periode.fom;
    const nyestePeriode = løpendePerioder.find(
        ({ periode, beregningsdetaljer }) => periode.fom === nyesteMåned && beregningsdetaljer?.delberegningBidragsevne,
    );
    if (!nyestePeriode) return null;

    const evne = nyestePeriode.beregningsdetaljer?.delberegningBidragsevne;
    const sumAndelAvU = hentSumAndelAvU(nyestePeriode);
    if (!evne || sumAndelAvU == null) return null;

    return {
        sumAndelAvU,
        bidragsevne: Math.min(evne.bidragsevne, evne.sumInntekt25Prosent),
    };
}

function hentSumAndelAvU({ beregningsdetaljer }: Periode) {
    const fordeling = beregningsdetaljer?.forholdsmessigFordeling;
    if (!fordeling) return null;
    // Evnesprekksjekken bygger på løpende bidrag for revurderingsbarn, ikke nyberegnede beløp.
    const sumVedEvnesprekk = fordeling.beregningFordelingAvBidragSjekkEvnesprekk?.sumBidragTilFordeling;
    if (sumVedEvnesprekk != null) return sumVedEvnesprekk;

    const { beregningFordelingAvBidrag } = fordeling;
    return beregningFordelingAvBidrag.bidragTilFordelingAlle.some(
        ({ barn, erSøknadsbarn }) => barn.erRevurderingsbarn && erSøknadsbarn,
    )
        ? null
        : beregningFordelingAvBidrag.sumBidragTilFordeling;
}
