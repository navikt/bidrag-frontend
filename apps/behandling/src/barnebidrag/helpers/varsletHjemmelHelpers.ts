import { HjemmelEgetTiltak, type VarsletHjemmel } from "@bidrag/api/BidragBehandlingApiV1";

/**
 * Hjemlene saksbehandler kan varsle om i tillegg til forskotteringsloven § 3.
 * § 3 følger av søknadstypen og skal ikke sendes inn.
 */
export const hjemlerSomKanVarsles: { hjemmel: HjemmelEgetTiltak; tittel: string; beskrivelse: string }[] = [
    {
        hjemmel: HjemmelEgetTiltak.BARNELOVA_PARAGRAF_70_SJETTE_LEDD,
        tittel: "Barnelova § 70 sjette ledd (barnetillegg)",
        beskrivelse: "Bidraget kan settes høyere enn forskuddet i perioder der bidragspliktig mottar barnetillegg.",
    },
    {
        hjemmel: HjemmelEgetTiltak.BARNELOVA_PARAGRAF_75_ANDRE_LEDD,
        tittel: "Barnelova § 75 andre ledd (forholdsmessig fordeling)",
        beskrivelse:
            "Bidraget kan settes høyere enn forskuddet når bidragspliktig ikke har evne til bidragene for alle barna.",
    },
];

/** Måned på formatet yyyy-MM, som er formatet til VarsletHjemmel.gjelderFra. */
export const tilÅrMåned = (dato: Date): string =>
    `${dato.getFullYear()}-${String(dato.getMonth() + 1).padStart(2, "0")}`;

/** Første dag i måneden for en verdi på formatet yyyy-MM. */
export const tilFørsteDagIMåneden = (årMåned: string): string => `${årMåned}-01`;

/** Setter eller erstatter hjemmelen i listen. Rekkefølgen i listen følger hjemlerSomKanVarsles. */
export const medVarsletHjemmel = (
    varsletHjemmel: VarsletHjemmel[],
    hjemmel: HjemmelEgetTiltak,
    gjelderFra: string,
): VarsletHjemmel[] => {
    const andre = varsletHjemmel.filter((varslet) => varslet.hjemmel !== hjemmel);
    return hjemlerSomKanVarsles
        .map((kanVarsles) =>
            kanVarsles.hjemmel === hjemmel
                ? { hjemmel, gjelderFra }
                : andre.find((varslet) => varslet.hjemmel === kanVarsles.hjemmel),
        )
        .filter((varslet): varslet is VarsletHjemmel => varslet !== undefined);
};

export const utenVarsletHjemmel = (varsletHjemmel: VarsletHjemmel[], hjemmel: HjemmelEgetTiltak): VarsletHjemmel[] =>
    varsletHjemmel.filter((varslet) => varslet.hjemmel !== hjemmel);
