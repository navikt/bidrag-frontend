import { PersonSokButton, SamhandlerSokButton } from "@bidrag/common";
import { BodyShort, Box, HStack, InlineMessage, Loader, Search, VStack } from "@navikt/ds-react";
import type { KeyboardEvent } from "react";
import type { ISamhandlerPersonInfo } from "../../api/samhandler.api";
import { NyttFødselsnummerMelding } from "../person/PersonRolleKort.tsx";
import { usePersonSamhandlerSøk } from "./usePersonSamhandlerSøk.ts";

function søkebeskrivelse(inkluderSamhandler: boolean) {
    return inkluderSamhandler
        ? "Fødselsnummer, D-nummer (11 siffer) eller samhandler ident"
        : "Fødselsnummer eller D-nummer (11 siffer)";
}

export default function PersonSamhandlerSøk({
    valgIdent,
    label,
    onResult,
    onError,
    onQueryChange,
    inkluderSamhandler = false,
    tømVedTreff = false,
}: {
    valgIdent?: string;
    label?: string;
    onResult: (data: ISamhandlerPersonInfo) => void | Promise<void>;
    onError: (feil: string) => void;
    onQueryChange?: () => void;
    inkluderSamhandler?: boolean;
    tømVedTreff?: boolean;
}) {
    const {
        samhandlerPersonFn,
        searchErrorMessage,
        nyttFødselsnummerInfo,
        searchValue,
        onInputChange,
        onSearchError,
        onSearchValueChange,
    } = usePersonSamhandlerSøk({
        valgIdent,
        onResult,
        onError,
        onQueryChange,
        inkluderSamhandler,
        tømVedTreff,
    });

    function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key === "Enter" && searchValue.trim()) {
            event.preventDefault();
            event.stopPropagation();
            onInputChange(searchValue);
        }
    }

    return (
        <VStack gap="space-8" width="100%">
            <Box width={{ xs: "100%", sm: "20rem" }} minWidth="0">
                <Search
                    autoComplete="off"
                    label={label || "Person- eller samhandlerident"}
                    description={søkebeskrivelse(inkluderSamhandler)}
                    size="small"
                    value={searchValue}
                    onClick={(e) => e.stopPropagation()}
                    onChange={onSearchValueChange}
                    onSearchClick={onInputChange}
                    onKeyDown={handleSearchKeyDown}
                >
                    <Search.Button type="button" loading={samhandlerPersonFn.isPending} />
                </Search>
            </Box>
            <BodyShort size="small" textColor="subtle">
                <PersonSokButton
                    visSomLenke
                    onError={onSearchError}
                    onResult={(data) => {
                        if (data?.ident) onInputChange(data.ident);
                    }}
                />
                {inkluderSamhandler && (
                    <>
                        {" "}
                        <SamhandlerSokButton
                            visSomLenke
                            onResult={(data) => {
                                if (data?.samhandlerId) onInputChange(data.samhandlerId);
                            }}
                        />
                    </>
                )}
            </BodyShort>
            {samhandlerPersonFn.isPending && (
                <HStack gap="space-8">
                    <Loader size="small" title="Søker…" />
                    <BodyShort size="small">Søker…</BodyShort>
                </HStack>
            )}
            {searchErrorMessage ? (
                <InlineMessage status="warning" size="small">
                    {searchErrorMessage}
                </InlineMessage>
            ) : (
                nyttFødselsnummerInfo && <NyttFødselsnummerMelding {...nyttFødselsnummerInfo} />
            )}
        </VStack>
    );
}
