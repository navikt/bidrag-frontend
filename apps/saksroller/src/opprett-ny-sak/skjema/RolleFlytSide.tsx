import { MaskerSensitivInfo } from "@bidrag/common";
import { LocalAlert, VStack } from "@navikt/ds-react";
import { type ComponentProps, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Controller, useFormContext } from "react-hook-form";
import EksisterendeSakStatus, { type EksisterendeSakStatusProps } from "../eksisterende-sak/EksisterendeSakStatus";
import EnhetOgSubmitSection, { type EnhetOgSubmitSectionProps } from "../innsending/EnhetOgSubmitSection";
import { useNyOpprettSakModal } from "../start/opprettSakModalContext";
import FlytSkjema from "./FlytSkjema";
import { InnsendingsvisningContext, innsendingsvalgnøkkel } from "./Innsendingsvisning";
import { type OpprettSakFlytValg, type Sakskategori, useOpprettSakStart } from "./OpprettSakStartContext";
import type { BarnMedAlder, ForelderPart } from "./opprett-sak-schema";
import SakskategoriVelger from "./SakskategoriVelger";

type Props = {
    onSubmit: ComponentProps<typeof FlytSkjema>["onSubmit"];
    status: EksisterendeSakStatusProps & { isLoading: boolean };
    children: ReactNode;
    meldinger?: ReactNode;
    innsending: EnhetOgSubmitSectionProps;
    harFlytfeil?: boolean;
};

export default function RolleFlytSide({ onSubmit, status, children, meldinger, innsending, harFlytfeil }: Props) {
    const formId = useId();
    const modal = useNyOpprettSakModal();
    const { kategori, onEndret } = useOpprettSakStart();
    const rootFeil = useFormContext().formState.errors.root?.message;
    const { visOppsummering, forsøksnummer, visForsøk } = useInnsendingsforsøk(innsending, harFlytfeil);
    useVarsleEndringer(onEndret);

    return (
        <InnsendingsvisningContext value={{ visOppsummering, forsøksnummer, visForsøk }}>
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
                        <Statusmeldinger
                            status={status}
                            meldinger={meldinger}
                            rootFeil={rootFeil}
                            visOppsummering={visOppsummering}
                        />
                        <EnhetOgSubmitSection {...innsending} />
                    </VStack>
                </VStack>
            </FlytSkjema>
        </InnsendingsvisningContext>
    );
}

function useInnsendingsforsøk(innsending: EnhetOgSubmitSectionProps, harFlytfeil = false) {
    const form = useFormContext();
    const [forsøk, setForsøk] = useState<{ nøkkel: string; nummer: number } | null>(null);
    const forsøksnummer = useRef(0);
    const harFeil =
        innsending.blocked || !!innsending.submitError || harFlytfeil || Object.keys(form.formState.errors).length > 0;
    const visOppsummering =
        forsøk?.nøkkel === innsendingsvalgnøkkel(form.watch()) &&
        harFeil &&
        !innsending.isLoading &&
        !innsending.saksnummer;
    const visForsøk = () => {
        setForsøk({ nøkkel: innsendingsvalgnøkkel(form.getValues()), nummer: ++forsøksnummer.current });
    };
    useEffect(
        function nullstillForsøkVedEndretValg() {
            const abonnement = form.watch((valg) => {
                const nøkkel = innsendingsvalgnøkkel(valg);
                setForsøk((forsøk) => (forsøk !== null && nøkkel !== forsøk.nøkkel ? null : forsøk));
            });
            return () => abonnement.unsubscribe();
        },
        [form],
    );
    return { visOppsummering, forsøksnummer: forsøk?.nummer ?? 0, visForsøk };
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

function Statusmeldinger({
    status,
    meldinger,
    rootFeil,
    visOppsummering,
}: {
    status: EksisterendeSakStatusProps;
    meldinger?: ReactNode;
    rootFeil?: string;
    visOppsummering: boolean;
}) {
    return (
        <>
            <EksisterendeSakStatus {...status} autoFokus={!visOppsummering} />
            {meldinger}
            {rootFeil && (
                <LocalAlert status="error" size="small" as="div">
                    <LocalAlert.Header>
                        <LocalAlert.Title>Kunne ikke opprette sak</LocalAlert.Title>
                    </LocalAlert.Header>
                    <LocalAlert.Content>
                        <MaskerSensitivInfo>{rootFeil}</MaskerSensitivInfo>
                    </LocalAlert.Content>
                </LocalAlert>
            )}
        </>
    );
}
