import type { TilgangsFeilError } from "@bidrag/api";
import { LocalAlert } from "@navikt/ds-react";
import type { AxiosError } from "axios";

type Props = {
    isLoading: boolean;
    error: AxiosError<string> | TilgangsFeilError | null;
};

export default function EnhetInfoAlert({ isLoading, error }: Props) {
    if (!isLoading && error) {
        return (
            <LocalAlert status="error" size="small" as="div">
                <LocalAlert.Header>
                    <LocalAlert.Title>Kunne ikke bestemme enhet</LocalAlert.Title>
                </LocalAlert.Header>
                <LocalAlert.Content>{error.message}</LocalAlert.Content>
            </LocalAlert>
        );
    }

    return null;
}
