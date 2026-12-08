import type { PersonDto } from "@bidrag/api/PersonApi";
import { describe, expect, it } from "vitest";
import type { Rolle } from "../../felles/sakvisning-schema";
import { erNyForeldrerolle, finnDuplikatForelderFeil, fjernForeldrerolle } from "./forelder-regler";

const person: PersonDto = {
    ident: "11111111111",
    visningsnavn: "Test Person",
};

const rolle = (type: "BP" | "BM", fodselsnummer: string): Rolle => ({
    type,
    rolleType: type,
    fodselsnummer,
    objektnummer: "",
    mottagerErVerge: false,
});

describe("finnDuplikatForelderFeil", () => {
    it("en lagret RM som blir BP er en ny foreldrerolle", () => {
        expect(erNyForeldrerolle([{ type: "RM", fodselsnummer: person.ident }], "BP", person.ident)).toBe(true);
        expect(erNyForeldrerolle([{ type: "BP", fodselsnummer: person.ident }], "BP", person.ident)).toBe(false);
    });
    it("fjerner bare foreldrerollen og beholder RM med samme ident", () => {
        const roller = [
            { type: "BP", fodselsnummer: person.ident },
            { type: "RM", fodselsnummer: person.ident },
        ];
        expect(fjernForeldrerolle(roller, "BP", person.ident)).toEqual([roller[1]]);
    });
    it.each([
        {
            tilfelle: "samme person i begge foreldreroller",
            eksisterende: rolle("BP", person.ident),
            forventet:
                "Test Person (11111111111) er allerede registrert som bidragspliktig og kan ikke legges til på nytt.",
        },
        { tilfelle: "annen person i den andre rollen", eksisterende: rolle("BP", "22222222222"), forventet: null },
        { tilfelle: "samme person i rollen som erstattes", eksisterende: rolle("BM", person.ident), forventet: null },
    ])("$tilfelle", ({ eksisterende, forventet }) => {
        expect(finnDuplikatForelderFeil([eksisterende], "BM", person)).toBe(forventet);
    });
});
