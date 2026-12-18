import { BIDRAG_PERSON_API, TilgangsFeilError } from "@bidrag/api";
import type { ForelderBarnRelasjon, MotpartBarnRelasjonDto, PersonDto, PersonRequest } from "@bidrag/api/PersonApi";
import { SecureLoggerService, StringUtils } from "@bidrag/common";
import { useQuery, useSuspenseQueries, useSuspenseQuery } from "@tanstack/react-query";
import { type AxiosError, isAxiosError } from "axios";
import { InnloggingsFeilError } from "./innloggingsfeil";
import { QueryKeys } from "./sak.api";

export { InnloggingsFeilError };

export type ForelderMedRolle = PersonDto & { forelderrolle?: ForelderBarnRelasjon["relatertPersonsRolle"] };

export const useHentPersonData = (ident?: string) => {
    return useQuery({
        queryKey: QueryKeys.hentPersoninfo(ident ?? ""),
        queryFn: async (): Promise<PersonDto> => {
            if (!ident || StringUtils.isEmpty(ident)) return { ident: "", visningsnavn: "Ukjent" };
            const { data } = await BIDRAG_PERSON_API.informasjon.hentPersonPost({ ident: ident });
            return data;
        },
        enabled: !!ident && !StringUtils.isEmpty(ident),
        staleTime: Infinity,
        retry: (failureCount, error) => {
            if (isAxiosError(error) && (error.response?.status === 401 || error.response?.status === 403)) return false;
            return failureCount < 3;
        },
        throwOnError: false,
    });
};

export function useHentFlerePersoninformasjonSuspense(identer: string[], enabled: boolean = true) {
    return useSuspenseQueries({
        queries: identer.map((ident) => ({
            queryKey: ["hent_personinformasjon", ident],
            queryFn: async () => {
                try {
                    const { data } = await BIDRAG_PERSON_API.informasjon.hentPersonPost({
                        ident,
                    });
                    await SecureLoggerService.info(`Hentet personinformasjon for ident ${ident}`);
                    return data;
                } catch (e) {
                    const axiosError = e as AxiosError;
                    const status = axiosError?.response?.status;

                    if (status === 403) {
                        await SecureLoggerService.warn(`Ingen tilgang til person ${ident}`);
                        throw new TilgangsFeilError("Du har ikke tilgang til informasjon om denne personen.");
                    }
                    if (status === 401) {
                        throw new InnloggingsFeilError();
                    }
                    throw e;
                }
            },
            enabled: enabled && ident.length === 11,
            staleTime: Infinity,
            retry: (failureCount: number, error: Error) => {
                if (error instanceof TilgangsFeilError || error instanceof InnloggingsFeilError) {
                    return false;
                }
                return failureCount < 1;
            },
            throwOnError: true,
        })),
    });
}

export function hentPersonMotpartBarnRelasjonQueryOptions(request: PersonRequest | null) {
    return {
        queryKey: ["hent_person_motpart_barn_relasjon", request?.ident],
        queryFn: async (): Promise<MotpartBarnRelasjonDto | undefined> => {
            if (!request) return undefined;
            try {
                const { data } = await BIDRAG_PERSON_API.motpartbarnrelasjon.getPersonensMotpartBarnRelasjon(request);
                await SecureLoggerService.info(`Hentet personen motpart-barn relasjon for ident ${request.ident}`);
                return data;
            } catch (e) {
                const axiosError = e as AxiosError;
                const status = axiosError?.response?.status;

                if (status === 403) {
                    await SecureLoggerService.warn(`Ingen tilgang til relasjoner for person ${request.ident}`);
                    throw new TilgangsFeilError("Du har ikke tilgang til å hente personens relasjoner.");
                }
                if (status === 401) {
                    throw new InnloggingsFeilError();
                }
                throw e;
            }
        },
        retry: (failureCount: number, error: Error) => {
            if (error instanceof TilgangsFeilError || error instanceof InnloggingsFeilError) {
                return false;
            }
            return failureCount < 1;
        },
        throwOnError: false,
    };
}

export function useHentPersonMotpartBarnRelasjon(request: PersonRequest | null, enabled: boolean = true) {
    return useQuery<MotpartBarnRelasjonDto | undefined, AxiosError | TilgangsFeilError>({
        ...hentPersonMotpartBarnRelasjonQueryOptions(request),
        enabled: enabled && !!request?.ident,
    });
}

