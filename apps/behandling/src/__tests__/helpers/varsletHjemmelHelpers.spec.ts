import { HjemmelEgetTiltak } from "@bidrag/api/BidragBehandlingApiV1";
import { describe, expect, it } from "vitest";
import {
    medVarsletHjemmel,
    tilFørsteDagIMåneden,
    tilÅrMåned,
    utenVarsletHjemmel,
} from "../../barnebidrag/helpers/varsletHjemmelHelpers";

const barnetillegg = HjemmelEgetTiltak.BARNELOVA_PARAGRAF_70_SJETTE_LEDD;
const forholdsmessigFordeling = HjemmelEgetTiltak.BARNELOVA_PARAGRAF_75_ANDRE_LEDD;

describe("varsletHjemmelHelpers", () => {
    it("skal formatere måned som yyyy-MM", () => {
        expect(tilÅrMåned(new Date(2025, 0, 1))).toBe("2025-01");
        expect(tilÅrMåned(new Date(2025, 11, 31))).toBe("2025-12");
        expect(tilFørsteDagIMåneden("2025-03")).toBe("2025-03-01");
    });

    it("skal legge til en hjemmel og beholde de andre", () => {
        const resultat = medVarsletHjemmel(
            [{ hjemmel: forholdsmessigFordeling, gjelderFra: "2025-03" }],
            barnetillegg,
            "2025-01",
        );

        expect(resultat).toEqual([
            { hjemmel: barnetillegg, gjelderFra: "2025-01" },
            { hjemmel: forholdsmessigFordeling, gjelderFra: "2025-03" },
        ]);
    });

    it("skal erstatte måneden for en hjemmel som er valgt fra før", () => {
        const resultat = medVarsletHjemmel([{ hjemmel: barnetillegg, gjelderFra: "2025-01" }], barnetillegg, "2025-06");

        expect(resultat).toEqual([{ hjemmel: barnetillegg, gjelderFra: "2025-06" }]);
    });

    it("skal ikke sende forskotteringsloven § 3 som varslet hjemmel", () => {
        const resultat = medVarsletHjemmel(
            [{ hjemmel: HjemmelEgetTiltak.FORSKOTTERINGSLOVEN_PARAGRAF_3, gjelderFra: "2025-01" }],
            barnetillegg,
            "2025-02",
        );

        expect(resultat).toEqual([{ hjemmel: barnetillegg, gjelderFra: "2025-02" }]);
    });

    it("skal fjerne en hjemmel", () => {
        const resultat = utenVarsletHjemmel(
            [
                { hjemmel: barnetillegg, gjelderFra: "2025-01" },
                { hjemmel: forholdsmessigFordeling, gjelderFra: "2025-03" },
            ],
            barnetillegg,
        );

        expect(resultat).toEqual([{ hjemmel: forholdsmessigFordeling, gjelderFra: "2025-03" }]);
    });
});
