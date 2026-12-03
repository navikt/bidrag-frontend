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

export type ReellMottakerValgregel = "valgfri" | "påkrevd" | "kun-samhandler";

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
    const påkrevd = regel !== "valgfri";
    const kunSamhandlerSomReellMottaker = regel === "kun-samhandler";
    const [error, setError] = useState<string>();
    const [validering, setValidering] = useState<{ melding: string; gjelderBarnet: boolean }>();

    const handleValgChange = (value: string) => {
        if (value === (valg.type ?? "ingen")) return;
        setError(undefined);
        setValidering(undefined);
        onValg(valgForMottaker(value, { ident: barnIdent, navn: barnNavn }));
    };

    const handleVelgReellMottaker = (ident: string, navn?: string, mottakertype?: Mottakertype) => {
        setError(undefined);
        setValidering(undefined);
        const erGjenvalg =
            erAnnenReellMottaker(valg.type) &&
            valg.ident === ident &&
            (valg.mottakertype === undefined || valg.mottakertype === mottakertype);
        const harFunnetManglendeType = valg.mottakertype === undefined && mottakertype !== undefined;

        if (erGjenvalg && harFunnetManglendeType) {
            onValg({
                ...valg,
                type: typeFraMottakertype(mottakertype),
                navn: navn ?? valg.navn,
                mottakertype,
            });
        }
        if (erGjenvalg) return;
        const erBarnet = ident === barnIdent;
        const faktiskMottakertype = erBarnet ? "PERSON" : mottakertype;
        const type = erBarnet ? "barnet_selv" : typeFraMottakertype(faktiskMottakertype);
        const valgt: ReellMottakerValg = {
            type,
            ident,
            navn: erBarnet ? barnNavn : navn,
            mottakertype: faktiskMottakertype,
        };
        if (kunSamhandlerSomReellMottaker && !kanBekrefteReellMottaker(valgt, "kun-samhandler")) {
            setValidering({
                gjelderBarnet: erBarnet,
                melding:
                    faktiskMottakertype === "PERSON"
                        ? "Velg mottakeren med samhandler-ID, ikke personident."
                        : "Søketreffet mangler mottakertype. Søk opp en registrert samhandler på nytt.",
            });
            onValg({ type: "samhandler" });
        } else {
            onValg(valgt);
        }
    };

    return (
        <VStack gap="space-24">
            <Select
                size="small"
                label="Hvem er reell mottaker?"
                value={disabled ? "" : valg.type === "barnet_selv" ? "barnet_selv" : valg.type ? "annen" : "ingen"}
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

            {kunSamhandlerSomReellMottaker && (
                <InlineMessage status={validering?.gjelderBarnet ? "error" : "info"} size="small">
                    {KUN_SAMHANDLER_MELDING}
                </InlineMessage>
            )}

            {validering && (
                <InlineMessage status="error" size="small">
                    {validering.melding}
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

function typeFraMottakertype(mottakertype: Mottakertype | undefined): ReellMottakerValg["type"] {
    if (mottakertype === "PERSON") return "person";
    if (mottakertype === "SAMHANDLER") return "samhandler";
    return undefined;
}

function VergeValg({ barnNavn, valg, disabled, onValg }: Pick<Props, "barnNavn" | "valg" | "disabled" | "onValg">) {
    if (disabled || !erAnnenReellMottaker(valg.type)) return null;
    if (!erPersonSomReellMottaker(valg)) {
        return (
            <InlineMessage status="info" size="small">
                Verge kan registreres når reell mottaker er en person.
            </InlineMessage>
        );
    }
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

function valgForMottaker(value: string, barn: { ident: string; navn: string }): ReellMottakerValg {
    if (value === "ingen") return {};
    if (value === "barnet_selv") return { type: "barnet_selv", ...barn, mottakertype: "PERSON" };
    return { type: "samhandler" };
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
