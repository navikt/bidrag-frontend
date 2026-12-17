import { expect, test } from "@bidrag/common/playwright/testing/ctTest.ts";
import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";
import { kjentOgUkjentBarnkurv, testpersoner } from "../../../../playwright/opprett-ny-sak/fixtures";
import {
    expectNoAxeViolations,
    mockOpprettSakApi,
    åpneSøskenflokker,
} from "../../../../playwright/opprett-ny-sak/network";
import type { Standard } from "./Farskap.story";

const STORY = "opprett-ny-sak/flyt/en-part-med-barn/Farskap/Standard";

test("advarer uten barn, bruker arbeidsfordeling FRS og oppretter farskapssak", async ({ mount, page }) => {
    const requests = await mockOpprettSakApi(page);
    const component = await mount(STORY);
    await åpneSøskenflokker(component);
    const ingenBarnAdvarsel = component.getByText("Du har ikke valgt barn. Saken blir opprettet uten barn.");

    await expect(ingenBarnAdvarsel).toBeVisible();

    await component
        .getByRole("checkbox", { name: /^Velg (?!alle)/ })
        .first()
        .check();
    await expect(ingenBarnAdvarsel).toHaveCount(0);
    await expect.poll(() => requests.unit.some((request) => request.arbeidsfordeling === "FRS")).toBe(true);
    // Axe må måle sluttfargene, ikke opacity midt i åpneanimasjonen.
    await component.evaluate(async (element) => {
        await Promise.all(element.getAnimations({ subtree: true }).map((animasjon) => animasjon.finished));
    });
    await expectNoAxeViolations(page, component);

    await component.getByRole("button", { name: /Opprett$/ }).click();
    await expect.poll(() => requests.create).toBeTruthy();
    expect(requests.create).toMatchObject({ arbeidsfordeling: "FRS" });
    expect(requests.create?.roller).toEqual(expect.arrayContaining([expect.objectContaining({ type: "BA" })]));
});

test("farskapssak kan opprettes uten barn", async ({ mount, page }) => {
    const requests = await mockOpprettSakApi(page);
    const component = await mount(STORY);
    await åpneSøskenflokker(component);

    await component.getByRole("button", { name: /Opprett$/ }).click();

    await expect.poll(() => requests.create).toBeTruthy();
    expect(requests.create?.roller).not.toEqual(expect.arrayContaining([expect.objectContaining({ type: "BA" })]));
});

test("parten det ble startet fra kan endres", async ({ mount, page }) => {
    await mockOpprettSakApi(page);
    const component = await mount(STORY);
    await åpneSøskenflokker(component);
    const bmKort = component.getByRole("group", { name: "Bidragsmottaker" });

    await bmKort.getByRole("button", { name: "Endre bidragsmottaker" }).click();
    await expect(bmKort.getByRole("paragraph").filter({ hasText: /^Velg bidragsmottaker$/ })).toBeVisible();
    await expect(bmKort.getByRole("searchbox", { name: "Søk etter bidragsmottaker" })).toBeVisible();

    await component.getByRole("button", { name: /Opprett$/ }).click();
    await expect(component.getByText("Du må registrere bidragsmottaker")).toBeVisible();
    await expectNoAxeViolations(page, component);
});

test("byttet barn vises valgt og bare siste barn sendes i farskapssaken", async ({ mount, page }) => {
    const requests = await mockOpprettSakApi(page);
    const component = await mount(STORY);
    await åpneSøskenflokker(component);
    const førsteBarn = component.getByRole("checkbox", {
        name: `Velg ${testpersoner.barnUnder18.visningsnavn}`,
        exact: true,
    });
    const andreBarn = component.getByRole("checkbox", {
        name: `Velg ${testpersoner.barnUnder18NummerTo.visningsnavn}`,
        exact: true,
    });

    await førsteBarn.check();
    await åpneSøskenflokker(component);
    await andreBarn.check();
    await åpneSøskenflokker(component);

    await expect(andreBarn).toBeChecked();
    await expect(førsteBarn).not.toBeChecked();
    await expect(component.getByText("1 valgt")).toBeVisible();
    const ident = await andreBarn.getAttribute("value");
    await component.getByRole("button", { name: /Opprett$/ }).click();
    await expect
        .poll(() => requests.create?.roller)
        .toEqual([
            expect.objectContaining({ type: "BM" }),
            expect.objectContaining({ fodselsnummer: ident, type: "BA" }),
        ]);
});