export function useHentPersonMotpartBarnRelasjonSuspense(request: PersonRequest) {
    return useSuspenseQuery<MotpartBarnRelasjonDto | undefined, AxiosError | TilgangsFeilError>({
        ...hentPersonMotpartBarnRelasjonQueryOptions(request),
    });
}

export function hentForeldreinformasjonForBarnQueryOptions(request: PersonRequest | null) {
    return {
        queryKey: ["hent_foreldreinformasjon_for_barn", request?.ident],
        queryFn: async () => {
            if (!request?.ident) return [];

            const relasjoner = await hentForeldrerelasjonerForBarn(request);
            const foreldreRelasjoner = relasjoner.forelderBarnRelasjon.filter(
                (relasjon): relasjon is ForelderBarnRelasjon & { relatertPersonsIdent: string } =>
                    relasjon.minRolleForPerson === "BARN" && !!relasjon.relatertPersonsIdent,
            );

            if (foreldreRelasjoner.length === 0) {
                return [];
            }

            SecureLoggerService.info(
                `Hentet foreldre for barn med ident ${request.ident}. Antall foreldre: ${foreldreRelasjoner.length}`,
            ).catch(console.error);

            const foreldre = await Promise.all(
                foreldreRelasjoner.map(async ({ relatertPersonsIdent, relatertPersonsRolle }) => ({
                    ...(await hentForelderPerson(relatertPersonsIdent)),
                    forelderrolle: relatertPersonsRolle,
                })),
            );

            return foreldre;
        },
        retry: (failureCount: number, error: Error) => {
            if (error instanceof TilgangsFeilError || error instanceof InnloggingsFeilError) {
                return false;
            }
            return failureCount < 1;
        },
        throwOnError: false,
    };
}

async function hentForeldrerelasjonerForBarn(request: PersonRequest) {
    try {
        const { data } = await BIDRAG_PERSON_API.forelderbarnrelasjon.hentForelderBarnRelasjon1(request);
        return data;
    } catch (error) {
        const status = (error as AxiosError).response?.status;
        if (status === 401) {
            throw new InnloggingsFeilError();
        }
        if (status === 403) {
            await SecureLoggerService.warn(`Ingen tilgang til relasjoner for barn ${request.ident}`);
        }
        throw error;
    }
}

async function hentForelderPerson(ident: string) {
    try {
        const { data } = await BIDRAG_PERSON_API.informasjon.hentPersonPost({ ident });
        return data;
    } catch (error) {
        const status = (error as AxiosError).response?.status;
        if (status === 403) {
            await SecureLoggerService.warn(`Ingen tilgang til foreldreinfo for person ${ident}`);
            throw new TilgangsFeilError("Du har ikke tilgang til foreldreinfo for barnet.");
        }
        if (status === 401) {
            throw new InnloggingsFeilError();
        }
        throw error;
    }
}

/** Personen opprett sak-flyten åpnes for. Deler cache med web via `hent_personinformasjon`. */
export function useInngangsperson(ident: string) {
    const { data, error } = useQuery<PersonDto, AxiosError | TilgangsFeilError>({
        queryKey: ["hent_personinformasjon", ident],
        queryFn: async () => {
            try {
                const { data } = await BIDRAG_PERSON_API.informasjon.hentPersonPost({ ident });
                await SecureLoggerService.info(`Hentet personinformasjon for ident ${ident}`);
                return data;
            } catch (e) {
                const status = (e as AxiosError)?.response?.status;
                if (status === 403) {
                    await SecureLoggerService.warn(`Ingen tilgang til person ${ident}`);
                    throw new TilgangsFeilError(`Du har ikke tilgang til informasjon om denne personen ${ident}`);
                }
                if (status === 401) {
                    throw new InnloggingsFeilError();
                }
                throw e;
            }
        },
        enabled: !!ident,
        retry: (failureCount, error) =>
            !(error instanceof TilgangsFeilError) && !(error instanceof InnloggingsFeilError) && failureCount < 1,
        throwOnError: false,
    });
    return { person: data, error };
}
