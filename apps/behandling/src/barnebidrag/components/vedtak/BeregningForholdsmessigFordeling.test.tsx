import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ForholdsmessigFordelingEvnevurdering } from "./BeregningForholdsmessigFordeling";

/** Rendrer evnevurderingen som statisk HTML med standardverdier for testen. */
function renderVurdering({
    anbefalesÅFatteVedtakForRevurderingsbarn = true,
    erSistePeriode = true,
    harForholdsmessigFordeling = true,
    harNokEvne = true,
    kanFatteVedtakForRevurderingsbarn = true,
    redusertTil25ProsentAvInntekt = false,
}: {
    anbefalesÅFatteVedtakForRevurderingsbarn?: boolean;
    erSistePeriode?: boolean;
    harForholdsmessigFordeling?: boolean;
    harNokEvne?: boolean;
    kanFatteVedtakForRevurderingsbarn?: boolean;
    redusertTil25ProsentAvInntekt?: boolean;
} = {}) {
    return renderToStaticMarkup(
        <ForholdsmessigFordelingEvnevurdering
            anbefalesÅFatteVedtakForRevurderingsbarn={anbefalesÅFatteVedtakForRevurderingsbarn}
            erSistePeriode={erSistePeriode}
            evne={12000}
            harForholdsmessigFordeling={harForholdsmessigFordeling}
            harNokEvne={harNokEvne}
            kanFatteVedtakForRevurderingsbarn={kanFatteVedtakForRevurderingsbarn}
            redusertTil25ProsentAvInntekt={redusertTil25ProsentAvInntekt}
            sumBidragTilFordeling={10000}
        />,
    );
}

describe("ForholdsmessigFordelingEvnevurdering", () => {
    it.each([
        { harNokEvne: true, expected: "er tilstrekkelig" },
        { harNokEvne: false, expected: "er ikke tilstrekkelig" },
    ])("viser om evnen dekker total andel av U når harNokEvne er $harNokEvne", ({ harNokEvne, expected }) => {
        const markup = renderVurdering({ harNokEvne });

        expect(markup).toContain(`Evnen på`);
        expect(markup).toContain(expected);
        expect(markup).toContain("for å dekke total andel av U på");
    });

    it.each([
        {
            anbefalesÅFatteVedtakForRevurderingsbarn: true,
            expected: "Det vil derfor fattes vedtak for revurderingsbarn.",
        },
        {
            anbefalesÅFatteVedtakForRevurderingsbarn: false,
            expected: "Det vil derfor ikke fattes vedtak for revurderingsbarn.",
        },
    ])("viser riktig konklusjon i siste periode når anbefaling er $anbefalesÅFatteVedtakForRevurderingsbarn", ({
        anbefalesÅFatteVedtakForRevurderingsbarn,
        expected,
    }) => {
        expect(renderVurdering({ anbefalesÅFatteVedtakForRevurderingsbarn })).toContain(expected);
    });

    it("viser ikke konklusjon før siste periode", () => {
        const markup = renderVurdering({ erSistePeriode: false });

        expect(markup).not.toContain("Det vil derfor");
    });

    it.each([
        {
            harNokEvne: true,
            redusertTil25ProsentAvInntekt: true,
            expected:
                "Det nye beregnede bidraget overstiger 25 prosent av inntekten. Bidraget vil derfor forholdsmessig fordeles.",
        },
        {
            harNokEvne: true,
            redusertTil25ProsentAvInntekt: false,
            expected: "Bidraget vil derfor ikke forholdsmessig fordeles.",
        },
        {
            harNokEvne: false,
            redusertTil25ProsentAvInntekt: false,
            expected: "Bidraget vil derfor forholdsmessig fordeles.",
        },
    ])("beholder teksten når forholdsmessig fordeling mangler", ({
        harNokEvne,
        redusertTil25ProsentAvInntekt,
        expected,
    }) => {
        const markup = renderVurdering({
            harForholdsmessigFordeling: false,
            harNokEvne,
            redusertTil25ProsentAvInntekt,
        });

        expect(markup).toContain(expected);
    });
});
