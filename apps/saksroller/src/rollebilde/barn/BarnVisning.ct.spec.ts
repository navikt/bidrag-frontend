import { expect, test } from "@bidrag/common/playwright/testing/ctTest.ts";
import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";

const STORY_UTEN_RM = "rollebilde/barn/BarnVisning/UtenReellMottaker";
const STORY_REELL_MOTTAKER_UTEN_NAVN = "rollebilde/barn/BarnVisning/ReellMottakerUtenNavn";
const STORY_NYTT_BARN = "rollebilde/barn/BarnVisning/NyttBarnKanFjernes";
const STORY_MYNDIG_BARN = "rollebilde/barn/BarnVisning/MyndigBarn";

test.describe("BarnVisning", () => {
    test("fjerner kun det nye barnet via Fjern barn-knappen, uten å påvirke andre barn", async ({ mount }) => {
        const component = await mount(STORY_NYTT_BARN);

        await expect(component.getByText("Nytt Barn", { exact: true })).toBeVisible();
        await expect(component.getByText("Eksisterende Barn")).toBeVisible();
        await expect(component.getByText("Ny", { exact: true })).toBeVisible();

        await component.getByRole("button", { name: "Fjern barn" }).click();

        await expect(component.getByText("Nytt Barn", { exact: true })).toHaveCount(0);
        await expect(component.getByText("Eksisterende Barn")).toBeVisible();
    });

    test("bidragsmottaker kan velges for myndig barn", async ({ mount }) => {
        const component = await mount(STORY_MYNDIG_BARN);

        await component.getByRole("button", { name: "Legg til reell mottaker" }).click();

        let mottakerValg = component.getByRole("combobox", { name: "Hvem er reell mottaker?" });
        await mottakerValg.selectOption("barnet_selv");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await component.getByRole("button", { name: "Endre reell mottaker" }).click();

        mottakerValg = component.getByRole("combobox", { name: "Hvem er reell mottaker?" });
        await expect(mottakerValg.getByRole("option", { name: "Bidragsmottaker" })).toBeEnabled();
        await mottakerValg.selectOption("ingen");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await expect(component.getByRole("button", { name: "Legg til reell mottaker" })).toBeVisible();
    });

    test("viser valgt mottaker når personoppslaget fullføres etter at redigeringen åpnes", async ({ mount, page }) => {
        let fullførPersonoppslag!: () => void;
        const ventPåPersonoppslag = new Promise<void>((resolve) => {
            fullførPersonoppslag = resolve;
        });
        await page.route("**/proxy/bidrag-person/informasjon/", async (route) => {
            const { ident } = route.request().postDataJSON() as { ident: string };
            await ventPåPersonoppslag;
            await route.fulfill({ json: { ident, visningsnavn: "Funnet Mottaker" } });
        });
        const personoppslag = page.waitForRequest("**/proxy/bidrag-person/informasjon/");

        const component = await mount(STORY_REELL_MOTTAKER_UTEN_NAVN);
        await personoppslag;
        await component.getByRole("button", { name: "Endre reell mottaker" }).click();

        const redigering = component.getByRole("dialog", { name: "Endre reell mottaker" });
        await expect(redigering.getByRole("searchbox", { name: "Person- eller samhandlerident" })).toBeVisible();
        await expect(redigering.getByText("Funnet Mottaker")).toHaveCount(0);

        fullførPersonoppslag();

        await expect(redigering.getByText("Funnet Mottaker")).toBeVisible();
    });

    test("viser samhandler etter et mislykket søk etterfulgt av et vellykket søk", async ({ mount, page }) => {
        const ukjentIdent = genererFnr();
        const samhandlerIdent = genererFnr();
        await page.route("**/proxy/bidrag-person/informasjon/", async (route) => {
            const { ident } = route.request().postDataJSON() as { ident: string };
            if (ident === ukjentIdent) {
                await route.fulfill({ status: 404, json: { message: "Fant ikke person" } });
                return;
            }
            await route.fulfill({ json: { ident, visningsnavn: "Funnet Mottaker" } });
        });

        const component = await mount(STORY_UTEN_RM);
        await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
        await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("annen");
        const søkefelt = component.getByRole("searchbox", { name: "Person- eller samhandlerident" });
        await søkefelt.fill(ukjentIdent);
        await søkefelt.press("Enter");
        await expect(component.getByText("Ingen treff på oppgitt ident")).toBeVisible();

        await søkefelt.fill(samhandlerIdent);
        await søkefelt.press("Enter");
        await expect(
            component.getByRole("dialog", { name: "Endre reell mottaker" }).getByText("Funnet Mottaker"),
        ).toBeVisible();
    });

    test("forkaster valgt mottaker når nedtrekkslisten byttes til barnet selv og tilbake", async ({ mount, page }) => {
        const mottakerIdent = genererFnr();
        await page.route("**/proxy/bidrag-person/informasjon/", (route) =>
            route.fulfill({ json: { ident: mottakerIdent, visningsnavn: "Funnet Mottaker" } }),
        );
        const component = await mount(STORY_UTEN_RM);
        await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
        const dialog = component.getByRole("dialog", { name: "Endre reell mottaker" });
        const mottakerValg = dialog.getByRole("combobox", { name: "Hvem er reell mottaker?" });
        await expect(mottakerValg).toHaveValue("ingen");
        await mottakerValg.selectOption("annen");
        const søk = dialog.getByRole("searchbox", { name: "Person- eller samhandlerident" });
        await søk.fill(mottakerIdent);
        await søk.press("Enter");
        await expect(dialog.getByText("Funnet Mottaker")).toBeVisible();

        await mottakerValg.selectOption("barnet_selv");
        await expect(dialog.getByText("Funnet Mottaker")).toHaveCount(0);
        await mottakerValg.selectOption("annen");
        await expect(dialog.getByText("Funnet Mottaker")).toHaveCount(0);
        await expect(dialog.getByRole("searchbox", { name: "Person- eller samhandlerident" })).toHaveValue("");
    });
});
