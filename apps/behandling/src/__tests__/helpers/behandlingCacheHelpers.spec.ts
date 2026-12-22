import { describe, expect, it } from "vitest";
import { behandlingMockApiData } from "../../__mocks__/testdata/behandlingTestData";
import { medBegrunnelserFraCache } from "../../common/helpers/behandlingCacheHelpers";

const barn = behandlingMockApiData.virkningstidspunktV3.barn[0];
const medBarn = (endring: Partial<typeof barn>) => ({
    ...behandlingMockApiData,
    virkningstidspunktV3: { ...behandlingMockApiData.virkningstidspunktV3, barn: [{ ...barn, ...endring }] },
});

describe("medBegrunnelserFraCache", () => {
    it("beholder begrunnelsene fra cachen og bruker resten fra svaret", () => {
        const nyereBegrunnelse = { innhold: "Nyere begrunnelse", kunINotat: "Nyere begrunnelse", gjelder: barn.rolle };
        const cache = medBarn({ begrunnelse: nyereBegrunnelse, virkningstidspunkt: "2025-01-01" });
        const svar = medBarn({
            begrunnelse: { innhold: "Eldre begrunnelse", kunINotat: "Eldre begrunnelse", gjelder: barn.rolle },
            virkningstidspunkt: "2025-03-01",
        });

        const resultat = medBegrunnelserFraCache(cache, svar).virkningstidspunktV3.barn[0];

        expect(resultat.begrunnelse).toEqual(nyereBegrunnelse);
        expect(resultat.virkningstidspunkt).toBe("2025-03-01");
    });

    it("bruker svaret når cachen er tom", () => {
        const svar = medBarn({ virkningstidspunkt: "2025-03-01" });

        expect(medBegrunnelserFraCache(undefined, svar).virkningstidspunktV3.barn[0].virkningstidspunkt).toBe(
            "2025-03-01",
        );
    });
});
