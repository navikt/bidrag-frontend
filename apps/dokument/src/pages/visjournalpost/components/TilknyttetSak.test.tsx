import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import TilknyttetSak from "./TilknyttetSak";

vi.mock("../../../hooks/useSakApi", () => ({
    useHentSakerForJournalpost: () => ({ saker: undefined, isLoading: false, isError: true }),
    useRefreshSakerJournalpost: () => () => {},
}));
vi.mock("../../../hooks/useDokumentApi", () => ({
    useHentJournalpost: () => ({ journalpostId: "JOARK-1", sakstilknytninger: [], isForsendelse: false }),
}));
vi.mock("../../../hooks/usePersonApi", () => ({
    useHentGjelder: () => ({ ident: "01017512345", visningsnavn: "Navn" }),
}));
vi.mock("../../../store/AppContext", () => ({
    useAppContext: () => ({ appState: { påloggetEnhet: "4806", saksnummer: undefined } }),
}));
vi.mock("../context/VisJournalpostProvider", () => ({
    useVisJournalpostContext: () => ({ isEditMode: false }),
}));
vi.mock("../../../common/components/form/hooks/useRegisterField", () => ({
    default: () => ({ onUpdate: () => {} }),
}));
vi.mock("../../../common/components/modal/opprett-sak-modal/OpprettSakModal", () => ({ default: () => null }));

describe("TilknyttetSak", () => {
    it("viser en feil i stedet for en tom saksliste når sakene ikke kunne hentes", () => {
        const html = renderToStaticMarkup(<TilknyttetSak />);

        expect(html).toContain("Kunne ikke hente sakene til personen");
    });
});
