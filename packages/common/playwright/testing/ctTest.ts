import { test as base, expect } from "@playwright/test";

export const test = base.extend<{ pauseAfterTest: undefined; personidenter: undefined }>({
    pauseAfterTest: [
        async ({ page }, use, testInfo) => {
            await use(undefined);
            if (testInfo.project.name === "components-slow") {
                await page.waitForTimeout(1000);
            }
        },
        { auto: true },
    ],
    /**
     * Svarer på oppslag av identene til en person med bare identen det spørres med.
     * En test som trenger flere identer, legger til sin egen route, som da gjelder foran denne.
     */
    personidenter: [
        async ({ page }, use) => {
            await page.route(/\/proxy\/bidrag-person\/personidenter$/, async (route) => {
                const { ident } = route.request().postDataJSON() as { ident: string };
                await route.fulfill({ json: [{ ident, gruppe: "FOLKEREGISTERIDENT", historisk: false }] });
            });
            await use(undefined);
        },
        { auto: true },
    ],
});

export { expect };
