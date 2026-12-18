import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../common/constants/api", () => ({
    BEHANDLING_API_V1: {
        request: vi.fn(),
    },
}));

import { BEHANDLING_API_V1 } from "../common/constants/api";
import { getValutakodeOptions, hentValutakoder, valutakoderQueryKey } from "../common/hooks/useValutakoder";

describe("useValutakoder helpers", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("should omit tom from the request when it is missing", async () => {
        vi.mocked(BEHANDLING_API_V1.request).mockResolvedValue({ data: [] } as never);

        await hentValutakoder("2024-01-01", null);

        expect(BEHANDLING_API_V1.request).toHaveBeenCalledWith({
            path: "/api/v1/valutakoder",
            method: "GET",
            query: { fom: "2024-01-01" },
        });
    });

    it("should include tom and return the currencies from the response", async () => {
        const valutakoder = [{ kode: "EUR", visningsnavn: "Euro" }];
        vi.mocked(BEHANDLING_API_V1.request).mockResolvedValue({ data: valutakoder } as never);

        await expect(hentValutakoder("2024-01-01", "2024-12-31")).resolves.toEqual(valutakoder);
        expect(BEHANDLING_API_V1.request).toHaveBeenCalledWith({
            path: "/api/v1/valutakoder",
            method: "GET",
            query: { fom: "2024-01-01", tom: "2024-12-31" },
        });
    });

    it("should propagate request failures", async () => {
        const error = new Error("Kunne ikke hente valutakoder");
        vi.mocked(BEHANDLING_API_V1.request).mockRejectedValue(error);

        await expect(hentValutakoder("2024-01-01")).rejects.toBe(error);
    });

    it("should distinguish query keys by fom and tom", () => {
        expect(valutakoderQueryKey("2024-01-01", "2024-12-31")).not.toEqual(
            valutakoderQueryKey("2024-01-01", "2025-12-31"),
        );
        expect(valutakoderQueryKey("2024-01-01", "2024-12-31")).not.toEqual(
            valutakoderQueryKey("2024-02-01", "2024-12-31"),
        );
    });

    it("should preserve a selected currency code missing from the response", () => {
        expect(getValutakodeOptions([{ kode: "EUR", visningsnavn: "Euro" }], "XYZ", "Ukjent valuta")).toEqual([
            { kode: "EUR", visningsnavn: "Euro" },
            { kode: "XYZ", visningsnavn: "Ukjent valuta" },
        ]);
    });
});
