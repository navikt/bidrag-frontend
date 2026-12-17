import { expect, test } from "@bidrag/common/playwright/testing/ctTest.ts";
import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";
import { testpersoner } from "../../../../playwright/opprett-ny-sak/fixtures";
import {
    expectNoAxeViolations,
    mockOpprettSakApi,
    åpneSøskenflokker,
} from "../../../../playwright/opprett-ny-sak/network";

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
