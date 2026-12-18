import type { ReellMottakerValg, ReellMottakerValgregel } from "./ReellMottakerValgGruppe";
import type { ReellMottakerSkjemaverdi } from "./reell-mottaker-regler";
import { erAnnenReellMottaker, erPersonSomReellMottaker } from "./reell-mottaker-regler";

type Barn = {
    ident: string;
    navn: string;
};

export function tilReellMottakerValg(verdi: ReellMottakerSkjemaverdi, oppslåttNavn?: string): ReellMottakerValg {
    return {
        type: verdi.reellMottakerType,
        ident: verdi.reellMottaker,
        navn: verdi.reellMottakerNavn ?? oppslåttNavn,
        mottakertype: verdi.reellMottakerType === "barnet_selv" ? "PERSON" : verdi.reellMottakerEntitetstype,
        verge: verdi.reellMottakerErVerge,
    };
}

export function fraReellMottakerValg(valg: ReellMottakerValg): ReellMottakerSkjemaverdi {
    const mottakertype = valg.type === "barnet_selv" ? "PERSON" : valg.mottakertype;
    const kanBevareUkjentVerge = erAnnenReellMottaker(valg.type) && valg.mottakertype === undefined;
    return {
        reellMottakerType: valg.type,
        reellMottaker: valg.ident,
        ...(mottakertype ? { reellMottakerEntitetstype: mottakertype } : {}),
        reellMottakerNavn: valg.navn,
        ...((erPersonSomReellMottaker(valg) || kanBevareUkjentVerge) && valg.verge !== undefined
            ? { reellMottakerErVerge: valg.verge }
            : {}),
    };
}

/** Startvalg når regelen krever reell mottaker. Beholder valget når det allerede oppfyller regelen. */
export function initialiserValg(valg: ReellMottakerValg, regel: ReellMottakerValgregel, barn: Barn): ReellMottakerValg {
    if (regel === "valgfri" || regel === "valgfri-med-barnet-som-standard") {
        return valg;
    }

    if (regel === "kun-samhandler") {
        return valg.type === "samhandler" ? valg : { type: "samhandler" };
    }

    return valg.type ? valg : { type: "barnet_selv", ident: barn.ident, navn: barn.navn };
}

export function standardMottakervalgForBarn(
    barn: Barn,
    regel: ReellMottakerValgregel | undefined,
): ReellMottakerValg | undefined {
    if (regel !== "valgfri-med-barnet-som-standard") return undefined;
    return { type: "barnet_selv", ident: barn.ident, navn: barn.navn };
}

export function barnMedStandardMottaker<T extends Barn>(
    barn: T,
    regel: ReellMottakerValgregel | undefined,
): T & ReellMottakerSkjemaverdi {
    const standard = standardMottakervalgForBarn(barn, regel);
    return standard ? { ...barn, ...fraReellMottakerValg(standard) } : barn;
}

export const MANGLER_REELL_MOTTAKER_MELDING = "Velg eller søk opp en reell mottaker før du legger til.";

export function initialiserReellMottaker(
    verdi: ReellMottakerSkjemaverdi,
    regel: ReellMottakerValgregel,
    barn: Barn,
): ReellMottakerSkjemaverdi {
    const valg = tilReellMottakerValg(verdi);
    const initialisert = initialiserValg(valg, regel, barn);
    return initialisert === valg ? verdi : fraReellMottakerValg(initialisert);
}
