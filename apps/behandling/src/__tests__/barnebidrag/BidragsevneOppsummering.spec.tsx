import { Valutakode } from "@bidrag/api/BidragBehandlingApiV1";
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BidragsevneOppsummering } from "../../barnebidrag/components/vedtak/BidragsevneOppsummering";

type ResultatBarn = ComponentProps<typeof BidragsevneOppsummering>["resultatBarn"][number];
type Periode = ResultatBarn["perioder"][number];
type Detaljer = NonNullable<Periode["beregningsdetaljer"]>;
type Fordelingsbarn = NonNullable<
    Detaljer["forholdsmessigFordeling"]
>["beregningFordelingAvBidrag"]["bidragTilFordelingAlle"][number];

const detaljer = (sumBidragTilFordeling: number, bidragsevne = 12875, sumInntekt25Prosent = 12500): Detaljer => ({
    delberegningBidragsevne: { bidragsevne, sumInntekt25Prosent },
    forholdsmessigFordeling: { beregningFordelingAvBidrag: { sumBidragTilFordeling, bidragTilFordelingAlle: [] } },
});

const periode = (fom: string, beregningsdetaljer: Detaljer, til?: string): Periode => ({
    periode: { fom, til },
    erOpphør: false,
    samværsfradrag: 0,
    beregningsdetaljer,
});

const barn = (perioder: Periode[], erRevurderingsbarn = false, ident = "r1"): ResultatBarn => ({
    barn: { erRevurderingsbarn, ident },
    perioder,
});

