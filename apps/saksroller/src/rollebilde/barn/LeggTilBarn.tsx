import type { PersonDto } from "@bidrag/api/PersonApi";
import { BodyLong, Button, Heading, VStack } from "@navikt/ds-react";
import { useState } from "react";
import { useFormContext } from "react-hook-form";
import { alderForBarn, validerNyttBarn } from "../../felles/barn/barn-regler.ts";
import { type SammePerson, useSammePersonMedStatus } from "../../felles/person/useSammePerson.ts";
import { BarnPersonInfo, LeggTilBarnSøk, useBarnSøk } from "../../felles/person-søk/BarnSøk.tsx";
import ReellMottakerValgGruppe, {
    type ReellMottakerValg,
    type ReellMottakerValgregel,
} from "../../felles/reell-mottaker/ReellMottakerValgGruppe.tsx";
import { kanBekrefteReellMottaker } from "../../felles/reell-mottaker/reell-mottaker-regler.ts";
import {
    fraReellMottakerValg,
    initialiserValg,
    MANGLER_REELL_MOTTAKER_MELDING,
    standardMottakervalgForBarn,
} from "../../felles/reell-mottaker/reell-mottaker-valg.ts";
import { MYNDYG_BARN_ALDER, reellMottakerRegel, type Sakstype } from "../../felles/saksregler.ts";
import type { SakRedigeringData } from "../../felles/sakvisning-schema.ts";
import { useRegistrerÅpenRedigering } from "../RedigeringRegisterContext.tsx";
import { lagBarnRolle } from "./legg-til-barn-utils.ts";

interface LeggTilBarnProps {
    søsken?: PersonDto[];
    sakstype: Sakstype;
    visSøk: boolean;
    setVisSøk: (visSøk: boolean) => void;
}

type BarnReellMottakerValg = {
    barnIdent: string;
    valg: ReellMottakerValg;
};

type BarnReellMottakerFeil = {
    barnIdent: string;
    melding: string;
};

export default function LeggTilBarn({ søsken = [], sakstype, visSøk, setVisSøk }: LeggTilBarnProps) {
    const [valgtReellMottaker, setValgtReellMottaker] = useState<BarnReellMottakerValg>();
    const [reellMottakerFeil, setReellMottakerFeil] = useState<BarnReellMottakerFeil>();

    useRegistrerÅpenRedigering("legg-til-barn", visSøk);

    const form = useFormContext<SakRedigeringData>();
    const roller = form.watch("roller") || [];

    // Identen som er søkt opp, og søsknene, hentes også. Et oppslag på den nye identen gir alle identene til personen,
    // også når oppslaget på identen som er lagret i saken, fortsatt gir de gamle identene fra cache.
    const [søktIdent, setSøktIdent] = useState<string>();
    const { sammePerson: sammePersonISaken, laster: lasterIdenter } = useSammePersonMedStatus([
        ...roller.map((rolle) => rolle.fodselsnummer),
        ...søsken.map((søskenBarn) => søskenBarn.ident),
    ]);
    const { sammePerson: sammePersonSøkt, laster: lasterSøktIdent } = useSammePersonMedStatus([søktIdent]);
    const sammePerson: SammePerson = (lagretIdent, annenIdent) =>
        sammePersonISaken(lagretIdent, annenIdent) || sammePersonSøkt(lagretIdent, annenIdent);
    // Uten identene kan et barn som allerede er i saken på en tidligere ident, bli lagt til på nytt.
    const tilgjengeligeSøsken = lasterIdenter
        ? []
        : søsken
              .filter((søskenBarn) => !roller.some((rolle) => sammePerson(rolle.fodselsnummer, søskenBarn.ident)))
              .sort((a, b) => alderForBarn(b) - alderForBarn(a));

    const finnValideringsfeil = (person: PersonDto) =>
        lasterIdenter || (person.ident === søktIdent && lasterSøktIdent)
            ? "Henter identene til personene i saken. Prøv igjen om litt."
            : validerNyttBarn(person, { identerISaken: roller.map((rolle) => rolle.fodselsnummer), sammePerson });

    const finnReellMottakerValgregel = (person: PersonDto): ReellMottakerValgregel | undefined =>
        reellMottakerRegel(sakstype)(alderForBarn(person) >= MYNDYG_BARN_ALDER);

    const søk = useBarnSøk({
        valider: (person) => {
            setSøktIdent(person.ident);
            const valideringsfeil = finnValideringsfeil(person);
            if (valideringsfeil) throw new Error(valideringsfeil);
            return alderForBarn(person);
        },
        onLeggTil: ({ person }) => leggTil(person),
        onLukk: () => setVisSøk(false),
    });

    const leggTil = (person: PersonDto) => {
        const valideringsfeil = finnValideringsfeil(person);
        if (valideringsfeil) {
            søk.setFeil(valideringsfeil);
            return;
        }

        const regel = finnReellMottakerValgregel(person);
        const valg = finnValgForNyttBarn(person, regel, valgtReellMottaker);
        if (!kanBekrefteReellMottaker(valg, regel)) {
            setReellMottakerFeil({ barnIdent: person.ident, melding: MANGLER_REELL_MOTTAKER_MELDING });
            return;
        }

        const nyttBarn = {
            ...lagBarnRolle(person),
            ...fraReellMottakerValg(valg),
        };

        form.setValue("roller", [...roller, nyttBarn], { shouldValidate: true });

        søk.nullstill();
        setValgtReellMottaker(undefined);
        setReellMottakerFeil(undefined);
        if (tilgjengeligeSøsken.length <= 1) {
            søk.lukk();
        }
    };

    const harBeggeForeldre = roller.some((i) => i.type === "BP") && roller.some((i) => i.type === "BM");
    const funnetBarn = søk.funnetBarn;
    const funnetBarnValgregel = funnetBarn ? finnReellMottakerValgregel(funnetBarn.person) : undefined;

    return (
        <LeggTilBarnSøk
            søk={søk}
            visSøk={visSøk}
            onÅpne={() => setVisSøk(true)}
            innholdPåFunnetBarn={
                funnetBarn &&
                funnetBarnValgregel && (
                    <NyttBarnReellMottaker
                        key={funnetBarn.person.ident}
                        barn={funnetBarn.person}
                        regel={funnetBarnValgregel}
                        valg={valgtReellMottaker}
                        feil={reellMottakerFeil}
                        onValg={(valg) => setValgtReellMottaker({ barnIdent: funnetBarn.person.ident, valg })}
                        onFeil={(melding) =>
                            setReellMottakerFeil(melding ? { barnIdent: funnetBarn.person.ident, melding } : undefined)
                        }
                    />
                )
            }
        >
            {tilgjengeligeSøsken.length > 0 && (
                <SøskenListe
                    søsken={tilgjengeligeSøsken}
                    harBeggeForeldre={harBeggeForeldre}
                    onVelg={(person) => {
                        try {
                            søk.håndterSøk(person);
                        } catch (error) {
                            søk.setFeil(error instanceof Error ? error.message : String(error));
                        }
                    }}
                />
            )}
        </LeggTilBarnSøk>
    );
}

