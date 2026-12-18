import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DokumentStatus } from "../../../constants/DokumentStatus";
import type { IDokument } from "../../../types/Dokument";
import BestillingFeiletWarning from "./BestillingFeiletWarning";

const dokument: IDokument = {
    index: 0,
    lagret: true,
    dokumentreferanse: "BIF1",
    tittel: "Vedtaksbrev",
    metadata: {},
    status: DokumentStatus.IKKE_BESTILT,
};

describe("BestillingFeiletWarning", () => {
    it("viser BBM-løsningen i varselet for admin", () => {
        const html = renderToStaticMarkup(
            <BestillingFeiletWarning
                dokumenter={[
                    {
                        ...dokument,
                        bestillingHindretAv: "BBM_BESTILLING_DEAKTIVERT",
                        bestillingsløsning: "BBM",
                        antallNyeBestillingsforsøk: 2,
                        sisteNyeBestillingsforsøk: "2026-01-02T03:04:00",
                    },
                    {
                        ...dokument,
                        dokumentreferanse: "BIF3",
                        tittel: "Ferdig brev",
                        status: DokumentStatus.FERDIGSTILT,
                    },
                ]}
                isAdmin
            />,
        );
        const root = document.createElement("div");
        root.innerHTML = html;
        const varsel = root.querySelectorAll('[role="alert"]');
        const dokumenter = root.querySelectorAll("li");
        expect(varsel).toHaveLength(1);
        expect(dokumenter).toHaveLength(1);
        expect(root.textContent).toContain("Bestilling gjennom gammel løsning er skrudd av");
        expect(dokumenter[0].textContent).toContain("Vedtaksbrev");
        expect(dokumenter[0].textContent).toContain("(BBM)");
        expect(root.textContent).not.toContain("Ferdig brev");
    });

    it("skjuler bestillingsløsningen for ikke-admin", () => {
        const html = renderToStaticMarkup(
            <BestillingFeiletWarning
                dokumenter={[
                    {
                        ...dokument,
                        bestillingHindretAv: "BBM_BESTILLING_DEAKTIVERT",
                        bestillingsløsning: "BBM",
                    },
                ]}
            />,
        );
        expect(html).toContain("Vedtaksbrev");
        expect(html).not.toContain("(BBM)");
    });

    it("viser ikke varsel når ingen dokumenter krever oppmerksomhet", () => {
        expect(renderToStaticMarkup(<BestillingFeiletWarning dokumenter={[]} />)).toBe("");
        expect(
            renderToStaticMarkup(
                <BestillingFeiletWarning
                    dokumenter={[
                        { ...dokument, status: DokumentStatus.FERDIGSTILT },
                        { ...dokument, dokumentreferanse: "BIF2", status: DokumentStatus.UNDER_PRODUKSJON },
                    ]}
                />,
            ),
        ).toBe("");
    });
});
