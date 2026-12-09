import type { MotpartBarnRelasjon } from "@bidrag/api/PersonApi";
import { barnkurver, testpersoner } from "../../../../playwright/opprett-ny-sak/fixtures";
import { OpprettSakSkjemaStory } from "../../../../playwright/opprett-ny-sak/OpprettSak.story";

export const Standard = ({ relasjoner = barnkurver }: { relasjoner?: MotpartBarnRelasjon[] } = {}) => (
    <OpprettSakSkjemaStory
        scenario={{
            sakstype: "FARSKAP",
            person: testpersoner.bidragsmottaker,
            rolle: "bidragsmottaker",
            relasjoner,
        }}
    />
);
