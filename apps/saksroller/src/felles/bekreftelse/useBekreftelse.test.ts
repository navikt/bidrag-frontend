import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBekreftelse } from "./useBekreftelse";

const tilstand = vi.hoisted(() => ({ verdier: [] as unknown[], indeks: 0 }));
vi.mock("react", () => ({
    useState: (start: unknown) => {
        const indeks = tilstand.indeks++;
        if (!(indeks in tilstand.verdier)) tilstand.verdier[indeks] = start;
        return [
            tilstand.verdier[indeks],
            (verdi: unknown) => {
                tilstand.verdier[indeks] = typeof verdi === "function" ? verdi(tilstand.verdier[indeks]) : verdi;
            },
        ];
    },
}));
const render = (identer: string[]) => {
    tilstand.indeks = 0;
    return useBekreftelse(identer);
};
beforeEach(() => {
    tilstand.verdier = [];
    tilstand.indeks = 0;
});
describe("bekreftelse gjelder bare gjeldende valg", () => {
    it("beholder bekreftelsen ved uendret kombinasjon", () => {
        render(["barn|bp"]).settBekreftet(true);
        expect(render(["barn|bp"]).bekreftet).toBe(true);
    });
    it("gjenoppretter ikke bekreftelsen etter bortvalg", () => {
        render(["barn|bp"]).settBekreftet(true);
        render([]);
        expect(render(["barn|bp"]).bekreftet).toBe(false);
    });
    it("krever ny bekreftelse også når forelderen byttes bort og tilbake", () => {
        render(["barn|bp"]).settBekreftet(true);
        render(["barn|annen"]).settBekreftet(true);
        expect(render(["barn|bp"]).bekreftet).toBe(false);
    });
});
