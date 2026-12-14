import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BidragsevneOppsummering } from "../../barnebidrag/components/vedtak/BidragsevneOppsummering";

type OppsummeringProps = ComponentProps<typeof BidragsevneOppsummering>;
type ResultatBarn = OppsummeringProps["resultatBarn"][number];
type Periode = ResultatBarn["perioder"][number];
type Detaljer = NonNullable<Periode["beregningsdetaljer"]>;
const detaljer = (
    sumBidragTilFordeling: number,
    bidragsevne = 12875,
    sumInntekt25Prosent = 12500,
    sumVedEvnesprekk?: number,
): Detaljer => ({
    delberegningBidragsevne: { bidragsevne, sumInntekt25Prosent },
    forholdsmessigFordeling: {
        beregningFordelingAvBidrag: { sumBidragTilFordeling, bidragTilFordelingAlle: [] },
        beregningFordelingAvBidragSjekkEvnesprekk:
            sumVedEvnesprekk == null
                ? undefined
                : { sumBidragTilFordeling: sumVedEvnesprekk, bidragTilFordelingAlle: [] },
    },
});

const periode = (fom: string, beregningsdetaljer: Detaljer, til?: string): Periode => ({
    periode: { fom, til },
    erOpphør: false,
    samværsfradrag: 0,
    beregningsdetaljer,
});

const barn = (perioder: Periode[], erRevurderingsbarn = false): ResultatBarn => ({
    barn: { erRevurderingsbarn },
    perioder,
});

function render(resultatBarn: ResultatBarn[], props?: Partial<Omit<OppsummeringProps, "resultatBarn">>) {
    return renderToStaticMarkup(
        <BidragsevneOppsummering
            resultatBarn={resultatBarn}
            minstEnPeriodeHarSlåttUtTilFF={false}
            vedtakstidspunkt="2026-12-11T10:00:00"
            visUtregning
            {...props}
        />,
    )
        .replaceAll("&nbsp;", " ")
        .replaceAll("\u00a0", " ");
}

describe("BidragsevneOppsummering", () => {
    const opphørstekst =
        "Bidraget for søknadsbarnet opphører på et tidligere tidspunkt enn vedtakstidspunktet. " +
        "Det kan dermed ikke bli evnesprekk for søknadsbarnet på vedtakstidspunktet, " +
        "og vi har derfor ikke hjemmel til å endre bidragene for barna det ikke er søkt for.";
    const ffDetaljer = detaljer(6000, 12875, 12500, 6000);

    it.each([true, false])(
        "viser bare opphørsteksten når FF er utløst og alle søknadsbarn har opphørt (visUtregning: %s)",
        (visUtregning) => {
            const html = render(
                [
                    barn([
                        periode("2026-09", ffDetaljer, "2026-12"),
                        { ...periode("2026-12", detaljer(0)), erOpphør: true },
                    ]),
                    barn([periode("2026-07", ffDetaljer, "2026-11")]),
                    barn([periode("2026-09", ffDetaljer)], true),
                ],
                { minstEnPeriodeHarSlåttUtTilFF: true, visUtregning },
            );

            expect(html).toContain(opphørstekst);
            expect(html).not.toContain("BPs bidragsevne er");
        },
    );

    it.each([undefined, "2027-01"])("beholder utregningen når et søknadsbarn fortsatt har bidrag (til: %s)", (til) => {
        const html = render(
            [barn([periode("2026-07", ffDetaljer, "2026-10")]), barn([periode("2026-11", ffDetaljer, til)])],
            { minstEnPeriodeHarSlåttUtTilFF: true },
        );

        expect(html).not.toContain(opphørstekst);
        expect(html).toContain("BPs bidragsevne er");
    });

    it("viser ikke opphørsteksten når ingen periode har slått ut til FF", () => {
        const html = render([barn([periode("2026-07", detaljer(6000), "2026-10")])], { visUtregning: false });

        expect(html).toBe("");
    });

    it("bruker beløpet fra evnesprekksjekken når det er ett søknadsbarn", () => {
        const html = render([barn([periode("2026-04", detaljer(10015, 14000, 11875, 6715))])]);

        expect(html).toMatch(/underholdskostnaden \(U\) er 6 ?715 kr\./);
        expect(html).toContain("BPs bidragsevne er 11 875 kr.");
    });

    it("velger nyeste søknadsperiode som ikke er en opphørsperiode, selv om den har sluttdato", () => {
        const html = render([
            barn([periode("2026-10", detaljer(9597, 11000, 12500, 9500))]),
            barn([
                periode("2026-11", detaljer(15000, 12875, 12500, 13979), "2026-12"),
                { ...periode("2026-12", ffDetaljer), erOpphør: true },
            ]),
            barn([periode("2026-12", ffDetaljer)], true),
        ]);

        expect(html).toContain("underholdskostnaden (U) er 13 979 kr.");
        expect(html).toContain("BPs bidragsevne er 12 500 kr.");
    });

    it.each(["2026-10", "2026-11"])(
        "bruker ikke ordinær fordeling eller en annen periode (%s) når evnesprekksjekken mangler",
        (fom) => {
            const html = render([barn([periode("2026-11", detaljer(13979))]), barn([periode(fom, ffDetaljer)])]);

            expect(html).toBe("");
        },
    );

    it("viser ikke utregningen når bare revurderingsbarn og opphørsperioder har evnesprekksjekk", () => {
        const periodeMedEvnesprekk = periode("2026-10", ffDetaljer);
        expect(render([barn([{ ...periodeMedEvnesprekk, erOpphør: true }]), barn([periodeMedEvnesprekk], true)])).toBe(
            "",
        );
    });
});
