import { erSammePerson, IdentitetFeilgrense, RolleTypeAbbreviation, SakHeader } from "@bidrag/common";
import { Skeleton } from "@navikt/ds-react";
import { Suspense } from "react";
import {
    useBarnIBehandlingDetaljer,
    useBarnIBehandlingIdentiteter,
    useHentForsendelseQuery,
    useHentRoller,
} from "../../../hooks/useForsendelseApi";
import { useSession } from "../context/SessionContext";

export default function ForsendelseSakHeader() {
    return (
        <IdentitetFeilgrense>
            <Suspense fallback={<SakLoadingIndicator />}>
                <ForsendelseSakHeaderContent />
            </Suspense>
        </IdentitetFeilgrense>
    );
}

function SakLoadingIndicator() {
    return (
        <div className="flex flex-col gap-[2px]">
            <Skeleton variant="rectangle" width="100%" height={"30px"} />
            <Skeleton variant="rectangle" width="100%" height={"140px"} />
        </div>
    );
}

function ForsendelseSakHeaderContent() {
    const { saksnummer: saksnummerFromSession, forsendelseId } = useSession();
    const forsendelse = useHentForsendelseQuery();
    const roller = useHentRoller();
    const barnIBehandling = useBarnIBehandlingDetaljer();
    const saksnummer = saksnummerFromSession ?? forsendelse?.saksnummer;
    const barnIdentiteter = useBarnIBehandlingIdentiteter(barnIBehandling);
    const finnBarnIBehandling = (ident: string) =>
        barnIBehandling.find((_, index) => erSammePerson(barnIdentiteter[index], ident));

    const filtrerteRoller = roller.filter(
        (rolle) =>
            rolle.rolleType !== RolleTypeAbbreviation.BA ||
            barnIBehandling.length === 0 ||
            finnBarnIBehandling(rolle.ident) !== undefined,
    );

    const rollerMedStonad = filtrerteRoller.map((rolle) => ({
        ...rolle,
        stønad18År: finnBarnIBehandling(rolle.ident)?.erBidrag18År ?? false,
    }));

    return (
        <SakHeader
            saksnummer={saksnummer}
            roller={rollerMedStonad}
            skjermbilde={{ navn: "Forsendelse", referanse: forsendelseId }}
        />
    );
}
