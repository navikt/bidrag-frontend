import { expect, test } from "@bidrag/common/playwright/testing/ctTest.ts";
import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";
import { kjentOgUkjentBarnkurv, samhandler, testpersoner } from "../../../../playwright/opprett-ny-sak/fixtures";
import {
    expectNoAxeViolations,
    mockOpprettSakApi,
    åpneSøskenflokker,
} from "../../../../playwright/opprett-ny-sak/network";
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

test("opprettingssak uten barn kan opprettes", async ({ mount, page }) => {
    const requests = await mockOpprettSakApi(page);
    const component = await mount(STORY);
    await åpneSøskenflokker(component);

    await expect(component.getByText("Du har ikke valgt barn. Saken blir opprettet uten barn.")).toBeVisible();
    await component.getByRole("button", { name: /Opprett$/ }).click();

    await expect.poll(() => requests.create).toBeTruthy();
    expect(requests.create?.roller).toHaveLength(1);
    expect(requests.create?.roller).toEqual(expect.arrayContaining([expect.objectContaining({ type: "BP" })]));
});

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

test("manuelle helsøsken beholdes, men ny flokk forkaster gamle barn og RM", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm, annenForelder } = testpersoner;
    const a = { ident: genererFnr(), visningsnavn: "Test Barn A", fødselsdato: "2014-01-01" };
    const b = { ident: genererFnr(), visningsnavn: "Test Barn B", fødselsdato: "2016-01-01" };
    const c = { ident: genererFnr(), visningsnavn: "Test Barn C", fødselsdato: "2018-01-01" };
    const requests = await mockOpprettSakApi(page, {
        parentRelations: {
            [a.ident]: [bp.ident, bm.ident],
            [b.ident]: [bp.ident, bm.ident],
            [c.ident]: [bp.ident, annenForelder.ident],
        },
        personOverrides: { [a.ident]: a, [b.ident]: b, [c.ident]: c },
    });
    await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
        const { ident } = route.request().postDataJSON();
        const relasjoner =
            ident === bp.ident
                ? [
                      { motpart: bm, forelderrolleMotpart: "MOR", fellesBarn: [a] },
                      { motpart: annenForelder, forelderrolleMotpart: "MOR", fellesBarn: [c] },
                  ]
                : [{ motpart: bp, forelderrolleMotpart: "FAR", fellesBarn: ident === bm.ident ? [a] : [c] }];
        await route.fulfill({
            json: {
                person: ident === bp.ident ? bp : ident === bm.ident ? bm : annenForelder,
                personensMotpartBarnRelasjon: relasjoner,
            },
        });
    });
    const component = await mount<typeof Standard>(STORY, { person: bp, relasjoner: [] });
    await leggTilManuelt(component, a.ident);
    await expect(component.getByRole("checkbox", { name: `Velg ${a.visningsnavn}` })).toBeChecked();
    await velgSamhandler(component);
    await leggTilManuelt(component, b.ident);
    await expect(component.getByText("2 valgt", { exact: true })).toBeVisible();
    await expect(component.getByRole("checkbox", { name: `Velg ${a.visningsnavn}` })).toBeChecked();
    await expect(component.getByRole("checkbox", { name: `Velg ${b.visningsnavn}` })).toBeChecked();
    await expect(component.getByText(samhandler.navn).first()).toBeVisible();
    await leggTilManuelt(component, c.ident);
    await expect(component.getByText("1 valgt", { exact: true })).toBeVisible();
    await expect(component.getByRole("checkbox", { name: `Velg ${a.visningsnavn}` })).toHaveCount(0);
    await expect(component.getByRole("checkbox", { name: `Velg ${b.visningsnavn}` })).toHaveCount(0);
    await expect(component.getByText(samhandler.navn)).toHaveCount(0);
    await velgSamhandler(component);
    await component.getByRole("button", { name: /Opprett$/ }).click();
    await expect
        .poll(() => requests.create?.roller)
        .toEqual([
            expect.objectContaining({ type: "BP", fodselsnummer: bp.ident }),
            expect.objectContaining({
                type: "BA",
                fodselsnummer: c.ident,
                reellMottaker: { ident: samhandler.samhandlerId, verge: false },
            }),
        ]);
});

