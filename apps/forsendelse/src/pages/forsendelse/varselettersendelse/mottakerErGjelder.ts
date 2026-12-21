import type { KanoniskPersonidentitet } from "@bidrag/common";

/**
 * Sann når mottaker er samme person som gjelder, også når de er lagret med ulike identer.
 * Før identiteten til gjelder er hentet, eller når oppslaget feiler, sammenlignes identene direkte.
 */
export function mottakerErGjelder(
    gjelderIdent?: string | null,
    mottakerIdent?: string | null,
    gjelder?: KanoniskPersonidentitet | null,
): boolean {
    if (!gjelderIdent || !mottakerIdent) return false;
    if (gjelderIdent === mottakerIdent) return true;
    return !!gjelder && gjelder.inneholder(gjelderIdent) && gjelder.inneholder(mottakerIdent);
}
