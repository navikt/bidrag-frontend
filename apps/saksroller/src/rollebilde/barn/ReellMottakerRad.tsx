import { RolleTag, RolleTypeAbbreviation } from "@bidrag/common";
import { PencilIcon, PlusIcon } from "@navikt/aksel-icons";
import { BodyLong, Box, Button, HStack, InlineMessage, VStack } from "@navikt/ds-react";
import type { ReactNode } from "react";

type Props = {
    harReellMottaker: boolean;
    reellMottakerInfo: ReactNode;
    mottakernavnAdvarsel?: string;
    onEndre: () => void;
    onLeggTil: () => void;
};

/** Kollapset "vis reell mottaker + rediger via blyant"-rad, delt mellom rediger-sak og opprett-ny-sak. */
export default function ReellMottakerRad({
    harReellMottaker,
    reellMottakerInfo,
    mottakernavnAdvarsel,
    onEndre,
    onLeggTil,
}: Props) {
    return (
        <Box marginBlock="space-8 space-0">
            {harReellMottaker ? (
                <>
                    <Box borderColor="neutral-subtleA" borderWidth="1 0 0 0" />
                    <HStack gap="space-12" align="center" justify="space-between" wrap={false} paddingBlock="space-8">
                        <HStack gap="space-8" align="center" minWidth="0" wrap={false}>
                            <RolleTag rolleType={RolleTypeAbbreviation.RM} />
                            <VStack gap="space-4" minWidth="0">
                                {mottakernavnAdvarsel && (
                                    <InlineMessage status="warning" size="small" role="status">
                                        {mottakernavnAdvarsel}
                                    </InlineMessage>
                                )}
                                {reellMottakerInfo && (
                                    <BodyLong as="div" size="small" textColor="subtle" className="wrap-anywhere">
                                        {reellMottakerInfo}
                                    </BodyLong>
                                )}
                            </VStack>
                        </HStack>
                        <Box flexShrink="0">
                            <Button
                                variant="tertiary"
                                size="xsmall"
                                type="button"
                                icon={<PencilIcon aria-hidden />}
                                aria-label="Endre reell mottaker"
                                onClick={onEndre}
                            />
                        </Box>
                    </HStack>
                    <Box borderColor="neutral-subtleA" borderWidth="1 0 0 0" />
                </>
            ) : (
                <Button
                    variant="tertiary"
                    size="small"
                    type="button"
                    icon={<PlusIcon aria-hidden />}
                    onClick={onLeggTil}
                >
                    Legg til reell mottaker
                </Button>
            )}
        </Box>
    );
}
