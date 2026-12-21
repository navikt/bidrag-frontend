import { KanoniskPersonidentitet } from "@bidrag/common";
import { describe, expect, it } from "vitest";
import { finnRolleForPerson } from "./finnRolleForPerson";

const fnr = "01017512345";
const dnr = "41017512345";
const annenPerson = "02028012345";

describe("finnRolleForPerson", () => {
    it("finner rollen når rollen i saken er lagret på en tidligere ident til personen", () => {
        const roller = [
            { ident: annenPerson, navn: "Annen" },
            { ident: dnr, navn: "Gjelder" },
        ];
        const identitet = new KanoniskPersonidentitet(fnr, [fnr, dnr]);

        expect(finnRolleForPerson(roller, identitet)?.navn).toBe("Gjelder");
    });

    it("finner ingen rolle når ingen rolle tilhører personen", () => {
        const identitet = new KanoniskPersonidentitet(fnr, [fnr, dnr]);

        expect(finnRolleForPerson([{ ident: annenPerson }], identitet)).toBeUndefined();
    });

    it("finner ingen rolle før identiteten er hentet", () => {
        expect(finnRolleForPerson([{ ident: fnr }], null)).toBeUndefined();
    });
});
