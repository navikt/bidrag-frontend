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
    const åpneSøknadsperioder = søknadsperioder.filter(({ periode }) => periode.til == null);
    if (åpneSøknadsperioder.length > 0) {
        return hentOppsummeringForNyestePeriode(åpneSøknadsperioder, hentSumAndelAvU);
    }

    const revurderingsbarn = resultatBarn.filter(({ barn }) => barn.erRevurderingsbarn);
    const åpneRevurderingsperioder = revurderingsbarn
        .flatMap(({ perioder }) => perioder)
        .filter(({ periode, erOpphør }) => periode.til == null && !erOpphør);
    const hentSumMedHistoriskeBidrag = (periode: Periode) =>
        hentSumLøpendeBidragForRevurderingsbarn(periode, revurderingsbarn);

    if (åpneRevurderingsperioder.length > 0) {
        return (
            hentOppsummeringForNyestePeriode(åpneRevurderingsperioder, hentSumMedHistoriskeBidrag) ??
            hentOppsummeringForNyestePeriode(åpneRevurderingsperioder, ({ periode }) =>
                hentSumFraRevurderingsperioder(revurderingsbarn, periode.fom),
            )
        );
    }

    // Revurderingsbarn kan mangle egne resultatperioder selv om deres løpende bidrag er med i siste søknadsperiode.
    return hentOppsummeringForNyestePeriode(søknadsperioder, hentSumMedHistoriskeBidrag, "til");
}

function hentOppsummeringForNyestePeriode(
    perioder: Periode[],
    hentSum: (periode: Periode) => number | null,
    månedsfelt: "fom" | "til" = "fom",
) {
    const sorterMåned = ({ periode }: Periode) => periode[månedsfelt] ?? "";
    const sortertePerioder = perioder.toSorted((a, b) => sorterMåned(b).localeCompare(sorterMåned(a)));
    const nyesteMåned = sortertePerioder[0] && sorterMåned(sortertePerioder[0]);
    for (const periode of sortertePerioder) {
        if (sorterMåned(periode) !== nyesteMåned) break;

        const evne = periode.beregningsdetaljer?.delberegningBidragsevne;
        if (!evne) continue;

        const sumAndelAvU = hentSum(periode);
        if (sumAndelAvU == null) continue;

        return {
            sumAndelAvU,
            bidragsevne: Math.min(evne.bidragsevne, evne.sumInntekt25Prosent),
        };
    }

    return null;
}

function hentSumAndelAvU({ beregningsdetaljer }: Periode) {
    const fordeling = beregningsdetaljer?.forholdsmessigFordeling;
    if (!fordeling) return null;
    const sumVedEvnesprekk = fordeling.beregningFordelingAvBidragSjekkEvnesprekk?.sumBidragTilFordeling;
    if (sumVedEvnesprekk != null) return sumVedEvnesprekk;

    const { beregningFordelingAvBidrag } = fordeling;
    return beregningFordelingAvBidrag.bidragTilFordelingAlle.some(
        ({ barn, erSøknadsbarn }) => barn.erRevurderingsbarn && erSøknadsbarn,
    )
        ? null
        : beregningFordelingAvBidrag.sumBidragTilFordeling;
}

function hentSumLøpendeBidragForRevurderingsbarn(
    { beregningsdetaljer, periode }: Periode,
    revurderingsbarn: ResultatBarn[],
) {
    const fordeling = beregningsdetaljer?.forholdsmessigFordeling;
    const grunnlag = fordeling?.beregningFordelingAvBidragSjekkEvnesprekk ?? fordeling?.beregningFordelingAvBidrag;
    const løpendeBidrag = grunnlag?.bidragTilFordelingAlle.filter(
        ({ barn, erSøknadsbarn }) => barn.erRevurderingsbarn && !erSøknadsbarn,
    );
    if (!løpendeBidrag?.length) return null;

    let sum = 0;
    const barnMedHistoriskeBidrag = new Set<string>();
    for (const { barn, beregnetBidrag } of løpendeBidrag) {
        if (barn.ident == null || !beregnetBidrag) return null;
        const { løpendeBeløp, samværsfradrag, valutakode, valutakurs } = beregnetBidrag;
        if (valutakode !== Valutakode.NOK && !(valutakurs > 0)) return null;

        // Kursen er fra bidragets valuta til NOK. Samværsfradraget er allerede i NOK.
        sum += (valutakode === Valutakode.NOK ? løpendeBeløp : løpendeBeløp * valutakurs) + samværsfradrag;
        barnMedHistoriskeBidrag.add(barn.ident);
    }

    const sumFraResten = hentSumFraRevurderingsperioder(revurderingsbarn, periode.fom, barnMedHistoriskeBidrag);
    return sumFraResten == null ? null : sum + sumFraResten;
}

function hentSumFraRevurderingsperioder(
    revurderingsbarn: ResultatBarn[],
    måned: string,
    barnMedHistoriskeBidrag?: ReadonlySet<string>,
) {
    let sum = 0;
    for (const { barn, perioder } of revurderingsbarn) {
        if (barn.ident != null && barnMedHistoriskeBidrag?.has(barn.ident)) continue;
        if (perioder.length === 0) return null;

        const aktivPeriode = perioder.find(
            ({ periode }) => periode.fom <= måned && (periode.til == null || måned < periode.til),
        );
        if (!aktivPeriode || aktivPeriode.erOpphør) continue;
        if (barnMedHistoriskeBidrag && barn.ident == null) return null;

        const { beregningsdetaljer, samværsfradrag } = aktivPeriode;
        const løpendeBidrag =
            beregningsdetaljer?.endringUnderGrense?.løpendeBidragBeløp ??
            beregningsdetaljer?.sluttberegning?.løpendeBidrag;
        if (løpendeBidrag == null) return null;

        sum += løpendeBidrag + samværsfradrag;
    }
    return sum;
}
