import { Resultatkode } from "@bidrag/api/BidragBehandlingApiV1";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EndeligBidragTable } from "../../barnebidrag/components/vedtak/BeregningEndeligBidrag";
import { useBidragBeregningPeriode } from "../../barnebidrag/components/vedtak/DetaljertBeregningBidrag";
import { ResultatDescription } from "../../common/components/vedtak/ResultatDescription";

vi.mock("../../barnebidrag/components/vedtak/DetaljertBeregningBidrag", () => ({ useBidragBeregningPeriode: vi.fn() }));
vi.mock("../../common/components/vedtak/ResultatDescription", () => ({ ResultatDescription: vi.fn(() => null) }));

const sluttberegning = {
    bidragJustertTilForskuddssats: true,
    bruttoBidragEtterBegrensetRevurdering: 2480,
    bruttoBidragEtterBarnetilleggBP: 4000,
    beregnetBeløp: 2480,
    resultatBeløp: 2480,
};

function etterSamværsfradraget(sluttberegning1: object | null) {
    vi.mocked(useBidragBeregningPeriode).mockReturnValue({
        beregningsdetaljer: { sluttberegning, sluttberegning1, samværsfradrag: { samværsfradrag: 0 } },
        periode: { resultatKode: Resultatkode.BEREGNET_BIDRAG },
    } as unknown as ReturnType<typeof useBidragBeregningPeriode>);
    renderToStaticMarkup(<EndeligBidragTable />);
    const rader = vi.mocked(ResultatDescription).mock.calls[0][0].data as { label: string; value: string }[];
    return rader.find(({ label }) => label === "Etter samværsfradraget")?.value.replace(/\s/g, "");
}

describe("EndeligBidragTable", () => {
    beforeEach(() => vi.clearAllMocks());

    it("regner fra bidraget redusert til forskuddet når bidraget er justert til forskuddssats", () => {
        expect(etterSamværsfradraget(null)).toMatch(/^2480-0=2480/);
    });

    it("regner fra bidraget etter BPs barnetillegg i vedtak med gammel struktur", () => {
        expect(etterSamværsfradraget({})).toMatch(/^4000-0=/);
    });
});
