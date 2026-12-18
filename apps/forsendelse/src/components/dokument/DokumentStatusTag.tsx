import { Loader, Tag } from "@navikt/ds-react";
import { DokumentStatus, DokumentStatusDisplayName, DokumentStatusTags } from "../../constants/DokumentStatus";

interface DokumentStatusTagProps {
    status: DokumentStatus;
    bestillingHindretAv?: "BBM_BESTILLING_DEAKTIVERT" | null;
    automatiskeBestillingsforsøkAvsluttet?: boolean;
}
export default function DokumentStatusTag({
    status,
    bestillingHindretAv,
    automatiskeBestillingsforsøkAvsluttet,
}: DokumentStatusTagProps) {
    const statusTekst = bestillingHindretAv
        ? "Bestilling stoppet"
        : automatiskeBestillingsforsøkAvsluttet && status === DokumentStatus.UNDER_PRODUKSJON
          ? "Venter på svar"
          : (DokumentStatusDisplayName[status] ?? "Ukjent");
    const erUnderProduksjon =
        [DokumentStatus.UNDER_PRODUKSJON, DokumentStatus.IKKE_BESTILT].includes(status) &&
        !bestillingHindretAv &&
        !automatiskeBestillingsforsøkAvsluttet;
    return (
        <span className="flex flex-row gap-[5px] align-center">
            <Tag
                variant={
                    bestillingHindretAv || automatiskeBestillingsforsøkAvsluttet
                        ? "warning"
                        : DokumentStatusTags[status]
                }
                size="xsmall"
                className="w-max p-[0.3rem] rounded-md"
            >
                {statusTekst}
            </Tag>
            {erUnderProduksjon && <Loader size="xsmall" />}
        </span>
    );
}
