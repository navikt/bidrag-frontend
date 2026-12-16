import { TrashIcon } from "@navikt/aksel-icons";
import { Box, Button, ErrorMessage, Tag, VStack } from "@navikt/ds-react";
import { type DeepPartial, useFormContext } from "react-hook-form";
import { BarnKortInnhold } from "../../felles/person/BarnKort.tsx";
import { KortRamme } from "../../felles/person/PersonRolleKort.tsx";
import type { ReellMottakerValg } from "../../felles/reell-mottaker/ReellMottakerValgGruppe.tsx";
import { tilReellMottakerValg } from "../../felles/reell-mottaker/reell-mottaker-valg.ts";
import { reellMottakerRegel, type Sakstype } from "../../felles/saksregler.ts";
import type { BarnRolle, SakRedigeringData } from "../../felles/sakvisning-schema.ts";
import RollehistorikkVisning from "../RollehistorikkVisning.tsx";
import ReellMottakerRad from "./ReellMottakerRad.tsx";
import ReellMottakerVelger from "./ReellMottakerVelger.tsx";
import { useBarnReellMottaker } from "./useBarnReellMottaker.tsx";

interface BarnVisningProps {
    rolle: BarnRolle;
    index: number;
    erNyttBarn?: boolean;
    hentOgNullstillSamhandler: (
        barnIndex: number,
        isLeggTilBarn: boolean,
    ) => { ident: string; navn: string; mottakertype: "PERSON" | "SAMHANDLER" } | null;
    closeEditorSignal?: number;
    sakstype: Sakstype;
}

type OpprinneligRolle = DeepPartial<SakRedigeringData>["roller"];

const REELL_MOTTAKER_TYPER: ReadonlyArray<ReellMottakerValg["type"]> = ["barnet_selv", "annen", "person", "samhandler"];

export default function BarnVisning({
    rolle,
    index,
    erNyttBarn,
    hentOgNullstillSamhandler,
    closeEditorSignal,
    sakstype,
}: BarnVisningProps) {
    const form = useFormContext<SakRedigeringData>();
    const {
        visReellMottaker,
        harReellMottaker,
        reellMottakerNavn,
        reellMottakerInfo,
        mottakernavnAdvarsel,
        handleFjernBarn,
        handleÅpneReellMottaker,
        handleLukkReellMottaker,
        handleBekreftReellMottaker,
    } = useBarnReellMottaker({ rolle, index, closeEditorSignal, hentOgNullstillSamhandler });
    const reellMottakerFeil = form.formState.errors.roller?.[index]?.reellMottaker?.message;
    const opprinneligValg = erNyttBarn
        ? undefined
        : finnOpprinneligValg(form.formState.defaultValues?.roller, rolle.fodselsnummer);

    return (
        <KortRamme>
            <VStack gap={"space-16"}>
                <BarnKortInnhold
                    barn={{
                        ident: rolle.fodselsnummer,
                        navn: rolle.navn,
                        fødselsdato: rolle.fødselsdato,
                        alder: rolle.alder,
                        erMyndig: rolle.erMyndig,
                        diskresjonskode: rolle.diskresjonskode,
                    }}
                    tags={
                        erNyttBarn && (
                            <Tag variant="strong" data-color="meta-purple" size="xsmall">
                                Ny
                            </Tag>
                        )
                    }
                    headingActions={erNyttBarn && <FjernBarnHandling onFjern={handleFjernBarn} />}
                >
                    {!visReellMottaker && (
                        <>
                            <ReellMottakerRad
                                harReellMottaker={harReellMottaker}
                                reellMottakerInfo={reellMottakerInfo}
                                mottakernavnAdvarsel={mottakernavnAdvarsel}
                                onEndre={handleÅpneReellMottaker}
                                onLeggTil={handleÅpneReellMottaker}
                            />
                            <ReellMottakerFeil melding={reellMottakerFeil} />
                        </>
                    )}
                </BarnKortInnhold>

                {visReellMottaker && (
                    <ReellMottakerVelger
                        barnNavn={rolle.navn || "Barnet"}
                        barnIdent={rolle.fodselsnummer}
                        verdi={tilReellMottakerValg(rolle, reellMottakerNavn)}
                        opprinneligValg={opprinneligValg}
                        onAvbryt={handleLukkReellMottaker}
                        onBekreft={handleBekreftReellMottaker}
                        regel={reellMottakerRegel(sakstype)(rolle.erMyndig ?? false) ?? "valgfri"}
                    />
                )}
                <RollehistorikkVisning
                    rollehistorikk={rolle.rollehistorikk}
                    rolle={rolle}
                    saksnummer={form.getValues("saksnummer")}
                />
            </VStack>
        </KortRamme>
    );
}

function finnOpprinneligValg(
    roller: OpprinneligRolle,
    fodselsnummer: string | undefined,
): { barnIdent: string; valg: ReellMottakerValg } | undefined {
    const barn = roller?.find((original) => original?.type === "BA" && original.fodselsnummer === fodselsnummer);
    if (!barn) return undefined;
    return {
        barnIdent: barn.fodselsnummer ?? "",
        valg: {
            type: tilReellMottakerType(barn.reellMottakerType),
            ident: barn.reellMottaker ?? barn.reellMottager,
            navn: barn.reellMottakerNavn,
            mottakertype: barn.reellMottakerEntitetstype,
            verge: barn.reellMottakerErVerge,
        },
    };
}

function tilReellMottakerType(type: string | undefined): ReellMottakerValg["type"] {
    return REELL_MOTTAKER_TYPER.find((gyldig) => gyldig === type);
}

function FjernBarnHandling({ onFjern }: { onFjern: () => void }) {
    return (
        <Button
            type="button"
            variant="tertiary"
            size="small"
            icon={<TrashIcon aria-hidden />}
            aria-label="Fjern barn"
            onClick={onFjern}
        />
    );
}

function ReellMottakerFeil({ melding }: { melding?: string }) {
    if (!melding) return null;
    return (
        <Box asChild marginBlock="space-8 space-0">
            <ErrorMessage size="small">{melding}</ErrorMessage>
        </Box>
    );
}
