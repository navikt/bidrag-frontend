import { PersonPencilIcon } from "@navikt/aksel-icons";
import { Button } from "@navikt/ds-react";
import { useState } from "react";

import RedigeringsRamme from "../../felles/RedigeringsRamme.tsx";
import ReellMottakerValgGruppe, {
    type ReellMottakerValg,
    type ReellMottakerValgregel,
} from "../../felles/reell-mottaker/ReellMottakerValgGruppe.tsx";
import {
    erSammeReellMottakerValg,
    erUendretMottakerUtenType,
    kanBekrefteReellMottaker,
} from "../../felles/reell-mottaker/reell-mottaker-regler.ts";
import { initialiserValg, MANGLER_REELL_MOTTAKER_MELDING } from "../../felles/reell-mottaker/reell-mottaker-valg.ts";

interface ReellMottakerVelgerProps {
    barnNavn: string;
    barnIdent?: string;
    verdi: ReellMottakerValg;
    opprinneligValg?: { barnIdent: string; valg: ReellMottakerValg };
    onAvbryt: () => void;
    onBekreft: (verdi: ReellMottakerValg) => void;
    regel: ReellMottakerValgregel;
}

export default function ReellMottakerVelger({
    barnNavn,
    barnIdent,
    verdi,
    opprinneligValg,
    onAvbryt,
    onBekreft,
    regel,
}: ReellMottakerVelgerProps) {
    const [valideringsfeil, setValideringsfeil] = useState<string | undefined>();
    // Utkast, slik at endringsoppsummeringen først oppdateres ved bekreftelse.
    const [utkast, setUtkast] = useState<ReellMottakerValg>(() =>
        initialiserValg(verdi, regel, { ident: barnIdent ?? "", navn: barnNavn }),
    );
    const utkastForVisning =
        utkast.ident && utkast.ident === verdi.ident && !utkast.navn && verdi.navn
            ? { ...utkast, navn: verdi.navn }
            : utkast;

    const handleBekreft = () => {
        if (erSammeReellMottakerValg(utkast, verdi)) {
            onAvbryt();
            return;
        }
        if (!kanBekrefteReellMottaker(utkast, regel, erUendretUkjentLegacyValg(utkast, opprinneligValg, barnIdent))) {
            setValideringsfeil(MANGLER_REELL_MOTTAKER_MELDING);
            return;
        }
        setValideringsfeil(undefined);
        onBekreft(utkast);
    };

    const handleValg = (nyttValg: ReellMottakerValg) => {
        setUtkast(nyttValg);
        setValideringsfeil(undefined);
    };

    return (
        <RedigeringsRamme
            tittel="Endre reell mottaker av barnebidraget"
            ikon={<PersonPencilIcon aria-hidden />}
            onAvbryt={onAvbryt}
            actions={
                <>
                    <Button type="button" size="small" onClick={handleBekreft}>
                        Legg til
                    </Button>
                    <Button type="button" size="small" variant="secondary" onClick={onAvbryt}>
                        Avbryt
                    </Button>
                </>
            }
        >
            <ReellMottakerValgGruppe
                barnNavn={barnNavn}
                barnIdent={barnIdent ?? ""}
                valg={utkastForVisning}
                onValg={handleValg}
                regel={regel}
                feil={valideringsfeil}
            />
        </RedigeringsRamme>
    );
}

function erUendretUkjentLegacyValg(
    valg: ReellMottakerValg,
    opprinneligValg: ReellMottakerVelgerProps["opprinneligValg"],
    barnIdent?: string,
): boolean {
    const original = opprinneligValg?.valg;
    return Boolean(
        opprinneligValg &&
            opprinneligValg.barnIdent === barnIdent &&
            original &&
            erUendretMottakerUtenType(valg, original),
    );
}
