import { InformationSquareIcon } from "@navikt/aksel-icons";
import { Box, Heading, HGrid, InfoCard, InlineMessage, VStack } from "@navikt/ds-react";
import { type ComponentProps, useState } from "react";
import { PERSONKORT_KOLONNER } from "../../felles/person/PersonRolleKort.tsx";
import type { Sakstype } from "../../felles/saksregler.ts";
import type { BarnRolle, SakRedigeringData } from "../../felles/sakvisning-schema.ts";
import BarnVisning from "./BarnVisning.tsx";
import LeggTilBarn from "./LeggTilBarn.tsx";

function barnnøkkel(barnRolle: BarnRolle, idx: number) {
    return barnRolle.fodselsnummer || barnRolle.objektnummer || `${barnRolle.type}-${idx}`;
}

function IngenBarnMelding() {
    return (
        <InfoCard data-color="info" size="small">
            <InfoCard.Message icon={<InformationSquareIcon aria-hidden />}>
                Ingen barn registrert i saken ennå
            </InfoCard.Message>
        </InfoCard>
    );
}

export type BarnISakenProps = {
    barn: BarnRolle[];
    roller: SakRedigeringData["roller"];
    dataUpdatedAt: number;
    hentOgNullstillSamhandler: ComponentProps<typeof BarnVisning>["hentOgNullstillSamhandler"];
    sakstype: Sakstype;
    muligeBarn: ComponentProps<typeof LeggTilBarn>["søsken"];
    funnetPersonISak: (fnr: string) => boolean;
    advarsler?: string[];
};

/** Barna i saken som kort, med «Legg til barn» og forslag. */
export default function BarnISaken({
    barn,
    roller,
    dataUpdatedAt,
    hentOgNullstillSamhandler,
    sakstype,
    muligeBarn,
    funnetPersonISak,
    advarsler = [],
}: BarnISakenProps) {
    const [visSøk, setVisSøk] = useState(false);

    return (
        <Box background="sunken" padding="space-12">
            <VStack gap="space-4">
                <Heading level="2" size="small">
                    Barn i saken ({barn.length})
                </Heading>
                {barn.length === 0 && advarsler.length === 0 && <IngenBarnMelding />}
                {advarsler.map((melding) => (
                    <InlineMessage key={melding} status="warning" size="small">
                        <span className="personinfo">{melding}</span>
                    </InlineMessage>
                ))}
                <HGrid columns={PERSONKORT_KOLONNER} gap="space-24">
                    {barn.map((barnRolle, idx) => (
                        <BarnVisning
                            key={barnnøkkel(barnRolle, idx)}
                            rolle={barnRolle}
                            index={roller.indexOf(barnRolle)}
                            closeEditorSignal={dataUpdatedAt}
                            hentOgNullstillSamhandler={hentOgNullstillSamhandler}
                            erNyttBarn={!funnetPersonISak(barnRolle.fodselsnummer)}
                            sakstype={sakstype}
                        />
                    ))}
                </HGrid>
                <LeggTilBarn søsken={muligeBarn} sakstype={sakstype} setVisSøk={setVisSøk} visSøk={visSøk} />
            </VStack>
        </Box>
    );
}