test("bare ett barn kan velges fra kurven med ukjent forelder", async ({ mount, page }) => {
    await mockOpprettSakApi(page);
    const ukjentForelder = kjentOgUkjentBarnkurv.filter(({ motpart }) => !motpart);
    const component = await mount<typeof Standard>(STORY, { relasjoner: ukjentForelder });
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
    const mottaker = ukjentKurv.getByRole("combobox", { name: "Hvem er reell mottaker?" });
    await expect(mottaker).toHaveValue("barnet_selv");
    await mottaker.selectOption("ingen");
    await expect(mottaker).toHaveValue("ingen");
});

test("viser helsøsken sammen med manuelt valgt barn", async ({ mount, page }) => {
    const manueltBarn = { ident: genererFnr(), visningsnavn: "Test Manuelt Barn", fødselsdato: "2014-05-01" };
    const søsken = { ident: genererFnr(), visningsnavn: "Test Søsken", fødselsdato: "2016-06-01" };
    await mockOpprettSakApi(page, {
        parentRelations: {
            [manueltBarn.ident]: [testpersoner.bidragspliktig.ident, testpersoner.annenForelder.ident],
        },
        personOverrides: { [manueltBarn.ident]: manueltBarn, [søsken.ident]: søsken },
    });
    await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
        const { ident } = route.request().postDataJSON() as { ident: string };
        const forelder = ident === testpersoner.bidragspliktig.ident;
        const person = forelder ? testpersoner.bidragspliktig : testpersoner.annenForelder;
        await route.fulfill({
            json: {
                person,
                personensMotpartBarnRelasjon: [
                    {
                        forelderrolleMotpart: forelder ? "MOR" : "FAR",
                        motpart: forelder ? testpersoner.annenForelder : testpersoner.bidragspliktig,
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
            name: /Test Bidragspliktig og Test Annen Forelder|Test Annen Forelder og Test Bidragspliktig/,
        }),
    ).toBeVisible();
    await expect(component.getByText("Barn lagt til manuelt", { exact: true })).toHaveCount(0);
});

test("viser en melding når tilgang til søskenrelasjoner mangler", async ({ mount, page }) => {
    const manueltBarn = { ident: genererFnr(), visningsnavn: "Test Manuelt Barn", fødselsdato: "2014-05-01" };
    await mockOpprettSakApi(page, {
        parentRelations: { [manueltBarn.ident]: [testpersoner.bidragspliktig.ident] },
        personOverrides: { [manueltBarn.ident]: manueltBarn },
    });
    await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
        await route.fulfill({ status: 403 });
    });
    const component = await mount(STORY);
    await åpneSøskenflokker(component);

    await component.getByRole("button", { name: "Legg til nytt barn" }).click();
    const søk = page.getByRole("searchbox", { name: "Søk etter barn" });
    await søk.fill(manueltBarn.ident);
    await søk.press("Enter");
    await component.getByRole("button", { name: "Legg til", exact: true }).click();
    await åpneSøskenflokker(component);

    await expect(
        component.getByText("Kunne ikke hente foreldre og søsken for barnet. Du kan søke opp barn manuelt."),
    ).toBeVisible();
    await expect(component.getByRole("checkbox", { name: `Velg ${manueltBarn.visningsnavn}` })).toBeChecked();
});

test("barnekortet har kopier og Modia utenfor avkrysningen", async ({ mount, page }) => {
    await mockOpprettSakApi(page);
    const component = await mount(STORY);
    await åpneSøskenflokker(component);
    const barn = component.getByRole("checkbox", { name: /^Velg (?!alle)/ }).first();

    await expect(component.getByRole("link", { name: "Åpne personen i Modia" }).first()).toBeVisible();
    await component
        .getByRole("button", { name: /kopier/i })
        .first()
        .click();
    await expect(barn).not.toBeChecked();

    await barn.check();
    await expect(barn).toBeChecked();
});
