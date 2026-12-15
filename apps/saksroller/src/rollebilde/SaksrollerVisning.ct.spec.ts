import { expect, test } from "@bidrag/common/playwright/testing/ctTest.ts";
import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";
import { samhandler } from "../../playwright/opprett-ny-sak/fixtures.ts";
import { lagRolle, lagSak, testpersoner } from "../../playwright/saksroller/fixtures.ts";
import { mockSaksrollerApi } from "../../playwright/saksroller/network.ts";

const STORY = "rollebilde/SaksrollerVisning/Standard";
const nyttBarn = { ident: genererFnr(), visningsnavn: "Nytt Barn", fødselsdato: "2016-05-01" };
const barnMedUkjentReellMottaker = {
    ident: genererFnr(),
    visningsnavn: "Barn med eldre reell mottaker",
    fødselsdato: "2014-05-01",
};
const eldreReellMottaker = {
    ident: genererFnr(),
    visningsnavn: "Eldre reell mottaker",
    fødselsdato: "1980-01-01",
};
const annenForelderIdent = genererFnr();

function lagOppfostringsbidragSak() {
    return lagSak({
        arbeidsfordeling: "OPS",
        roller: [
            lagRolle({ fodselsnummer: testpersoner.bidragspliktig.ident, type: "BP", rolleType: "BP" }),
            lagRolle({
                fodselsnummer: barnMedUkjentReellMottaker.ident,
                type: "BA",
                rolleType: "BA",
                // Den eldre DTO-en har ident og verge, men ikke mottakertype.
                reellMottaker: { ident: eldreReellMottaker.ident, verge: true },
            }),
        ],
    });
}

const oppfostringsbidragPersoner = {
    [barnMedUkjentReellMottaker.ident]: barnMedUkjentReellMottaker,
    [eldreReellMottaker.ident]: eldreReellMottaker,
};

async function mockAvvistMottakeroppslag(page: import("@playwright/test").Page, status: number) {
    await mockSaksrollerApi(page, {
        sak: lagOppfostringsbidragSak(),
        personOverrides: oppfostringsbidragPersoner,
    });
    const oppslag: string[] = [];
    await page.route(/\/proxy\/bidrag-person\/informasjon\/?$/, (route) => {
        if (route.request().postDataJSON().ident !== eldreReellMottaker.ident) return route.fallback();
        oppslag.push(route.request().url());
        return route.fulfill({ status, json: {} });
    });
    return oppslag;
}

async function leggTilNyttBarn(component: import("@playwright/test").Locator) {
    await component.getByRole("button", { name: "Legg til nytt barn" }).click();
    const søk = component.getByRole("searchbox", { name: "Søk etter barn" });
    await søk.fill(nyttBarn.ident);
    await søk.press("Enter");
    await component.getByRole("button", { name: "Legg til", exact: true }).click();
}

const utenBidragspliktig = [
    lagRolle({ fodselsnummer: testpersoner.bidragsmottaker.ident, type: "BM", rolleType: "BM" }),
    lagRolle({ fodselsnummer: testpersoner.barn.ident, type: "BA", rolleType: "BA" }),
];

async function leggTilBidragspliktig(component: import("@playwright/test").Locator, ident: string) {
    await component.getByRole("button", { name: "Legg til person" }).click();
    await component.getByRole("searchbox", { name: "Søk etter bidragspliktig" }).fill(ident);
    await component.getByRole("button", { name: "Søk", exact: true }).click();
}

