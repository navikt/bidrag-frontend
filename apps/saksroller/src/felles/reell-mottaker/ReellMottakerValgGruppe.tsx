import { TrashIcon } from "@navikt/aksel-icons";
import { Button, InlineMessage, Select, Switch, VStack } from "@navikt/ds-react";

import { useState } from "react";
import type { Mottakertype } from "../../api/samhandler.api";
import FunnetPersonInfo from "../person/FunnetPersonInfo.tsx";
import ReellMottakerSøk from "./ReellMottakerSøk.tsx";
import { erAnnenReellMottaker, erPersonSomReellMottaker, kanBekrefteReellMottaker } from "./reell-mottaker-regler.ts";

export type ReellMottakerValg = {
    type?: "barnet_selv" | "annen" | "person" | "samhandler";
    ident?: string;
    navn?: string;
    mottakertype?: Mottakertype;
    verge?: boolean;
};

export type ReellMottakerValgregel = "valgfri" | "valgfri-med-barnet-som-standard" | "påkrevd" | "kun-samhandler";

const KUN_SAMHANDLER_MELDING =
    "Barnet selv kan ikke velges som reell mottaker i oppfostringsbidrag. Velg en registrert samhandler.";

type Props = {
    barnNavn: string;
    barnIdent: string;
    valg: ReellMottakerValg;
    onValg: (valg: ReellMottakerValg) => void;
    regel: ReellMottakerValgregel;
    feil?: string;
    disabled?: boolean;
};

export default function ReellMottakerValgGruppe({
    barnNavn,
    barnIdent,
    valg,
    onValg,
    regel,
    feil,
    disabled = false,
}: Props) {
    const påkrevd = regel === "påkrevd" || regel === "kun-samhandler";
    const kunSamhandlerSomReellMottaker = regel === "kun-samhandler";
    const [error, setError] = useState<string>();
    const [validering, setValidering] = useState<string>();

    const handleValgChange = (value: string) => {
        if (value === (valg.type ?? "ingen")) return;
        setError(undefined);
        setValidering(undefined);
        onValg(valgForMottaker(value, { ident: barnIdent, navn: barnNavn }));
    };

    const handleVelgReellMottaker = (ident: string, navn?: string, mottakertype?: Mottakertype) => {
        setError(undefined);
        setValidering(undefined);
        if (erGjenvalg(valg, ident, mottakertype)) {
            const oppdatert = medFunnetMottakertype(valg, navn, mottakertype);
            if (oppdatert) onValg(oppdatert);
            return;
        }
        const valgt = nyttMottakervalg(ident, navn, mottakertype, { ident: barnIdent, navn: barnNavn });
        const samhandlerfeil = kunSamhandlerSomReellMottaker ? finnSamhandlerfeil(valgt) : undefined;
        setValidering(samhandlerfeil);
        onValg(samhandlerfeil ? { type: "samhandler" } : valgt);
    };

    return (
        <VStack gap="space-24">
            <Select
                size="small"
                label="Hvem er reell mottaker?"
                value={selectverdi(valg, disabled)}
                onChange={(event) => handleValgChange(event.target.value)}
                error={feil}
                disabled={disabled}
            >
                {disabled && <option value="" disabled />}
                <option value="ingen" disabled={påkrevd}>
                    Bidragsmottaker
                </option>
                <option disabled={kunSamhandlerSomReellMottaker} value="barnet_selv" className="personnavn">
                    {barnNavn} (barnet selv)
                </option>
                <option value="annen">
                    {kunSamhandlerSomReellMottaker ? "Samhandler" : "Annen person eller samhandler"}
                </option>
            </Select>

            {validering && (
                <InlineMessage status="error" size="small">
                    {validering}
                </InlineMessage>
            )}

            {erAnnenReellMottaker(valg.type) && (
                <SamhandlerValg
                    valg={valg}
                    skjulValgt={Boolean(feil || error)}
                    onVelg={handleVelgReellMottaker}
                    onFjern={() => {
                        setError(undefined);
                        setValidering(undefined);
                        onValg({ type: kunSamhandlerSomReellMottaker ? "samhandler" : "person" });
                    }}
                    onError={setError}
                />
            )}

            <VergeValg barnNavn={barnNavn} valg={valg} disabled={disabled} onValg={onValg} />
        </VStack>
    );
}

