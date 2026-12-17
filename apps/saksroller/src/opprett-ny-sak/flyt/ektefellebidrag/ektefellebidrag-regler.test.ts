import { describe, expect, it } from "vitest";
import { reellMottakerRegel } from "../../../felles/saksregler";
import { BM, BP, meldinger, parter } from "../../../felles/saksregler-testdata";

describe("regler for ektefellebidrag ved opprettelse", () => {
    it("godtar BP og BM", () => {
        expect(meldinger("Ektefellebidrag", parter({ bp: BP, bm: BM }))).toEqual([]);
    });

    it("krever BM når BP er kjent", () => {
        expect(meldinger("Ektefellebidrag", parter({ bp: BP }))).toEqual(["BM: Du må registrere bidragsmottaker"]);
    });

    it("har ingen regel for reell mottaker", () => {
        expect(reellMottakerRegel("Ektefellebidrag")(true)).toBeUndefined();
    });
});