test.describe("SaksrollerVisning", () => {
    test("gjenvalg av samme RM bevarer verge og gir ingen endring i payloaden", async ({ mount, page }) => {
        const mottaker = { ident: genererFnr(), visningsnavn: "Test Lagret Mottaker", fødselsdato: "1980-01-01" };
        const sak = lagSak({
            roller: [
                lagRolle({ fodselsnummer: testpersoner.bidragspliktig.ident, type: "BP", rolleType: "BP" }),
                lagRolle({ fodselsnummer: testpersoner.bidragsmottaker.ident, type: "BM", rolleType: "BM" }),
                lagRolle({
                    fodselsnummer: testpersoner.barn.ident,
                    type: "BA",
                    rolleType: "BA",
                    reellMottaker: { ident: mottaker.ident, verge: true },
                }),
            ],
        });
        const { requests } = await mockSaksrollerApi(page, {
            sak,
            personOverrides: { [mottaker.ident]: mottaker, [nyttBarn.ident]: nyttBarn },
        });
        const component = await mount(STORY);
        await component.getByRole("button", { name: "Endre reell mottaker" }).click();
        const dialog = component.getByRole("dialog", { name: "Endre reell mottaker" });
        const søk = dialog.getByRole("searchbox", { name: "Person- eller samhandlerident" });
        await søk.fill(mottaker.ident);
        await søk.press("Enter");
        await expect(dialog.getByRole("checkbox", { name: /^Reell mottaker er verge for/ })).toBeChecked();
        await dialog.getByRole("button", { name: "Legg til", exact: true }).click();
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await expect(component.getByText("Ingen endringer å lagre.", { exact: true })).toBeVisible();
        expect(requests.update).toBeUndefined();
        await leggTilNyttBarn(component);
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await expect
            .poll(() => requests.update?.roller)
            .toEqual(
                expect.arrayContaining([
                    expect.objectContaining({
                        type: "BA",
                        fodselsnummer: testpersoner.barn.ident,
                        reellMottaker: { ident: mottaker.ident, verge: true },
                    }),
                ]),
            );
    });
    test("lagret RM som legges til som BP utløser kontroll av lagrede barn", async ({ mount, page }) => {
        const mottaker = { ident: genererFnr(), visningsnavn: "Test Mottaker Som BP", fødselsdato: "1980-01-01" };
        const sak = lagSak({
            roller: [...utenBidragspliktig, lagRolle({ type: "RM", rolleType: "RM", fodselsnummer: mottaker.ident })],
        });
        const { requests } = await mockSaksrollerApi(page, {
            sak,
            personOverrides: { [mottaker.ident]: mottaker },
            foreldreTilBarn: () => [testpersoner.bidragsmottaker.ident],
        });
        const component = await mount(STORY);
        await leggTilBidragspliktig(component, mottaker.ident);
        await expect(component.getByText(/har manglende eller ufullstendig relasjon/)).toBeVisible();
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await expect(component.getByText("Du må bekrefte at du har kontrollert relasjonene")).toBeVisible();
        expect(requests.update).toBeUndefined();
        await expect(component.getByRole("button", { name: "Fjern forelder" })).toBeVisible();
        await page.evaluate(() =>
            document.dispatchEvent(new KeyboardEvent("keydown", { key: "ø", ctrlKey: true, bubbles: true })),
        );
        const varsel = component
            .locator(".personinfo")
            .filter({ hasText: "har manglende eller ufullstendig relasjon" });
        await expect(varsel).toHaveCSS("filter", "blur(5px)");
        const bekreft = component.getByRole("checkbox", {
            name: "Jeg har kontrollert relasjonen mellom barna og foreldrene",
        });
        await expect(bekreft).toBeEnabled();
        await bekreft.check();
        await expect(bekreft).toBeChecked();
        await component.getByRole("button", { name: "Fjern forelder" }).click();
        await expect(component.getByRole("button", { name: "Fjern forelder" })).toHaveCount(0);
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await expect(component.getByText("Ingen endringer å lagre.", { exact: true })).toBeVisible();
        expect(requests.update).toBeUndefined();
    });
    for (const erVerge of [true, false]) {
        test(`oppsummeringen viser endring bare av verge til ${erVerge}, uten lagret mottakernavn`, async ({
            mount,
            page,
        }, testInfo) => {
            const mottaker = {
                ident: genererFnr(),
                visningsnavn: "Test Eksisterende Mottaker",
                fødselsdato: "1985-01-01",
            };
            const sak = lagSak({
                roller: [
                    lagRolle({ fodselsnummer: testpersoner.bidragspliktig.ident, type: "BP", rolleType: "BP" }),
                    lagRolle({ fodselsnummer: testpersoner.bidragsmottaker.ident, type: "BM", rolleType: "BM" }),
                    lagRolle({
                        fodselsnummer: testpersoner.barn.ident,
                        type: "BA",
                        rolleType: "BA",
                        reellMottaker: { ident: mottaker.ident, verge: !erVerge },
                    }),
                ],
            });
            await mockSaksrollerApi(page, { sak, personOverrides: { [mottaker.ident]: mottaker } });
            const component = await mount(STORY);
            await component.getByRole("button", { name: "Endre reell mottaker" }).click();
            const dialog = component.getByRole("dialog", { name: "Endre reell mottaker" });
            const søk = dialog.getByRole("searchbox", { name: "Person- eller samhandlerident" });
            await søk.fill(mottaker.ident);
            await søk.press("Enter");
            await dialog.getByRole("checkbox", { name: /^Reell mottaker er verge for/ }).setChecked(erVerge);
            await dialog.getByRole("button", { name: "Legg til", exact: true }).click();
            const oppsummering = component.locator(".aksel-form-summary").filter({
                has: page.getByRole("heading", { name: "Oppsummering av endringer", exact: true }),
            });
            await expect(oppsummering).toBeVisible();
            const fra = oppsummering.getByText("Fra:", { exact: true }).locator("..");
            const til = oppsummering.getByText("Til:", { exact: true }).locator("..");
            await expect(fra.getByText("(verge)", { exact: true })).toHaveCount(erVerge ? 0 : 1);
            await expect(til.getByText("(verge)", { exact: true })).toHaveCount(erVerge ? 1 : 0);
            await expect(fra.getByText(mottaker.visningsnavn, { exact: true })).toBeVisible();
            await expect(til.getByText(mottaker.visningsnavn, { exact: true })).toBeVisible();
            await oppsummering.screenshot({ path: testInfo.outputPath("vergeoppsummering.png") });
        });
    }

    test("byttet RM vises for riktig barn og bare siste RM lagres", async ({ mount, page }) => {
        const mottaker = { ident: genererFnr(), visningsnavn: "Ny Reell Mottaker", fødselsdato: "1985-01-01" };
        const { requests } = await mockSaksrollerApi(page, { personOverrides: { [mottaker.ident]: mottaker } });
        const component = await mount(STORY);
        await expect(component.getByText(testpersoner.barn.visningsnavn, { exact: true })).toBeVisible();
        await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
        await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("barnet_selv");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await component.getByRole("button", { name: "Endre reell mottaker" }).click();
        const dialog = component.getByRole("dialog", { name: "Endre reell mottaker" });
        await dialog.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("annen");
        const søk = dialog.getByRole("searchbox", { name: "Person- eller samhandlerident" });
        await søk.fill(mottaker.ident);
        await søk.press("Enter");
        await expect(dialog.getByText(mottaker.visningsnavn)).toBeVisible();
        await dialog.getByRole("button", { name: "Legg til", exact: true }).click();
        await expect(component.getByText(mottaker.visningsnavn).first()).toBeVisible();
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await expect
            .poll(() => requests.update?.roller)
            .toEqual(
                expect.arrayContaining([
                    expect.objectContaining({
                        fodselsnummer: testpersoner.barn.ident,
                        type: "BA",
                        reellMottaker: { ident: mottaker.ident, verge: false },
                    }),
                ]),
            );
        expect(requests.update?.roller).toHaveLength(3);
    });

    test("🔴 verge for reell mottaker som er person sendes ved lagring", async ({ mount, page }) => {
        const mottaker = { ident: genererFnr(), visningsnavn: "Verge Person", fødselsdato: "1985-01-01" };
        const { requests } = await mockSaksrollerApi(page, { personOverrides: { [mottaker.ident]: mottaker } });
        const component = await mount(STORY);
        await expect(component.getByText(testpersoner.barn.visningsnavn, { exact: true })).toBeVisible();
        await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
        await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("barnet_selv");
        await expect(component.getByRole("checkbox", { name: /^Reell mottaker er verge for/ })).toHaveCount(0);
        await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("annen");
        await expect(component.getByRole("checkbox", { name: /^Reell mottaker er verge for/ })).toHaveCount(0);
        const søk = component.getByRole("searchbox", { name: "Person- eller samhandlerident" });
        await søk.fill(mottaker.ident);
        await søk.press("Enter");
        await expect(component.getByText(mottaker.visningsnavn)).toBeVisible();
        await component.getByRole("checkbox", { name: /^Reell mottaker er verge for/ }).check();
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await expect(component.getByText(/\(verge\)/).first()).toBeVisible();
        const oppsummering = component.locator(".aksel-form-summary").filter({
            has: page.getByRole("heading", { name: "Oppsummering av endringer", exact: true }),
        });
        await expect(oppsummering).toBeVisible();
        await expect(oppsummering.getByText("(verge)", { exact: true })).toBeVisible();
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await expect
            .poll(() => requests.update?.roller)
            .toEqual(
                expect.arrayContaining([
                    expect.objectContaining({
                        fodselsnummer: testpersoner.barn.ident,
                        reellMottaker: { ident: mottaker.ident, verge: true },
                    }),
                ]),
            );
    });

    test("viser navnet på reell mottaker når saken hentes på nytt etter lagring", async ({ mount, page }) => {
        const mottaker = { ident: genererFnr(), visningsnavn: "Test Valgt Mottaker", fødselsdato: "1985-01-01" };
        const reellMottaker = { ident: mottaker.ident, verge: false };
        const foreldre = [
            lagRolle({ fodselsnummer: testpersoner.bidragsmottaker.ident, type: "BM", rolleType: "BM" }),
            lagRolle({ fodselsnummer: testpersoner.bidragspliktig.ident, type: "BP", rolleType: "BP" }),
        ];
        const barn = lagRolle({ fodselsnummer: testpersoner.barn.ident, type: "BA", rolleType: "BA" });
        const sak = lagSak({ roller: [...foreldre, barn] });
        const { requests } = await mockSaksrollerApi(page, {
            sak,
            personOverrides: { [mottaker.ident]: mottaker },
        });
        const component = await mount(STORY);

        await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
        await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("annen");
        const søk = component.getByRole("searchbox", { name: "Person- eller samhandlerident" });
        await søk.fill(mottaker.ident);
        await søk.press("Enter");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await expect(component.getByText(mottaker.visningsnavn, { exact: true }).first()).toBeVisible();

        const saksUrl = (url: URL) => url.pathname.endsWith(`/proxy/bidrag-sak/bidrag-sak/sak/${sak.saksnummer}`);
        await page.route(saksUrl, (route) =>
            route.fulfill({
                json: {
                    ...sak,
                    roller: [...foreldre, { ...barn, reellMottaker }],
                },
            }),
        );
        const hentLagretSak = page.waitForResponse((response) => response.ok() && saksUrl(new URL(response.url())));
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await hentLagretSak;
        await expect(component.getByText("Saken ble oppdatert")).toBeVisible();
        expect(requests.update?.roller).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    fodselsnummer: testpersoner.barn.ident,
                    reellMottaker,
                }),
            ]),
        );
        await expect(component.getByRole("heading", { name: "Oppsummering av endringer" })).toHaveCount(0);
        await expect(component.getByRole("button", { name: "Endre reell mottaker" })).toBeVisible();
        await expect(component.getByText(mottaker.visningsnavn, { exact: true })).toBeVisible();
    });

    test("bryter lange mottakernavn uten å dekke redigeringsknappen på et smalt kort", async ({ mount, page }) => {
        await page.setViewportSize({ width: 480, height: 900 });
        const mottaker = {
            ...eldreReellMottaker,
            visningsnavn: `Test ${"Langtnavn".repeat(12)}`,
        };
        await mockSaksrollerApi(page, {
            sak: lagOppfostringsbidragSak(),
            personOverrides: { ...oppfostringsbidragPersoner, [mottaker.ident]: mottaker },
        });
        const component = await mount(STORY);

        const navn = component.getByText(mottaker.visningsnavn, { exact: true });
        const rediger = component.getByRole("button", { name: "Endre reell mottaker" });
        await expect(navn).toBeInViewport();
        await expect(rediger).toBeInViewport();
        await expect(component.getByText(mottaker.ident, { exact: true })).toBeVisible();
        const linjer = await navn.evaluate((element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            return Array.from(range.getClientRects(), (rect) => rect.right);
        });
        const redigerVenstre = await rediger.evaluate((element) => element.getBoundingClientRect().left);
        expect(linjer.length).toBeGreaterThan(1);
        expect(Math.max(...linjer)).toBeLessThanOrEqual(redigerVenstre);
    });

    test("viser fødselsnummer og advarsel ved teknisk feil i personoppslaget", async ({ mount, page }) => {
        await page.setViewportSize({ width: 480, height: 900 });
        const oppslag = await mockAvvistMottakeroppslag(page, 500);
        const tilgangsoppslag: string[] = [];
        await page.route(/\/proxy\/bidrag-tilgangskontroll\/v2\/api\/tilgang\/person$/, (route) => {
            tilgangsoppslag.push(route.request().url());
            return route.fulfill({ json: { harTilgang: true } });
        });
        const component = await mount(STORY);

        const rediger = component.getByRole("button", { name: "Endre reell mottaker" });
        const advarsel = component.getByRole("status").filter({ hasText: "Personoppslag feilet" });
        const ident = component.getByText(eldreReellMottaker.ident, { exact: true });
        const identRad = ident.locator("xpath=../..");
        const modia = identRad.getByRole("link", { name: "Åpne personen i Modia" });
        await expect(ident).toBeVisible();
        await expect(identRad.getByRole("button", { name: "Kopier" })).toBeVisible();
        await expect(modia).toHaveAttribute("href", `/modia/person?sokFnr=${eldreReellMottaker.ident}`);
        await expect(rediger).toBeInViewport();
        await expect(advarsel).toBeInViewport();
        const identBunn = await ident.evaluate((element) => element.getBoundingClientRect().bottom);
        const modiaTopp = await modia.evaluate((element) => element.getBoundingClientRect().top);
        expect(modiaTopp).toBeLessThan(identBunn);
        const redigerVenstre = await rediger.evaluate((element) => element.getBoundingClientRect().left);
        const identTopp = await ident.evaluate((element) => element.getBoundingClientRect().top);
        const advarselRamme = await advarsel.evaluate((element) => {
            const { right, bottom } = element.getBoundingClientRect();
            return { right, bottom };
        });
        expect(advarselRamme.right).toBeLessThanOrEqual(redigerVenstre);
        expect(advarselRamme.bottom).toBeLessThanOrEqual(identTopp);
        expect(oppslag).toHaveLength(4);
        expect(tilgangsoppslag).toHaveLength(0);
    });

    test("viser manglende tilgang til mottakernavn uten advarsel når personoppslaget svarer 403", async ({
        mount,
        page,
    }) => {
        const oppslag = await mockAvvistMottakeroppslag(page, 403);
        const component = await mount(STORY);

        await expect(component.getByText("Skjermet", { exact: true })).toBeVisible();
        await expect(component.getByText(eldreReellMottaker.visningsnavn, { exact: true })).toHaveCount(0);
        await expect(component.getByText(eldreReellMottaker.ident, { exact: true })).toHaveCount(0);
        await expect(component.getByRole("status").filter({ hasText: "Personoppslag feilet" })).toHaveCount(0);
        await expect(component.getByRole("button", { name: "Endre reell mottaker" })).toBeVisible();
        expect(oppslag).toHaveLength(1);
    });

    test("prøver ikke personoppslaget på nytt ved 401", async ({ mount, page }) => {
        const oppslag = await mockAvvistMottakeroppslag(page, 401);
        const component = await mount(STORY);

        await expect(component.getByText("Personoppslag feilet", { exact: true })).toBeVisible();
        await expect(component.getByText(eldreReellMottaker.ident, { exact: true })).toHaveCount(0);
        expect(oppslag).toHaveLength(1);
    });

    test("🔴 barnet søkt opp som samhandler blir barnet selv, uten verge", async ({ mount, page }) => {
        await mockSaksrollerApi(page);
        const component = await mount(STORY);
        await expect(component.getByText(testpersoner.barn.visningsnavn, { exact: true })).toBeVisible();
        await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
        const rmValg = component.getByRole("combobox", { name: "Hvem er reell mottaker?" });
        await rmValg.selectOption("annen");
        const søk = component.getByRole("searchbox", { name: "Person- eller samhandlerident" });
        await søk.fill(testpersoner.barn.ident);
        await søk.press("Enter");

        await expect(rmValg).toHaveValue("barnet_selv");
        await expect(component.getByRole("checkbox", { name: /^Reell mottaker er verge for/ })).toHaveCount(0);
    });

    test("🔴 OPS: ny samhandler kan lagres uten å endre uendret RM uten mottakertype", async ({ mount, page }) => {
        const { requests } = await mockSaksrollerApi(page, {
            sak: lagOppfostringsbidragSak(),
            personOverrides: { ...oppfostringsbidragPersoner, [nyttBarn.ident]: nyttBarn },
            foreldreTilBarn: () => [testpersoner.bidragspliktig.ident],
        });
        await page.route(/\/proxy\/bidrag-samhandler\/samhandler$/, (route) => route.fulfill({ json: samhandler }));
        const component = await mount(STORY);
        await expect(component.getByText(barnMedUkjentReellMottaker.visningsnavn, { exact: true })).toBeVisible();

        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        const barnSøk = component.getByRole("searchbox", { name: "Søk etter barn" });
        await barnSøk.fill(nyttBarn.ident);
        await barnSøk.press("Enter");
        const search = component.getByRole("searchbox", { name: "Person- eller samhandlerident" });
        await search.fill(samhandler.samhandlerId);
        await search.press("Enter");
        await expect(component.getByText(samhandler.navn).first()).toBeVisible();
        await component.getByRole("button", { name: "Legg til", exact: true }).click();

        await expect(component.getByText(/manglende eller ufullstendig relasjon/)).toBeVisible();
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await expect(component.getByText("Du må bekrefte at du har kontrollert relasjonene")).toBeVisible();
        expect(requests.update).toBeUndefined();
        await component
            .getByRole("checkbox", { name: "Jeg har kontrollert relasjonen mellom barna og foreldrene" })
            .check();
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();

        await expect
            .poll(() => requests.update?.roller)
            .toEqual(
                expect.arrayContaining([
                    expect.objectContaining({
                        fodselsnummer: barnMedUkjentReellMottaker.ident,
                        type: "BA",
                        reellMottaker: { ident: eldreReellMottaker.ident, verge: true },
                    }),
                    expect.objectContaining({
                        fodselsnummer: nyttBarn.ident,
                        type: "BA",
                        reellMottaker: { ident: samhandler.samhandlerId, verge: false },
                    }),
                ]),
            );
    });

    test("🔴 OPS: avviser person som endret RM og godtar registrert samhandler", async ({ mount, page }) => {
        const nyPersonMottaker = {
            ident: genererFnr(),
            visningsnavn: "Test Ny Personmottaker",
            fødselsdato: "1981-01-01",
        };
        const { requests } = await mockSaksrollerApi(page, {
            sak: lagOppfostringsbidragSak(),
            personOverrides: { ...oppfostringsbidragPersoner, [nyPersonMottaker.ident]: nyPersonMottaker },
            foreldreTilBarn: () => [testpersoner.bidragspliktig.ident],
        });
        await page.route(/\/proxy\/bidrag-samhandler\/samhandler$/, (route) => route.fulfill({ json: samhandler }));
        const component = await mount(STORY);
        await expect(component.getByText(barnMedUkjentReellMottaker.visningsnavn, { exact: true })).toBeVisible();
        await component.getByRole("button", { name: "Endre reell mottaker" }).click();

        const search = component.getByRole("searchbox", { name: "Person- eller samhandlerident" });
        await search.fill(nyPersonMottaker.ident);
        await search.press("Enter");
        await expect(
            component.getByText("Velg mottakeren med samhandler-ID, ikke personident.", { exact: true }),
        ).toBeVisible();
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await expect(component.getByText("Velg eller søk opp en reell mottaker før du legger til.")).toBeVisible();
        expect(requests.update).toBeUndefined();

        await search.fill(samhandler.samhandlerId);
        await search.press("Enter");
        await expect(component.getByText(samhandler.navn).first()).toBeVisible();
        await expect(component.getByText("Velg eller søk opp en reell mottaker før du legger til.")).toHaveCount(0);
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();

        await expect
            .poll(() => requests.update?.roller)
            .toEqual(
                expect.arrayContaining([
                    expect.objectContaining({
                        fodselsnummer: barnMedUkjentReellMottaker.ident,
                        type: "BA",
                        reellMottaker: { ident: samhandler.samhandlerId, verge: false },
                    }),
                ]),
            );
    });

    test("nytt barn som fjernes sendes ikke ved lagring og lagrede roller beholdes", async ({ mount, page }) => {
        const nyttBarn = { ident: genererFnr(), visningsnavn: "Angret Barn", fødselsdato: "2016-05-01" };
        const { requests } = await mockSaksrollerApi(page, { personOverrides: { [nyttBarn.ident]: nyttBarn } });
        const component = await mount(STORY);
        await expect(component.getByText(testpersoner.barn.visningsnavn, { exact: true })).toBeVisible();
        await expect(component.getByRole("button", { name: "Fjern barn" })).toHaveCount(0);
        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        const søk = component.getByRole("searchbox", { name: "Søk etter barn" });
        await søk.fill(nyttBarn.ident);
        await søk.press("Enter");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await expect(component.getByText(nyttBarn.visningsnavn, { exact: true }).first()).toBeVisible();
        await component.getByRole("button", { name: "Fjern barn" }).click();
        await expect(component.getByText(nyttBarn.visningsnavn, { exact: true })).toHaveCount(0);
        await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
        await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("barnet_selv");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await expect
            .poll(() => requests.update?.roller)
            .toEqual(
                expect.arrayContaining([
                    expect.objectContaining({ fodselsnummer: testpersoner.bidragsmottaker.ident, type: "BM" }),
                    expect.objectContaining({ fodselsnummer: testpersoner.bidragspliktig.ident, type: "BP" }),
                    expect.objectContaining({
                        fodselsnummer: testpersoner.barn.ident,
                        type: "BA",
                        reellMottaker: { ident: testpersoner.barn.ident, verge: false },
                    }),
                ]),
            );
        expect(requests.update?.roller).toHaveLength(3);
    });

    test("🔴 lagret barn med ufullstendig relasjon krever ikke ny bekreftelse", async ({ mount, page }) => {
        const { requests } = await mockSaksrollerApi(page, {
            foreldreTilBarn: () => [testpersoner.bidragsmottaker.ident],
        });
        const component = await mount(STORY);
        await expect(component.getByText(testpersoner.barn.visningsnavn, { exact: true })).toBeVisible();
        await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
        await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("barnet_selv");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();

        await expect(component.getByText(/manglende eller ufullstendig relasjon/)).toHaveCount(0);
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await expect.poll(() => requests.update).toBeTruthy();
    });

    test("🔴 lagret barn med annen forelder stopper lagring ved endring av reell mottaker", async ({ mount, page }) => {
        const { requests } = await mockSaksrollerApi(page, {
            foreldreTilBarn: () => [testpersoner.bidragsmottaker.ident, annenForelderIdent],
        });
        const component = await mount(STORY);

        await expect(
            component.getByText(/har en annen forelder i Folkeregisteret.*Saken kan ikke lagres/),
        ).toBeVisible();
        await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
        await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("barnet_selv");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();

        expect(requests.update).toBeUndefined();
    });

    test("🔴 nytt barn med ufullstendig relasjon må bekreftes før lagring", async ({ mount, page }) => {
        const nyttBarn = { ident: genererFnr(), visningsnavn: "Nytt Barn", fødselsdato: "2016-05-01" };
        const { requests } = await mockSaksrollerApi(page, {
            personOverrides: { [nyttBarn.ident]: nyttBarn },
            foreldreTilBarn: (ident) =>
                ident === nyttBarn.ident
                    ? [testpersoner.bidragsmottaker.ident]
                    : [testpersoner.bidragsmottaker.ident, testpersoner.bidragspliktig.ident],
        });
        const component = await mount(STORY);
        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        const søk = component.getByRole("searchbox", { name: "Søk etter barn" });
        await søk.fill(nyttBarn.ident);
        await søk.press("Enter");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();

        await expect(component.getByText(/Nytt Barn har manglende eller ufullstendig relasjon/)).toBeVisible();
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await expect(component.getByText("Du må bekrefte at du har kontrollert relasjonene")).toBeVisible();
        expect(requests.update).toBeUndefined();

        await component
            .getByRole("checkbox", { name: "Jeg har kontrollert relasjonen mellom barna og foreldrene" })
            .check();
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await expect.poll(() => requests.update).toBeTruthy();
    });

    test("🔴 nytt barn med annen forelder i Folkeregisteret stopper lagring", async ({ mount, page }) => {
        const { requests } = await mockSaksrollerApi(page, {
            personOverrides: { [nyttBarn.ident]: nyttBarn },
            foreldreTilBarn: (ident) =>
                ident === nyttBarn.ident
                    ? [testpersoner.bidragsmottaker.ident, annenForelderIdent]
                    : [testpersoner.bidragsmottaker.ident, testpersoner.bidragspliktig.ident],
        });
        const component = await mount(STORY);
        await leggTilNyttBarn(component);

        await expect(
            component.getByText(/Nytt Barn har en annen forelder i Folkeregisteret.*Saken kan ikke lagres/),
        ).toBeVisible();
        await expect(component.getByText(/manglende eller ufullstendig relasjon/)).toHaveCount(0);
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        expect(requests.update).toBeUndefined();
    });

    test("🔴 annen forelder må bekreftes før lagring når flagget tillater det", async ({ mount, page }) => {
        const { requests } = await mockSaksrollerApi(page, {
            personOverrides: { [nyttBarn.ident]: nyttBarn },
            foreldreTilBarn: (ident) =>
                ident === nyttBarn.ident
                    ? [testpersoner.bidragsmottaker.ident, annenForelderIdent]
                    : [testpersoner.bidragsmottaker.ident, testpersoner.bidragspliktig.ident],
        });
        const component = await mount("rollebilde/SaksrollerVisning/AnnenForelderTillatt");
        await leggTilNyttBarn(component);

        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await expect(component.getByText("Du må bekrefte at du har kontrollert foreldrene")).toBeVisible();
        expect(requests.update).toBeUndefined();

        await component.getByRole("checkbox", { name: "Jeg har kontrollert at foreldrene er riktige" }).check();
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await expect.poll(() => requests.update).toBeTruthy();
    });

    test("🔴 teknisk relasjonsfeil sperrer lagring uten bekreftelse", async ({ mount, page }) => {
        const { requests } = await mockSaksrollerApi(page, { personOverrides: { [nyttBarn.ident]: nyttBarn } });
        await page.route(/\/proxy\/bidrag-person\/forelderbarnrelasjon$/, (route) => route.fulfill({ status: 500 }));
        const component = await mount(STORY);
        await leggTilNyttBarn(component);

        await expect(component.getByRole("heading", { name: /Kunne ikke kontrollere relasjonene/ })).toBeVisible({
            timeout: 15_000,
        });
        await expect(component.getByText(/manglende eller ufullstendig relasjon/)).toHaveCount(0);
        await expect(component.getByRole("checkbox", { name: "Jeg har kontrollert relasjonene selv" })).toHaveCount(0);
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        expect(requests.update).toBeUndefined();
    });

    test("🔴 401 sperrer lagring med innloggingsmelding, ikke skjult forelder", async ({ mount, page }) => {
        const { requests } = await mockSaksrollerApi(page, { personOverrides: { [nyttBarn.ident]: nyttBarn } });
        await page.route(/\/proxy\/bidrag-person\/forelderbarnrelasjon$/, (route) => route.fulfill({ status: 401 }));
        const component = await mount(STORY);
        await leggTilNyttBarn(component);

        await expect(component.getByRole("heading", { name: "Innloggingen er ikke gyldig" })).toBeVisible();
        await expect(component.getByRole("heading", { name: /Kunne ikke kontrollere relasjonene/ })).toHaveCount(0);
        await expect(
            component.getByRole("checkbox", { name: "Jeg forstår at saken må behandles av en enhet som har tilgang" }),
        ).toHaveCount(0);
        await expect(component.getByRole("checkbox", { name: "Jeg har kontrollert relasjonene selv" })).toHaveCount(0);

        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        expect(requests.update).toBeUndefined();
    });

    test("🔴 403 sperrer lagring uten egen skjult-forelderbekreftelse", async ({ mount, page }) => {
        const { requests } = await mockSaksrollerApi(page, { personOverrides: { [nyttBarn.ident]: nyttBarn } });
        await page.route(/\/proxy\/bidrag-person\/forelderbarnrelasjon$/, (route) => route.fulfill({ status: 403 }));
        const component = await mount(STORY);
        await leggTilNyttBarn(component);

        await expect(component.getByRole("heading", { name: /Kunne ikke kontrollere relasjonene/ })).toBeVisible({
            timeout: 15_000,
        });
        await expect(
            component.getByRole("checkbox", { name: "Jeg forstår at saken må behandles av en enhet som har tilgang" }),
        ).toHaveCount(0);
        await expect(component.getByRole("checkbox", { name: "Jeg har kontrollert relasjonene selv" })).toHaveCount(0);
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        expect(requests.update).toBeUndefined();
    });

    test("🔴 lagrede barn kontrolleres når bidragspliktig legges til", async ({ mount, page }) => {
        const nyBp = { ident: genererFnr(), visningsnavn: "Ny Bidragspliktig", fødselsdato: "1980-01-01" };
        const { requests } = await mockSaksrollerApi(page, {
            sak: lagSak({ roller: utenBidragspliktig }),
            personOverrides: { [nyBp.ident]: nyBp },
            foreldreTilBarn: () => [testpersoner.bidragsmottaker.ident],
        });
        const component = await mount(STORY);
        await expect(component.getByText(/manglende eller ufullstendig relasjon/)).toHaveCount(0);

        await leggTilBidragspliktig(component, nyBp.ident);
        await expect(
            component.getByText(`${testpersoner.barn.visningsnavn} har manglende eller ufullstendig relasjon`, {
                exact: false,
            }),
        ).toBeVisible();
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await expect(component.getByText("Du må bekrefte at du har kontrollert relasjonene")).toBeVisible();
        expect(requests.update).toBeUndefined();
    });

    test("🔴 bekreftet relasjon må bekreftes på nytt når bidragspliktig legges til", async ({ mount, page }) => {
        const nyBp = { ident: genererFnr(), visningsnavn: "Ny Bidragspliktig", fødselsdato: "1980-01-01" };
        await mockSaksrollerApi(page, {
            sak: lagSak({ roller: utenBidragspliktig }),
            personOverrides: { [nyttBarn.ident]: nyttBarn, [nyBp.ident]: nyBp },
            foreldreTilBarn: () => [testpersoner.bidragsmottaker.ident],
        });
        const component = await mount(STORY);
        await leggTilNyttBarn(component);
        const bekreft = component.getByRole("checkbox", {
            name: "Jeg har kontrollert relasjonen mellom barna og foreldrene",
        });
        await bekreft.check();

        await leggTilBidragspliktig(component, nyBp.ident);
        await expect(bekreft).not.toBeChecked();
    });

    test("viser eldste barn først uavhengig av rollerekkefølgen", async ({ mount, page }) => {
        const yngre = { ident: genererFnr(), visningsnavn: "Yngre Barn", fødselsdato: "2020-01-01" };
        const eldre = { ident: genererFnr(), visningsnavn: "Eldre Barn", fødselsdato: "2010-01-01" };
        await mockSaksrollerApi(page, {
            sak: lagSak({
                roller: [
                    lagRolle({ fodselsnummer: testpersoner.bidragsmottaker.ident, type: "BM", rolleType: "BM" }),
                    lagRolle({ fodselsnummer: yngre.ident, type: "BA", rolleType: "BA" }),
                    lagRolle({ fodselsnummer: eldre.ident, type: "BA", rolleType: "BA" }),
                ],
            }),
            personOverrides: { [yngre.ident]: yngre, [eldre.ident]: eldre },
        });
        const component = await mount(STORY);
        await expect(component.getByText(/^(Eldre Barn|Yngre Barn)$/)).toHaveText(["Eldre Barn", "Yngre Barn"]);
    });

    test("viser bidragsmottaker før bidragspliktig", async ({ mount, page }) => {
        await mockSaksrollerApi(page);
        const component = await mount(STORY);
        const foreldre = component.getByRole("heading", { name: /^(Bidragsmottaker|Bidragspliktig)$/ });
        await expect(foreldre).toHaveText(["Bidragsmottaker", "Bidragspliktig"]);
    });

    test("kan legge til første barn når saken ikke har barn", async ({ mount, page }) => {
        await mockSaksrollerApi(page, {
            sak: lagSak({
                roller: [
                    lagRolle({
                        fodselsnummer: testpersoner.bidragsmottaker.ident,
                        type: "BM",
                        rolleType: "BM",
                    }),
                ],
            }),
        });
        const component = await mount(STORY);

        await expect(component.getByText("Ingen barn registrert i saken ennå")).toBeVisible();
        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        await expect(component.getByRole("dialog", { name: "Legg til nytt barn i saken" })).toBeVisible();
    });

    test("farskapssak uten barn gir advarsel i stedet for informasjon om tom liste", async ({ mount, page }) => {
        await mockSaksrollerApi(page, {
            sak: lagSak({
                arbeidsfordeling: "FRS",
                roller: [lagRolle({ fodselsnummer: testpersoner.bidragsmottaker.ident, type: "BM", rolleType: "BM" })],
            }),
        });
        const component = await mount(STORY);

        await expect(component.getByText("Saken har ingen barn.")).toBeVisible();
        await expect(component.getByText("Ingen barn registrert i saken ennå")).toHaveCount(0);
    });

    test("viser rollehistorikk for forelder og barn i modaler", async ({ mount, page }) => {
        await mockSaksrollerApi(page, {
            sak: lagSak({
                roller: [
                    lagRolle({
                        fodselsnummer: testpersoner.bidragsmottaker.ident,
                        type: "BM",
                        rolleType: "BM",
                        rollehistorikk: [
                            {
                                type: "BM",
                                typeEndring: "Satt til BM manuelt",
                                opprettetAv: "Z123456",
                                opprettetTidspunkt: "2024-03-04T12:00:00Z",
                            },
                        ],
                    }),
                    lagRolle({
                        fodselsnummer: testpersoner.barn.ident,
                        type: "BA",
                        rolleType: "BA",
                        rollehistorikk: [
                            {
                                type: "BA",
                                typeEndring: "Endret RM manuelt",
                                opprettetAv: "Z987654",
                                opprettetTidspunkt: "2024-05-06T12:00:00Z",
                            },
                        ],
                    }),
                ],
            }),
        });
        const component = await mount(STORY);

        await component.getByRole("button", { name: "Vis rollehistorikk" }).first().click();
        const forelderHistorikk = component.getByRole("dialog", { name: "Rollehistorikk" });
        await expect(forelderHistorikk).toBeVisible();
        await expect(forelderHistorikk.getByText(testpersoner.bidragsmottaker.visningsnavn)).toBeVisible();
        await expect(forelderHistorikk.getByText("Sak 2024/1")).toBeVisible();
        await expect(forelderHistorikk.getByRole("cell", { name: "Satt til BM manuelt" })).toBeVisible();
        await expect(forelderHistorikk.getByRole("cell", { name: "04.03.2024" })).toBeVisible();

        await page.keyboard.press("Escape");
        await expect(forelderHistorikk).toHaveCount(0);
        await component.getByRole("button", { name: "Vis rollehistorikk" }).last().click();
        const barnHistorikk = component.getByRole("dialog", { name: "Rollehistorikk" });
        await expect(barnHistorikk.getByText(testpersoner.barn.visningsnavn)).toBeVisible();
        await expect(barnHistorikk.getByRole("cell", { name: "Endret RM manuelt" })).toBeVisible();
    });

    test("fullflyt: setter reell mottaker, legger til barn, lagrer og sender riktig request", async ({
        mount,
        page,
    }) => {
        const nyttBarn = { ident: genererFnr(), visningsnavn: "Nytt Barn", fødselsdato: "2016-05-01" };
        const { requests } = await mockSaksrollerApi(page, { personOverrides: { [nyttBarn.ident]: nyttBarn } });
        const component = await mount(STORY);

        await expect(component.getByRole("heading", { name: "Rollebilde for sak 2024/1" })).toBeVisible();
        await expect(component.getByText(testpersoner.bidragsmottaker.visningsnavn)).toBeVisible();
        await expect(component.getByText(testpersoner.bidragspliktig.visningsnavn)).toBeVisible();
        await expect(component.getByText(testpersoner.barn.visningsnavn, { exact: true })).toBeVisible();
        await expect(component.getByText("Barn i saken (1)")).toBeVisible();

        await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
        await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("barnet_selv");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await expect(component.getByText("Barnet selv", { exact: true })).toBeVisible();
        await expect(component.getByRole("button", { name: "Endre reell mottaker" })).toBeVisible();

        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        const søkefelt = component.getByRole("searchbox", { name: "Søk etter barn" });
        await søkefelt.fill(nyttBarn.ident);
        await søkefelt.press("Enter");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await expect(component.getByText("Barn i saken (2)")).toBeVisible();

        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();

        await expect(component.getByText("Saken ble oppdatert")).toBeVisible();
        expect(requests.update?.saksnummer).toBe("2024/1");
        const roller = requests.update?.roller as Record<string, unknown>[];
        expect(roller).toHaveLength(4);
        expect(roller).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ fodselsnummer: testpersoner.bidragsmottaker.ident, type: "BM" }),
                expect.objectContaining({ fodselsnummer: testpersoner.bidragspliktig.ident, type: "BP" }),
                expect.objectContaining({
                    fodselsnummer: testpersoner.barn.ident,
                    type: "BA",
                    objektnummer: "1",
                    reellMottaker: { ident: testpersoner.barn.ident, verge: false },
                }),
                expect.objectContaining({
                    fodselsnummer: nyttBarn.ident,
                    type: "BA",
                    objektnummer: "",
                    reellMottaker: null,
                }),
            ]),
        );
    });

    test("viser feilmelding når lagring feiler", async ({ mount, page }) => {
        await mockSaksrollerApi(page, {
            updateStatus: 500,
            updateBody: "Kunne ikke oppdatere sak. Vennligst prøv igjen.",
        });
        const component = await mount(STORY);

        await expect(component.getByText(testpersoner.barn.visningsnavn, { exact: true })).toBeVisible();
        await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
        await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("barnet_selv");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();

        await expect(component.getByText("Kunne ikke oppdatere sak. Vennligst prøv igjen.")).toHaveCount(1);
        await expect(component.getByText("Kunne ikke oppdatere sak. Vennligst prøv igjen.")).toBeVisible();
        await component.getByRole("button", { name: "Endre reell mottaker" }).click();
        await expect(component.getByText("Kunne ikke oppdatere sak. Vennligst prøv igjen.")).toHaveCount(0);
    });

    test("avbrutt valg av reell mottaker lagrer ingenting, og ny redigering fjerner meldingen", async ({
        mount,
        page,
    }) => {
        const { requests } = await mockSaksrollerApi(page);
        const component = await mount(STORY);

        await expect(component.getByText(testpersoner.barn.visningsnavn, { exact: true })).toBeVisible();
        await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
        await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("barnet_selv");

        await expect(component.getByRole("dialog", { name: "Endre reell mottaker" })).toBeVisible();
        expect(requests.update).toBeFalsy();
        await component.getByRole("button", { name: "Avbryt" }).click();
        await expect(component.getByRole("dialog", { name: "Endre reell mottaker" })).toHaveCount(0);
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await expect(component.getByText("Ingen endringer å lagre.")).toBeVisible();
        expect(requests.update).toBeFalsy();

        await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
        await expect(component.getByText("Ingen endringer å lagre.")).toHaveCount(0);
        await component.getByRole("button", { name: "Avbryt" }).click();
        await expect(component.getByText("Ingen endringer å lagre.")).toHaveCount(0);
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
        await expect(component.getByText("Ingen endringer å lagre.")).toBeVisible();
        expect(requests.update).toBeFalsy();
    });

    test("flere barn i farskap gir advarsel, men stopper ikke lagring", async ({ mount, page }) => {
        const { requests } = await mockSaksrollerApi(page, {
            sak: lagSak({
                arbeidsfordeling: "FRS",
                roller: [
                    lagRolle({ fodselsnummer: testpersoner.bidragsmottaker.ident, type: "BM", rolleType: "BM" }),
                    lagRolle({ fodselsnummer: testpersoner.bidragspliktig.ident, type: "BP", rolleType: "BP" }),
                    lagRolle({ fodselsnummer: testpersoner.barn.ident, type: "BA", rolleType: "BA" }),
                    lagRolle({ fodselsnummer: genererFnr(), type: "BA", rolleType: "BA", objektnummer: "2" }),
                ],
            }),
        });
        const component = await mount(STORY);

        await expect(component.getByText("Farskap", { exact: true })).toBeVisible();
        await expect(component.getByText("En farskapssak bør bare gjelde ett barn.")).toBeVisible();
        await component.getByRole("button", { name: "Legg til reell mottaker" }).first().click();
        await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("barnet_selv");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();

        await expect.poll(() => requests.update?.roller).toHaveLength(4);
        await expect(component.getByText("En farskapssak kan bare gjelde ett barn.")).toHaveCount(0);
    });

    test("skjuler barneseksjonen for ektefellebidragssaker", async ({ mount, page }) => {
        await mockSaksrollerApi(page, {
            sak: lagSak({
                arbeidsfordeling: "EFS",
                roller: [
                    { fodselsnummer: testpersoner.bidragsmottaker.ident, type: "BM", rolleType: "BM" },
                    { fodselsnummer: testpersoner.bidragspliktig.ident, type: "BP", rolleType: "BP" },
                ],
            }),
        });
        const component = await mount(STORY);

        await expect(component.getByText("Ektefellebidrag", { exact: true })).toBeVisible();
        await expect(
            component.getByText("Dette er en ektefellebidragssak og inneholder ikke barn. Saken kan ikke redigeres."),
        ).toBeVisible();
        await expect(component.getByText("Barn i saken")).toHaveCount(0);
    });
});
