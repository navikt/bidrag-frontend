import { SecuritySessionUtils } from "@bidrag/common";
import { useQuery } from "@tanstack/react-query";
import { useFlag, useUnleashClient } from "@unleash/proxy-client-react";
import { useEffect } from "react";

export default function useFeatureToogle() {
    const isMockEnabled = false;
    const enableEttersendingsoppgave = useFlag("forsendelse.ettersendingsoppgave");
    const visDokumentmalKode = useFlag("forsendelse.vis_dokumentmalkode");
    const isAdminEnabled = useFlag("behandling.admin");
    const utvikler = useFlag("bidrag.utvikler");
    const client = useUnleashClient();
    const { data: userId } = useQuery({
        queryKey: ["user"],
        queryFn: async () => SecuritySessionUtils.hentSaksbehandlerId(),
        initialData: () => (isMockEnabled ? "" : undefined),
        staleTime: isMockEnabled ? 0 : Infinity,
    });

    useEffect(() => {
        client.updateContext({
            userId,
        });
    }, [userId]);

    return {
        isEttersendingsoppgaveEnabled: enableEttersendingsoppgave,
        visDokumentmalKode: visDokumentmalKode,
        isAdminEnabled,
        isDeveloper: utvikler,
    };
}
