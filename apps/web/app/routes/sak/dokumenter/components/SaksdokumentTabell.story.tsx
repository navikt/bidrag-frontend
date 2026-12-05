import { StoryRamme } from "@bidrag/common/playwright/testing/StoryRamme.tsx";
import { journalposter } from "./DokumentTre.story";
import { useDokumentState } from "./hooks/useDokumentState";
import { SaksdokumentTabell } from "./SaksdokumentTabell";

function Tabell() {
    const { data, menyState } = useDokumentState(journalposter);

    return (
        <div style={{ width: 900 }}>
            <SaksdokumentTabell
                journalposter={data.journalposter}
                dokumenter={data.dokumenter}
                sakRoller={[]}
                menyState={menyState}
                harBlandingFarBid={data.harBlandingFarBid}
            />
        </div>
    );
}

export const TabellMedVedlegg = () => (
    <StoryRamme>
        <Tabell />
    </StoryRamme>
);
