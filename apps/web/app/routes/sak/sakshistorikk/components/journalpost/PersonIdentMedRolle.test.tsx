import type { RolleDto } from "@bidrag/api/SakApi";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import PersonIdentMedRolle from "./PersonIdentMedRolle.tsx";

const dnr = "41017512345";
const fnr = "01017512345";

vi.mock("@bidrag/common", async (importOriginal) => {
    const original = await importOriginal<typeof import("@bidrag/common")>();
    return {
        ...original,
        PersonNavnIdent: () => null,
        useKanoniskPersonidentitet: () => new original.KanoniskPersonidentitet(fnr, [fnr, dnr]),
    };
});

describe("PersonIdentMedRolle", () => {
    it("viser rollen når rollen i saken er lagret på en annen ident til personen enn journalposten", () => {
        const html = renderToStaticMarkup(
            <PersonIdentMedRolle
                gjelderAktor={{ ident: fnr }}
                sakRoller={[{ fodselsnummer: dnr, type: "BP" } as RolleDto]}
            />,
        );

        expect(html).toContain("BP");
    });
});
