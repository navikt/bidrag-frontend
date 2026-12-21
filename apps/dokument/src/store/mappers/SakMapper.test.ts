import { describe, expect, it } from "vitest";
import type { Person } from "../../types/person";
import type { Sak } from "../../types/sak";
import SakMapper from "./SakMapper";

const tidligereIdent = "55049200000";
const nyIdent = "15049200000";
const bm = "19049600000";

const sak = (bpIdent: string) =>
    ({
        saksnummer: "2600001",
        eierfogd: "4806",
        roller: [
            { foedselsnummer: bpIdent, rolleType: "BP" },
            { foedselsnummer: bm, rolleType: "BM" },
        ],
    }) as unknown as Sak;

describe("SakMapper.mapSakerForPerson", () => {
    it("finner rollen når saken er koblet mot en tidligere ident til personen", () => {
        const [mappet] = SakMapper.mapSakerForPerson(
            [sak(tidligereIdent)],
            { ident: nyIdent } as Person,
            [],
            [],
            [nyIdent, tidligereIdent],
        );

        expect(mappet.rolle?.rolleType).toBe("BP");
        expect(mappet.motsattRolle?.rolleType).toBe("BM");
    });

    it("finner ikke rollen når identene ikke tilhører samme person", () => {
        const [mappet] = SakMapper.mapSakerForPerson([sak(tidligereIdent)], { ident: nyIdent } as Person, []);

        expect(mappet.rolle).toBeUndefined();
    });
});