test("avviser person som reell mottaker, men godtar registrert samhandler og oppretter OPS-sak", async ({
    mount,
    page,
}) => {
    const requests = await mockOpprettSakApi(page);
    const samhandlerMedFnr = { ...samhandler, offentligId: genererFnr() };
    await page.route(/\/proxy\/bidrag-samhandler\/samhandler$/, async (route) => {
        await route.fulfill({ json: samhandlerMedFnr });
    });
    const component = await mount(STORY);
    await åpneSøskenflokker(component);

    await component
        .getByRole("checkbox", { name: `Velg ${testpersoner.barnUnder18.visningsnavn}`, exact: true })
        .check();

    await expect(component.getByRole("button", { name: "Legg til reell mottaker" })).toHaveCount(0);
    await expect(component.getByText("Du må registrere reell mottaker")).toHaveCount(0);
    const mottakerValg = component
        .getByRole("group", { name: `Velg barn med ${testpersoner.bidragsmottaker.visningsnavn}` })
        .getByRole("combobox", { name: "Hvem er reell mottaker?" });
    await expect(mottakerValg).toHaveValue("annen");
    await expect(mottakerValg.getByRole("option", { name: "Bidragsmottaker" })).toBeDisabled();
    await expect(mottakerValg.getByRole("option", { name: /barnet selv/ })).toBeDisabled();
    const opprettKnapp = component.getByRole("button", { name: /Opprett$/ });
    await expect(opprettKnapp).toBeEnabled();
    await opprettKnapp.click();
    await expect(component.getByText("Du må registrere reell mottaker")).toBeVisible();

    const search = component.getByRole("searchbox", { name: "Person- eller samhandlerident" });
    await search.fill(testpersoner.annenForelder.ident);
    await search.press("Enter");
    await expect(
        component.getByText("Velg mottakeren med samhandler-ID, ikke personident.", { exact: true }),
    ).toBeVisible();
    await expect(component.getByRole("button", { name: "Fjern reell mottaker" })).toHaveCount(0);
    await opprettKnapp.click();
    await expect(component.getByText("Du må registrere reell mottaker")).toBeVisible();
    expect(requests.create).toBeUndefined();

    await search.fill(samhandler.samhandlerId);
    await search.press("Enter");
    await expect(component.getByText(samhandler.navn).first()).toBeVisible();

    await expect.poll(() => requests.unit.some((request) => request.arbeidsfordeling === "OPS")).toBe(true);
    await expectNoAxeViolations(page, component);
    await component
        .getByRole("checkbox", { name: "Jeg har kontrollert relasjonen mellom barna og foreldrene" })
        .check();

    await opprettKnapp.click();
    await expect.poll(() => requests.create).toBeTruthy();
    expect(requests.create).toMatchObject({ arbeidsfordeling: "OPS" });
    expect(JSON.stringify(requests.create)).toContain(samhandler.samhandlerId);
});

test("nytt barn erstatter forrige barn, og bare det nye sendes i oppfostringsbidragssaken", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm, barnUnder18: første, barnUnder18NummerTo: andre } = testpersoner;
    const requests = await mockOpprettSakApi(page, {
        parentRelations: {
            [første.ident]: [bp.ident, bm.ident],
            [andre.ident]: [bp.ident, bm.ident],
        },
    });
    const component = await mount<typeof Standard>(STORY, {
        person: bp,
        relasjoner: [{ motpart: bm, forelderrolleMotpart: "MOR", fellesBarn: [første, andre] }],
    });
    await åpneSøskenflokker(component);
    const førsteBarn = component.getByRole("checkbox", { name: `Velg ${første.visningsnavn}`, exact: true });
    const andreBarn = component.getByRole("checkbox", { name: `Velg ${andre.visningsnavn}`, exact: true });

    await expect(component.getByRole("checkbox", { name: /^Velg alle:/ })).toHaveCount(0);
    await førsteBarn.check();
    await expect(førsteBarn).toBeChecked();
    await expect(andreBarn).not.toBeChecked();

    await andreBarn.check();
    await expect(andreBarn).toBeChecked();
    await expect(førsteBarn).not.toBeChecked();
    await expect(component.getByText("1 valgt", { exact: true })).toBeVisible();

    await velgSamhandler(component);
    await component.getByRole("button", { name: /Opprett$/ }).click();
    await expect
        .poll(() => requests.create?.roller)
        .toEqual([
            expect.objectContaining({ type: "BP", fodselsnummer: bp.ident }),
            expect.objectContaining({
                type: "BA",
                fodselsnummer: andre.ident,
                reellMottaker: { ident: samhandler.samhandlerId, verge: false },
            }),
        ]);
});

test("bare ett barn kan velges fra kurven med ukjent forelder", async ({ mount, page }) => {
    await mockOpprettSakApi(page);
    const component = await mount<typeof Standard>(STORY, { relasjoner: kjentOgUkjentBarnkurv });
    await åpneSøskenflokker(component);
    const ukjentKurv = component.getByRole("group", { name: "Velg barn med ukjent forelder" });
    const barnNummerTo = ukjentKurv.getByRole("checkbox", {
        name: `Velg ${testpersoner.barnUnder18NummerTo.visningsnavn}`,
    });
    const barnOver18 = ukjentKurv.getByRole("checkbox", { name: `Velg ${testpersoner.barnOver18.visningsnavn}` });

    await expect(ukjentKurv.getByRole("checkbox", { name: /^Velg alle:/ })).toHaveCount(0);
    await barnNummerTo.check();
    await barnOver18.check();

    await expect(barnOver18).toBeChecked();
    await expect(barnNummerTo).not.toBeChecked();
    await expect(component.getByText("1 valgt", { exact: true })).toBeVisible();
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
