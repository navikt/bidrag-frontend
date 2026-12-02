import { useState } from "react";

export type Bekreftelse = ReturnType<typeof useBekreftelse>;

/**
 * Bekreftelser beholdes bare for kombinasjonene som fortsatt inngår i gjeldende valg.
 */
export function useBekreftelse(identer: string[]) {
    const nøkkel = JSON.stringify([...new Set(identer)].sort());
    const [valg, setValg] = useState({ nøkkel, bekreftede: new Set<string>() });
    const [harForsøktUtenBekreftelse, setHarForsøktUtenBekreftelse] = useState(false);
    const bekreftedeIdenter =
        valg.nøkkel === nøkkel ? valg.bekreftede : new Set(identer.filter((ident) => valg.bekreftede.has(ident)));
    if (valg.nøkkel !== nøkkel) {
        setValg({ nøkkel, bekreftede: bekreftedeIdenter });
    }
    const ubekreftede = identer.filter((ident) => !bekreftedeIdenter.has(ident));
    const bekreftet = ubekreftede.length === 0;

    return {
        måBekrefte: identer.length > 0,
        bekreftet,
        visFeil: harForsøktUtenBekreftelse && !bekreftet,
        settBekreftet: (verdi: boolean) => {
            if (verdi) setHarForsøktUtenBekreftelse(false);
            setValg(() => {
                const neste = new Set(bekreftedeIdenter);
                for (const ident of identer) {
                    if (verdi) neste.add(ident);
                    else neste.delete(ident);
                }
                return { nøkkel, bekreftede: neste };
            });
        },
        bekreftetEllerVisFeil: () => {
            if (!bekreftet) setHarForsøktUtenBekreftelse(true);
            return bekreftet;
        },
    };
}
