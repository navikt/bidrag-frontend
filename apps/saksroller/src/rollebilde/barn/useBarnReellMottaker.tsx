import { IdentUtils, PersonIdent, SecureLoggerService } from "@bidrag/common";
import { BodyShort } from "@navikt/ds-react";
import { isAxiosError } from "axios";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { useFormContext } from "react-hook-form";
import { useHentPersonData } from "../../api/person.api";
import { useHentSamhandler } from "../../api/samhandler.api";
import { FunnetPersonInnhold } from "../../felles/person/FunnetPersonInfo.tsx";
import { PersonIdentMedHandlinger } from "../../felles/person/PersonInfo.tsx";
import SamhandlerInfo from "../../felles/person/SamhandlerInfo.tsx";
import type { ReellMottakerValg } from "../../felles/reell-mottaker/ReellMottakerValgGruppe.tsx";
import {
    erAnnenReellMottaker,
    erPersonSomReellMottaker,
    erSammeMottakerUtenType,
    erSammeReellMottakerValg,
} from "../../felles/reell-mottaker/reell-mottaker-regler.ts";
import type { BarnRolle, SakRedigeringData } from "../../felles/sakvisning-schema.ts";
import { fjernRolle } from "../endringer/rolle-endringer.ts";
import { useRegistrerÅpenRedigering } from "../RedigeringRegisterContext.tsx";

