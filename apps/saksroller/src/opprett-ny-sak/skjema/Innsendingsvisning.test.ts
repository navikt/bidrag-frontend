import { describe, expect, it } from "vitest";
import { innsendingsvalgnøkkel } from "./Innsendingsvisning";

const valg = {
    kategori: "Nasjonal",
    roller: [{ type: "BP", ident: "far", navn: "Far", erKjent: true }],
    valgteBarn: [
        {
            ident: "barn",
            navn: "Barn",
            reellMottakerType: "samhandler",
            reellMottaker: "mottaker",
            reellMottakerErVerge: false,
        },
    ],
};
describe("innsendingsvisning følger skjemavalg, ikke bakgrunnsopplysninger", () => {
    it("beholder samme nøkkel når et oppslag bare oppdaterer navn", () => {
        expect(
            innsendingsvalgnøkkel({
                ...valg,
                roller: [{ ...valg.roller[0], navn: "Oppdatert navn" }],
                valgteBarn: [{ ...valg.valgteBarn[0], navn: "Oppdatert barn" }],
            }),
        ).toBe(innsendingsvalgnøkkel(valg));
    });
    it("endrer nøkkelen når kategori, forelder eller barnevalg endres", () => {
        expect(innsendingsvalgnøkkel({ ...valg, kategori: "Utland" })).not.toBe(innsendingsvalgnøkkel(valg));
        expect(innsendingsvalgnøkkel({ ...valg, roller: [] })).not.toBe(innsendingsvalgnøkkel(valg));
        expect(innsendingsvalgnøkkel({ ...valg, valgteBarn: [] })).not.toBe(innsendingsvalgnøkkel(valg));
    });
    it("endrer nøkkelen når mottaker eller verge endres", () => {
        expect(
            innsendingsvalgnøkkel({ ...valg, valgteBarn: [{ ...valg.valgteBarn[0], reellMottaker: "annen" }] }),
        ).not.toBe(innsendingsvalgnøkkel(valg));
        expect(
            innsendingsvalgnøkkel({ ...valg, valgteBarn: [{ ...valg.valgteBarn[0], reellMottakerErVerge: true }] }),
        ).not.toBe(innsendingsvalgnøkkel(valg));
    });
});
