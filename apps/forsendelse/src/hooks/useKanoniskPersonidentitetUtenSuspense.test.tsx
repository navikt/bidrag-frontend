import { useQuery } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useKanoniskPersonidentitetUtenSuspense } from "./useForsendelseApi";

vi.mock("@tanstack/react-query", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@tanstack/react-query")>()),
    useQuery: vi.fn(),
}));

const mockUseQuery = vi.mocked(useQuery);
const ident = "01017512345";

function Identer() {
    return <>{[...(useKanoniskPersonidentitetUtenSuspense(ident)?.alle ?? [])].join(",")}</>;
}

describe("useKanoniskPersonidentitetUtenSuspense", () => {
    beforeEach(() => mockUseQuery.mockReset());

    it("bruker den gitte identen og kaster ikke når oppslaget av identene feiler", () => {
        mockUseQuery.mockReturnValue({ data: undefined, isError: true } as never);

        expect(renderToStaticMarkup(<Identer />)).toBe(ident);
        expect(mockUseQuery).toHaveBeenCalledWith(expect.objectContaining({ throwOnError: false }));
    });
});
