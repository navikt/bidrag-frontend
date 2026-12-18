import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";
import { mockPersonOgRelasjoner } from "../felles/personMock";
import { samhandler, testpersoner } from "./fixtures";

type MockOptions = {
    existingCases?: unknown[];
    createStatus?: number;
    createBody?: unknown;
    accessAllowed?: boolean;
    unit?: { nummer: string; navn: string };
    parentRelations?: Record<string, string[]>;
    personOverrides?: Record<string, Record<string, unknown>>;
};

export async function mockBarnetsForeldre(page: Page, foreldre: string[], onBarnIdent?: (ident: string) => void) {
    await page.route(/\/proxy\/bidrag-person\/forelderbarnrelasjon$/, async (route) => {
        const { ident } = route.request().postDataJSON() as { ident: string };
        onBarnIdent?.(ident);
        await route.fulfill({
            json: {
                forelderBarnRelasjon: foreldre.map((relatertPersonsIdent) => ({
                    minRolleForPerson: "BARN",
                    relatertPersonsIdent,
                })),
            },
        });
    });
}

/** Åpner søskenflokkene før en test velger barn eller redigerer reell mottaker. */
export async function åpneSøskenflokker(component: Locator) {
    const søskenflokker = component.getByRole("region", { name: "Søskenflokker" });
    const lukkedeFlokker = søskenflokker.getByRole("button", { expanded: false });
    const henterBarn = component.getByText("Henter barn...", { exact: true });
    await expect(søskenflokker).toBeAttached();
    await expect(henterBarn).toHaveCount(0);
    for (const flokk of (await lukkedeFlokker.all()).reverse()) {
        await flokk.click();
    }
    await expect(lukkedeFlokker).toHaveCount(0);
    await component.page().mouse.move(0, 0);
}

export async function leggTilBarnOgÅpneSøskenflokker(component: Locator, ident: string) {
    await component.getByRole("button", { name: "Legg til nytt barn" }).click();
    const søk = component.page().getByRole("searchbox", { name: "Søk etter barn" });
    await søk.fill(ident);
    await søk.press("Enter");
    await component.getByRole("button", { name: "Legg til", exact: true }).click();
    await åpneSøskenflokker(component);
}

export async function mockOpprettSakApi(page: Page, options: MockOptions = {}) {
    const requests: { create?: Record<string, unknown>; unit: Record<string, unknown>[] } = { unit: [] };
    await mockPersonOgRelasjoner(page, {
        testpersoner,
        personOverrides: options.personOverrides,
        foreldreTilBarn: (ident) => options.parentRelations?.[ident] ?? [],
        motpartPerson: testpersoner.bidragspliktig,
    });
    await page.route(/\/proxy\/bidrag-sak\/person\/sak$/, async (route) => {
        await route.fulfill({ json: options.existingCases ?? [] });
    });
    await page.route(/\/proxy\/bidrag-organisasjon\/arbeidsfordeling\/enhet\/geografisktilknytning$/, async (route) => {
        requests.unit.push(route.request().postDataJSON() as Record<string, unknown>);
        await route.fulfill({ json: options.unit ?? { nummer: "4806", navn: "NAV Test" } });
    });
    await page.route(/\/proxy\/bidrag-tilgangskontroll\/v2\/api\/tilgang\/opprettsakutenbm$/, async (route) => {
        await route.fulfill({ json: { harTilgang: options.accessAllowed ?? true } });
    });
    await page.route(/\/proxy\/bidrag-samhandler\/samhandler$/, async (route) => {
        await route.fulfill({ json: samhandler });
    });
    await page.route(/\/proxy\/bidrag-sak\/sak$/, async (route) => {
        requests.create = route.request().postDataJSON() as Record<string, unknown>;
        await route.fulfill({
            status: options.createStatus ?? 200,
            json: options.createBody ?? { saksnummer: "1234567" },
        });
    });

    return requests;
}

/**
 * Kjent brudd som stammer fra designsystemet og ikke kan rettes i denne kodebasen.
 * Kun noder som treffer både regel og selektor godtas, slik at samme regel fortsatt
 * fanger brudd andre steder i komponenten.
 */
export type GodtattBrudd = {
    regel: string;
    selektor: string;
    begrunnelse: string;
};

export async function expectNoAxeViolations(
    page: Page,
    component: Locator,
    { tillattBrudd = [] }: { tillattBrudd?: GodtattBrudd[] } = {},
) {
    const dialog = page.getByRole("dialog");
    const analyseområde = (await dialog.count()) === 1 ? dialog : component;
    const rootId = await analyseområde.getAttribute("id");
    const result = await new AxeBuilder({ page })
        .include(rootId ? `#${rootId}` : (await dialog.count()) === 1 ? "dialog, [role='dialog']" : "#root")
        .withTags(["wcag2a", "wcag2aa"])
        .analyze();

    const gjenståendeBrudd = result.violations
        .map((brudd) => ({
            ...brudd,
            nodes: brudd.nodes.filter(
                (node) =>
                    !tillattBrudd.some(
                        (godtatt) =>
                            godtatt.regel === brudd.id &&
                            node.target.some((mål) => String(mål).includes(godtatt.selektor)),
                    ),
            ),
        }))
        .filter((brudd) => brudd.nodes.length > 0);

    expect(gjenståendeBrudd).toEqual([]);
}
