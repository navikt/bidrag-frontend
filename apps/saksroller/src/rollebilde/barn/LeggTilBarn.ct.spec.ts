import { expect, test } from "@bidrag/common/playwright/testing/ctTest.ts";
import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";
import type { Page } from "@playwright/test";
import { BARN_PÅ_GAMMEL_IDENT } from "./LeggTilBarn.story.tsx";

const STORY = "rollebilde/barn/LeggTilBarn/MedBidragsmottaker";

async function mockPersonInformasjonFørMount(
    page: Page,
    svar: Record<string, { ident: string; visningsnavn: string; fødselsdato?: string }>,
) {
    await page.route("**/proxy/bidrag-person/informasjon/", async (route) => {
        const requestIdent = (route.request().postDataJSON() as { ident: string }).ident;
        const treff = svar[requestIdent];
        if (!treff) {
            await route.fulfill({ status: 404, json: { message: "Fant ikke person" } });
            return;
        }
        await route.fulfill({ json: treff });
    });
}

test.describe("LeggTilBarn", () => {
    test("viser teknisk feil når personoppslag for barn feiler", async ({ mount, page }) => {
        await page.route("**/proxy/bidrag-person/informasjon/", (route) => route.fulfill({ status: 500 }));
        const component = await mount(STORY);
        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        const søkefelt = component.getByRole("searchbox", { name: "Søk etter barn" });
        await søkefelt.fill(genererFnr());
        await søkefelt.press("Enter");

        await expect(component.getByText("Kunne ikke hente personen. Prøv igjen senere.")).toBeVisible();
        await expect(component.getByText("Ingen treff på oppgitt ident")).toHaveCount(0);
    });

    test("viser tilgangsfeil når personoppslag for barn avvises", async ({ mount, page }) => {
        await page.route("**/proxy/bidrag-person/informasjon/", (route) => route.fulfill({ status: 403 }));
        const component = await mount(STORY);
        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        const søkefelt = component.getByRole("searchbox", { name: "Søk etter barn" });
        await søkefelt.fill(genererFnr());
        await søkefelt.press("Enter");

        await expect(component.getByText(/Du har ikke tilgang til informasjon om denne personen/)).toBeVisible();
    });

    test("fullflyt: krever søk, forkaster gammelt treff ved nytt søk og legger til funnet barn", async ({
        mount,
        page,
    }) => {
        const barnIdent = genererFnr();
        const ukjentIdent = genererFnr();
        await mockPersonInformasjonFørMount(page, {
            [barnIdent]: { ident: barnIdent, visningsnavn: "Lite Barn", fødselsdato: "2015-01-01" },
        });
        const component = await mount(STORY);
        const dialog = component.getByRole("dialog", { name: "Legg til nytt barn i saken" });
        const søkefelt = component.getByRole("searchbox", { name: "Søk etter barn" });
        const leggTil = component.getByRole("button", { name: "Legg til", exact: true });

        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        await expect(dialog).toBeVisible();
        await leggTil.click();
        await expect(
            component.locator(".aksel-inline-message").filter({
                hasText: "Søk opp barnet med fødselsnummer eller D-nummer først",
            }),
        ).toHaveAttribute("data-color", "warning");

        await søkefelt.fill(barnIdent);
        await component.getByRole("button", { name: "Søk", exact: true }).click();
        await expect(component.getByTitle("Lite Barn")).toBeVisible();
        await expect(component.getByText("Bruker nyeste fødselsnummer")).toHaveCount(0);

        await søkefelt.fill(ukjentIdent);
        await expect(component.getByTitle("Lite Barn")).toHaveCount(0);
        await søkefelt.press("Enter");
        await expect(
            component.locator(".aksel-inline-message").filter({ hasText: "Ingen treff på oppgitt ident" }),
        ).toHaveAttribute("data-color", "warning");
        await leggTil.click();
        await expect(dialog).toBeVisible();

        await søkefelt.fill(barnIdent);
        await søkefelt.press("Enter");
        await expect(component.getByTitle("Lite Barn")).toBeVisible();
        await leggTil.click();
        await expect(dialog).toHaveCount(0);
    });

    test("viser info om nyeste fødselsnummer når personen har fått nytt fødselsnummer", async ({ mount, page }) => {
        const gammelIdent = genererFnr();
        const nyIdent = genererFnr();
        await mockPersonInformasjonFørMount(page, {
            [gammelIdent]: { ident: nyIdent, visningsnavn: "Lite Barn", fødselsdato: "2015-01-01" },
        });

        const component = await mount(STORY);
        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        await component.getByRole("searchbox", { name: "Søk etter barn" }).fill(gammelIdent);
        await component.getByRole("searchbox", { name: "Søk etter barn" }).press("Enter");

        await expect(component.getByText(`Bruker nyeste fødselsnummer ${nyIdent}`)).toBeVisible();
        await expect(component.getByTitle("Lite Barn")).toBeVisible();
    });

    test("avviser barn som er i saken på en tidligere ident, også når oppslaget på den gamle identen er utdatert", async ({
        mount,
        page,
    }) => {
        const nyIdent = genererFnr();
        await mockPersonInformasjonFørMount(page, {
            [nyIdent]: { ident: nyIdent, visningsnavn: "Lite Barn", fødselsdato: "2015-01-01" },
        });
        // Oppslaget på den gamle identen gir bare den gamle (som fra cache). Oppslaget på den nye gir begge.
        await page.route(/\/proxy\/bidrag-person\/personidenter$/, async (route) => {
            const { ident } = route.request().postDataJSON() as { ident: string };
            const identer =
                ident === nyIdent
                    ? [
                          { ident: BARN_PÅ_GAMMEL_IDENT, gruppe: "FOLKEREGISTERIDENT", historisk: true },
                          { ident: nyIdent, gruppe: "FOLKEREGISTERIDENT", historisk: false },
                      ]
                    : [{ ident, gruppe: "FOLKEREGISTERIDENT", historisk: false }];
            await route.fulfill({ json: identer });
        });
        const component = await mount("rollebilde/barn/LeggTilBarn/MedBarnPåGammelIdent");
        const dialog = component.getByRole("dialog", { name: "Legg til nytt barn i saken" });

        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        await component.getByRole("searchbox", { name: "Søk etter barn" }).fill(nyIdent);
        await component.getByRole("searchbox", { name: "Søk etter barn" }).press("Enter");
        await expect(component.getByTitle("Lite Barn")).toBeVisible();

        await expect(async () => {
            await component.getByRole("button", { name: "Legg til", exact: true }).click();
            await expect(component.getByText(/er allerede lagt til i saken/)).toBeVisible({ timeout: 1000 });
        }).toPass();
        await expect(dialog).toBeVisible();
    });

    test("velger barnet selv som standard for myndig barn, men tillater BM", async ({ mount, page }) => {
        const barnIdent = genererFnr();
        await mockPersonInformasjonFørMount(page, {
            [barnIdent]: {
                ident: barnIdent,
                visningsnavn: "Voksent Barn",
                fødselsdato: `${new Date().getFullYear() - 19}-01-01`,
            },
        });
        const component = await mount(STORY);
        const dialog = component.getByRole("dialog", { name: "Legg til nytt barn i saken" });

        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        await component.getByRole("searchbox", { name: "Søk etter barn" }).fill(barnIdent);
        await component.getByRole("searchbox", { name: "Søk etter barn" }).press("Enter");
        const mottaker = dialog.getByRole("combobox", { name: "Hvem er reell mottaker?" });
        await expect(mottaker).toHaveValue("barnet_selv");
        await mottaker.selectOption("ingen");
        await expect(mottaker).toHaveValue("ingen");
        await dialog.getByRole("button", { name: "Legg til", exact: true }).click();
        await expect(dialog).toHaveCount(0);
    });

    test("krever ident på samhandler før myndig barn legges til", async ({ mount, page }) => {
        const barnIdent = genererFnr();
        await mockPersonInformasjonFørMount(page, {
            [barnIdent]: {
                ident: barnIdent,
                visningsnavn: "Voksent Barn",
                fødselsdato: `${new Date().getFullYear() - 19}-01-01`,
            },
        });
        const component = await mount(STORY);
        const dialog = component.getByRole("dialog", { name: "Legg til nytt barn i saken" });

        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        await component.getByRole("searchbox", { name: "Søk etter barn" }).fill(barnIdent);
        await component.getByRole("searchbox", { name: "Søk etter barn" }).press("Enter");
        await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("annen");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();

        await expect(component.getByText("Velg eller søk opp en reell mottaker før du legger til.")).toBeVisible();
        await expect(dialog).toBeVisible();
    });

    test("inline-visning åpner barnesøket i skjemaet uten modal", async ({ mount }) => {
        const component = await mount(`${STORY}Inline`);

        await component.getByRole("button", { name: "Legg til nytt barn" }).click();

        await expect(component.getByRole("region", { name: "Legg til nytt barn i saken" })).toBeVisible();
        await expect(component.page().getByRole("dialog")).toHaveCount(0);
    });
});
