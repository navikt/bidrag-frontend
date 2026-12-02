import type { PersonDto } from "@bidrag/api/PersonApi";
import { beregnAlderForPerson } from "@bidrag/utils/personUtils";
import { useIsMutating } from "@tanstack/react-query";
import { createContext, type PropsWithChildren, useContext, useMemo } from "react";
import { OPPRETT_SAK_MUTATION_KEY } from "../../api/sak.api";
import { tilPartISaken } from "../parter/part-utils";
import type { OpprettSakInngang } from "../start/inngang";
import type { PartISaken, PartRolle } from "./opprett-sak-schema";

export type OpprettSakstype = "BARNEBIDRAG" | "EKTEFELLEBIDRAG" | "OPPFOSTRINGSBIDRAG" | "FARSKAP";
export type Sakskategori = "Nasjonal" | "Utland";
/** Styrer hva som skjer etter innsending og om flyten kan avbrytes. Settes av den som bygger inn flyten. */
export type OpprettSakFlytValg = {
    inngang?: OpprettSakInngang;
    onOpprettet?: (saksnummer: string) => void;
    onAvbryt?: () => void;
    onEndret?: (harEndringer: boolean) => void;
};

/** Sakstype og eventuell person med rolle som skjemaet fylles ut fra. */
export type OpprettSakStart = {
    sakstype: OpprettSakstype;
    medsendtForelder?: { person: PersonDto; rolle: "BP" | "BM" };
} & ({ person: PersonDto; rolle: PartRolle } | { person?: undefined; rolle?: undefined });

type OpprettSakStartContext = OpprettSakFlytValg & {
    startperson?: PersonDto;
    medsendtForelder?: OpprettSakStart["medsendtForelder"];
    partISaken?: PartISaken;
    partISakenAlder: number | null;
    sakstype: OpprettSakstype;
    /** Personen flyten ble åpnet for. Kan ikke endres i skjemaet. */
    låstIdent: string | null;
    kategori?: Sakskategori;
};

const OpprettSakStartContext = createContext<OpprettSakStartContext>({} as OpprettSakStartContext);

function OpprettSakStartProvider({
    children,
    start,
    låstIdent = null,
    kategori,
    inngang,
    onOpprettet,
    onAvbryt,
    onEndret,
}: PropsWithChildren<
    OpprettSakFlytValg & { start: OpprettSakStart; låstIdent?: string | null; kategori?: Sakskategori }
>) {
    const value = useMemo(
        () => ({
            startperson: start.person,
            medsendtForelder: start.medsendtForelder,
            partISaken: start.person && start.rolle ? tilPartISaken(start.person, start.rolle) : undefined,
            partISakenAlder: start.person ? beregnAlderForPerson(start.person) : null,
            sakstype: start.sakstype,
            låstIdent,
            kategori,
            inngang,
            onOpprettet,
            onAvbryt,
            onEndret,
        }),
        [start, låstIdent, kategori, inngang, onOpprettet, onAvbryt, onEndret],
    );

    return <OpprettSakStartContext value={value}>{children}</OpprettSakStartContext>;
}

function useOpprettSakStart() {
    const context = useContext(OpprettSakStartContext);
    if (!context) {
        throw new Error("useOpprettSakStart må brukes innenfor OpprettSakStartProvider");
    }
    return context;
}

/** Om en sak sendes inn nå. Valg som nullstiller skjemaet sperres imens. */
export function useErOppretterSak() {
    return useIsMutating({ mutationKey: OPPRETT_SAK_MUTATION_KEY }) > 0;
}

export { OpprettSakStartProvider, useOpprettSakStart };
