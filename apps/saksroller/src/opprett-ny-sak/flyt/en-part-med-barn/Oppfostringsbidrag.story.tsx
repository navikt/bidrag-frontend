import type { MotpartBarnRelasjon, PersonDto } from "@bidrag/api/PersonApi";
import { barnkurver, testpersoner } from "../../../../playwright/opprett-ny-sak/fixtures";
import { OpprettSakSkjemaStory } from "../../../../playwright/opprett-ny-sak/OpprettSak.story";

export const Standard = ({
    person = testpersoner.bidragspliktig,
    relasjoner = barnkurver,
}: {
    person?: PersonDto;
    relasjoner?: MotpartBarnRelasjon[];
} = {}) => (
    <OpprettSakSkjemaStory
        scenario={{
            sakstype: "OPPFOSTRINGSBIDRAG",
            person,
            rolle: "bidragspliktig",
            relasjoner,
        }}
    />
);
