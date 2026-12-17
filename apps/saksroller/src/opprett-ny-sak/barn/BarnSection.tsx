import type { PersonDto } from "@bidrag/api/PersonApi";
import { Alert, InlineMessage, Tag } from "@navikt/ds-react";
import { useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { alderForBarn, tilBarn, validerNyttBarn } from "../../felles/barn/barn-regler";
import { LeggTilBarnSøk, useBarnSøk } from "../../felles/person-søk/BarnSøk";
import { barnMedStandardMottaker } from "../../felles/reell-mottaker/reell-mottaker-valg";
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
    const valgteBarn = barnForm.watch("valgteBarn");
    const søsken = useBarnkurverMedSøsken(barnkurver, valgteBarn, !!onLeggTilBarn);
    const synligeBarnkurver = søsken.barnkurver;
    const laster = lasterKurver || søsken.laster;
    useFjernBarnUtenforKurver(barnForm, synligeBarnkurver, laster, !onLeggTilBarn);
    const { låstStartbarn, søk, visSøk, åpneSøk } = useLeggTilBarn({
        barnForm,
        synligeBarnkurver,
        maksEttBarn,
        onLeggTilBarn,
        reellMottakerRegel,
    });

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
            <SøskenoppslagFeilet feilet={søsken.feil} />
            <BarnkurvListe
                barnkurver={synligeBarnkurver}
                laster={laster}
                manuellTittel={manuellTittel}
                form={barnForm}
                reellMottakerRegel={reellMottakerRegel}
                onKurvByttet={onKurvByttet}
                onBarnValgEndret={onBarnValgEndret}
                maksEttBarn={maksEttBarn}
                enSøskenflokk={!!onLeggTilBarn}
            />

            {!låstStartbarn && <LeggTilBarnSøk søk={søk} visSøk={visSøk} onÅpne={åpneSøk} />}

            <Advarsler advarsler={advarsler} />
            <ManglerBarnFeil antallValgt={valgteBarn.length} melding={barnForm.formState.errors.valgteBarn?.message} />
        </SkjemaSeksjon>
    );
}

function useLeggTilBarn({
    barnForm,
    synligeBarnkurver,
    maksEttBarn,
    onLeggTilBarn,
    reellMottakerRegel,
}: {
    barnForm: BarnForm;
    synligeBarnkurver: Barnkurv[];
    maksEttBarn: boolean;
    onLeggTilBarn?: BarnSectionProps<{ valgteBarn: BarnMedAlder[] }>["onLeggTilBarn"];
    reellMottakerRegel: ReellMottakerRegel;
}) {
    const { låstIdent, partISaken } = useOpprettSakStart();
    const erBarnSomStartperson = partISaken?.rolle === "barn_under_18" || partISaken?.rolle === "barn_over_18";
    const låstStartbarn = !!onLeggTilBarn && !!låstIdent && erBarnSomStartperson;
    const [visSøk, setVisSøk] = useState(false);

    const leggTilBarnManuelt = (person: PersonDto) => {
        const barnValidation = BarnMedAlderSchema.safeParse({ ...tilBarn(person), manuellLagtTil: true });
        if (!barnValidation.success) {
            throw new Error("Kunne ikke validere barn som ble lagt til manuelt");
        }
        const barn = barnMedStandardMottaker(barnValidation.data, reellMottakerRegel(barnValidation.data.erMyndig));
        const valgteBarn = maksEttBarn ? [barn] : [...barnForm.getValues("valgteBarn"), barn];
        barnForm.setValue("valgteBarn", valgteBarn, {
            shouldValidate: barnForm.formState.isSubmitted,
            shouldDirty: true,
            shouldTouch: true,
        });
    };

    const leggTil = async (person: PersonDto, signal: AbortSignal) => {
        if (!onLeggTilBarn) {
            leggTilBarnManuelt(person);
            return true;
        }
        return onLeggTilBarn(person, signal);
    };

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
            if (await leggTil(person, signal)) søk.lukk();
        },
        onLukk: () => setVisSøk(false),
    });

    return { låstStartbarn, søk, visSøk, åpneSøk: () => setVisSøk(true) };
}

function SøskenoppslagFeilet({ feilet }: { feilet: boolean }) {
    const { visBareFeil } = useInnsendingsvisning();
    if (visBareFeil || !feilet) return null;
    return (
        <Alert variant="warning" size="small">
            Kunne ikke hente foreldre og søsken for barnet. Du kan søke opp barn manuelt.
        </Alert>
    );
}

function Advarsler({ advarsler }: { advarsler: string[] }) {
    const { visBareFeil } = useInnsendingsvisning();
    if (visBareFeil) return null;
    return advarsler.map((melding) => (
        <InlineMessage key={melding} status="warning" size="small">
            <span className="personinfo">{melding}</span>
        </InlineMessage>
    ));
}

function ManglerBarnFeil({ antallValgt, melding }: { antallValgt: number; melding?: string }) {
    if (antallValgt > 0 || melding === undefined) return null;
    return (
        <Alert variant="error" size="small">
            {melding}
        </Alert>
    );
}
