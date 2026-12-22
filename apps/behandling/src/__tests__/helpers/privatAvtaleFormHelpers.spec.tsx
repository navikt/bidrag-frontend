import { type PrivatAvtaleDtoV3, Stonadstype } from "@bidrag/api/BidragBehandlingApiV1";
import { describe, expect, it } from "vitest";

import { createInitialValues } from "../../barnebidrag/components/forms/helpers/PrivatAvtaleHelpers";
import { getFomForPrivatAvtale } from "../../barnebidrag/components/forms/privatAvtale/PrivatAvtale";

describe("PrivatAvtaleFormHelpers", () => {
    it("should set fom limit to 1st of next month after birthday if Stonadstype is BIDRAG", () => {
        const fødselsdato = "2019-04-01";
        const expected = new Date("2019-04-01");
        const fom = getFomForPrivatAvtale(Stonadstype.BIDRAG, fødselsdato);
        expect(fom.toLocaleDateString()).equals(expected.toLocaleDateString());
    });

    it("should set fom limit to 1st of January 2012 if Stonadstype is BIDRAG and fødselsdato is before 2012", () => {
        const fødselsdato = "2011-04-01";
        const expected = new Date("2012-01-01");
        const fom = getFomForPrivatAvtale(Stonadstype.BIDRAG, fødselsdato);
        expect(fom.toLocaleDateString()).equals(expected.toLocaleDateString());
    });

    it("should set fom limit to 1st of next month after 18th birthday if Stonadstype is BIDRAG18AAR", () => {
        const fødselsdato = "2002-04-01";
        const expected = new Date("2020-05-01");
        const fom = getFomForPrivatAvtale(Stonadstype.BIDRAG18AAR, fødselsdato);
        expect(fom.toLocaleDateString()).equals(expected.toLocaleDateString());
    });

    it("should set fom limit to 1st of January 2012 if Stonadstype is BIDRAG18AAR and 18th birthday is before 2012", () => {
        const fødselsdato = "1980-04-01";
        const expected = new Date("2012-01-01");
        const fom = getFomForPrivatAvtale(Stonadstype.BIDRAG18AAR, fødselsdato);
        expect(fom.toLocaleDateString()).equals(expected.toLocaleDateString());
    });

    it("forces utlandsbidrag for a private agreement linked to a foreign case", () => {
        const privatAvtale: PrivatAvtaleDtoV3 = {
            søknadsbarn: [],
            andreBarn: {
                manglerBegrunnelse: false,
                barn: [
                    {
                        gjelderBarn: {
                            id: 1,
                            erRevurderingsbarn: false,
                            sortKey: "",
                        },
                        erSakskategoriUtland: true,
                        perioderLøperBidrag: [],
                        privatAvtale: {
                            id: 10,
                            stønadstype: Stonadstype.BIDRAG,
                            gjelderUtland: false,
                            skalIndeksreguleres: true,
                            erSøknadsbarn: false,
                            perioder: [],
                        },
                    },
                ],
            },
        };

        const values = createInitialValues(privatAvtale);

        expect(values.andreBarn[0].gjelderUtland).toBe(true);
        expect(values.andreBarn[0].privatAvtale?.gjelderUtland).toBe(true);
    });
});
