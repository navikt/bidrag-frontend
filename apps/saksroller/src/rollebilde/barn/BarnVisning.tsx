import { TrashIcon } from "@navikt/aksel-icons";
import { Box, Button, ErrorMessage, Tag, VStack } from "@navikt/ds-react";
import { useFormContext } from "react-hook-form";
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
        reellMottakerInfo,
        handleFjernBarn,
        handleÅpneReellMottaker,
        handleLukkReellMottaker,
        handleBekreftReellMottaker,
    } = useBarnReellMottaker({ rolle, index, closeEditorSignal, hentOgNullstillSamhandler });
    const reellMottakerFeil = form.formState.errors.roller?.[index]?.reellMottaker?.message;
    const opprinneligBarn = !erNyttBarn
        ? form.formState.defaultValues?.roller?.find(
              (original) => original?.type === "BA" && original.fodselsnummer === rolle.fodselsnummer,
          )
        : undefined;
    const opprinneligValg: { barnIdent: string; valg: ReellMottakerValg } | undefined = opprinneligBarn
        ? {
              barnIdent: opprinneligBarn.fodselsnummer ?? "",
              valg: {
                  type:
                      opprinneligBarn.reellMottakerType === "barnet_selv" ||
                      opprinneligBarn.reellMottakerType === "annen" ||
                      opprinneligBarn.reellMottakerType === "person" ||
                      opprinneligBarn.reellMottakerType === "samhandler"
                          ? opprinneligBarn.reellMottakerType
                          : undefined,
                  ident: opprinneligBarn.reellMottaker ?? opprinneligBarn.reellMottager,
                  navn: opprinneligBarn.reellMottakerNavn,
                  mottakertype: opprinneligBarn.reellMottakerEntitetstype,
                  verge: opprinneligBarn.reellMottakerErVerge,
              },
          }
        : undefined;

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
                        verdi={tilReellMottakerValg(rolle)}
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
