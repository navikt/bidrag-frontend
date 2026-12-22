import { expect, test } from "@bidrag/common/playwright/testing/ctTest.ts";
import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";
import { samhandler, testpersoner } from "../../../../playwright/opprett-ny-sak/fixtures";
import { mockOpprettSakApi, åpneSøskenflokker } from "../../../../playwright/opprett-ny-sak/network";
import type { Standard } from "./Oppfostringsbidrag.story";

const STORY = "opprett-ny-sak/flyt/en-part-med-barn/Oppfostringsbidrag/Standard";

async function leggTilManuelt(component: import("@playwright/test").Locator, ident: string) {
    await component.getByRole("button", { name: "Legg til nytt barn" }).click();
    const søk = component.getByRole("searchbox", { name: "Søk etter barn" });
    await søk.fill(ident);
    await søk.press("Enter");
    await component.getByRole("button", { name: "Legg til", exact: true }).click();
}

async function velgSamhandler(component: import("@playwright/test").Locator, indeks = 0) {
    const søk = component.getByRole("searchbox", { name: "Person- eller samhandlerident" }).nth(indeks);
    await søk.fill(samhandler.samhandlerId);
    await søk.press("Enter");
}

for (const status of [401, 500, "timeout"] as const) {
    test(`mislykket manuelt oppslag ${status} beholder tidligere barn og RM`, async ({ mount, page }) => {
        const { bidragspliktig: bp, bidragsmottaker: bm, barnUnder18: barn } = testpersoner;
        const kandidat = { ident: genererFnr(), visningsnavn: "Test Avvist Barn", fødselsdato: "2018-01-01" };
        const requests = await mockOpprettSakApi(page, {
            parentRelations: { [barn.ident]: [bp.ident] },
            personOverrides: { [kandidat.ident]: kandidat },
        });
        await page.route(/\/proxy\/bidrag-person\/forelderbarnrelasjon$/, async (route) => {
            if (route.request().postDataJSON().ident !== kandidat.ident) return route.fallback();
            if (status === "timeout") await route.abort("timedout");
            else await route.fulfill({ status });
        });
        const component = await mount<typeof Standard>(STORY, {
            person: bp,
            relasjoner: [{ motpart: bm, forelderrolleMotpart: "MOR", fellesBarn: [barn] }],
        });
        await component.getByRole("checkbox", { name: `Velg ${barn.visningsnavn}`, exact: true }).check();
        await velgSamhandler(component);
        await expect(component.getByText(samhandler.navn).first()).toBeVisible();
        await leggTilManuelt(component, kandidat.ident);
        await expect(
            component.getByText(status === 401 ? /Du er ikke logget inn/ : /tidligere valg er beholdt/).first(),
        ).toBeVisible();
        await expect(component.getByText("1 valgt", { exact: true })).toBeVisible();
        await expect(component.getByRole("checkbox", { name: `Velg ${barn.visningsnavn}`, exact: true })).toBeChecked();
        await expect(component.getByText(samhandler.navn).first()).toBeVisible();
        await expect(
            component
                .getByRole("group", { name: "Bidragspliktig", exact: true })
                .getByText(bp.visningsnavn, { exact: true }),
        ).toBeVisible();
        expect(requests.create).toBeUndefined();
    });
}

test("opprett venter på relasjonsoppslag og sender bare BP og valgt barn", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm, barnUnder18: barn } = testpersoner;
    const requests = await mockOpprettSakApi(page);
    let slipp: () => void = () => {};
    const vent = new Promise<void>((resolve) => {
        slipp = resolve;
    });
    await page.route(/\/proxy\/bidrag-person\/forelderbarnrelasjon$/, async (route) => {
        await vent;
        await route.fulfill({
            json: { forelderBarnRelasjon: [{ minRolleForPerson: "BARN", relatertPersonsIdent: bp.ident }] },
        });
    });
    try {
        const component = await mount<typeof Standard>(STORY, {
            person: bp,
            relasjoner: [{ motpart: bm, forelderrolleMotpart: "MOR", fellesBarn: [barn] }],
        });
        await component.getByRole("checkbox", { name: `Velg ${barn.visningsnavn}`, exact: true }).check();
        await velgSamhandler(component);
        await component.getByRole("button", { name: /Opprett$/ }).click();
        await expect(component.getByText(/Saken kan ikke opprettes ennå/)).toBeVisible();
        await component.locator("form:not([hidden])").evaluate((form) => (form as HTMLFormElement).requestSubmit());
        expect(requests.create).toBeUndefined();
        const svar = page.waitForResponse((response) => response.url().endsWith("/forelderbarnrelasjon"));
        slipp();
        await (await svar).finished();
        await expect(component.getByText(/Saken kan ikke opprettes ennå/)).toHaveCount(0);
        await component.getByRole("button", { name: /Opprett$/ }).click();
        await expect
            .poll(() => requests.create?.roller)
            .toEqual([
                expect.objectContaining({ type: "BP", fodselsnummer: bp.ident }),
                expect.objectContaining({
                    type: "BA",
                    fodselsnummer: barn.ident,
                    reellMottaker: { ident: samhandler.samhandlerId, verge: false },
                }),
            ]);
    } finally {
        slipp();
    }
});

