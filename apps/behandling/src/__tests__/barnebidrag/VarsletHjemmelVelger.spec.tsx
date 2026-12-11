import { HjemmelEgetTiltak, type VarsletHjemmel } from "@bidrag/api/BidragBehandlingApiV1";
import { Checkbox } from "@navikt/ds-react";
import type { ChangeEvent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { behandlingMockApiData } from "../../__mocks__/testdata/behandlingTestData";
import { VarsletHjemmelVelger } from "../../barnebidrag/components/forms/virkningstidspunkt/VarsletHjemmelVelger";
import { MonthPicker } from "../../common/components/date-picker/MonthPicker";
import { useGetBehandlingV2 } from "../../common/hooks/useApiData";

const mutate = vi.fn();

vi.mock("@navikt/ds-react", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@navikt/ds-react")>()),
    Checkbox: vi.fn(() => null),
}));
vi.mock("../../common/hooks/useApiData", () => ({ useGetBehandlingV2: vi.fn() }));
vi.mock("../../common/context/BehandlingContext", () => ({
    useBehandlingProvider: () => ({ lesemodus: false, setSaveErrorState: vi.fn() }),
}));
vi.mock("../../barnebidrag/hooks/useOnUpdateVarsletHjemmel", () => ({
    useOnUpdateVarsletHjemmel: () => ({ mutation: { mutate }, queryClientUpdater: vi.fn() }),
}));
vi.mock("../../common/components/date-picker/MonthPicker", () => ({ MonthPicker: vi.fn(() => null) }));

const barn = behandlingMockApiData.virkningstidspunktV3.barn[0];
const barnetilleggFraMars: VarsletHjemmel = {
    hjemmel: HjemmelEgetTiltak.BARNELOVA_PARAGRAF_70_SJETTE_LEDD,
    gjelderFra: "2025-03",
};

function render({
    hjemlerSomKanVarsles = [
        HjemmelEgetTiltak.BARNELOVA_PARAGRAF_70_SJETTE_LEDD,
        HjemmelEgetTiltak.BARNELOVA_PARAGRAF_75_ANDRE_LEDD,
    ] as HjemmelEgetTiltak[],
    erRevurdering = false,
    varsletHjemmel = [] as VarsletHjemmel[],
    gjelderAlleBarn = false,
} = {}) {
    vi.mocked(useGetBehandlingV2).mockReturnValue({
        ...behandlingMockApiData,
        virkningstidspunktV3: {
            ...behandlingMockApiData.virkningstidspunktV3,
            barn: [
                {
                    ...barn,
                    virkningstidspunkt: "2025-01-01",
                    varsletHjemmel,
                    hjemlerSomKanVarsles,
                    rolle: { ...barn.rolle, erRevurdering },
                },
            ],
        },
    });
    renderToStaticMarkup(<VarsletHjemmelVelger rolleId={barn.rolle.id} gjelderAlleBarn={gjelderAlleBarn} />);
    return {
        checkboxes: vi.mocked(Checkbox).mock.calls.map(([props]) => props),
        monthPickers: vi.mocked(MonthPicker).mock.calls.map(([props]) => props),
    };
}

const endring = (checked: boolean) => ({ target: { checked } }) as ChangeEvent<HTMLInputElement>;

describe("VarsletHjemmelVelger", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("vises ikke når ingen hjemmel kan varsles for barnet", () => {
        expect(render({ hjemlerSomKanVarsles: [] }).checkboxes).toHaveLength(0);
    });

    it("viser bare forholdsmessig fordeling for et revurderingsbarn", () => {
        const { checkboxes } = render({
            erRevurdering: true,
            hjemlerSomKanVarsles: [HjemmelEgetTiltak.BARNELOVA_PARAGRAF_75_ANDRE_LEDD],
        });

        expect(checkboxes).toHaveLength(1);
    });

    it("viser en avkrysning for hver hjemmel, og måned bare for hjemmelen som er varslet", () => {
        const { checkboxes, monthPickers } = render({ varsletHjemmel: [barnetilleggFraMars] });

        expect(checkboxes.map(({ checked }) => checked)).toEqual([true, false]);
        expect(monthPickers).toHaveLength(1);
        expect(monthPickers[0].fieldValue).toBe("2025-03-01");
        // Månedsvelgeren vises bare når både første og siste måned er satt
        expect(monthPickers[0].fromDate).toBeInstanceOf(Date);
        expect(monthPickers[0].toDate).toBeInstanceOf(Date);
    });

    it("lagrer hjemmelen fra virkningstidspunktet når saksbehandler krysser av", () => {
        const { checkboxes } = render({ varsletHjemmel: [barnetilleggFraMars] });

        checkboxes[1].onChange(endring(true));

        expect(mutate.mock.calls[0][0]).toEqual({
            idRolle: barn.rolle.id,
            varsletHjemmel: [
                barnetilleggFraMars,
                { hjemmel: HjemmelEgetTiltak.BARNELOVA_PARAGRAF_75_ANDRE_LEDD, gjelderFra: "2025-01" },
            ],
        });
    });

    it("lagrer hjemmelen for alle søknadsbarna når barna vurderes samlet", () => {
        const { checkboxes } = render({ gjelderAlleBarn: true });

        checkboxes[0].onChange(endring(true));

        expect(mutate.mock.calls[0][0].idRolle).toBeNull();
    });

    it("lagrer ny måned når saksbehandler endrer gjelder fra", () => {
        const { monthPickers } = render({ varsletHjemmel: [barnetilleggFraMars] });

        monthPickers[0].onChange(new Date(2025, 5, 1));

        expect(mutate.mock.calls[0][0].varsletHjemmel).toEqual([{ ...barnetilleggFraMars, gjelderFra: "2025-06" }]);
    });
});
