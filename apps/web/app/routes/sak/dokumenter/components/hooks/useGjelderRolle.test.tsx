import type { RolleDto } from "@bidrag/api/SakApi";
import { KanoniskPersonidentitet } from "@bidrag/common";
import { useQuery } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useGjelderRolle } from "./useGjelderRolle";

vi.mock("@tanstack/react-query", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@tanstack/react-query")>()),
    useQuery: vi.fn(),
}));

const mockUseQuery = vi.mocked(useQuery);
const dnr = "41017512345";
const fnr = "01017512345";
const bm = { fodselsnummer: dnr, type: "BM" } as RolleDto;

function Rolle({ ident, roller }: { ident?: string; roller: RolleDto[] }) {
    return <>{useGjelderRolle(ident, roller)?.type ?? "ingen"}</>;
}

describe("useGjelderRolle", () => {
    beforeEach(() => mockUseQuery.mockReset());

    it("slår ikke opp identene når identen er den samme som i rollen", () => {
        mockUseQuery.mockReturnValue({ data: undefined } as never);

        const html = renderToStaticMarkup(<Rolle ident={dnr} roller={[bm]} />);

        expect(html).toBe("BM");
        expect(mockUseQuery).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
    });

    it("finner rollen på en annen ident til personen", () => {
        mockUseQuery.mockReturnValue({ data: new KanoniskPersonidentitet(fnr, [fnr, dnr]) } as never);

        const html = renderToStaticMarkup(<Rolle ident={fnr} roller={[bm]} />);

        expect(html).toBe("BM");
        expect(mockUseQuery).toHaveBeenCalledWith(expect.objectContaining({ enabled: true, throwOnError: false }));
    });

    it("viser journalposten uten rolle når oppslaget av identene feiler", () => {
        mockUseQuery.mockReturnValue({ data: undefined, isError: true } as never);

        const html = renderToStaticMarkup(<Rolle ident={fnr} roller={[bm]} />);

        expect(html).toBe("ingen");
    });
});
