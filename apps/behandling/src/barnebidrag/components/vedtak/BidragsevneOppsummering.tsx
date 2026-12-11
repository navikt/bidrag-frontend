import {
    type BeregnetBidragBarnDto,
    type DelberegningBidragsevneDto,
    type DelberegningEndringSjekkGrensePeriode,
    type ForholdsmessigFordelingBidragTilFordeling,
    type ForholdsmessigFordelingBidragTilFordelingBarn,
    type ResultatBarnebidragsberegningPeriodeDto,
    type ResultatRolle,
    type SluttberegningBarnebidrag2,
    Valutakode,
} from "@bidrag/api/BidragBehandlingApiV1";
import { CalculatorIcon } from "@navikt/aksel-icons";
import { InfoCard, List } from "@navikt/ds-react";
import { formatterBeløpForBeregning } from "../../../utils/number-utils";

type Barn = Pick<ResultatRolle, "erRevurderingsbarn" | "ident">;

type Fordeling = Pick<ForholdsmessigFordelingBidragTilFordeling, "sumBidragTilFordeling"> & {
    bidragTilFordelingAlle: (Pick<ForholdsmessigFordelingBidragTilFordelingBarn, "erSøknadsbarn"> & {
        barn: Barn;
        beregnetBidrag?: Pick<
            BeregnetBidragBarnDto,
            "løpendeBeløp" | "samværsfradrag" | "valutakode" | "valutakurs"
        > | null;
    })[];
};

type Periode = Pick<ResultatBarnebidragsberegningPeriodeDto, "periode" | "erOpphør" | "samværsfradrag"> & {
    beregningsdetaljer?: {
        delberegningBidragsevne?: Pick<DelberegningBidragsevneDto, "bidragsevne" | "sumInntekt25Prosent"> | null;
        endringUnderGrense?: Pick<DelberegningEndringSjekkGrensePeriode, "løpendeBidragBeløp"> | null;
        sluttberegning?: Pick<SluttberegningBarnebidrag2, "løpendeBidrag"> | null;
        forholdsmessigFordeling?: {
            beregningFordelingAvBidragSjekkEvnesprekk?: Fordeling | null;
            beregningFordelingAvBidrag: Fordeling;
        } | null;
    } | null;
};

type ResultatBarn = { barn: Barn; perioder: Periode[] };

export function BidragsevneOppsummering({ resultatBarn }: { resultatBarn: ResultatBarn[] }) {
    const oppsummering = hentOppsummering(resultatBarn);
    if (!oppsummering) return null;

    return (
        <InfoCard data-color="neutral" size="small">
            <InfoCard.Header icon={<CalculatorIcon aria-hidden />}>
                <InfoCard.Title as="h3">Summen av BPs andel av U og evne</InfoCard.Title>
            </InfoCard.Header>
            <InfoCard.Content>
                <List as="ul" size="small">
                    <List.Item className="!mb-0">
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
    const søknadsperioder = resultatBarn
        .filter(({ barn }) => !barn.erRevurderingsbarn)
        .flatMap(({ perioder }) => perioder)
        .filter(({ erOpphør }) => !erOpphør);
    return hentOppsummeringForNyestePeriode(søknadsperioder, hentSumAndelAvU);
}

function hentOppsummeringForNyestePeriode(
    perioder: Periode[],
    hentSum: (periode: Periode) => number | null,
) {
    const sortertePerioder = perioder.toSorted((a, b) => b.periode.fom.localeCompare(a.periode.fom));
    const sistePeriode = sortertePerioder[0];

    const evne = sistePeriode.beregningsdetaljer?.delberegningBidragsevne;
    if (!evne) return null;

    const sumAndelAvU = hentSum(sistePeriode);
    if (sumAndelAvU == null) return null;

    return {
        sumAndelAvU,
        bidragsevne: Math.min(evne.bidragsevne, evne.sumInntekt25Prosent),
    };
}

function hentSumAndelAvU({ beregningsdetaljer }: Periode) {
    const fordeling = beregningsdetaljer?.forholdsmessigFordeling;
    return fordeling.beregningFordelingAvBidragSjekkEvnesprekk?.sumBidragTilFordeling;
}
