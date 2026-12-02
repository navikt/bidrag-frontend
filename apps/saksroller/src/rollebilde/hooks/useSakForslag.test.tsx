import type { BidragssakDto } from "@bidrag/api/SakApi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { useSakForslag } from "./useSakForslag.tsx";

const bp = "01017512345";
const barn = "41011512345";

function Forslag() {
    const { isLoading } = useSakForslag({
        sak: {
            saksnummer: "2000001",
            roller: [
                { fodselsnummer: bp, type: "BP" },
                { fodselsnummer: barn, type: "BA" },
            ],
        } as unknown as BidragssakDto,
    });
    return <span>{JSON.stringify({ isLoading })}</span>;
}

describe("useSakForslag", () => {
    it("venter på identene til personene i saken før den gir forslag", () => {
        const queryClient = new QueryClient();
        // Relasjonene til forelderen er hentet. Identene til personene i saken er ikke hentet ennå.
        queryClient.setQueryData(["hent_person_motpart_barn_relasjon", bp], {
            person: { ident: bp },
            personensMotpartBarnRelasjon: [],
        });

        const html = renderToStaticMarkup(
            <QueryClientProvider client={queryClient}>
                <Forslag />
            </QueryClientProvider>,
        );

        expect(html).toContain("&quot;isLoading&quot;:true");
    });
});
