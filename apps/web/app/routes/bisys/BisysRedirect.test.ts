import { describe, expect, it, vi } from "vitest";

vi.mock("~/env.server.ts", () => ({ env: { BISYS_URL: "https://bisys.example/rtv-bidrag/" } }));

import { loader } from "./BisysRedirect.ts";

describe("BisysRedirect", () => {
    it("sender med parameterne til Bisys, men ikke enhet", async () => {
        const svar = await loader({
            params: { target: "brukeroversikt" },
            request: new Request(
                "https://bidrag.example/bisys/brukeroversikt?ident=obfuskert-person&sessionState=abc&enhet=4806",
            ),
        });
        expect(svar.headers.get("Location")).toBe(
            "https://bisys.example/rtv-bidrag/Brukeroversikt.do?ident=obfuskert-person&sessionState=abc",
        );
    });
});
