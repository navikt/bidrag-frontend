import { describe, expect, it } from "vitest";
import type { BarnRolle } from "../../felles/sakvisning-schema.ts";
import { lagEndringsoppsummering } from "./endringsoppsummering-utils.ts";

function lagBarn(overrides: Partial<BarnRolle> = {}): BarnRolle {
    return {
        fodselsnummer: "10987654321",
        type: "BA",
        rolleType: "BA",
        objektnummer: "",
        mottagerErVerge: false,
        ...overrides,
    };
}

describe("lagEndringsoppsummering – advarsel om ufullstendig relasjon", () => {
    it.each([
        { ufullstendige: ["10987654321"], forventet: true },
        { ufullstendige: ["99999999999"], forventet: false },
    ])("barn i listen $ufullstendige gir harUfullstendigRelasjon=$forventet", ({ ufullstendige, forventet }) => {
        const opprinnelige = [lagBarn({ reellMottaker: undefined })];
        const nåværende = [lagBarn({ reellMottaker: "12345678901", reellMottakerType: "barnet_selv" })];

        const [endring] = lagEndringsoppsummering(opprinnelige, nåværende, ufullstendige);

        expect(endring?.harUfullstendigRelasjon).toBe(forventet);
    });
});

describe("🔴 lagEndringsoppsummering – verge", () => {
    it("teller endret verge som endring av reell mottaker", () => {
        const rm = { reellMottaker: "12345678901", reellMottakerType: "samhandler" as const, reellMottakerNavn: "Ola" };
        const opprinnelige = [lagBarn({ ...rm, reellMottakerErVerge: false })];
        const nåværende = [lagBarn({ ...rm, reellMottakerErVerge: true })];

        const [endring] = lagEndringsoppsummering(opprinnelige, nåværende);

        expect(endring).toMatchObject({
            type: "endretReellMottaker",
            tilReellMottakerNavn: "Ola",
            fraReellMottakerErVerge: false,
            tilReellMottakerErVerge: true,
        });
    });

    it.each([true, false])("bevarer fra- og til-verge uten mottakernavn når nytt vergevalg er %s", (erVerge) => {
        const rm = { reellMottaker: genererFnr(), reellMottakerType: "samhandler" as const };
        const endringer = lagEndringsoppsummering(
            [lagBarn({ ...rm, reellMottakerErVerge: !erVerge })],
            [lagBarn({ ...rm, reellMottakerErVerge: erVerge })],
        );
        expect(endringer).toHaveLength(1);
        expect(endringer[0]).toMatchObject({
            type: "endretReellMottaker",
            fraReellMottaker: rm.reellMottaker,
            tilReellMottaker: rm.reellMottaker,
            fraReellMottakerErVerge: !erVerge,
            tilReellMottakerErVerge: erVerge,
            fraReellMottakerNavn: undefined,
            tilReellMottakerNavn: undefined,
        });
    });

    it("bevarer vergeflagget når mottakeren også endres", () => {
        const fraIdent = genererFnr();
        const tilIdent = genererFnr();
        const endringer = lagEndringsoppsummering(
            [lagBarn({ reellMottaker: fraIdent, reellMottakerErVerge: false })],
            [lagBarn({ reellMottaker: tilIdent, reellMottakerErVerge: true })],
        );
        expect(endringer).toHaveLength(1);
        expect(endringer[0]).toMatchObject({
            type: "endretReellMottaker",
            fraReellMottaker: fraIdent,
            tilReellMottaker: tilIdent,
            fraReellMottakerErVerge: false,
            tilReellMottakerErVerge: true,
        });
    });
});

import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";