const løpendeRevurderingsbidrag = (løpendeBeløp: number, samværsfradrag: number, ident = "r1"): Fordelingsbarn => ({
    barn: { erRevurderingsbarn: true, ident },
    erSøknadsbarn: false,
    beregnetBidrag: { løpendeBeløp, samværsfradrag, valutakode: Valutakode.NOK, valutakurs: 1 },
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
                        beregningFordelingAvBidragSjekkEvnesprekk: {
                            sumBidragTilFordeling: 6715,
                            bidragTilFordelingAlle: [],
                        },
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

    it("bruker neste periode i samme måned når den første mangler forholdsmessig fordeling", () => {
        const html = render([
            barn([periode("2026-11", { ...detaljer(9597, 11000), forholdsmessigFordeling: null })]),
            barn([periode("2026-11", detaljer(13979))]),
        ]);

        expect(html).toContain("underholdskostnaden (U) er 13 979 kr.");
        expect(html).toContain("BPs bidragsevne er 12 500 kr.");
    });

    it("bruker ikke en eldre måned når nyeste måned mangler forholdsmessig fordeling", () => {
        const html = render([
            barn([periode("2026-10", detaljer(9597, 11000))]),
            barn([periode("2026-11", { ...detaljer(13979), forholdsmessigFordeling: null })]),
        ]);

        expect(html).toBe("");
    });

    it("summerer bare løpende bidrag og samværsfradrag for R-barn når alle søknadsperiodene er avsluttet", () => {
        const revurdering = periode("2026-11", {
            ...detaljer(9999, 11000),
            forholdsmessigFordeling: {
                beregningFordelingAvBidrag: {
                    sumBidragTilFordeling: 9999,
                    bidragTilFordelingAlle: [{ ...løpendeRevurderingsbidrag(9000, 999), erSøknadsbarn: true }],
                },
                beregningFordelingAvBidragSjekkEvnesprekk: {
                    sumBidragTilFordeling: 8080,
                    bidragTilFordelingAlle: [
                        løpendeRevurderingsbidrag(2000, 500),
                        {
                            ...løpendeRevurderingsbidrag(0, 0, "r2"),
                            beregnetBidrag: {
                                løpendeBeløp: 85,
                                samværsfradrag: 150,
                                valutakode: Valutakode.EUR,
                                valutakurs: 10,
                            },
                        },
                        { ...løpendeRevurderingsbidrag(4410, 170), barn: { erRevurderingsbarn: false } },
                    ],
                },
            },
        });
        const html = render([
            barn([periode("2026-07", detaljer(6000), "2026-10")]),
            barn([revurdering], true, "r2"),
            barn([revurdering], true),
        ]);

        expect(html).toContain("underholdskostnaden (U) er 3 500 kr.");
        expect(html).toContain("BPs bidragsevne er 11 000 kr.");
    });

    it("supplerer historiske R-bidrag med løpende beløp fra perioden til et nyberegnet R-barn", () => {
        const nyberegnetPeriode = {
            ...periode("2026-11", {
                ...detaljer(9999, 11000),
                endringUnderGrense: { løpendeBidragBeløp: 1500 },
                forholdsmessigFordeling: {
                    beregningFordelingAvBidrag: {
                        sumBidragTilFordeling: 9999,
                        bidragTilFordelingAlle: [
                            løpendeRevurderingsbidrag(2000, 500),
                            { ...løpendeRevurderingsbidrag(7000, 0, "r2"), erSøknadsbarn: true },
                        ],
                    },
                },
            }),
            samværsfradrag: 300,
        };

        expect(render([barn([], true), barn([nyberegnetPeriode], true, "r2")])).toContain(
            "underholdskostnaden (U) er 4 300 kr.",
        );
        expect(render([barn([], true), barn([nyberegnetPeriode], true, "r2"), barn([], true, "r3")])).toBe("");
    });

    it("bruker løpende bidrag fra R-periodene når siste periode ikke har historiske fordelingsrader", () => {
        const beregnetRevurdering = (løpendeBidragBeløp: number): Detaljer => ({
            ...detaljer(9999, 4575, 9375),
            endringUnderGrense: { løpendeBidragBeløp },
            forholdsmessigFordeling: {
                beregningFordelingAvBidrag: {
                    sumBidragTilFordeling: 9999,
                    bidragTilFordelingAlle: [{ ...løpendeRevurderingsbidrag(0, 0), erSøknadsbarn: true }],
                },
            },
        });
        const html = render([
            barn([periode("2026-07", detaljer(5015), "2026-10")]),
            barn([{ ...periode("2026-10", beregnetRevurdering(1880)), samværsfradrag: 500 }], true),
            barn(
                [
                    periode("2026-09", beregnetRevurdering(1400)),
                    periode("2026-05", beregnetRevurdering(900), "2026-09"),
                ],
                true,
            ),
            barn([periode("2026-07", beregnetRevurdering(1000), "2026-10")], true),
        ]);

        expect(html).toContain("underholdskostnaden (U) er 3 780 kr.");
        expect(html).toContain("BPs bidragsevne er 4 575 kr.");
    });

    it("bruker siste avsluttede søknadsperiode når R-barn ikke har egne resultatperioder", () => {
        const medLøpendeBidrag = (beløp: number, evne: number): Detaljer => ({
            ...detaljer(7654, evne),
            forholdsmessigFordeling: {
                beregningFordelingAvBidrag: {
                    sumBidragTilFordeling: 7654,
                    bidragTilFordelingAlle: [løpendeRevurderingsbidrag(beløp, 0)],
                },
            },
        });
        const html = render([
            barn([periode("2026-01", medLøpendeBidrag(4100, 9000), "2026-12")]),
            barn([periode("2026-05", medLøpendeBidrag(2500, 8500), "2026-10")]),
            barn([], true),
        ]);

        expect(html).toContain("underholdskostnaden (U) er 4 100 kr.");
        expect(html).toContain("BPs bidragsevne er 9 000 kr.");
    });

    it("bruker ikke en avsluttet søknadsperiode når den åpne R-perioden mangler beløpsgrunnlag", () => {
        const avsluttetSøknadsperiode = periode(
            "2026-07",
            {
                ...detaljer(4100, 9000),
                forholdsmessigFordeling: {
                    beregningFordelingAvBidrag: {
                        sumBidragTilFordeling: 4100,
                        bidragTilFordelingAlle: [løpendeRevurderingsbidrag(4100, 0)],
                    },
                },
            },
            "2026-10",
        );
        const åpenRevurderingsperiode = periode("2026-11", detaljer(5000, 11000));

        expect(render([barn([avsluttetSøknadsperiode]), barn([åpenRevurderingsperiode], true)])).toBe("");
    });

    it("viser ikke boksen uten åpen søknadsperiode eller grunnlag for løpende R-bidrag", () => {
        const åpenPeriode = periode("2026-10", detaljer(5015));
        expect(
            render([
                barn([periode("2026-09", detaljer(5015), "2026-10")]),
                barn([{ ...åpenPeriode, erOpphør: true }]),
                barn([åpenPeriode], true),
            ]),
        ).toBe("");
    });
});
