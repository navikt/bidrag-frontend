import { describe, expect, it } from "vitest";
import type { SammePerson } from "../person/useSammePerson";
import { harAnnenRegistrertForelder } from "./annen-forelder";

const BP_GAMMEL = "11111111111";
const BP_NY = "22222222222";
const BM = "33333333333";
const ANNEN = "44444444444";

const bpMedToIdenter: SammePerson = (a, b) =>
    !!a && !!b && (a === b || (new Set([a, b]).has(BP_GAMMEL) && new Set([a, b]).has(BP_NY)));

describe("harAnnenRegistrertForelder", () => {
    it("finner en annen forelder når tre personer er registrert eller valgt", () => {
        expect(harAnnenRegistrertForelder([ANNEN, BM], [BP_NY, BM])).toBe(true);
    });

    it("teller gammel og ny ident for samme forelder som én person", () => {
        expect(harAnnenRegistrertForelder([BP_GAMMEL, BM], [BP_NY, BM], bpMedToIdenter)).toBe(false);
    });

    it("teller gammel og ny ident som to personer uten identene til personen", () => {
        expect(harAnnenRegistrertForelder([BP_GAMMEL, BM], [BP_NY, BM])).toBe(true);
    });
});
