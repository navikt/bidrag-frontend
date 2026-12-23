import { createContext, useContext } from "react";

export const InnsendingsvisningContext = createContext({
    visOppsummering: false,
    forsøksnummer: 0,
    visForsøk: () => {},
});
export const useInnsendingsvisning = () => useContext(InnsendingsvisningContext);

type Valg = {
    kategori?: unknown;
    roller?: { type?: unknown; ident?: unknown; erKjent?: unknown; navn?: unknown }[];
    valgteBarn?: {
        ident?: unknown;
        navn?: unknown;
        reellMottakerType?: unknown;
        reellMottaker?: unknown;
        reellMottakerEntitetstype?: unknown;
        reellMottakerErVerge?: unknown;
    }[];
};

export function innsendingsvalgnøkkel(valg: Valg): string {
    return JSON.stringify([
        valg.kategori,
        valg.roller?.map(({ type, ident, erKjent }) => [type, ident, erKjent]),
        valg.valgteBarn?.map(
            ({ ident, reellMottakerType, reellMottaker, reellMottakerEntitetstype, reellMottakerErVerge }) => [
                ident,
                reellMottakerType,
                reellMottaker,
                reellMottakerEntitetstype,
                reellMottakerErVerge,
            ],
        ),
    ]);
}