test("manuelt lagt til helsøsken erstatter forrige barn og RM", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm } = testpersoner;
    const a = { ident: genererFnr(), visningsnavn: "Test Barn A", fødselsdato: "2014-01-01" };
    const b = { ident: genererFnr(), visningsnavn: "Test Barn B", fødselsdato: "2016-01-01" };
    const requests = await mockOpprettSakApi(page, {
        parentRelations: {
            [a.ident]: [bp.ident, bm.ident],
            [b.ident]: [bp.ident, bm.ident],
        },
        personOverrides: { [a.ident]: a, [b.ident]: b },
    });
    await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
        const { ident } = route.request().postDataJSON();
        const relasjoner =
            ident === bp.ident
                ? [{ motpart: bm, forelderrolleMotpart: "MOR", fellesBarn: [a] }]
                : [{ motpart: bp, forelderrolleMotpart: "FAR", fellesBarn: [a] }];
        await route.fulfill({
            json: { person: ident === bp.ident ? bp : bm, personensMotpartBarnRelasjon: relasjoner },
        });
    });
    const component = await mount<typeof Standard>(STORY, { person: bp, relasjoner: [] });
    await leggTilManuelt(component, a.ident);
    await expect(component.getByRole("checkbox", { name: `Velg ${a.visningsnavn}` })).toBeChecked();
    await velgSamhandler(component);
    await leggTilManuelt(component, b.ident);
    await expect(component.getByText("1 valgt", { exact: true })).toBeVisible();
    await expect(component.getByRole("checkbox", { name: `Velg ${a.visningsnavn}` })).not.toBeChecked();
    await expect(component.getByRole("checkbox", { name: `Velg ${b.visningsnavn}` })).toBeChecked();
    await expect(component.getByText(samhandler.navn)).toHaveCount(0);
    await velgSamhandler(component);
    await component.getByRole("button", { name: /Opprett$/ }).click();
    await expect
        .poll(() => requests.create?.roller)
        .toEqual([
            expect.objectContaining({ type: "BP", fodselsnummer: bp.ident }),
            expect.objectContaining({
                type: "BA",
                fodselsnummer: b.ident,
                reellMottaker: { ident: samhandler.samhandlerId, verge: false },
            }),
        ]);
});

test("viser helsøsken sammen med manuelt valgt barn", async ({ mount, page }) => {
    const manueltBarn = { ident: genererFnr(), visningsnavn: "Test Manuelt Barn", fødselsdato: "2014-05-01" };
    const søsken = { ident: genererFnr(), visningsnavn: "Test Søsken", fødselsdato: "2016-06-01" };
    await mockOpprettSakApi(page, {
        parentRelations: {
            [manueltBarn.ident]: [testpersoner.bidragsmottaker.ident, testpersoner.annenForelder.ident],
        },
        personOverrides: { [manueltBarn.ident]: manueltBarn, [søsken.ident]: søsken },
    });
    await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
        const { ident } = route.request().postDataJSON() as { ident: string };
        const forelder = ident === testpersoner.bidragsmottaker.ident;
        const person = forelder ? testpersoner.bidragsmottaker : testpersoner.annenForelder;
        await route.fulfill({
            json: {
                person,
                personensMotpartBarnRelasjon: [
                    {
                        forelderrolleMotpart: forelder ? "FAR" : "MOR",
                        motpart: forelder ? testpersoner.annenForelder : testpersoner.bidragsmottaker,
                        fellesBarn: [manueltBarn, søsken],
                    },
                ],
            },
        });
    });
    const component = await mount(STORY);
    await åpneSøskenflokker(component);

    await component.getByRole("button", { name: "Legg til nytt barn" }).click();
    const søk = page.getByRole("searchbox", { name: "Søk etter barn" });
    await søk.fill(manueltBarn.ident);
    await søk.press("Enter");
    await component.getByRole("button", { name: "Legg til", exact: true }).click();
    await åpneSøskenflokker(component);

    const søskenValg = component.getByRole("checkbox", { name: `Velg ${søsken.visningsnavn}` });
    await expect(søskenValg).toHaveCount(1);
    await expect(søskenValg).toBeVisible();
    await expect(søskenValg).not.toBeChecked();
    await expect(component.getByRole("checkbox", { name: `Velg ${manueltBarn.visningsnavn}` })).toBeChecked();
    await expect(
        component.getByRole("button", {
            name: /Test Bidragsmottaker og Test Annen Forelder|Test Annen Forelder og Test Bidragsmottaker/,
        }),
    ).toBeVisible();
    await expect(component.getByText("Barn lagt til manuelt", { exact: true })).toHaveCount(0);
});

test("tømmer søkefeltet ved treff og fjerner valgt samhandler med Fjern reell mottaker", async ({ mount, page }) => {
    await mockOpprettSakApi(page);
    const component = await mount(STORY);
    await åpneSøskenflokker(component);
    await component
        .getByRole("checkbox", { name: /^Velg (?!alle)/ })
        .first()
        .check();

    const search = component.getByRole("searchbox", { name: "Person- eller samhandlerident" });
    await search.fill(samhandler.samhandlerId);
    await search.press("Enter");
    await expect(component.getByText(samhandler.navn).first()).toBeVisible();
    await expect(search).toHaveValue("");

    await component.getByRole("button", { name: "Fjern reell mottaker" }).click();
    await expect(component.getByText(samhandler.navn)).toHaveCount(0);
});
