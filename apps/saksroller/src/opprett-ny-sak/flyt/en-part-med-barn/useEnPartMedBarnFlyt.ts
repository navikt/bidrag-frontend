import { useFormContext } from "react-hook-form";
import { useHentPersonMotpartBarnRelasjon } from "../../../api/person.api";
import { grupperBarnIKurver } from "../../barn/barnkurver";
import { useFlowSubmission } from "../../innsending/useFlowSubmission";
import type { FarskapsSkjemaSchemaData, ForelderPartRolle } from "../../skjema/opprett-sak-schema";

/**
 * Felles oppsett for flyter der saken opprettes med én kjent part og valgte barn,
 * uten kjent motpart (farskap og oppfostringsbidrag). Barna hentes for parten som er valgt i skjemaet.
 */
export function useEnPartMedBarnFlyt({
    arbeidsfordeling,
    rolle,
    validering,
}: {
    arbeidsfordeling: "FRS" | "OPS";
    rolle: ForelderPartRolle;
    validering?: { kanFortsette: () => boolean; lasterRelasjoner: boolean };
}) {
    const form = useFormContext<FarskapsSkjemaSchemaData>();
    const valgteBarn = form.watch("valgteBarn");
    const roller = form.watch("roller");
    const partType = rolle === "bidragspliktig" ? "BP" : "BM";
    const partISaken = roller.find((part) => part.type === partType) ?? {
        ident: "",
        navn: "",
        erKjent: undefined,
    };

    const { data, isLoading, isError } = useHentPersonMotpartBarnRelasjon(
        partISaken.ident ? { ident: partISaken.ident } : null,
    );
    const barnkurver = grupperBarnIKurver(partISaken.ident ? (data?.personensMotpartBarnRelasjon ?? []) : [], {
        ident: partISaken.ident,
        visningsnavn: partISaken.navn,
    });

    const { onSubmit, sakStatus, innsending } = useFlowSubmission({
        form,
        roller,
        arbeidsfordeling,
        valgteBarn,
        kanFortsette: arbeidsfordeling === "OPS" ? validering?.kanFortsette : undefined,
        lasterRelasjoner: arbeidsfordeling === "OPS" ? validering?.lasterRelasjoner : undefined,
    });

    return {
        form,
        barnkurver,
        valgteBarn,
        onSubmit,
        innsending,
        lasterKurver: isLoading,
        kurvfeil: isError,
        status: {
            ...sakStatus,
            partISakenNavn: partISaken.navn || partISaken.ident,
            motpartNavn: "Ukjent",
        },
    };
}
