import { Rolletype } from "@bidrag/api/BidragBehandlingApiV1";
import {
    OpprettSakFlytModal,
    OpprettSakProvider,
    type OpprettSakRolleType,
    OpprettSakSkjema,
} from "@bidrag/saksroller";
import { Button, Loader, Modal } from "@navikt/ds-react";
import { useFlag } from "@unleash/proxy-client-react";
import { Suspense, useState } from "react";

export interface IOpprettSakModalProps {
    ident: string;
    bpIdent: string;
    navn: string;
    rolle: Rolletype;
    eierfogd: string;
    onSubmit: (saksnummer: string) => void;
}

/**
 * "Opprett sak" ble tidligere lastet inn som en Module Federation-remote fra
 * bidrag-sak-ui. Den funksjonaliteten er nå migrert til `@bidrag/saksroller`, og gjenbrukes
 * her som en innebygd modal i stedet for at saksbehandler må opprette saken
 * i Bisys.
 *
 * `bpIdent` (bidragspliktig-identen som utløste "opprett sak") sendes videre
 * som forhåndsvalgt forelder når barnet opprettes med rolle BA, slik at
 * saksbehandler slipper å velge den på nytt i familieenheter-steget.
 */
export default function OpprettSakModal({ ident, bpIdent, navn, rolle, eierfogd, onSubmit }: IOpprettSakModalProps) {
    const [modalOpen, setModalOpen] = useState(false);
    const visNyRollebilde = useFlag("bisys.ny_rollebilde");
    const behandleSakshendelser = useFlag("arbeidsflyt.sakshendelser");
    const harNyFlyt = visNyRollebilde && behandleSakshendelser;

    function onClose() {
        setModalOpen(false);
    }

    function håndterSubmit(saksnummer: string) {
        onSubmit(saksnummer);
        setModalOpen(false);
    }

    return (
        <>
            <Button variant="secondary" size="xsmall" onClick={() => setModalOpen(true)}>
                Opprett sak
            </Button>
            {harNyFlyt && (
                <OpprettSakFlytModal
                    open={modalOpen}
                    onClose={onClose}
                    ident={ident}
                    rolle={rolle === Rolletype.BP ? "BP" : rolle === Rolletype.BM ? "BM" : "BA"}
                    initialForelder={bpIdent ? { ident: bpIdent, rolle: "BP" } : undefined}
                    eierfogd={eierfogd}
                    onOpprettet={håndterSubmit}
                />
            )}
            {!harNyFlyt && modalOpen && (
                <OpprettSakProvider
                    ident={ident}
                    navn={navn}
                    eierfogd={eierfogd}
                    rolle={rolle as unknown as OpprettSakRolleType}
                    initialSelectedForeldre={
                        bpIdent ? { ident: bpIdent, rolle: "BP" as OpprettSakRolleType } : undefined
                    }
                    onSubmit={håndterSubmit}
                    onClose={onClose}
                >
                    <Modal open onClose={onClose} header={{ heading: "Opprett sak" }} id={`opprett${ident}`}>
                        <Modal.Body>
                            <Suspense
                                fallback={
                                    <div className="flex justify-center">
                                        <Loader size="3xlarge" title="Laster..." variant="interaction" />
                                    </div>
                                }
                            >
                                <OpprettSakSkjema />
                            </Suspense>
                        </Modal.Body>
                    </Modal>
                </OpprettSakProvider>
            )}
        </>
    );
}
