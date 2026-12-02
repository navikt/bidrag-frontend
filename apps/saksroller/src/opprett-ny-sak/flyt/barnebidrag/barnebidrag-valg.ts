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

export function erHelsøsken(foreldre: string[], andreForeldre: string[]): boolean {
    const første = unikeForeldre(foreldre);
    const andre = unikeForeldre(andreForeldre);
    return første.length === 2 && andre.length === 2 && første.every((ident, indeks) => ident === andre[indeks]);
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
    const kjente = roller.filter((rolle) => rolle.erKjent && rolle.ident).map((rolle) => rolle.ident as string);
    // Ufullstendige registrerte relasjoner kan fortsatt bekreftes for gjeldende foreldrevalg.
    if (unikeForeldre(foreldre).length === 2 && roller.some((rolle) => rolle.erKjent === false)) return false;
    return unikeForeldre(foreldre).length < 2 || kjente.every((ident) => foreldre.includes(ident));
}

export function harEnSøskenflokk(barn: BarnMedAlder[], foreldrePerBarn: string[][]): boolean {
    if (barn.length <= 1) return true;
    const første = foreldrePerBarn[0] ?? [];
    return foreldrePerBarn.length === barn.length && foreldrePerBarn.every((foreldre) => erHelsøsken(første, foreldre));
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
