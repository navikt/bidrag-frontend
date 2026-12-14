import { HjemmelEgetTiltak, type VarsletHjemmel } from "@bidrag/api/BidragBehandlingApiV1";
import { Checkbox } from "@navikt/ds-react";
import { act, type ChangeEvent } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { behandlingMockApiData } from "../../__mocks__/testdata/behandlingTestData";
import { VarsletHjemmelVelger } from "../../barnebidrag/components/forms/virkningstidspunkt/VarsletHjemmelVelger";
import { MonthPicker } from "../../common/components/date-picker/MonthPicker";
import { useGetBehandlingV2 } from "../../common/hooks/useApiData";

const mutate = vi.fn();
const mutation = { mutate, isPending: false };

vi.mock("@navikt/ds-react", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@navikt/ds-react")>()),
    Checkbox: vi.fn(() => null),
}));
vi.mock("../../common/hooks/useApiData", () => ({ useGetBehandlingV2: vi.fn() }));
vi.mock("../../common/context/BehandlingContext", () => ({
    useBehandlingProvider: () => ({ lesemodus: false, setSaveErrorState: vi.fn() }),
}));
vi.mock("../../barnebidrag/hooks/useOnUpdateVarsletHjemmel", () => ({
    useOnUpdateVarsletHjemmel: () => ({ mutation, queryClientUpdater: vi.fn() }),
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
        mutation.isPending = false;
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

    it("låser valgene mens en lagring pågår", () => {
        mutation.isPending = true;

        const { checkboxes, monthPickers } = render({ varsletHjemmel: [barnetilleggFraMars] });

        expect(checkboxes.map(({ readOnly }) => readOnly)).toEqual([true, true]);
        expect(monthPickers[0].readonly).toBe(true);
    });

    it("viser og lagrer hjemlene for barna i samme sak når barna vurderes samlet", () => {
        const hjemmel75 = HjemmelEgetTiltak.BARNELOVA_PARAGRAF_75_ANDRE_LEDD;
        const barnIAnnenSak = {
            ...barn,
            rolle: { ...barn.rolle, id: 101, saksnummer: "1111111", erRevurdering: false },
            virkningstidspunkt: "2025-01-01",
            hjemlerSomKanVarsles: [HjemmelEgetTiltak.BARNELOVA_PARAGRAF_70_SJETTE_LEDD, hjemmel75],
            varsletHjemmel: [barnetilleggFraMars],
        };
        const revurderingsbarn = {
            ...barn,
            rolle: { ...barn.rolle, id: 102, saksnummer: "2222222", erRevurdering: true },
            virkningstidspunkt: "2025-06-01",
            hjemlerSomKanVarsles: [hjemmel75],
            varsletHjemmel: [{ hjemmel: hjemmel75, gjelderFra: "2025-06" }],
        };
        vi.mocked(useGetBehandlingV2).mockReturnValue({
            ...behandlingMockApiData,
            virkningstidspunktV3: {
                ...behandlingMockApiData.virkningstidspunktV3,
                barn: [barnIAnnenSak, revurderingsbarn],
            },
        });

        renderToStaticMarkup(<VarsletHjemmelVelger rolleId={revurderingsbarn.rolle.id} gjelderAlleBarn />);
        const checkboxes = vi.mocked(Checkbox).mock.calls.map(([props]) => props);

        expect(checkboxes.map(({ checked }) => checked)).toEqual([true]);
        expect(vi.mocked(MonthPicker).mock.calls[0][0].fieldValue).toBe("2025-06-01");

        checkboxes[0].onChange(endring(false));

        expect(mutate.mock.calls[0][0]).toEqual({ idRolle: null, saksnummer: "2222222", varsletHjemmel: [] });
    });

    it("lagrer ny måned når saksbehandler endrer gjelder fra", () => {
        const { monthPickers } = render({ varsletHjemmel: [barnetilleggFraMars] });

        monthPickers[0].onChange(new Date(2025, 5, 1));

        expect(mutate.mock.calls[0][0].varsletHjemmel).toEqual([{ ...barnetilleggFraMars, gjelderFra: "2025-06" }]);
    });
    it("viser feilmelding når måneden er tom eller ugyldig, og fjerner den når måneden er gyldig", () => {
        (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
        render({ varsletHjemmel: [barnetilleggFraMars] });
        vi.clearAllMocks();
        const root = createRoot(document.createElement("div"));
        act(() => root.render(<VarsletHjemmelVelger rolleId={barn.rolle.id} />));
        const sisteMånedsvelger = () => vi.mocked(MonthPicker).mock.calls.at(-1)[0];
        expect(sisteMånedsvelger().error).toBeUndefined();

        act(() => sisteMånedsvelger().onValidate({ isValidMonth: false } as never));
        expect(sisteMånedsvelger().error).toContain("2025-03");
        expect(mutate).not.toHaveBeenCalled();

        act(() => sisteMånedsvelger().onValidate({ isValidMonth: true } as never));
        expect(sisteMånedsvelger().error).toBeUndefined();
        act(() => root.unmount());
    });
});