function NyttBarnReellMottaker({
    barn,
    regel,
    valg: valgtReellMottaker,
    feil: reellMottakerFeil,
    onValg,
    onFeil,
}: {
    barn: PersonDto;
    regel: ReellMottakerValgregel;
    valg?: BarnReellMottakerValg;
    feil?: BarnReellMottakerFeil;
    onValg: (valg: ReellMottakerValg) => void;
    onFeil: (feil: string) => void;
}) {
    const feil = reellMottakerFeil?.barnIdent === barn.ident ? reellMottakerFeil.melding : undefined;
    const valg = finnValgForNyttBarn(barn, regel, valgtReellMottaker);

    const handleValg = (nyttValg: ReellMottakerValg) => {
        onValg(nyttValg);
        onFeil("");
    };

    return (
        <ReellMottakerValgGruppe
            barnNavn={barn.visningsnavn}
            barnIdent={barn.ident}
            valg={valg}
            onValg={handleValg}
            regel={regel}
            feil={feil}
        />
    );
}

function finnValgForNyttBarn(
    barn: PersonDto,
    regel: ReellMottakerValgregel | undefined,
    valgtMottaker?: BarnReellMottakerValg,
): ReellMottakerValg {
    const valgt = valgtMottaker?.barnIdent === barn.ident ? valgtMottaker.valg : undefined;
    const barnInfo = { ident: barn.ident, navn: barn.visningsnavn };
    const standard = standardMottakervalgForBarn(barnInfo, regel);
    return initialiserValg(valgt ?? standard ?? {}, regel ?? "valgfri", barnInfo);
}

function SøskenListe({
    søsken,
    harBeggeForeldre,
    onVelg,
}: {
    søsken: PersonDto[];
    harBeggeForeldre: boolean;
    onVelg: (barn: PersonDto) => void;
}) {
    return (
        <VStack gap="space-8">
            <Heading level="3" size="xsmall">
                Andre barn som kan legges til ({søsken.length})
            </Heading>
            <BodyLong size="small" textColor="subtle">
                {harBeggeForeldre
                    ? "Andre barn som har begge foreldrene til felles"
                    : "Andre barn som deler forelder med barn i saken"}
            </BodyLong>
            <VStack gap="space-2">
                {søsken.map((søskenBarn) => (
                    <Button
                        key={søskenBarn.ident}
                        type="button"
                        variant="tertiary"
                        size="small"
                        className="w-full justify-start"
                        onClick={() => onVelg(søskenBarn)}
                    >
                        <BarnPersonInfo person={søskenBarn} alder={alderForBarn(søskenBarn)} />
                    </Button>
                ))}
            </VStack>
        </VStack>
    );
}
