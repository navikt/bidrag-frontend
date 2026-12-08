import type { TilgangsFeilError } from "@bidrag/api";
import { Alert } from "@navikt/ds-react";
import type { AxiosError } from "axios";
import LasterSkeleton from "../skjema/LasterSkeleton";

type Props = {
    isLoading: boolean;
    error: AxiosError<string> | TilgangsFeilError | null;
};

export default function EnhetInfoAlert({ isLoading, error }: Props) {
    if (isLoading) {
        return <LasterSkeleton tekst="Henter enhet for person..." />;
    }

    if (error) {
        return (
            <Alert variant="error" size="small">
                {error.message}
            </Alert>
        );
    }

    return null;
}
