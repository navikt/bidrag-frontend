import { expect, test } from "@bidrag/common/playwright/testing/ctTest.ts";
import { kjentOgUkjentBarnkurv, testpersoner } from "../../../../playwright/opprett-ny-sak/fixtures";
import {
    expectNoAxeViolations,
    mockOpprettSakApi,
    åpneSøskenflokker,
} from "../../../../playwright/opprett-ny-sak/network";
import type { Standard } from "./Farskap.story";

const STORY = "opprett-ny-sak/flyt/en-part-med-barn/Farskap/Standard";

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

test("farskapssak kan opprettes uten barn", async ({ mount, page }) => {
    const requests = await mockOpprettSakApi(page);
    const component = await mount(STORY);
    await åpneSøskenflokker(component);

    await component.getByRole("button", { name: /Opprett$/ }).click();

    await expect.poll(() => requests.create).toBeTruthy();
    expect(requests.create?.roller).not.toEqual(expect.arrayContaining([expect.objectContaining({ type: "BA" })]));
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
