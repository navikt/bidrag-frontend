import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import Sakstabell from "./SakTabell";

const ident = "01017512345";

vi.mock("../../../hooks/usePersonApi", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../../hooks/usePersonApi")>()),
    useHentGjelder: () => ({ ident }),
}));

describe("Sakstabell", () => {
    it("sier ikke at personen mangler saker når sakene ikke kunne hentes", () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
        queryClient
            .getQueryCache()
            .build(queryClient, { queryKey: ["hentSakerForPerson", ident] })
            .setState({ status: "error", error: new Error("Kunne ikke hente identene til personen") });

        const html = renderToStaticMarkup(
            <QueryClientProvider client={queryClient}>
                <Sakstabell onChange={() => {}} />
            </QueryClientProvider>,
        );

        expect(html).not.toContain("Bruker har ingen tilknyttede saker");
        expect(html).toContain("Kunne ikke hente sakene til personen");
    });
});