function valgForMottaker(value: string, barn: { ident: string; navn: string }): ReellMottakerValg {
    if (value === "ingen") return {};
    if (value === "barnet_selv") return { type: "barnet_selv", ...barn, mottakertype: "PERSON" };
    return { type: "samhandler" };
}

function erGjenvalg(valg: ReellMottakerValg, ident: string, mottakertype: Mottakertype | undefined): boolean {
    return (
        erAnnenReellMottaker(valg.type) &&
        valg.ident === ident &&
        (valg.mottakertype === undefined || valg.mottakertype === mottakertype)
    );
}

function medFunnetMottakertype(
    valg: ReellMottakerValg,
    navn: string | undefined,
    mottakertype: Mottakertype | undefined,
): ReellMottakerValg | undefined {
    if (valg.mottakertype !== undefined || mottakertype === undefined) return undefined;
    return { ...valg, type: typeFraMottakertype(mottakertype), navn: navn ?? valg.navn, mottakertype };
}

function nyttMottakervalg(
    ident: string,
    navn: string | undefined,
    mottakertype: Mottakertype | undefined,
    barn: { ident: string; navn: string },
): ReellMottakerValg {
    if (ident === barn.ident) return { type: "barnet_selv", ident, navn: barn.navn, mottakertype: "PERSON" };
    return { type: typeFraMottakertype(mottakertype), ident, navn, mottakertype };
}

function typeFraMottakertype(mottakertype: Mottakertype | undefined): ReellMottakerValg["type"] {
    if (mottakertype === "PERSON") return "person";
    if (mottakertype === "SAMHANDLER") return "samhandler";
    return undefined;
}

function finnSamhandlerfeil(valgt: ReellMottakerValg): string | undefined {
    if (kanBekrefteReellMottaker(valgt, "kun-samhandler")) return undefined;
    if (valgt.type === "barnet_selv") return KUN_SAMHANDLER_MELDING;
    return valgt.mottakertype === "PERSON"
        ? "Velg mottakeren med samhandler-ID, ikke personident."
        : "Søketreffet mangler mottakertype. Søk opp en registrert samhandler på nytt.";
}

function selectverdi(valg: ReellMottakerValg, disabled: boolean): string {
    if (disabled) return "";
    if (valg.type === "barnet_selv") return "barnet_selv";
    return valg.type ? "annen" : "ingen";
}

function SamhandlerValg({
    valg,
    skjulValgt,
    onVelg,
    onFjern,
    onError,
}: {
    valg: ReellMottakerValg;
    skjulValgt: boolean;
    onVelg: (ident: string, navn?: string, mottakertype?: Mottakertype) => void;
    onFjern: () => void;
    onError: (feil: string) => void;
}) {
    return (
        <>
            <ReellMottakerSøk valgtSamhandlerId={valg.ident} onVelg={onVelg} onError={onError} />
            {!skjulValgt && valg.navn && valg.ident && (
                <FunnetPersonInfo
                    navn={valg.navn}
                    ident={valg.ident}
                    handlinger={
                        <Button
                            type="button"
                            size="small"
                            variant="tertiary"
                            icon={<TrashIcon aria-hidden />}
                            aria-label="Fjern reell mottaker"
                            onClick={onFjern}
                        />
                    }
                />
            )}
        </>
    );
}

function VergeValg({ barnNavn, valg, disabled, onValg }: Pick<Props, "barnNavn" | "valg" | "disabled" | "onValg">) {
    if (disabled || !erPersonSomReellMottaker(valg)) return null;
    return (
        <Switch
            size="small"
            checked={valg.verge ?? false}
            onChange={(event) => onValg({ ...valg, verge: event.target.checked })}
        >
            Reell mottaker er verge for <span className="personnavn">{barnNavn}</span>
        </Switch>
    );
}
