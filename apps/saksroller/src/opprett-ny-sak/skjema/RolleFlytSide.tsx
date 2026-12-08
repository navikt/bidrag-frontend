import { MaskerSensitivInfo } from "@bidrag/common";
import { Alert, VStack } from "@navikt/ds-react";
import { type ComponentProps, type ReactNode, type RefObject, useEffect, useId, useRef, useState } from "react";
import { Controller, useFormContext } from "react-hook-form";
import EksisterendeSakAlert from "../eksisterende-sak/EksisterendeSakAlert";
import EksisterendeSakStatus, { type EksisterendeSakStatusProps } from "../eksisterende-sak/EksisterendeSakStatus";
import EnhetOgSubmitSection, { type EnhetOgSubmitSectionProps } from "../innsending/EnhetOgSubmitSection";
import { feilmeldingTekst } from "../innsending/SubmitButtons";
import { useNyOpprettSakModal } from "../start/opprettSakModalContext";
import FlytSkjema from "./FlytSkjema";
import { InnsendingsvisningContext, innsendingsvalgnøkkel } from "./Innsendingsvisning";
import { type OpprettSakFlytValg, type Sakskategori, useOpprettSakStart } from "./OpprettSakStartContext";
import type { BarnMedAlder, ForelderPart } from "./opprett-sak-schema";
import SakskategoriVelger from "./SakskategoriVelger";

type Props = {
    onSubmit: ComponentProps<typeof FlytSkjema>["onSubmit"];
    status: EksisterendeSakStatusProps;
    children: ReactNode;
    meldinger?: ReactNode;
    innsending: EnhetOgSubmitSectionProps;
    prioritertFeil?: string;
};

type PrioritertFeil = ReturnType<typeof beregnPrioritertFeil>;

export default function RolleFlytSide({ onSubmit, status, children, meldinger, innsending, prioritertFeil }: Props) {
    const formId = useId();
    const modal = useNyOpprettSakModal();
    const { kategori, onEndret } = useOpprettSakStart();
    const rootFeil = useFormContext().formState.errors.root?.message;
    const feil = beregnPrioritertFeil({ prioritertFeil, status, innsending, rootFeil });
    const { visBareFeil, visForsøk, feilRef } = useInnsendingsforsøk(feil);
    useVarsleEndringer(onEndret);

    return (
        <InnsendingsvisningContext value={{ visBareFeil, visForsøk }}>
            <FlytSkjema
                id={modal?.formId ?? formId}
                onSubmit={(event) => {
                    visForsøk();
                    return onSubmit(event);
                }}
                disabled={innsending.isLoading}
            >
                <VStack gap="space-24" aria-busy={status.isLoading}>
                    {kategori ? <SynkKategori kategori={kategori} /> : <KategoriVelger />}
                    {children}
                    <VStack gap="space-12">
                        {visBareFeil ? (
                            <FeilEtterForsøk status={status} feil={feil} feilRef={feilRef} />
                        ) : (
                            <Statusmeldinger status={status} meldinger={meldinger} rootFeil={rootFeil} />
                        )}
                        <EnhetOgSubmitSection {...innsending} />
                    </VStack>
                </VStack>
            </FlytSkjema>
        </InnsendingsvisningContext>
    );
}

function beregnPrioritertFeil({
    prioritertFeil,
    status,
    innsending,
    rootFeil,
}: Pick<Props, "prioritertFeil" | "status" | "innsending"> & { rootFeil?: string }) {
    const tekniskFeil = innsending.enhetError
        ? "Kunne ikke kontrollere enheten. Prøv igjen senere."
        : innsending.blocked && status.infoMelding && status.infoMelding.type !== "info"
          ? status.infoMelding.melding
          : undefined;
    const visEksisterende = !prioritertFeil && !tekniskFeil && status.harEksisterendeSak && !!status.eksisterendeSak;
    if (prioritertFeil !== null && prioritertFeil !== undefined)
        return { visEksisterende, feilmelding: prioritertFeil };
    if (tekniskFeil !== null && tekniskFeil !== undefined) return { visEksisterende, feilmelding: tekniskFeil };
    if (innsending.manglerTilgangUtenBm)
        return {
            visEksisterende,
            feilmelding:
                "Du har ikke tilgang til å opprette sak uten bidragsmottaker. Registrer bidragsmottaker eller kontakt support.",
        };
    if (visEksisterende) return { visEksisterende, feilmelding: undefined };
    if (innsending.submitError) return { visEksisterende, feilmelding: feilmeldingTekst(innsending.submitError) };
    return {
        visEksisterende,
        feilmelding:
            rootFeil ??
            (innsending.blocked
                ? "Saken kan ikke opprettes ennå. Vent til oppslagene er ferdige, eller endre valgene."
                : undefined),
    };
}

