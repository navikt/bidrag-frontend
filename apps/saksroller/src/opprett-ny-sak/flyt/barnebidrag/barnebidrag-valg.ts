import type { ForelderMedRolle } from "../../../api/person.api";
import type { BarnebidragForelderRolle, Barnkurv, BarnMedAlder, PartISaken } from "../../skjema/opprett-sak-schema";

const unikeForeldre = (foreldre: string[]) => [...new Set(foreldre.filter(Boolean))].sort();

export function nullstillUkjenteForeldreUtenBarn(
    roller: BarnebidragForelderRolle[],
    barn: BarnMedAlder[],
    kurver: Barnkurv[],
    låstIdent: string | null,
): BarnebidragForelderRolle[] {
    const harValgtBarnMedUkjentMotpart = kurver.some(
        (kurv) => !kurv.motpart && kurv.barn.some((kurvbarn) => barn.some(({ ident }) => ident === kurvbarn.ident)),
    );
    if (harValgtBarnMedUkjentMotpart) return roller;
    return roller.map((rolle) =>
        rolle.erKjent === false && (!låstIdent || rolle.ident !== låstIdent)
            ? { type: rolle.type, ident: "", navn: "", erKjent: undefined }
            : rolle,
    );
}

export function harMotstridendeForeldre(foreldrePerBarn: ForelderMedRolle[][]): boolean {
    return foreldrePerBarn.some((foreldre, indeks) =>
        foreldrePerBarn.slice(indeks + 1).some((andreForeldre) => {
            const førsteBarnsForeldreIdenter = unikeForeldre(foreldre.map(({ ident }) => ident));
            const andreBarnsForeldreIdenter = unikeForeldre(andreForeldre.map(({ ident }) => ident));
            const minstEttBarnHarToForeldre =
                førsteBarnsForeldreIdenter.length === 2 || andreBarnsForeldreIdenter.length === 2;
            const merEnnToUlikeForeldre =
                unikeForeldre([...førsteBarnsForeldreIdenter, ...andreBarnsForeldreIdenter]).length > 2;
            return (
                (minstEttBarnHarToForeldre && merEnnToUlikeForeldre) ||
                harUlikePersonerISammeForeldrerolle(foreldre, andreForeldre)
            );
        }),
    );
}

export function feilVedUliktAntallForeldre(foreldrePerBarn: ForelderMedRolle[][]): string | undefined {
    const antallForeldre = foreldrePerBarn.map((foreldre) => unikeForeldre(foreldre.map(({ ident }) => ident)).length);
    if (antallForeldre.includes(1) && antallForeldre.includes(2)) {
        return "Barna kan ikke være i samme sak når ett barn har én registrert forelder og et annet har to. Velg enten barn med én eller barn med to registrerte foreldre.";
    }
}

function harUlikePersonerISammeForeldrerolle(foreldre: ForelderMedRolle[], andreForeldre: ForelderMedRolle[]): boolean {
    return foreldre.some(
        ({ ident, forelderrolle }) =>
            !!ident &&
            (forelderrolle === "MOR" || forelderrolle === "FAR" || forelderrolle === "MEDMOR") &&
            andreForeldre.some(
                (annen) => !!annen.ident && annen.forelderrolle === forelderrolle && annen.ident !== ident,
            ),
    );
}

export function utelukkerLåstForelder(foreldre: string[], låstForelder?: string | null): boolean {
    return !!låstForelder && unikeForeldre(foreldre).length >= 2 && !foreldre.includes(låstForelder);
}

export function foreldreEtterBarn(
    roller: BarnebidragForelderRolle[],
    foreldre: string[],
    låstIdent?: string | null,
): BarnebidragForelderRolle[] {
    return roller.map((rolle) =>
        rolle.ident && (rolle.ident === låstIdent || foreldre.includes(rolle.ident))
            ? rolle
            : { type: rolle.type, ident: "", navn: "", erKjent: undefined },
    );
}

export function passerMedForeldre(foreldre: string[], roller: BarnebidragForelderRolle[]): boolean {
    const antallForeldre = unikeForeldre(foreldre).length;
    if (antallForeldre < 2) return true;
    if (antallForeldre === 2 && roller.some((rolle) => rolle.erKjent === false)) return false;
    return roller.every((rolle) => !rolle.erKjent || !rolle.ident || foreldre.includes(rolle.ident));
}

export function beholdBarnEtterForeldrevalg(
    barn: BarnMedAlder[],
    foreldrePerBarn: string[][],
    roller: BarnebidragForelderRolle[],
    låstIdent: string | null,
    erOppfostringsbidrag: boolean,
): BarnMedAlder[] {
    const rollerTilKontroll = erOppfostringsbidrag ? roller.filter(({ type }) => type === "BP") : roller;
    const erPassende = (valgt: BarnMedAlder, indeks: number) =>
        valgt.ident === låstIdent || passerMedForeldre(foreldrePerBarn[indeks] ?? [], rollerTilKontroll);
    return barn.filter(erPassende);
}

export function harLåstStartperson(
    roller: BarnebidragForelderRolle[],
    barn: BarnMedAlder[],
    start: PartISaken | undefined,
    låstIdent: string | null,
): boolean {
    if (!låstIdent) return true;
    if (!start) return false;
    if (start.rolle === "barn_under_18" || start.rolle === "barn_over_18") {
        return barn.some((valgt) => valgt.ident === låstIdent);
    }
    const type = start.rolle === "bidragspliktig" ? "BP" : "BM";
    return roller.some((rolle) => rolle.type === type && rolle.ident === låstIdent && rolle.erKjent === true);
}
