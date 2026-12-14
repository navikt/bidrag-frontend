import type { BidragssakDto } from "@bidrag/api/SakApi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { useEksisterendeSakSjekk } from "./useEksisterendeSakSjekk.ts";

const fnrPart = "01017512345";
const dnrPart = "41017512345";
const motpart = "02028012345";

function Sjekk() {
    const { isLoading, harEksisterendeSak } = useEksisterendeSakSjekk({
        partISaken: { ident: fnrPart, navn: "Part", erKjent: true, rolle: "bidragsmottaker" },
        motpart: { ident: motpart, navn: "Motpart", erKjent: true, rolle: "bidragspliktig" },
    });
    return <span>{JSON.stringify({ isLoading, harEksisterendeSak })}</span>;
}

describe("useEksisterendeSakSjekk", () => {
    it("venter på identene til partene før den sier at det ikke finnes en sak", () => {
        const queryClient = new QueryClient();
        // Saken er hentet, og den har parten på en tidligere ident. Identene til partene er ikke hentet ennå.
        queryClient.setQueryData(
            ["hent_sak_person", fnrPart],
            [
                {
                    saksnummer: "2000001",
                    roller: [
                        { fodselsnummer: dnrPart, type: "BM" },
                        { fodselsnummer: motpart, type: "BP" },
                    ],
                } as unknown as BidragssakDto,
            ],
        );

        const html = renderToStaticMarkup(
            <QueryClientProvider client={queryClient}>
                <Sjekk />
            </QueryClientProvider>,
        );

        expect(html).toContain("&quot;isLoading&quot;:true");
    });
});
