import { KanoniskPersonidentitet } from "@bidrag/common";
import { describe, expect, it } from "vitest";
import { mottakerErGjelder } from "./mottakerErGjelder";

const fnr = "01017512345";
const dnr = "41017512345";
const annenPerson = "02028012345";

describe("mottakerErGjelder", () => {
    it("er sann når mottaker har en annen ident til gjelder", () => {
        const gjelder = new KanoniskPersonidentitet(fnr, [fnr, dnr]);

        expect(mottakerErGjelder(dnr, fnr, gjelder)).toBe(true);
    });

    it("er usann når mottaker er en annen person", () => {
        const gjelder = new KanoniskPersonidentitet(fnr, [fnr, dnr]);

        expect(mottakerErGjelder(dnr, annenPerson, gjelder)).toBe(false);
    });

    it("sammenligner identene direkte før identiteten er hentet", () => {
        expect(mottakerErGjelder(fnr, fnr, null)).toBe(true);
        expect(mottakerErGjelder(dnr, fnr, null)).toBe(false);
    });

    it("er usann uten mottaker", () => {
        expect(mottakerErGjelder(fnr, undefined, null)).toBe(false);
    });
});
