import { Resultatkode } from "@bidrag/api/BidragBehandlingApiV1";
import { ResultatDescription } from "../../../common/components/vedtak/ResultatDescription";
import { formatterBeløpForBeregning } from "../../../utils/number-utils";
import { useBidragBeregningPeriode } from "./DetaljertBeregningBidrag";

export const EndeligBidragTable = () => {
    const {
        beregningsdetaljer: {
            deltBosted,
            sluttberegning,
            sluttberegning1,
            sluttberegningAldersjustering,
            samværsfradrag: beregning,
        },
        periode,
    } = useBidragBeregningPeriode();
    // Uendret bidrag er det løpende bidraget og er ikke regnet ut fra beløpene over
    const erUendretBidrag = periode.resultatKode === Resultatkode.UENDRET_BIDRAG;
    // I vedtak med gammel struktur (sluttberegning1) er BPs barnetillegg vurdert etter reduksjonen til forskuddet
    const bidragFørSamværsfradrag =
        sluttberegning?.bidragJustertTilForskuddssats && !sluttberegning1
            ? sluttberegning.bruttoBidragEtterBegrensetRevurdering
            : sluttberegning?.bruttoBidragEtterBarnetilleggBP;

    return (
        <ResultatDescription
            title="Endelig bidrag"
            data={[
                !deltBosted &&
                    !erUendretBidrag && {
                        label: "Etter samværsfradraget",
                        textRight: false,
                        labelBold: true,
                        value: `${formatterBeløpForBeregning(sluttberegningAldersjustering?.bpAndelBeløp ?? bidragFørSamværsfradrag)} - ${formatterBeløpForBeregning(beregning?.samværsfradrag)} = ${formatterBeløpForBeregning(sluttberegningAldersjustering?.beregnetBeløp ?? sluttberegning?.beregnetBeløp)}`,
                    },
                {
                    label: "Avrundet beløp",
                    textRight: false,
                    labelBold: true,
                    value: `${formatterBeløpForBeregning(sluttberegningAldersjustering?.resultatBeløp ?? sluttberegning?.resultatBeløp)}`,
                },
            ].filter((d) => d)}
        />
    );
};
