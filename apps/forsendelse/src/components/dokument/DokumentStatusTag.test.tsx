import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DokumentStatus } from "../../constants/DokumentStatus";
import DokumentStatusTag from "./DokumentStatusTag";

describe("DokumentStatusTag", () => {
    it("viser at en bestilling er stoppet når BBM er skrudd av", () => {
        const html = renderToStaticMarkup(
            <DokumentStatusTag
                status={DokumentStatus.UNDER_PRODUKSJON}
                bestillingHindretAv="BBM_BESTILLING_DEAKTIVERT"
            />,
        );
        expect(html).toContain("Bestilling stoppet");
        expect(html).not.toContain("Under produksjon");
        expect(html).not.toContain("aksel-loader");
        expect(html).not.toContain("<button");
    });

    it("skiller mellom bestillingsfeil og venting på svar etter siste forsøk", () => {
        const feilet = renderToStaticMarkup(<DokumentStatusTag status={DokumentStatus.BESTILLING_FEILET} />);
        const venter = renderToStaticMarkup(
            <DokumentStatusTag status={DokumentStatus.UNDER_PRODUKSJON} automatiskeBestillingsforsøkAvsluttet />,
        );

        expect(feilet).toContain("Bestilling feilet");
        expect(venter).toContain("Venter på svar");
        expect(venter).not.toContain("aksel-loader");
    });
});
