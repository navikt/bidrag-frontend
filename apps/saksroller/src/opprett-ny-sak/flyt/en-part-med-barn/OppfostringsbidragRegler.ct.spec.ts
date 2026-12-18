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
    const barn = component.getByRole("checkbox", {
        name: `Velg ${testpersoner.barnUnder18.visningsnavn}`,
        exact: true,
    });
    await barn.check();
    const barnIdent = await barn.getAttribute("value");
    expect(barnIdent).toBeTruthy();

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
    expect(requests.create?.roller).toEqual(
        expect.arrayContaining([
            expect.objectContaining({
                type: "BA",
                fodselsnummer: barnIdent,
                reellMottaker: { ident: samhandler.samhandlerId, verge: false },
            }),
        ]),
    );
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

    const søk = component.getByRole("searchbox", { name: "Person- eller samhandlerident" });
    await søk.fill(samhandler.samhandlerId);
    await søk.press("Enter");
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
