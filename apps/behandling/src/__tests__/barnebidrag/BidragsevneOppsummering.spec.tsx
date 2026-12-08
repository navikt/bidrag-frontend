import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BidragsevneOppsummering } from "../../barnebidrag/components/vedtak/BidragsevneOppsummering";

type ResultatBarn = ComponentProps<typeof BidragsevneOppsummering>["resultatBarn"][number];
type Periode = ResultatBarn["perioder"][number];
type Detaljer = NonNullable<Periode["beregningsdetaljer"]>;
const detaljer = (sumBidragTilFordeling: number, bidragsevne = 12875, sumInntekt25Prosent = 12500): Detaljer => ({
    delberegningBidragsevne: { bidragsevne, sumInntekt25Prosent },
    forholdsmessigFordeling: { beregningFordelingAvBidrag: { sumBidragTilFordeling, bidragTilFordelingAlle: [] } },
});

const periode = (fom: string, beregningsdetaljer: Detaljer, til?: string): Periode => ({
    periode: { fom, til },
    løperBidrag: true,
    erOpphør: false,
    beregningsdetaljer,
});

const barn = (perioder: Periode[], erRevurderingsbarn = false): ResultatBarn => ({
    barn: { erRevurderingsbarn },
    perioder,
});

function render(resultatBarn: ResultatBarn[]) {
    return renderToStaticMarkup(<BidragsevneOppsummering resultatBarn={resultatBarn} />)
        .replaceAll("&nbsp;", " ")
        .replaceAll("\u00a0", " ");
}

describe("BidragsevneOppsummering", () => {
    it("bruker beløpet fra evnesprekksjekken når det er ett søknadsbarn", () => {
        const html = render([
            barn([
                periode("2026-04", {
                    ...detaljer(10015, 14000, 11875),
                    forholdsmessigFordeling: {
                        beregningFordelingAvBidrag: { sumBidragTilFordeling: 10015, bidragTilFordelingAlle: [] },
                        beregningFordelingAvBidragSjekkEvnesprekk: { sumBidragTilFordeling: 6715 },
                    },
                }),
            ]),
        ]);

        expect(html).toMatch(/underholdskostnaden \(U\) er 6 ?715 kr\./);
        expect(html).toContain("BPs bidragsevne er 11 875 kr.");
    });

    it("viser totalen fra nyeste løpende søknadsperiode, ikke fra en avsluttet periode eller et revurderingsbarn", () => {
        const html = render([
            barn([periode("2026-12", detaljer(5327), "2027-01")]),
            barn([periode("2026-10", detaljer(9597, 11000))]),
            barn([periode("2026-11", detaljer(13979))]),
            barn([periode("2027-01", detaljer(5000))], true),
        ]);

        expect(html).toContain("underholdskostnaden (U) er 13 979 kr.");
        expect(html).toContain("BPs bidragsevne er 12 500 kr.");
    });

    it("viser ikke boksen når ingen søknadsbarn har en åpen og løpende periode", () => {
        const åpenPeriode = periode("2026-10", detaljer(5015));
        expect(
            render([
                barn([{ ...åpenPeriode, løperBidrag: false }]),
                barn([{ ...åpenPeriode, erOpphør: true }]),
                barn([åpenPeriode], true),
            ]),
        ).toBe("");
    });
});
