import { describe, expect, it } from "vitest";
import { sakstilknytningVisning } from "./SakstilknyttningPanel";

describe("sakstilknytningVisning", () => {
    it("viser lasting mens sakene hentes", () => {
        expect(sakstilknytningVisning({ isLoading: true, isModalOpen: false, isError: false })).toBe("laster");
    });

    it("viser tabellen mens en modal er åpen, også når sakene hentes på nytt", () => {
        expect(sakstilknytningVisning({ isLoading: true, isModalOpen: true, isError: false })).toBe("tabell");
    });

    it("viser feil i stedet for en tom tabell når sakene ikke kan hentes", () => {
        expect(sakstilknytningVisning({ isLoading: false, isModalOpen: false, isError: true })).toBe("feil");
    });

    it("viser tabellen når sakene er hentet", () => {
        expect(sakstilknytningVisning({ isLoading: false, isModalOpen: false, isError: false })).toBe("tabell");
    });
});