function useInnsendingsforsøk({ visEksisterende, feilmelding }: PrioritertFeil) {
    const form = useFormContext();
    const [forsøk, setForsøk] = useState<string | null>(null);
    const feilRef = useRef<HTMLDivElement>(null);
    const visBareFeil = forsøk === innsendingsvalgnøkkel(form.watch()) && !!(feilmelding || visEksisterende);
    const visForsøk = () => {
        setForsøk(innsendingsvalgnøkkel(form.getValues()));
    };
    useEffect(
        function nullstillForsøkVedEndretValg() {
            const abonnement = form.watch((valg) => {
                const nøkkel = innsendingsvalgnøkkel(valg);
                setForsøk((forsøk) => (forsøk !== null && nøkkel !== forsøk ? null : forsøk));
            });
            return () => abonnement.unsubscribe();
        },
        [form],
    );
    useEffect(() => {
        if (visBareFeil && feilRef.current) {
            feilRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
            feilRef.current.focus();
        }
    }, [visBareFeil, feilmelding]);
    return { visBareFeil, visForsøk, feilRef };
}

function useVarsleEndringer(onEndret: OpprettSakFlytValg["onEndret"]) {
    const form = useFormContext<{ roller: ForelderPart[]; valgteBarn?: BarnMedAlder[] }>();
    const roller = form.watch("roller");
    const valgteBarn = form.watch("valgteBarn");
    const harEndringer =
        JSON.stringify(roller) !== JSON.stringify(form.formState.defaultValues?.roller) ||
        JSON.stringify(valgteBarn ?? []) !== JSON.stringify(form.formState.defaultValues?.valgteBarn ?? []);
    useEffect(() => onEndret?.(harEndringer), [onEndret, harEndringer]);
}

function SynkKategori({ kategori }: { kategori: Sakskategori }) {
    const { setValue } = useFormContext<{ kategori: Sakskategori }>();
    useEffect(() => setValue("kategori", kategori), [kategori, setValue]);
    return null;
}

function KategoriVelger() {
    const { control } = useFormContext<{ kategori: Sakskategori }>();
    return (
        <Controller
            control={control}
            name="kategori"
            render={({ field }) => <SakskategoriVelger value={field.value} onChange={field.onChange} />}
        />
    );
}

function FeilEtterForsøk({
    status,
    feil,
    feilRef,
}: {
    status: EksisterendeSakStatusProps;
    feil: PrioritertFeil;
    feilRef: RefObject<HTMLDivElement | null>;
}) {
    if (feil.visEksisterende && status.eksisterendeSak) {
        return (
            <EksisterendeSakAlert
                eksisterendeSak={status.eksisterendeSak}
                partISakenNavn={status.partISakenNavn}
                motpartNavn={status.motpartNavn}
                etterForsøk
            />
        );
    }
    return (
        <Alert variant="error" size="small" role="alert" ref={feilRef} tabIndex={-1}>
            <MaskerSensitivInfo>{feil.feilmelding}</MaskerSensitivInfo>
        </Alert>
    );
}

function Statusmeldinger({
    status,
    meldinger,
    rootFeil,
}: {
    status: EksisterendeSakStatusProps;
    meldinger?: ReactNode;
    rootFeil?: string;
}) {
    const visStatus = status.infoMelding || status.isLoading || (status.harEksisterendeSak && status.eksisterendeSak);
    return (
        <>
            {visStatus && <EksisterendeSakStatus {...status} />}
            {meldinger}
            {rootFeil && (
                <Alert variant="error" size="small">
                    {rootFeil}
                </Alert>
            )}
        </>
    );
}
