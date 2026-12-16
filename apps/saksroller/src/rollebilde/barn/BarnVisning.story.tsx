import { BidragCommonsProviderMock } from "@bidrag/common/playwright/testing/BidragCommonsProviderMock.tsx";
import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";
import { VStack } from "@navikt/ds-react";
import { QueryClientProvider } from "@tanstack/react-query";
import { FormProvider, useForm } from "react-hook-form";
import { useTestQueryClient } from "../../../playwright/saksroller/useTestQueryClient.ts";
import type { BarnRolle, SakRedigeringData } from "../../felles/sakvisning-schema.ts";
import BarnVisning from "./BarnVisning.tsx";

function lagBarn(overrides: Partial<BarnRolle> = {}): BarnRolle {
    return {
        fodselsnummer: genererFnr(),
        type: "BA",
        rolleType: "BA",
        objektnummer: "1",
        mottagerErVerge: false,
        navn: "Lite Barn",
        fødselsdato: "2015-01-01",
        alder: 10,
        erMyndig: false,
        ...overrides,
    };
}

interface BarnVisningScenarioProps {
    initialRoller: BarnRolle[];
    erNyttBarnIndex?: number;
}

function BarnVisningScenario({ initialRoller, erNyttBarnIndex }: BarnVisningScenarioProps) {
    const queryClient = useTestQueryClient();
    const form = useForm<SakRedigeringData>({
        defaultValues: { saksnummer: "2024/1", roller: initialRoller },
    });
    const roller = (form.watch("roller") || []) as BarnRolle[];

    return (
        <QueryClientProvider client={queryClient}>
            <BidragCommonsProviderMock>
                <FormProvider {...form}>
                    <VStack gap="space-16">
                        {roller.map((rolle, index) => (
                            <BarnVisning
                                key={rolle.fodselsnummer}
                                rolle={rolle}
                                index={index}
                                erNyttBarn={index === erNyttBarnIndex}
                                hentOgNullstillSamhandler={() => null}
                                sakstype="Barnebidrag"
                            />
                        ))}
                    </VStack>
                </FormProvider>
            </BidragCommonsProviderMock>
        </QueryClientProvider>
    );
}

export const UtenReellMottaker = () => <BarnVisningScenario initialRoller={[lagBarn()]} />;

export const ReellMottakerUtenNavn = () => (
    <BarnVisningScenario
        initialRoller={[
            lagBarn({
                reellMottaker: genererFnr(),
                reellMottakerType: "person",
                reellMottakerEntitetstype: "PERSON",
            }),
        ]}
    />
);

export const NyttBarnKanFjernes = () => (
    <BarnVisningScenario
        initialRoller={[lagBarn({ navn: "Nytt Barn" }), lagBarn({ navn: "Eksisterende Barn" })]}
        erNyttBarnIndex={0}
    />
);

export const PåkrevdReellMottaker = () => (
    <BarnVisningScenario initialRoller={[lagBarn({ navn: "Myndig Barn", alder: 19, erMyndig: true })]} />
);
