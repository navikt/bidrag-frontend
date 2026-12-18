import { expect, test } from "@bidrag/common/playwright/testing/ctTest.ts";
import { expectNoAxeViolations, mockOpprettSakApi } from "../../../../playwright/opprett-ny-sak/network";

const STORY = "opprett-ny-sak/flyt/ektefellebidrag/Ektefellebidrag/MedForslag";

test("bidragspliktig det ble startet fra kan endres", async ({ mount, page }) => {
    await mockOpprettSakApi(page);
    const component = await mount(STORY);
    const bpKort = component.getByRole("group", { name: "Bidragspliktig" });

    await bpKort.getByRole("button", { name: "Endre bidragspliktig" }).click();
    await expect(bpKort.getByRole("paragraph").filter({ hasText: /^Velg bidragspliktig$/ })).toBeVisible();
    await expect(bpKort.getByRole("searchbox", { name: "Søk etter bidragspliktig" })).toBeVisible();
    await expectNoAxeViolations(page, component);
});

test("avviser søkt bidragsmottaker som allerede er bidragspliktig", async ({ mount, page }) => {
    await mockOpprettSakApi(page);
    const component = await mount(STORY);
    const bmKort = component.getByRole("group", { name: "Bidragsmottaker" });
    const søk = bmKort.getByRole("searchbox", { name: "Søk etter bidragsmottaker" });

    const bpIdent = await component
        .getByRole("group", { name: "Bidragspliktig" })
        .getByText(/^\d{11}$/)
        .textContent();
    await søk.fill(bpIdent ?? "");
    await søk.press("Enter");

    await expect(bmKort.getByText(/er allerede registrert som bidragspliktig/)).toBeVisible();
    await expect(bmKort.getByRole("paragraph").filter({ hasText: /^Velg bidragsmottaker$/ })).toBeVisible();
});
