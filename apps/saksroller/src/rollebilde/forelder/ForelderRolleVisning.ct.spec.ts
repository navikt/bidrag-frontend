import { expect, test } from "@bidrag/common/playwright/testing/ctTest.ts";
import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";
import type { Page } from "@playwright/test";

const STORY_BEGGE_KJENT = "rollebilde/forelder/ForelderRolleVisning/BeggeRollerISak";
const STORY_BM_MANGLER = "rollebilde/forelder/ForelderRolleVisning/BidragsmottakerMangler";
const STORY_BP_PLASSHOLDER = "rollebilde/forelder/ForelderRolleVisning/BidragspliktigManglerMedPlassholderRolle";

async function mockPersonInformasjonForIdentFørMount(page: Page, ident: string, visningsnavn: string) {
    await page.route("**/proxy/bidrag-person/informasjon/", async (route) => {
        const requestIdent = (route.request().postDataJSON() as { ident: string }).ident;
        const navnForRequest = requestIdent === ident ? visningsnavn : "Ukjent";
        await route.fulfill({ json: { ident: requestIdent, visningsnavn: navnForRequest } });
    });
}

test.describe("ForelderRolleVisning", () => {
    test("viser teknisk feil når personoppslag for bidragsmottaker feiler", async ({ mount, page }) => {
        await page.route("**/proxy/bidrag-person/informasjon/", (route) => route.fulfill({ status: 500 }));
        const component = await mount(STORY_BM_MANGLER);
        await component.getByRole("button", { name: "Legg til person" }).click();
        const søkefelt = component.getByRole("searchbox", { name: "Søk etter bidragsmottaker" });
        await søkefelt.fill(genererFnr());
        await søkefelt.press("Enter");

        await expect(component.getByText("Kunne ikke hente personen. Prøv igjen senere.")).toBeVisible();
        await expect(component.getByText("Ingen treff på oppgitt ident")).toHaveCount(0);
    });

    test("viser innloggingsfeil når personoppslag ikke er autentisert", async ({ mount, page }) => {
        await page.route("**/proxy/bidrag-person/informasjon/", (route) => route.fulfill({ status: 401 }));
        const component = await mount(STORY_BM_MANGLER);
        await component.getByRole("button", { name: "Legg til person" }).click();
        const søkefelt = component.getByRole("searchbox", { name: "Søk etter bidragsmottaker" });
        await søkefelt.fill(genererFnr());
        await søkefelt.press("Enter");

        await expect(component.getByText(/Du er ikke logget inn/)).toBeVisible();
    });

    test("viser tilgangsfeil når personoppslag for bidragsmottaker avvises", async ({ mount, page }) => {
        await page.route("**/proxy/bidrag-person/informasjon/", (route) => route.fulfill({ status: 403 }));
        const component = await mount(STORY_BM_MANGLER);
        await component.getByRole("button", { name: "Legg til person" }).click();
        const søkefelt = component.getByRole("searchbox", { name: "Søk etter bidragsmottaker" });
        await søkefelt.fill(genererFnr());
        await søkefelt.press("Enter");

        await expect(component.getByText(/Du har ikke tilgang til informasjon om denne personen/)).toBeVisible();
    });

    test("beholder plasseringen av handlingene mens personoppslaget pågår", async ({ mount, page }) => {
        let fullførOppslag!: () => void;
        const ventPåOppslag = new Promise<void>((resolve) => {
            fullførOppslag = resolve;
        });
        await page.route("**/proxy/bidrag-person/informasjon/", async (route) => {
            await ventPåOppslag;
            await route.fulfill({ status: 404 });
        });
        const component = await mount(STORY_BM_MANGLER);
        await component.getByRole("button", { name: "Legg til person" }).click();
        const søkefelt = component.getByRole("searchbox", { name: "Søk etter bidragsmottaker" });
        const avbryt = component.getByRole("button", { name: "Avbryt" });
        await søkefelt.fill(genererFnr());
        await avbryt.hover();
        const plassering = await avbryt.evaluate((element) => element.getBoundingClientRect().y);
        await søkefelt.press("Enter");
        await expect(component.locator('[aria-busy="true"]')).toBeVisible();
        const nyPlassering = await avbryt.evaluate((element) => element.getBoundingClientRect().y);
        expect(Math.abs(nyPlassering - plassering)).toBeLessThan(3);
        fullførOppslag();
        await expect(component.getByText("Ingen treff på oppgitt ident")).toBeVisible();
    });

    test("viser begge roller side om side i samme grid når begge er kjent fra start", async ({ mount }) => {
        const component = await mount(STORY_BEGGE_KJENT);

        await expect(component.getByRole("heading", { name: "Bidragspliktig", level: 2 })).toBeVisible();
        await expect(component.getByText("Ola Nordmann")).toBeVisible();

        await expect(component.getByRole("heading", { name: "Bidragsmottaker", level: 2 })).toBeVisible();
        await expect(component.getByText("Kari Nordmann")).toBeVisible();

        await expect(component.getByRole("button", { name: "Legg til person" })).toHaveCount(0);
        await expect(component.getByRole("button", { name: "Endre", exact: true })).toHaveCount(0);
        await expect(component.getByRole("button", { name: /Fjern/ })).toHaveCount(0);
    });

    test("bidragsmottaker mangler (unntak) - viser 'Ukjent - ikke registrert' og 'Legg til person'", async ({
        mount,
    }) => {
        const component = await mount(STORY_BM_MANGLER);

        await expect(component.getByText("Ola Nordmann")).toBeVisible();
        await expect(component.getByText("Ukjent - ikke registrert")).toBeVisible();
        await expect(component.getByRole("button", { name: "Legg til person" })).toBeVisible();
    });

    test("uthevPerson (context-mock, ikke useHentPersonData/'personer') fremhever kun bidragspliktig", async ({
        mount,
    }) => {
        const component = await mount(STORY_BEGGE_KJENT);
        const identRaderMedFremheving = component.locator('[data-uthevet="true"]');

        await expect(identRaderMedFremheving).toHaveCount(1);
    });

    test("klikk på 'Legg til person' for manglende bidragsmottaker åpner søkevisning", async ({ mount }) => {
        const component = await mount(STORY_BM_MANGLER);

        await component.getByRole("button", { name: "Legg til person" }).click();

        await expect(component.getByRole("heading", { name: "Legg til bidragsmottaker" })).toBeVisible();
        await expect(component.getByRole("dialog", { name: "Legg til bidragsmottaker" })).toBeVisible();
    });

    test("inline-visning åpner søket i skjemaet uten modal", async ({ mount }) => {
        const component = await mount(`${STORY_BM_MANGLER}Inline`);

        await component.getByRole("button", { name: "Legg til person" }).click();

        await expect(component.getByRole("region", { name: "Legg til bidragsmottaker" })).toBeVisible();
        await expect(component.page().getByRole("dialog")).toHaveCount(0);
    });

    test("søker opp og legger til bidragsmottaker - mocker et ekte nettverkskall (ikke context)", async ({
        mount,
        page,
    }) => {
        const bmIdent = genererFnr();

        await mockPersonInformasjonForIdentFørMount(page, bmIdent, "Kari Nordmann");
        const component = await mount(STORY_BM_MANGLER);

        await component.getByRole("button", { name: "Legg til person" }).click();
        await component.getByRole("searchbox", { name: "Søk etter bidragsmottaker" }).fill(bmIdent);
        await component.getByRole("button", { name: "Søk", exact: true }).click();

        await expect(component.getByText("Kari Nordmann")).toBeVisible();
        await expect(component.getByRole("button", { name: "Legg til person" })).toHaveCount(0);
    });

    test("viser info om nyeste fødselsnummer i kortet etter at søket er lukket", async ({ mount, page }) => {
        const gammelIdent = genererFnr();
        const nyIdent = genererFnr();
        await page.route("**/proxy/bidrag-person/informasjon/", (route) => {
            const requestIdent = (route.request().postDataJSON() as { ident: string }).ident;
            const person = [gammelIdent, nyIdent].includes(requestIdent)
                ? { ident: nyIdent, visningsnavn: "Kari Nyfnr" }
                : { ident: requestIdent, visningsnavn: "Ukjent" };
            return route.fulfill({ json: person });
        });
        const component = await mount(STORY_BM_MANGLER);

        await component.getByRole("button", { name: "Legg til person" }).click();
        await component.getByRole("searchbox", { name: "Søk etter bidragsmottaker" }).fill(gammelIdent);
        await component.getByRole("button", { name: "Søk", exact: true }).click();

        await expect(component.getByText("Kari Nyfnr")).toBeVisible();
        await expect(component.getByRole("searchbox")).toHaveCount(0);
        await expect(component.getByText(`Bruker nyeste fødselsnummer ${nyIdent}`)).toBeVisible();
    });

    test("bidragspliktig som mangler er en rolle med tomt fødselsnummer (reell API-form) - kan legges til og angres", async ({
        mount,
        page,
    }) => {
        const bpIdent = genererFnr();

        await mockPersonInformasjonForIdentFørMount(page, bpIdent, "Ny Bidragspliktig");
        const component = await mount(STORY_BP_PLASSHOLDER);

        await expect(component.getByText("Ukjent - ikke registrert")).toBeVisible();
        await component.getByRole("button", { name: "Legg til person" }).click();
        await component.getByRole("searchbox", { name: "Søk etter bidragspliktig" }).fill(bpIdent);
        await component.getByRole("button", { name: "Søk", exact: true }).click();

        await expect(component.getByText("Ny Bidragspliktig")).toBeVisible();
        await expect(component.getByText("Ny", { exact: true })).toBeVisible();
        await expect(component.getByRole("button", { name: "Legg til person" })).toHaveCount(0);
        await expect(component.getByRole("button", { name: "Fjern" })).toBeVisible();

        await component.getByRole("button", { name: "Fjern" }).click();

        await expect(component.getByText("Ny Bidragspliktig")).toHaveCount(0);
        await expect(component.getByRole("button", { name: "Legg til person" })).toBeVisible();
    });
});