export function useBarnReellMottaker({
    rolle,
    index,
    closeEditorSignal,
    hentOgNullstillSamhandler,
}: {
    rolle: BarnRolle;
    index: number;
    closeEditorSignal?: number;
    hentOgNullstillSamhandler: (
        barnIndex: number,
        isLeggTilBarn: boolean,
    ) => { ident: string; navn: string; mottakertype: "PERSON" | "SAMHANDLER" } | null;
}) {
    const form = useFormContext<SakRedigeringData>();
    const [åpnetVedSignal, setÅpnetVedSignal] = useState<number | undefined | null>(null);
    const visReellMottaker = åpnetVedSignal === closeEditorSignal;
    const åpneReellMottaker = () => setÅpnetVedSignal(closeEditorSignal);
    const lukkReellMottaker = () => setÅpnetVedSignal(null);
    const mottakerIdent = rolle.reellMottaker?.trim();
    const skalHentePerson =
        mottakerIdent &&
        erAnnenReellMottaker(rolle.reellMottakerType) &&
        !rolle.reellMottakerNavn &&
        !IdentUtils.isSamhandlerId(mottakerIdent) &&
        IdentUtils.isFnr(mottakerIdent);
    const {
        data: personInfo,
        isLoading: lasterPerson,
        error: personoppslagFeil,
    } = useHentPersonData(skalHentePerson ? mottakerIdent : undefined);
    const personoppslagStatus = isAxiosError(personoppslagFeil) ? personoppslagFeil.response?.status : undefined;
    const tekniskPersonoppslagFeil =
        isAxiosError(personoppslagFeil) && (personoppslagStatus === undefined || personoppslagStatus >= 500);
    const manglerTilgangTilNavn = personoppslagStatus === 403;
    const mottakernavnAdvarsel = personoppslagFeil
        ? "Personoppslag feilet"
        : skalHentePerson && !lasterPerson && !personInfo?.visningsnavn
          ? "Fant ikke navn"
          : undefined;

    const skalHenteSamhandler =
        rolle.reellMottakerType === "samhandler" && rolle.reellMottaker?.trim() !== "" && !rolle.reellMottakerNavn;
    const {
        data: samhandlerInfo,
        isLoading: lasterSamhandler,
        error: samhandlerError,
    } = useHentSamhandler(rolle.reellMottaker || "", skalHenteSamhandler);

    useRegistrerÅpenRedigering(`barn-reell-mottaker-${rolle.fodselsnummer || index}`, visReellMottaker);

    const handleEndreReellMottaker = (valg: ReellMottakerValg) => {
        const oppdaterteRoller = [...form.getValues("roller")];
        const currentRolle = { ...oppdaterteRoller[index] } as BarnRolle;
        if (currentRolle.type !== "BA" || currentRolle.fodselsnummer !== rolle.fodselsnummer) return;
        if (
            erSammeReellMottakerValg(valg, {
                type: currentRolle.reellMottakerType,
                ident: currentRolle.reellMottaker,
                mottakertype: currentRolle.reellMottakerEntitetstype,
                verge: currentRolle.reellMottakerErVerge,
            })
        )
            return;
        const erUendretUkjentLegacy = erSammeMottakerUtenType(
            {
                type: currentRolle.reellMottakerType,
                ident: currentRolle.reellMottaker,
                mottakertype: currentRolle.reellMottakerEntitetstype,
                verge: currentRolle.reellMottakerErVerge,
            },
            valg,
        );

        currentRolle.reellMottakerType = valg.type;
        currentRolle.reellMottaker = valg.ident;
        currentRolle.reellMottakerEntitetstype =
            valg.mottakertype ?? (valg.type === "barnet_selv" ? "PERSON" : undefined);
        currentRolle.reellMottakerNavn = valg.navn;

        if (erPersonSomReellMottaker(valg)) {
            currentRolle.reellMottakerErVerge = valg.verge ?? false;
        } else if (!erUendretUkjentLegacy) {
            currentRolle.reellMottakerErVerge = false;
        }

        oppdaterteRoller[index] = currentRolle;
        form.setValue("roller", oppdaterteRoller, { shouldValidate: true });
    };

    useEffect(() => {
        const informasjon = samhandlerInfo;
        if (
            informasjon &&
            informasjon.samhandlerId === rolle.reellMottaker &&
            informasjon.navn &&
            rolle.reellMottakerType === "samhandler" &&
            !rolle.reellMottakerNavn
        ) {
            const oppdaterteRoller = [...(form.getValues("roller") || [])];
            const currentRolle = oppdaterteRoller[index] as BarnRolle;
            if (
                erAnnenReellMottaker(currentRolle.reellMottakerType) &&
                currentRolle.reellMottaker === rolle.reellMottaker &&
                !currentRolle.reellMottakerNavn
            ) {
                currentRolle.reellMottakerNavn = informasjon.navn;
                form.setValue("roller", oppdaterteRoller, { shouldValidate: true });
            }
        }
    }, [
        form,
        index,
        rolle.reellMottaker,
        rolle.reellMottakerEntitetstype,
        rolle.reellMottakerNavn,
        rolle.reellMottakerType,
        samhandlerInfo,
    ]);

    useEffect(() => {
        if (samhandlerError) {
            SecureLoggerService.error(
                "Kunne ikke hente samhandlerinformasjon",
                samhandlerError instanceof Error ? samhandlerError : new Error(String(samhandlerError)),
            );
        }
    }, [samhandlerError]);

    useEffect(() => {
        if (visReellMottaker) {
            const nyData = hentOgNullstillSamhandler(index, false);
            if (nyData) {
                handleEndreReellMottaker({
                    type: nyData.mottakertype === "PERSON" ? "person" : "samhandler",
                    ident: nyData.ident,
                    navn: nyData.navn,
                    mottakertype: nyData.mottakertype,
                });
                lukkReellMottaker();
            }
        }
    }, [index, visReellMottaker, hentOgNullstillSamhandler]);

    const getReellMottakerInfo = (): ReactNode => {
        if (lasterPerson || lasterSamhandler) {
            return "Laster...";
        }
        if (manglerTilgangTilNavn) return "Skjermet";
        if (tekniskPersonoppslagFeil && mottakerIdent) {
            return (
                <PersonIdentMedHandlinger ident={mottakerIdent} visKopieringsknapp visModiaLenke>
                    <PersonIdent ident={mottakerIdent} />
                </PersonIdentMedHandlinger>
            );
        }
        if (mottakernavnAdvarsel) return null;
        if (samhandlerError) {
            return "Feil ved henting av samhandler";
        }
        if (rolle.reellMottaker && rolle.reellMottakerType === "barnet_selv") {
            return "Barnet selv";
        }
        if (erAnnenReellMottaker(rolle.reellMottakerType)) {
            const navn =
                rolle.reellMottakerNavn ??
                personInfo?.visningsnavn ??
                (samhandlerInfo ? (samhandlerInfo.navn ?? "") : undefined);
            return registrertReellMottakerInfo(rolle, navn);
        }
        return "Ikke registrert";
    };

    return {
        visReellMottaker,
        harReellMottaker: Boolean(rolle.reellMottaker),
        reellMottakerNavn: rolle.reellMottakerNavn ?? personInfo?.visningsnavn,
        reellMottakerInfo: getReellMottakerInfo(),
        mottakernavnAdvarsel: manglerTilgangTilNavn ? undefined : mottakernavnAdvarsel,
        handleFjernBarn: () => fjernRolle(form, rolle.fodselsnummer),
        handleÅpneReellMottaker: åpneReellMottaker,
        handleLukkReellMottaker: lukkReellMottaker,
        handleBekreftReellMottaker: (valg: ReellMottakerValg) => {
            handleEndreReellMottaker(valg);
            lukkReellMottaker();
        },
    };
}

function registrertReellMottakerInfo(rolle: BarnRolle, navn: string | undefined): ReactNode {
    if (navn === undefined) return "Ikke registrert";
    if (rolle.reellMottaker && IdentUtils.isSamhandlerId(rolle.reellMottaker)) {
        return <SamhandlerInfo navn={navn} ident={rolle.reellMottaker} />;
    }
    return (
        <FunnetPersonInnhold
            navn={navn}
            ident={rolle.reellMottaker}
            tags={
                rolle.reellMottakerErVerge && (
                    <BodyShort size="small" textColor="subtle">
                        (verge)
                    </BodyShort>
                )
            }
        />
    );
}
