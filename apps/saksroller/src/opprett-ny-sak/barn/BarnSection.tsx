import type { PersonDto } from "@bidrag/api/PersonApi";
import { Alert, InlineMessage, Tag } from "@navikt/ds-react";
import { useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { alderForBarn, tilBarn, validerNyttBarn } from "../../felles/barn/barn-regler";
import { LeggTilBarnSøk, useBarnSøk } from "../../felles/person-søk/BarnSøk";
import type { ReellMottakerRegel } from "../../felles/saksregler";
import { useInnsendingsvisning } from "../skjema/Innsendingsvisning";
import { useOpprettSakStart } from "../skjema/OpprettSakStartContext";
import { type Barnkurv, type BarnMedAlder, BarnMedAlderSchema } from "../skjema/opprett-sak-schema";
import SkjemaSeksjon from "../skjema/SkjemaSeksjon";
import BarnkurvListe from "./BarnkurvListe";
import { useBarnkurverMedSøsken } from "./useBarnkurverMedSøsken";
import { useFjernBarnUtenforKurver } from "./useFjernBarnUtenforKurver";

interface BarnSectionProps<T extends { valgteBarn: BarnMedAlder[] }> {
    form: UseFormReturn<T>;
    barnkurver?: Barnkurv[];
    manuellTittel?: string;
    reellMottakerRegel: ReellMottakerRegel;
    onKurvByttet?: (kurv: Barnkurv | null) => void;
    onBarnValgEndret?: (kurver: Barnkurv[]) => void;
    beskrivelse?: string;
    maksEttBarn?: boolean;
    lasterKurver?: boolean;
    advarsler?: string[];
    onLeggTilBarn?: (person: PersonDto, signal: AbortSignal) => Promise<boolean>;
}

type BarnForm = UseFormReturn<{ valgteBarn: BarnMedAlder[] }>;

export default function BarnSection<T extends { valgteBarn: BarnMedAlder[] }>({
    form,
    barnkurver = [],
    manuellTittel,
    reellMottakerRegel,
    onKurvByttet,
    onBarnValgEndret,
    beskrivelse,
    maksEttBarn = false,
    lasterKurver = false,
    advarsler = [],
    onLeggTilBarn,
}: BarnSectionProps<T>) {
    const barnForm = form as unknown as BarnForm;
    const { visBareFeil } = useInnsendingsvisning();
    const valgteBarn = barnForm.watch("valgteBarn");
    const søsken = useBarnkurverMedSøsken(barnkurver, valgteBarn, !!onLeggTilBarn);
    const synligeBarnkurver = søsken.barnkurver;
    const { låstIdent, partISaken } = useOpprettSakStart();
    const låstStartbarn =
        !!onLeggTilBarn &&
        !!låstIdent &&
        (partISaken?.rolle === "barn_under_18" || partISaken?.rolle === "barn_over_18");
    useFjernBarnUtenforKurver(barnForm, synligeBarnkurver, lasterKurver || søsken.laster, !onLeggTilBarn);

    const [visSøk, setVisSøk] = useState(false);
    const søk = useBarnSøk({
        valider: (person) => {
            const feil = validerNyttBarn(person, {
                identerISaken: barnForm.getValues("valgteBarn").map((barn) => barn.ident),
                identerIForslag: synligeBarnkurver.flatMap((kurv) => kurv.barn.map((barn) => barn.ident)),
            });
            if (feil) throw new Error(feil);
            return alderForBarn(person);
        },
        onLeggTil: async ({ person }, signal) => {
            if (låstStartbarn) return;
            if (onLeggTilBarn) {
                if (!(await onLeggTilBarn(person, signal))) return;
            } else {
                leggTilBarnManuelt(person);
            }
            søk.lukk();
        },
        onLukk: () => setVisSøk(false),
    });

    const leggTilBarnManuelt = (person: PersonDto) => {
        const barnValidation = BarnMedAlderSchema.safeParse({ ...tilBarn(person), manuellLagtTil: true });

        if (!barnValidation.success) {
            throw new Error("Kunne ikke validere barn som ble lagt til manuelt");
        }

        const valgteBarn = maksEttBarn
            ? [barnValidation.data]
            : [...barnForm.getValues("valgteBarn"), barnValidation.data];
        barnForm.setValue("valgteBarn", valgteBarn, {
            shouldValidate: form.formState.isSubmitted,
            shouldDirty: true,
            shouldTouch: true,
        });
    };

    return (
        <SkjemaSeksjon
            tittel="Velg barn saken gjelder for"
            beskrivelse={beskrivelse}
            handling={
                <Tag size="small" variant="info">
                    {valgteBarn.length} valgt
                </Tag>
            }
        >
            {!visBareFeil && søsken.feil && (
                <Alert variant="warning" size="small">
                    Kunne ikke hente foreldre og søsken for barnet. Du kan søke opp barn manuelt.
                </Alert>
            )}
            <BarnkurvListe
                barnkurver={synligeBarnkurver}
                laster={lasterKurver || søsken.laster}
                manuellTittel={manuellTittel}
                form={barnForm}
                reellMottakerRegel={reellMottakerRegel}
                onKurvByttet={onKurvByttet}
                onBarnValgEndret={onBarnValgEndret}
                maksEttBarn={maksEttBarn}
                enSøskenflokk={!!onLeggTilBarn}
            />

            {!låstStartbarn && <LeggTilBarnSøk søk={søk} visSøk={visSøk} onÅpne={() => setVisSøk(true)} />}

            {!visBareFeil &&
                advarsler.map((melding) => (
                    <InlineMessage key={melding} status="warning" size="small">
                        <span className="personinfo">{melding}</span>
                    </InlineMessage>
                ))}

            {valgteBarn.length === 0 && form.formState.errors.valgteBarn && (
                <Alert variant="error" size="small">
                    {String(form.formState.errors.valgteBarn.message ?? "")}
                </Alert>
            )}
        </SkjemaSeksjon>
    );
}
