import { useQuery } from "@tanstack/react-query";
import { BEHANDLING_API_V1 } from "../constants/api";

export type ValutakodeDto = {
    kode: string;
    visningsnavn: string;
};

export const valutakoderQueryKey = (fom?: string | null, tom?: string | null) =>
    ["valutakoder", fom ?? null, tom ?? null] as const;

export const hentValutakoder = async (fom: string, tom?: string | null): Promise<ValutakodeDto[]> => {
    const { data } = await BEHANDLING_API_V1.request<ValutakodeDto[]>({
        path: "/api/v1/valutakoder",
        method: "GET",
        query: {
            fom,
            ...(tom !== null && tom !== undefined ? { tom } : {}),
        },
    });

    return data;
};

export const getValutakodeOptions = (
    valutakoder: ValutakodeDto[] | undefined,
    selectedCode?: string,
    selectedDisplayName = selectedCode,
) => {
    const options = valutakoder ?? [];
    if (!selectedCode || options.some(({ kode }) => kode === selectedCode)) return options;

    return [...options, { kode: selectedCode, visningsnavn: selectedDisplayName ?? selectedCode }];
};

export const useValutakoder = (fom?: string | null, tom?: string | null, enabled = true) => {
    return useQuery({
        queryKey: valutakoderQueryKey(fom, tom),
        queryFn: () => {
            if (!fom) throw new Error("Fom er påkrevd for å hente valutakoder");
            return hentValutakoder(fom, tom);
        },
        enabled: Boolean(fom) && enabled,
    });
};
