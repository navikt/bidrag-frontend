import {
    type BeregnetBidragBarnDto,
    type DelberegningBidragsevneDto,
    type DelberegningEndringSjekkGrensePeriode,
    type ForholdsmessigFordelingBidragTilFordeling,
    type ForholdsmessigFordelingBidragTilFordelingBarn,
    type ResultatBarnebidragsberegningPeriodeDto,
    type ResultatRolle,
    type SluttberegningBarnebidrag2,
} from "@bidrag/api/BidragBehandlingApiV1";
import { CalculatorIcon } from "@navikt/aksel-icons";
import { BodyLong, InfoCard, List } from "@navikt/ds-react";
import { format } from "date-fns";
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

export function BidragsevneOppsummering({
    resultatBarn,
    minstEnPeriodeHarSlåttUtTilFF,
    vedtakstidspunkt,
    visUtregning,
}: {
    resultatBarn: ResultatBarn[];
    minstEnPeriodeHarSlåttUtTilFF: boolean;
    vedtakstidspunkt?: string;
    visUtregning: boolean;
}) {
    const søknadsperioderPerBarn = resultatBarn
        .filter(({ barn }) => !barn.erRevurderingsbarn)
        .map(({ perioder }) => perioder.filter(({ erOpphør }) => !erOpphør));
    const vedtaksmåned = vedtakstidspunkt?.slice(0, 7) ?? format(new Date(), "yyyy-MM");

    // Sjekker om det har blitt FF men ingen perioder er aktive
    const visOpphørstekst =
        minstEnPeriodeHarSlåttUtTilFF &&
        søknadsperioderPerBarn.length > 0 &&
        søknadsperioderPerBarn.every(
            (perioder) => perioder.length > 0 && perioder.every(({ periode: { til } }) => til && til <= vedtaksmåned),
        );
    // Sjekker om vi skal vise utregning
    const oppsummering =
        visUtregning && !visOpphørstekst ? hentOppsummeringForNyestePeriode(søknadsperioderPerBarn.flat()) : null;

    // Boksen skjules om verken tekst eller utregning skal vises
    if (!visOpphørstekst && !oppsummering) return null;

    return (
        <InfoCard data-color="neutral" size="small">
            <InfoCard.Header icon={<CalculatorIcon aria-hidden />}>
                <InfoCard.Title as="h3">Summen av BPs andel av U og evne</InfoCard.Title>
            </InfoCard.Header>
            <InfoCard.Content>
                {oppsummering ? (
                    <List as="ul" size="small">
                        <List.Item className="mb-0!">
                            Summen av BPs andel av underholdskostnaden (U) er{" "}
                            {formatterBeløpForBeregning(oppsummering.sumAndelAvU)}&nbsp;kr.
                        </List.Item>
                        <List.Item>
                            BPs bidragsevne er {formatterBeløpForBeregning(oppsummering.bidragsevne)}&nbsp;kr.
                        </List.Item>
                    </List>
                ) : (
                    <BodyLong size="small">
                        Bidraget for søknadsbarnet opphører på et tidligere tidspunkt enn vedtakstidspunktet. Det kan
                        dermed ikke bli evnesprekk for søknadsbarnet på vedtakstidspunktet, og vi har derfor ikke
                        hjemmel til å endre bidragene for barna det ikke er søkt for.
                    </BodyLong>
                )}
            </InfoCard.Content>
        </InfoCard>
    );
}

function hentOppsummeringForNyestePeriode(perioder: Periode[]) {
    const sortertePerioder = perioder.toSorted((a, b) => b.periode.fom.localeCompare(a.periode.fom));
    const sistePeriode = sortertePerioder[0];

    const evne = sistePeriode?.beregningsdetaljer?.delberegningBidragsevne;
    if (!evne) return null;

    const sumAndelAvU =
        sistePeriode.beregningsdetaljer?.forholdsmessigFordeling?.beregningFordelingAvBidragSjekkEvnesprekk
            ?.sumBidragTilFordeling;
    if (sumAndelAvU == null) return null;

    return {
        sumAndelAvU,
        bidragsevne: Math.min(evne.bidragsevne, evne.sumInntekt25Prosent),
    };
}
