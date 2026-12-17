import { describe, expect, it } from "vitest";
import { finnSaksadvarsler, reellMottakerRegel } from "../../../felles/saksregler";
import {
    BARN,
    BARN_MED_REGISTRERT_SAMHANDLER,
    BARN_MED_REGISTRERT_SAMHANDLER_2,
    BARN_MED_SAMHANDLER,
    BP,
    meldinger,
    parter,
} from "../../../felles/saksregler-testdata";

describe("regler for oppfostringsbidrag ved opprettelse", () => {
    it.each([
        {
            beskrivelse: "BP og barn med samhandler",
            sak: parter({ bp: BP, barn: [BARN_MED_REGISTRERT_SAMHANDLER] }),
            forventet: [],
        },
        {
            beskrivelse: "barn uten RM",
            sak: parter({ bp: BP, barn: [BARN] }),
            forventet: ["barn: Reell mottaker må registreres for hvert barn"],
        },
        {
            beskrivelse: "to barn",
            sak: parter({ bp: BP, barn: [BARN_MED_REGISTRERT_SAMHANDLER, BARN_MED_REGISTRERT_SAMHANDLER_2] }),
            forventet: ["barnliste: En oppfostringsbidragssak kan bare gjelde ett barn."],
        },
        { beskrivelse: "uten BP og barn", sak: parter({}), forventet: ["BP: Du må registrere bidragspliktig"] },
    ])("$beskrivelse", ({ sak, forventet }) => {
        expect(meldinger("Oppfostringsbidrag", sak)).toEqual(forventet);
    });

    it.each([
        { mottakertype: "PERSON" as const, beskrivelse: "person" },
        { mottakertype: undefined, beskrivelse: "ukjent mottakertype" },
    ])("avviser $beskrivelse som reell mottaker", ({ mottakertype }) => {
        const barnMedMottakertype = {
            ...BARN_MED_SAMHANDLER,
            ...(mottakertype ? { reellMottakerEntitetstype: mottakertype } : {}),
        };
        expect(meldinger("Oppfostringsbidrag", parter({ bp: BP, barn: [barnMedMottakertype] }))).toEqual([
            "barn: Reell mottaker må være en registrert samhandler",
        ]);
    });

    it("gir advarsel når saken opprettes uten barn", () => {
        expect(
            finnSaksadvarsler(parter({ bp: BP }), "Oppfostringsbidrag", "opprett").map((advarsel) => advarsel.melding),
        ).toEqual(["Du har ikke valgt barn. Saken blir opprettet uten barn."]);
    });

    it.each([false, true])("krever samhandler som reell mottaker, myndig=%s", (erMyndig) => {
        expect(reellMottakerRegel("Oppfostringsbidrag")(erMyndig)).toBe("kun-samhandler");
    });
});
