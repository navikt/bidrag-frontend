import type { z } from "zod";
import type { ReellMottakerFelterSchema } from "../sakvisning-schema";
import type { ReellMottakerValg, ReellMottakerValgregel } from "./ReellMottakerValgGruppe";

export type ReellMottakerSkjemaverdi = z.infer<typeof ReellMottakerFelterSchema>;

export type ReellMottakerValideringsgrunn = "ukjent-bidragsmottaker" | "alltid";

export type ReellMottakerFeil = {
    felt: "reellMottakerType" | "reellMottaker" | "reellMottakerEntitetstype";
    melding: string;
};

export type ReellMottakerSammenligning = {
    type?: string;
    ident?: string;
    mottakertype?: ReellMottakerValg["mottakertype"];
    verge?: boolean;
};

export function erAnnenReellMottaker(type: ReellMottakerValg["type"]): boolean {
    return type === "annen" || type === "person" || type === "samhandler";
}

export function erSammeReellMottakerValg(valg: ReellMottakerValg, gjeldende: ReellMottakerValg): boolean {
    return (
        valg.type === gjeldende.type &&
        valg.ident === gjeldende.ident &&
        (valg.verge ?? false) === (gjeldende.verge ?? false) &&
        (gjeldende.mottakertype === undefined || valg.mottakertype === gjeldende.mottakertype)
    );
}

/** Verge kan bare registreres når reell mottaker er en annen person enn barnet, som i Bisys. */
export function erPersonSomReellMottaker(valg: ReellMottakerValg): boolean {
    return valg.type === "person" && Boolean(valg.ident);
}

export function kanBekrefteReellMottaker(
    valg: ReellMottakerValg,
    regel: ReellMottakerValgregel | undefined,
    tillatUendretLagretMottaker = false,
): boolean {
    if (regel === "kun-samhandler") {
        return (
            (valg.type === "samhandler" && Boolean(valg.ident?.trim()) && valg.mottakertype === "SAMHANDLER") ||
            (tillatUendretLagretMottaker && erAnnenReellMottaker(valg.type) && Boolean(valg.ident?.trim()))
        );
    }
    if (erAnnenReellMottaker(valg.type)) {
        return Boolean(valg.ident);
    }
    const påkrevd = regel === "påkrevd";
    return !påkrevd || (valg.type === "barnet_selv" && Boolean(valg.ident));
}

const PÅKREVD_MELDING: Record<ReellMottakerValideringsgrunn, string> = {
    "ukjent-bidragsmottaker": "Reell mottaker må registreres når bidragsmottaker er ukjent",
    alltid: "Reell mottaker må registreres for hvert barn",
};

export function validerReellMottaker(
    verdi: ReellMottakerSkjemaverdi,
    grunn: ReellMottakerValideringsgrunn | null,
    tillatUendretLagretMottaker = false,
    barnIdent?: string,
): ReellMottakerFeil[] {
    return [
        ...feilForSamhandlermerking(verdi),
        ...feilForBarnetsIdent(verdi, barnIdent),
        ...feilForUfullstendigMottakervalg(verdi),
        ...(grunn ? feilForPåkrevdMottaker(verdi, grunn, tillatUendretLagretMottaker) : []),
    ];
}

function feilForSamhandlermerking(verdi: ReellMottakerSkjemaverdi): ReellMottakerFeil[] {
    if (!erBarnetFeilaktigMerketSamhandler(verdi)) return [];
    return [{ felt: "reellMottakerEntitetstype", melding: "Barnet selv kan ikke ha mottakertype samhandler" }];
}

function erBarnetFeilaktigMerketSamhandler(verdi: ReellMottakerSkjemaverdi): boolean {
    return verdi.reellMottakerType === "barnet_selv" && verdi.reellMottakerEntitetstype === "SAMHANDLER";
}

function feilForBarnetsIdent(verdi: ReellMottakerSkjemaverdi, barnIdent?: string): ReellMottakerFeil[] {
    const barnetsIdent = barnIdent?.trim();
    if (!barnetsIdent) return [];
    const reellMottakerIdent = verdi.reellMottaker?.trim();
    if (verdi.reellMottakerType === "barnet_selv" && reellMottakerIdent !== barnetsIdent) {
        return [
            { felt: "reellMottaker", melding: "Når barnet selv er reell mottaker, må barnets identitet være valgt" },
        ];
    }
    if (erAnnenReellMottaker(verdi.reellMottakerType) && reellMottakerIdent === barnetsIdent) {
        return [{ felt: "reellMottaker", melding: "Barnet kan ikke velges som sin egen reelle mottaker" }];
    }
    return [];
}

function feilForUfullstendigMottakervalg(verdi: ReellMottakerSkjemaverdi): ReellMottakerFeil[] {
    if (!erAnnenReellMottaker(verdi.reellMottakerType) || verdi.reellMottaker?.trim()) return [];
    return [{ felt: "reellMottaker", melding: "Du må registrere reell mottaker" }];
}

function feilForPåkrevdMottaker(
    verdi: ReellMottakerSkjemaverdi,
    grunn: ReellMottakerValideringsgrunn,
    tillatUendretLagretMottaker: boolean,
): ReellMottakerFeil[] {
    const feil: ReellMottakerFeil[] = [];
    const harIdent = Boolean(verdi.reellMottaker?.trim());
    if (!verdi.reellMottakerType) {
        feil.push({ felt: "reellMottakerType", melding: PÅKREVD_MELDING[grunn] });
    }
    const måVæreSamhandler = grunn === "alltid" && harIdent && !erBarnetFeilaktigMerketSamhandler(verdi);
    if (måVæreSamhandler && !erRegistrertSamhandler(verdi, tillatUendretLagretMottaker)) {
        feil.push({ felt: "reellMottakerEntitetstype", melding: "Reell mottaker må være en registrert samhandler" });
    }
    return feil;
}

function erRegistrertSamhandler(verdi: ReellMottakerSkjemaverdi, tillatUendretLagretMottaker: boolean): boolean {
    return kanBekrefteReellMottaker(
        {
            type: verdi.reellMottakerType,
            ident: verdi.reellMottaker,
            mottakertype: verdi.reellMottakerType === "barnet_selv" ? "PERSON" : verdi.reellMottakerEntitetstype,
        },
        "kun-samhandler",
        tillatUendretLagretMottaker,
    );
}

export function erSammeMottakerUtenType(
    current: ReellMottakerSammenligning,
    original: ReellMottakerSammenligning,
): boolean {
    return (
        current.type === original.type &&
        erAnnenReellMottaker(current.type as ReellMottakerValg["type"]) &&
        Boolean(current.ident?.trim()) &&
        current.ident === original.ident &&
        current.mottakertype === undefined &&
        original.mottakertype === undefined
    );
}

export function erUendretMottakerUtenType(
    current: ReellMottakerSammenligning,
    original: ReellMottakerSammenligning,
): boolean {
    return erSammeMottakerUtenType(current, original) && (current.verge ?? false) === (original.verge ?? false);
}
