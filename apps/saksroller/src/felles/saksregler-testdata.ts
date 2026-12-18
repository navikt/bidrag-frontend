import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";
import { type SakParter, type Sakstype, validerSak } from "./saksregler";

export const BP = genererFnr();
export const BM = genererFnr();

export function barn(ident: string, felter: Partial<SakParter["barn"][number]> = {}): SakParter["barn"][number] {
    return { ident, erMyndig: false, ...felter };
}

export const BARN = barn(genererFnr());
export const BARN_2 = barn(genererFnr());
export const MYNDIG_BARN = barn(genererFnr(), { erMyndig: true });
export const MYNDIG_BARN_MED_RM = {
    ...MYNDIG_BARN,
    reellMottakerType: "barnet_selv" as const,
    reellMottaker: MYNDIG_BARN.ident,
};
export const BARN_MED_SAMHANDLER = {
    ...BARN,
    reellMottakerType: "samhandler" as const,
    reellMottaker: genererFnr(),
};
export const BARN_MED_REGISTRERT_SAMHANDLER = {
    ...BARN_MED_SAMHANDLER,
    reellMottakerEntitetstype: "SAMHANDLER" as const,
};
export const BARN_MED_REGISTRERT_SAMHANDLER_2 = { ...BARN_MED_REGISTRERT_SAMHANDLER, ident: BARN_2.ident };

export function parter(felter: Partial<SakParter>): SakParter {
    return { bidragsmottakerErUkjent: !felter.bm, barn: [], ...felter };
}

export function meldinger(sakstype: Sakstype, sak: SakParter) {
    return validerSak(sak, sakstype, "opprett").map(({ gjelder, melding }) => `${gjelder}: ${melding}`);
}
