import { expect, test } from "@bidrag/common/playwright/testing/ctTest.ts";
import type { Locator, Page } from "@playwright/test";
import { barnkurver, testpersoner } from "../../../playwright/opprett-ny-sak/fixtures";
import {
    expectNoAxeViolations,
    mockOpprettSakApi,
    åpneSøskenflokker,
} from "../../../playwright/opprett-ny-sak/network";
import type { Modal } from "./OpprettSakFlytModal.story";

const STORY = "opprett-ny-sak/start/OpprettSakFlytModal/Modal";
const { bidragspliktig: bp, bidragsmottaker: bm, barnUnder18 } = testpersoner;
const foreldreTilBarn = { parentRelations: { [barnUnder18.ident]: [bp.ident, bm.ident] } };

async function åpneModal(page: Page, component: Locator) {
    await component.getByRole("button", { name: "Åpne opprett sak" }).click();
    const dialog = page.getByRole("dialog", { name: "Opprett barnebidragssak", exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Opprett barnebidragssak", exact: true })).toBeVisible();
    return dialog;
}

async function velgBidragsmottaker(dialog: Locator) {
    await dialog.getByRole("combobox", { name: "Velg bidragsmottaker" }).selectOption({ label: bm.visningsnavn });
}

test.describe("Opprett sak som modal fra behandling og dokument", () => {
    test("viser at kontrollen av eksisterende saker feilet", async ({ mount, page }) => {
        await mockOpprettSakApi(page);
        await page.route(/\/proxy\/bidrag-sak\/person\/sak$/, (route) => route.fulfill({ status: 500 }));
        const component = await mount<typeof Modal>(STORY, { ident: bm.ident, rolle: "BM" });
        const dialog = await åpneModal(page, component);
        await dialog.getByRole("combobox", { name: "Velg bidragspliktig" }).selectOption({ label: "Ukjent" });

        await expect(
            dialog.getByRole("heading", { name: "Kunne ikke kontrollere eksisterende saker", level: 2 }),
        ).toBeVisible();
    });

    test("viser varsel med ikon når bidragsmottaker har en sak uten motpart", async ({ mount, page }) => {
        await mockOpprettSakApi(page, {
            existingCases: [{ saksnummer: "7654321", roller: [{ type: "BM", fodselsnummer: bm.ident }] }],
        });
        const component = await mount<typeof Modal>(STORY, { ident: bm.ident, rolle: "BM" });
        const dialog = await åpneModal(page, component);
        await dialog.getByRole("combobox", { name: "Velg bidragspliktig" }).selectOption({ label: "Ukjent" });

        const varsel = dialog.getByRole("alert").filter({ hasText: "7654321" });
        await expect(varsel.getByRole("heading", { name: "Kontroll av eksisterende sak", level: 2 })).toBeVisible();
        await expect(varsel.locator("svg").first()).toBeVisible();
        await expect(varsel).toContainText("uten motpart");
        const lenke = varsel.getByRole("link", { name: "Åpne sak 7654321 i Bisys" });
        await expect(lenke).toBeVisible();
        await expect(lenke).toHaveAttribute("href", "/bisys/sak?saksnr=7654321");
        await expect(lenke).toHaveAttribute("target", "_blank");
        await page.context().route("**/bisys/sak?*", (route) => route.fulfill({ body: "Sak" }));
        const nyFane = page.waitForEvent("popup");
        await lenke.click();
        const åpnetSak = await nyFane;
        await expect(åpnetSak).toHaveURL(/\/bisys\/sak\?saksnr=7654321$/);
        await åpnetSak.close();
    });

    test("viser lenker til sakene med ukjent motpart, unntatt saker med begrenset tilgang", async ({ mount, page }) => {
        await mockOpprettSakApi(page, {
            existingCases: [
                { saksnummer: "7654321", roller: [{ type: "BM", fodselsnummer: bm.ident }] },
                { saksnummer: "7654322", roller: [{ type: "BM", fodselsnummer: bm.ident }] },
                { saksnummer: "7654323", begrensetTilgang: true, roller: [{ type: "BM", fodselsnummer: bm.ident }] },
            ],
        });
        const component = await mount<typeof Modal>(STORY, { ident: bm.ident, rolle: "BM" });
        const dialog = await åpneModal(page, component);
        await dialog.getByRole("combobox", { name: "Velg bidragspliktig" }).selectOption({ label: "Ukjent" });

        const varsel = dialog.getByRole("alert").filter({ hasText: "7654323" });
        await expect(varsel).toContainText("sakene 7654321, 7654322, 7654323");
        await expect(varsel.getByRole("link", { name: "Åpne sak 7654321 i Bisys" })).toBeVisible();
        await expect(varsel.getByRole("link", { name: "Åpne sak 7654322 i Bisys" })).toBeVisible();
        await expect(varsel.getByRole("link", { name: "Åpne sak 7654323 i Bisys" })).toHaveCount(0);
    });

    test("ukjent BP nullstilles ved bortvalg av siste barn uten å endre låst BM", async ({ mount, page }) => {
        await mockOpprettSakApi(page, { parentRelations: { [barnUnder18.ident]: [bm.ident] } });
        await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
            await route.fulfill({
                json: {
                    person: bm,
                    personensMotpartBarnRelasjon: [
                        { motpart: null, forelderrolleMotpart: "UKJENT", fellesBarn: [barnUnder18] },
                    ],
                },
            });
        });
        const component = await mount<typeof Modal>(STORY, { ident: bm.ident, rolle: "BM" });
        const dialog = await åpneModal(page, component);
        const valgtBarn = dialog.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}`, exact: true });
        await valgtBarn.check();
        const bpKort = dialog.getByRole("group", { name: "Bidragspliktig", exact: true });
        await expect(bpKort.getByText("Bidragspliktig markert som ukjent", { exact: true })).toBeVisible();
        await valgtBarn.uncheck();
        await expect(dialog.getByText("0 valgt", { exact: true })).toBeVisible();
        await expect(bpKort.getByText("Bidragspliktig markert som ukjent", { exact: true })).toHaveCount(0);
        await expect(bpKort.getByRole("combobox", { name: "Velg bidragspliktig" })).toHaveValue("");
        const bmKort = dialog.getByRole("group", { name: "Bidragsmottaker", exact: true });
        await expect(bmKort.getByText(bm.visningsnavn, { exact: true })).toBeVisible();
        await expect(bmKort.getByText("Låst", { exact: true })).toBeVisible();
    });
    for (const status of [401, 500]) {
        test(`viser eksisterende sak og feil ${status} etter Opprett-klikk`, async ({ mount, page }) => {
            const requests = await mockOpprettSakApi(page, {
                existingCases: [
                    {
                        saksnummer: "7654321",
                        roller: [
                            { type: "BP", fodselsnummer: bp.ident },
                            { type: "BM", fodselsnummer: bm.ident },
                            { type: "BA", fodselsnummer: barnUnder18.ident },
                        ],
                    },
                ],
            });
            await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
                await route.fulfill({
                    json: {
                        person: bp,
                        personensMotpartBarnRelasjon: [
                            { motpart: bm, forelderrolleMotpart: "MOR", fellesBarn: [barnUnder18] },
                        ],
                    },
                });
            });
            await page.route(/\/proxy\/bidrag-person\/forelderbarnrelasjon$/, (route) => route.fulfill({ status }));
            const component = await mount<typeof Modal>(STORY, { ident: bp.ident, rolle: "BP" });
            const dialog = await åpneModal(page, component);
            await dialog.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}`, exact: true }).check();
            await expect(dialog.getByRole("heading", { name: "Barnet finnes i en annen sak" })).toBeVisible();
            await expect(
                dialog.getByText(status === 401 ? /Du er ikke logget inn/ : /Vi fikk ikke kontrollert relasjonene/),
            ).toBeVisible();
            await dialog.getByRole("button", { name: "Opprett", exact: true }).click();
            const feil = dialog.getByTestId("innsendingsfeil");
            await expect(feil).toContainText("Saken kan ikke opprettes. Se feilene over.");
            await expect(
                dialog.getByText(status === 401 ? /Du er ikke logget inn/ : /Vi fikk ikke kontrollert relasjonene/),
            ).toBeVisible();
            await expect(feil).toBeFocused();
            await expect(dialog.getByRole("heading", { name: "Barnet finnes i en annen sak" })).toBeVisible();
            await expect(dialog.getByRole("link", { name: "Åpne sak 7654321 i Bisys" })).toBeVisible();
            expect(requests.create).toBeUndefined();
        });
    }
    test("valgt kurvbarn uten registrert relasjon til nye foreldre vises ikke som ukjente foreldre", async ({
        mount,
        page,
    }) => {
        await mockOpprettSakApi(page);
        await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
            await route.fulfill({
                json: {
                    person: bp,
                    personensMotpartBarnRelasjon: [
                        { motpart: bm, forelderrolleMotpart: "MOR", fellesBarn: [barnUnder18] },
                    ],
                },
            });
        });
        const component = await mount<typeof Modal>(STORY, { ident: bp.ident, rolle: "BP" });
        const dialog = await åpneModal(page, component);
        await dialog.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}`, exact: true }).check();
        const bmKort = dialog.getByRole("group", { name: "Bidragsmottaker", exact: true });
        await bmKort.getByRole("button", { name: "Endre bidragsmottaker" }).click();
        const søk = bmKort.getByRole("searchbox", { name: "Søk etter bidragsmottaker" });
        await søk.fill(testpersoner.annenForelder.ident);
        await søk.press("Enter");
        await expect(dialog.getByRole("group", { name: "Ikke registrert som felles barn", exact: true })).toBeVisible();
        await expect(
            dialog.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}`, exact: true }),
        ).toBeChecked();
        await expect(
            dialog.getByRole("button", { name: "Ukjent forelder og ukjent forelder", exact: true }),
        ).toHaveCount(0);
    });
    test("manuelt barn med andre registrerte foreldre avvises uten å endre låst BP", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page, {
            parentRelations: { [barnUnder18.ident]: [bm.ident, testpersoner.annenForelder.ident] },
        });
        const component = await mount<typeof Modal>(STORY, { ident: bp.ident, rolle: "BP" });
        const dialog = await åpneModal(page, component);
        await dialog.getByRole("button", { name: "Legg til nytt barn" }).click();
        const søk = dialog.getByRole("searchbox", { name: "Søk etter barn" });
        await søk.fill(barnUnder18.ident);
        await søk.press("Enter");
        await dialog.getByRole("button", { name: "Legg til", exact: true }).click();
        await expect(dialog.getByText(/Barnet har andre registrerte foreldre/)).toBeVisible();
        const bpKort = dialog.getByRole("group", { name: "Bidragspliktig", exact: true });
        await expect(bpKort.getByText(bp.visningsnavn, { exact: true })).toBeVisible();
        await expect(bpKort.getByText("Låst", { exact: true })).toBeVisible();
        await expect(dialog.getByText("0 valgt", { exact: true })).toBeVisible();
        expect(requests.create).toBeUndefined();
    });
    for (const bredde of [1280, 390]) {
        test(`modaloverskriften er større enn rolleoverskriften ved ${bredde}px`, async ({ mount, page }, testInfo) => {
            await page.setViewportSize({ width: bredde, height: 900 });
            await mockOpprettSakApi(page);
            const component = await mount<typeof Modal>(STORY, { ident: bp.ident });
            const dialog = await åpneModal(page, component);
            const hovedoverskrift = dialog.getByRole("heading", { name: "Opprett barnebidragssak", level: 1 });
            const rolleoverskrift = dialog.getByRole("heading", { name: "Velg rolle", level: 2 });
            await expect(rolleoverskrift).toBeVisible();
            const størrelse = (element: HTMLElement) => Number.parseFloat(getComputedStyle(element).fontSize);
            expect(await hovedoverskrift.evaluate(størrelse)).toBeGreaterThan(
                await rolleoverskrift.evaluate(størrelse),
            );
            await expectNoAxeViolations(page, component);
            await page.screenshot({ path: testInfo.outputPath("modaloverskrift.png") });
        });
    }

    for (const [rolle, startperson] of [
        ["Bidragspliktig", bp],
        ["Bidragsmottaker", bm],
    ] as const) {
        for (const velgUkjentFørBarn of [true, false]) {
            test(`${rolle}: ${velgUkjentFørBarn ? "Ukjent filtrerer kurvene og fjerner tidligere barnevalg" : "barn fra ukjentkurv setter andre forelder til Ukjent"}`, async ({
                mount,
                page,
            }) => {
                const motpart = rolle === "Bidragspliktig" ? bm : bp;
                const andreRolle = rolle === "Bidragspliktig" ? "bidragsmottaker" : "bidragspliktig";
                const ukjentBarn = testpersoner.barnUnder18NummerTo;
                const requests = await mockOpprettSakApi(page, {
                    parentRelations: {
                        [barnUnder18.ident]: [bp.ident, bm.ident],
                        [ukjentBarn.ident]: [startperson.ident],
                    },
                });
                await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
                    const { ident } = route.request().postDataJSON() as { ident: string };
                    const fraStartperson = ident === startperson.ident;
                    await route.fulfill({
                        json: {
                            person: fraStartperson ? startperson : motpart,
                            personensMotpartBarnRelasjon: [
                                {
                                    motpart: fraStartperson ? motpart : startperson,
                                    forelderrolleMotpart: "MOR",
                                    fellesBarn: [barnUnder18],
                                },
                                ...(fraStartperson
                                    ? [{ motpart: null, forelderrolleMotpart: "UKJENT", fellesBarn: [ukjentBarn] }]
                                    : []),
                            ],
                        },
                    });
                });
                const component = await mount<typeof Modal>(STORY, { ident: startperson.ident });
                const dialog = await åpneModal(page, component);
                await dialog.getByRole("radio", { name: rolle, exact: true }).click();
                const flokker = dialog.getByRole("region", { name: "Søskenflokker" });
                await expect(flokker.getByRole("button", { expanded: false })).toHaveCount(2);
                const andreKort = dialog.getByRole("group", {
                    name: andreRolle === "bidragsmottaker" ? "Bidragsmottaker" : "Bidragspliktig",
                    exact: true,
                });

                if (velgUkjentFørBarn) {
                    await åpneSøskenflokker(dialog);
                    await dialog
                        .getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}`, exact: true })
                        .check();
                    await andreKort.getByRole("button", { name: `Endre ${andreRolle}` }).click();
                    await andreKort
                        .getByRole("combobox", { name: `Velg ${andreRolle}` })
                        .selectOption({ label: "Ukjent" });
                    await expect(dialog.getByText("0 valgt", { exact: true })).toBeVisible();
                    await expect(andreKort.getByRole("combobox", { name: `Velg ${andreRolle}` })).toHaveValue("");
                    await åpneSøskenflokker(dialog);
                } else {
                    await flokker
                        .getByRole("button", { name: `${startperson.visningsnavn} og ukjent forelder`, exact: true })
                        .click();
                }

                await dialog.getByRole("checkbox", { name: `Velg ${ukjentBarn.visningsnavn}`, exact: true }).check();
                await expect(andreKort.getByText(/markert som ukjent/)).toBeVisible();
                await expect(flokker.getByRole("button", { expanded: true })).toHaveCount(1);
                await expect(
                    flokker.getByRole("button", {
                        name: `${startperson.visningsnavn} og ${motpart.visningsnavn}`,
                        exact: true,
                    }),
                ).toHaveCount(0);
                await expect(
                    dialog.getByRole("group", { name: rolle, exact: true }).getByText("Låst", { exact: true }),
                ).toBeVisible();
                await andreKort.getByRole("button", { name: `Endre ${andreRolle}` }).click();
                await expect(
                    flokker.getByRole("button", {
                        name: `${startperson.visningsnavn} og ${motpart.visningsnavn}`,
                        exact: true,
                    }),
                ).toBeVisible();
                await andreKort.getByRole("combobox", { name: `Velg ${andreRolle}` }).selectOption({ label: "Ukjent" });
                await dialog.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("barnet_selv");
                await dialog.getByRole("button", { name: "Opprett", exact: true }).click();
                await expect
                    .poll(() => requests.create?.roller)
                    .toEqual([
                        expect.objectContaining({
                            type: rolle === "Bidragspliktig" ? "BP" : "BM",
                            fodselsnummer: startperson.ident,
                        }),
                        expect.objectContaining({ type: "BA", fodselsnummer: ukjentBarn.ident }),
                    ]);
            });
        }

        test(`beholder og sender begge søsken med ${rolle} som startperson`, async ({ mount, page }) => {
            const søsken = [barnUnder18, testpersoner.barnUnder18NummerTo] as const;
            const requests = await mockOpprettSakApi(page, {
                parentRelations: Object.fromEntries(søsken.map((barn) => [barn.ident, [bp.ident, bm.ident]])),
            });
            await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
                const { ident } = route.request().postDataJSON() as { ident: string };
                await route.fulfill({
                    json: {
                        person: ident === bp.ident ? bp : bm,
                        personensMotpartBarnRelasjon: [
                            {
                                motpart: ident === bp.ident ? bm : bp,
                                forelderrolleMotpart: ident === bp.ident ? "MOR" : "FAR",
                                fellesBarn: søsken,
                            },
                        ],
                    },
                });
            });
            const component = await mount<typeof Modal>(STORY, { ident: startperson.ident });
            const dialog = await åpneModal(page, component);
            await dialog.getByRole("radio", { name: rolle, exact: true }).click();
            await expect(
                dialog.getByRole("region", { name: "Søskenflokker" }).getByRole("button", { expanded: true }),
            ).toHaveCount(1);
            await åpneSøskenflokker(dialog);
            const første = dialog.getByRole("checkbox", { name: `Velg ${søsken[0].visningsnavn}`, exact: true });
            const andre = dialog.getByRole("checkbox", { name: `Velg ${søsken[1].visningsnavn}`, exact: true });
            const velgAlle = dialog.getByRole("checkbox", { name: /^Velg alle/ });
            await velgAlle.check();
            await expect(første).toBeChecked();
            await expect(andre).toBeChecked();
            await velgAlle.uncheck();
            await expect(første).not.toBeChecked();
            await expect(andre).not.toBeChecked();
            await første.check();
            await expect(første).toBeChecked();
            await andre.check();
            await expect(første).toBeChecked();
            await expect(andre).toBeChecked();
            await expect(
                dialog.getByRole("group", { name: rolle, exact: true }).getByText("Låst", { exact: true }),
            ).toBeVisible();
            await dialog.getByRole("button", { name: "Opprett", exact: true }).click();
            await expect
                .poll(() => requests.create?.roller)
                .toEqual([
                    expect.objectContaining({ type: "BP", fodselsnummer: bp.ident }),
                    expect.objectContaining({ type: "BM", fodselsnummer: bm.ident }),
                    ...søsken.map((barn) => expect.objectContaining({ type: "BA", fodselsnummer: barn.ident })),
                ]);
        });
    }

    test("forelder som startperson kan få medsendt motpart uten å låse motparten", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page);
        await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
            const { ident } = route.request().postDataJSON() as { ident: string };
            await route.fulfill({
                json: {
                    person: ident === bp.ident ? bp : bm,
                    personensMotpartBarnRelasjon: [
                        {
                            motpart: ident === bp.ident ? bm : bp,
                            forelderrolleMotpart: ident === bp.ident ? "MOR" : "FAR",
                            fellesBarn: [barnUnder18],
                        },
                    ],
                },
            });
        });
        const component = await mount<typeof Modal>(STORY, {
            ident: bm.ident,
            rolle: "BM",
            initialForelderIdent: bp.ident,
        });
        const dialog = await åpneModal(page, component);
        const bpKort = dialog.getByRole("group", { name: "Bidragspliktig", exact: true });
        const bmKort = dialog.getByRole("group", { name: "Bidragsmottaker", exact: true });
        await expect(bpKort.getByText(bp.visningsnavn)).toBeVisible();
        await expect(bpKort.getByText("Låst", { exact: true })).toHaveCount(0);
        await expect(bmKort.getByText("Låst", { exact: true })).toBeVisible();
        await expect(bpKort.getByRole("button", { name: "Endre bidragspliktig" })).toBeEnabled();
        await dialog.getByRole("button", { name: "Opprett", exact: true }).click();
        await expect
            .poll(() => requests.create?.roller)
            .toEqual([
                expect.objectContaining({ type: "BP", fodselsnummer: bp.ident }),
                expect.objectContaining({ type: "BM", fodselsnummer: bm.ident }),
            ]);
    });

    for (const status of [401, 403, 500]) {
        test(`feil ${status} i oppslag av medsendt forelder åpner skjemaet uten forelder og beholder relasjonskontrollen`, async ({
            mount,
            page,
        }) => {
            const requests = await mockOpprettSakApi(page, foreldreTilBarn);
            await page.route(/\/proxy\/bidrag-person\/informasjon\/?$/, async (route) => {
                const { ident } = route.request().postDataJSON() as { ident: string };
                if (ident === bp.ident) await route.fulfill({ status, json: { message: "Testfeil" } });
                else await route.fallback();
            });
            const component = await mount<typeof Modal>(STORY, {
                ident: barnUnder18.ident,
                rolle: "BA",
                initialForelderIdent: bp.ident,
            });
            const dialog = await åpneModal(page, component);
            await expect(dialog.getByRole("combobox", { name: "Velg bidragspliktig" })).toHaveValue("");
            await expect(
                dialog.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}`, exact: true }),
            ).toBeChecked();
            await expect(dialog.getByText("Låst", { exact: true })).toHaveCount(1);
            await expect(
                dialog.getByText("Kunne ikke hente personen saken skal opprettes for. Lukk vinduet og prøv igjen."),
            ).toHaveCount(0);
            const melding =
                status === 401
                    ? "Innloggingen er ikke gyldig"
                    : status === 403
                      ? /har en forelder du ikke har tilgang til/
                      : /Kunne ikke kontrollere relasjonene/;
            await expect(dialog.getByText(melding, { exact: false }).first()).toBeVisible();
            await dialog.getByRole("button", { name: "Opprett", exact: true }).click();
            expect(requests.create).toBeUndefined();
        });
    }

    test("medsendt person uten foreldrerelasjon blir ikke forhåndsvalgt eller sendt inn", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page, foreldreTilBarn);
        const component = await mount<typeof Modal>(STORY, {
            ident: barnUnder18.ident,
            rolle: "BA",
            initialForelderIdent: testpersoner.annenForelder.ident,
        });
        const dialog = await åpneModal(page, component);
        const bpValg = dialog.getByRole("combobox", { name: "Velg bidragspliktig" });
        await expect(bpValg).toHaveValue("");
        await expect(bpValg.getByRole("option", { name: testpersoner.annenForelder.visningsnavn })).toHaveCount(0);
        await bpValg.selectOption({ label: bp.visningsnavn });
        await velgBidragsmottaker(dialog);
        await dialog.getByRole("button", { name: "Opprett", exact: true }).click();
        await expect
            .poll(() => requests.create?.roller)
            .toEqual([
                expect.objectContaining({ type: "BP", fodselsnummer: bp.ident }),
                expect.objectContaining({ type: "BM", fodselsnummer: bm.ident }),
                expect.objectContaining({ type: "BA", fodselsnummer: barnUnder18.ident }),
            ]);
    });

    test("medsendt forelder kan endres uten å bli fylt inn igjen av forslag", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page, foreldreTilBarn);
        const component = await mount<typeof Modal>(STORY, {
            ident: barnUnder18.ident,
            rolle: "BA",
            initialForelderIdent: bp.ident,
        });
        const dialog = await åpneModal(page, component);
        const bpKort = dialog.getByRole("group", { name: "Bidragspliktig", exact: true });
        await expect(bpKort.getByText(bp.visningsnavn)).toBeVisible();
        await bpKort.getByRole("button", { name: "Endre bidragspliktig" }).click();
        const bpValg = bpKort.getByRole("combobox", { name: "Velg bidragspliktig" });
        await expect(bpValg).toHaveValue("");
        await velgBidragsmottaker(dialog);
        await expect(bpValg).toHaveValue("");
        await bpValg.selectOption({ label: bp.visningsnavn });
        await dialog.getByRole("button", { name: "Opprett", exact: true }).click();
        await expect
            .poll(() => requests.create?.roller)
            .toEqual([
                expect.objectContaining({ type: "BP", fodselsnummer: bp.ident }),
                expect.objectContaining({ type: "BM", fodselsnummer: bm.ident }),
                expect.objectContaining({ type: "BA", fodselsnummer: barnUnder18.ident }),
            ]);
    });

    test("byttet RM vises for startbarnet og bare siste RM sendes", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page, foreldreTilBarn);
        const component = await mount<typeof Modal>(STORY, {
            ident: barnUnder18.ident,
            rolle: "BA",
            initialForelderIdent: bp.ident,
        });
        const dialog = await åpneModal(page, component);
        await velgBidragsmottaker(dialog);
        await åpneSøskenflokker(dialog);
        const rm = dialog.getByRole("combobox", { name: "Hvem er reell mottaker?" });
        await rm.selectOption("annen");
        const søk = dialog.getByRole("searchbox", { name: "Person- eller samhandlerident" });
        await søk.fill(testpersoner.annenForelder.ident);
        await søk.press("Enter");
        await expect(dialog.getByText(testpersoner.annenForelder.visningsnavn)).toBeVisible();
        await rm.selectOption("barnet_selv");
        await expect(rm).toHaveValue("barnet_selv");
        await expect(dialog.getByText(testpersoner.annenForelder.visningsnavn)).toHaveCount(0);
        await rm.selectOption("annen");
        await expect(dialog.getByRole("searchbox", { name: "Person- eller samhandlerident" })).toHaveValue("");
        await expect(dialog.getByText(testpersoner.annenForelder.visningsnavn)).toHaveCount(0);
        await rm.selectOption("barnet_selv");
        await expect(dialog.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}` })).toBeChecked();
        await dialog.getByRole("button", { name: /Opprett$/ }).click();
        await expect
            .poll(() => requests.create?.roller)
            .toEqual([
                expect.objectContaining({ fodselsnummer: bp.ident, type: "BP" }),
                expect.objectContaining({ fodselsnummer: bm.ident, type: "BM" }),
                expect.objectContaining({
                    fodselsnummer: barnUnder18.ident,
                    type: "BA",
                    reellMottaker: { ident: barnUnder18.ident, verge: false },
                }),
            ]);
    });

    test("forhåndsutfyller barn og BP, sender riktig request og gir saksnummeret tilbake", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page, foreldreTilBarn);
        const component = await mount<typeof Modal>(STORY, {
            ident: barnUnder18.ident,
            rolle: "BA",
            initialForelderIdent: bp.ident,
            eierfogd: "4806",
        });
        const url = page.url();
        const dialog = await åpneModal(page, component);
        await åpneSøskenflokker(dialog);

        await expect(dialog.getByRole("heading", { name: "Opprett ny sak" })).toHaveCount(0);
        await expect(
            dialog.getByRole("group", { name: "Bidragspliktig" }).getByText(bp.visningsnavn, { exact: true }),
        ).toBeVisible();
        await expect(dialog.getByRole("combobox", { name: "Velg bidragsmottaker" })).toHaveValue("");
        await velgBidragsmottaker(dialog);
        await expect(
            dialog.getByRole("group", { name: "Bidragsmottaker" }).getByText(bm.visningsnavn, { exact: true }),
        ).toBeVisible();
        await expect(dialog.getByText("Låst", { exact: true })).toHaveCount(1);
        await expect(dialog.getByRole("group", { name: "Bidragspliktig", exact: true }).getByText("Låst")).toHaveCount(
            0,
        );
        await expect(dialog.getByText(/Arbeidsfordelingen gir en annen enhet/)).toHaveCount(0);
        await expect(dialog.getByRole("button", { name: "Opprett og ny søknad" })).toHaveCount(0);
        await expect(dialog.getByRole("button", { name: "Opprett og gå til sak" })).toHaveCount(0);
        const opprett = dialog.getByRole("button", { name: /Opprett$/ });
        await expect(opprett).toBeVisible();
        await expect(dialog.locator(".aksel-modal__footer").getByRole("button", { name: /Opprett$/ })).toBeVisible();
        expect(await opprett.evaluate((button: HTMLButtonElement) => button.form?.tagName)).toBe("FORM");
        await expectNoAxeViolations(page, component);

        await opprett.click();

        await expect.poll(() => requests.create).toBeTruthy();
        expect(requests.create).toMatchObject({ eierfogd: "4806", kategori: "N", arbeidsfordeling: "EEN" });
        expect(requests.create?.roller).toEqual([
            expect.objectContaining({ fodselsnummer: bp.ident, type: "BP" }),
            expect.objectContaining({ fodselsnummer: bm.ident, type: "BM" }),
            expect.objectContaining({ fodselsnummer: barnUnder18.ident, type: "BA" }),
        ]);
        await expect(component.getByTestId("opprettet-saksnummer")).toHaveValue("1234567");
        await expect(component.getByTestId("ytre-skjema-innsendt")).toHaveValue("false");
        expect(page.url()).toBe(url);
        await expect(dialog).toBeHidden();
        await expect(component.getByTestId("lukket")).toHaveValue("false");
    });

    test("uten rolle velges rollen for personen som ble sendt med, uten søk", async ({ mount, page }) => {
        await mockOpprettSakApi(page);
        const component = await mount<typeof Modal>(STORY, { ident: bp.ident, eierfogd: "4806" });
        const dialog = await åpneModal(page, component);

        await expect(dialog.getByRole("heading", { name: "Velg rolle" })).toBeVisible();
        await expect(dialog.getByRole("searchbox")).toHaveCount(0);
        await expect(dialog.getByText(bp.visningsnavn).first()).toBeVisible();
        const rollevalg = dialog.getByRole("radiogroup", { name: /Hvilken rolle har/ });
        for (const radio of await rollevalg.getByRole("radio").all()) {
            await expect(radio).not.toBeChecked();
        }
        await expect(dialog.getByRole("button", { name: /Opprett$/ })).toHaveCount(0);
        await expectNoAxeViolations(page, component);

        await rollevalg.getByRole("radio", { name: "Bidragspliktig" }).click();

        await expect(dialog.getByRole("heading", { name: "Velg rolle" })).toHaveCount(0);
        const bpKort = dialog.getByRole("group", { name: "Bidragspliktig" });
        await expect(bpKort.getByText(bp.visningsnavn)).toBeVisible();
        await expect(bpKort.getByText("Låst", { exact: true })).toBeVisible();
        await expect(dialog.getByRole("combobox", { name: "Kategori" })).toBeVisible();
        await expect(dialog.getByRole("heading", { name: "Kategori" })).toHaveCount(0);
        await expect(dialog.getByRole("combobox", { name: "Kategori" })).toHaveValue("Nasjonal");
    });

    test("barn sendt med som BA gir skjemaet direkte, uten rollevalg, og barnet er låst", async ({ mount, page }) => {
        const søsken = testpersoner.barnUnder18NummerTo;
        const requests = await mockOpprettSakApi(page, {
            parentRelations: { [barnUnder18.ident]: [bp.ident, bm.ident], [søsken.ident]: [bp.ident, bm.ident] },
        });
        const familie = barnkurver.map((kurv, indeks) =>
            indeks === 0
                ? { ...kurv, fellesBarn: [barnUnder18, søsken] }
                : { ...kurv, fellesBarn: [testpersoner.barnOver18] },
        );
        await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
            const { ident } = route.request().postDataJSON() as { ident: string };
            await route.fulfill({
                json: {
                    person: ident === bp.ident ? bp : bm,
                    personensMotpartBarnRelasjon:
                        ident === bp.ident
                            ? familie
                            : familie
                                  .filter((kurv) => kurv.motpart?.ident === bm.ident)
                                  .map((kurv) => ({ ...kurv, motpart: bp, forelderrolleMotpart: "FAR" })),
                },
            });
        });
        const component = await mount<typeof Modal>(STORY, {
            ident: barnUnder18.ident,
            rolle: "BA",
            eierfogd: "4806",
        });
        const dialog = await åpneModal(page, component);
        await expect(dialog.getByRole("region", { name: "Søskenflokker" })).toBeVisible();
        await expect(
            dialog.getByRole("region", { name: "Søskenflokker" }).getByRole("button", { expanded: true }),
        ).toHaveCount(1);

        await expect(dialog.getByRole("heading", { name: "Velg rolle" })).toHaveCount(0);
        await expect(dialog.getByRole("radiogroup", { name: /Hvilken rolle har/ })).toHaveCount(0);
        await expect(dialog.getByRole("searchbox", { name: "Søk etter person" })).toHaveCount(0);
        await expect(dialog.getByRole("button", { name: "Legg til nytt barn" })).toHaveCount(0);
        await expect(
            dialog.getByRole("checkbox", { name: `Velg ${testpersoner.barnOver18.visningsnavn}` }),
        ).toHaveCount(0);
        await expect(dialog.getByRole("button", { name: "Legg til nytt barn" })).toHaveCount(0);

        const barn = dialog.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}` });
        await expect(barn).toBeChecked();
        await barn.click({ force: true });
        await expect(barn).toBeChecked();
        await expect(dialog.getByText("Låst", { exact: true })).toHaveCount(1);
        await expect(dialog.getByRole("group", { name: "Bidragspliktig", exact: true }).getByText("Låst")).toHaveCount(
            0,
        );
        await expect(dialog.getByRole("group", { name: "Bidragsmottaker", exact: true }).getByText("Låst")).toHaveCount(
            0,
        );
        await expectNoAxeViolations(page, component);

        await dialog
            .getByRole("group", { name: "Bidragspliktig", exact: true })
            .getByRole("combobox", { name: "Velg bidragspliktig" })
            .selectOption({ label: bp.visningsnavn });

        await velgBidragsmottaker(dialog);
        await expect(dialog.getByText(/ukjent forelder/i)).toHaveCount(0);
        const kurv = dialog.getByRole("group", { name: `Velg barn med ${bm.visningsnavn}` });
        await expect(kurv.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}` })).toBeChecked();
        await expect(kurv.getByText("Låst", { exact: true })).toBeVisible();
        await kurv.getByRole("checkbox", { name: `Velg ${søsken.visningsnavn}` }).check();

        await dialog.getByRole("button", { name: /Opprett$/ }).click();

        await expect.poll(() => requests.create).toBeTruthy();
        expect(requests.create?.roller).toEqual([
            expect.objectContaining({ fodselsnummer: bp.ident, type: "BP" }),
            expect.objectContaining({ fodselsnummer: bm.ident, type: "BM" }),
            expect.objectContaining({ fodselsnummer: barnUnder18.ident, type: "BA" }),
            expect.objectContaining({ fodselsnummer: søsken.ident, type: "BA" }),
        ]);
        await expect(component.getByTestId("opprettet-saksnummer")).toHaveValue("1234567");
    });

    test("barn uten valgte foreldre vises under «Foreldre ikke valgt», ikke som ukjent forelder", async ({
        mount,
        page,
    }) => {
        await mockOpprettSakApi(page);
        const component = await mount<typeof Modal>(STORY, { ident: barnUnder18.ident, rolle: "BA" });
        const dialog = await åpneModal(page, component);
        await expect(dialog.getByRole("button", { name: "Foreldre ikke valgt", exact: true })).toBeVisible();
        await åpneSøskenflokker(dialog);

        const gruppe = dialog.getByRole("group", { name: "Foreldre ikke valgt" });
        await expect(gruppe.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}` })).toBeChecked();
        await expect(dialog.getByText(/ukjent forelder/i)).toHaveCount(0);
        await expect(dialog.getByText("Barn lagt til manuelt")).toHaveCount(0);
    });

    test("barn som ikke er felles barn med valgte foreldre vises under «Ikke registrert som felles barn»", async ({
        mount,
        page,
    }) => {
        await mockOpprettSakApi(page, { parentRelations: { [barnUnder18.ident]: [bp.ident] } });
        const component = await mount<typeof Modal>(STORY, {
            ident: barnUnder18.ident,
            rolle: "BA",
            initialForelderIdent: bp.ident,
        });
        const dialog = await åpneModal(page, component);
        const søk = dialog.getByRole("searchbox", { name: "Søk etter bidragsmottaker" });
        await søk.fill(bm.ident);
        await søk.press("Enter");
        await åpneSøskenflokker(dialog);

        await expect(
            dialog.getByRole("group", { name: "Bidragspliktig" }).getByText(bp.visningsnavn, { exact: true }),
        ).toBeVisible();
        const gruppe = dialog.getByRole("group", { name: "Ikke registrert som felles barn" });
        await expect(gruppe.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}` })).toBeChecked();
        await expect(dialog.getByText(/ukjent forelder/i)).toHaveCount(0);
    });

    test("viser at barn hentes mens barnlistene lastes", async ({ mount, page }) => {
        await mockOpprettSakApi(page, foreldreTilBarn);
        const ventende: (() => void)[] = [];
        let sluppet = false;
        const svar = () => {
            sluppet = true;
            for (const slipp of ventende.splice(0)) slipp();
        };
        await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
            if (!sluppet) await new Promise<void>((resolve) => ventende.push(resolve));
            const { ident } = route.request().postDataJSON() as { ident: string };
            await route.fulfill({
                json: {
                    person: ident === bp.ident ? bp : bm,
                    personensMotpartBarnRelasjon:
                        ident === bp.ident
                            ? barnkurver
                            : barnkurver
                                  .filter((kurv) => kurv.motpart?.ident === bm.ident)
                                  .map((kurv) => ({ ...kurv, motpart: bp, forelderrolleMotpart: "FAR" })),
                },
            });
        });
        const component = await mount<typeof Modal>(STORY, {
            ident: barnUnder18.ident,
            rolle: "BA",
            initialForelderIdent: bp.ident,
        });
        const dialog = await åpneModal(page, component);
        await expect(dialog.getByRole("status").filter({ hasText: "Henter barn..." })).toBeVisible();
        await expect(dialog.getByText(/ukjent forelder/i)).toHaveCount(0);

        svar();

        await expect(dialog.getByText("Henter barn...")).toHaveCount(0);
        await åpneSøskenflokker(dialog);
        const kurv = dialog.getByRole("group", { name: `Velg barn med ${bm.visningsnavn}` });
        await expect(kurv.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}` })).toBeChecked();
    });

    test("barn uten rolle får rollevalg først, uten roller for feil alder", async ({ mount, page }) => {
        await mockOpprettSakApi(page, foreldreTilBarn);
        const component = await mount<typeof Modal>(STORY, { ident: barnUnder18.ident, eierfogd: "4806" });
        const dialog = await åpneModal(page, component);

        const rollevalg = dialog.getByRole("radiogroup", { name: /Hvilken rolle har/ });
        await expect(rollevalg.getByRole("radio", { name: "Barn under 18 år" })).toBeVisible();
        await expect(rollevalg.getByRole("radio", { name: "Barn over 18 år" })).toHaveCount(0);
        await rollevalg.getByRole("radio", { name: "Barn under 18 år" }).click();

        await expect(rollevalg).toHaveCount(0);
        await åpneSøskenflokker(dialog);
        await expect(dialog.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}` })).toBeChecked();
    });

    test("viser feil fra backend i modalen og lar den stå åpen", async ({ mount, page }) => {
        await mockOpprettSakApi(page, { ...foreldreTilBarn, createStatus: 500, createBody: "Kunne ikke opprette sak" });
        const component = await mount<typeof Modal>(STORY, {
            ident: barnUnder18.ident,
            rolle: "BA",
            initialForelderIdent: bp.ident,
        });
        const dialog = await åpneModal(page, component);
        await velgBidragsmottaker(dialog);
        await åpneSøskenflokker(dialog);

        await dialog.getByRole("button", { name: /Opprett$/ }).click();

        await expect(dialog.getByText("Kunne ikke opprette sak")).toBeVisible();
        await expect(component.getByTestId("opprettet-saksnummer")).toHaveValue("");
    });

    test("viser feil fra backend sammen med varsel om eksisterende sak", async ({ mount, page }) => {
        await mockOpprettSakApi(page, {
            ...foreldreTilBarn,
            createStatus: 500,
            createBody: "Kunne ikke opprette sak",
            existingCases: [
                {
                    saksnummer: "7654321",
                    roller: [
                        { type: "BP", fodselsnummer: bp.ident },
                        { type: "BM", fodselsnummer: bm.ident },
                        { type: "BA", fodselsnummer: barnUnder18.ident },
                    ],
                },
            ],
        });
        const component = await mount<typeof Modal>(STORY, {
            ident: barnUnder18.ident,
            rolle: "BA",
            initialForelderIdent: bp.ident,
        });
        const dialog = await åpneModal(page, component);
        await velgBidragsmottaker(dialog);
        await åpneSøskenflokker(dialog);
        await expect(dialog.getByRole("heading", { name: "Barnet finnes i en annen sak" })).toBeVisible();

        await dialog.getByRole("button", { name: /Opprett$/ }).click();

        const feil = dialog.getByTestId("innsendingsfeil");
        await expect(dialog.getByText("Kunne ikke opprette sak", { exact: true })).toBeVisible();
        await expect(feil).toContainText("Saken kan ikke opprettes. Se feilene over.");
        await expect(feil).toBeFocused();
        await expect(dialog.getByRole("heading", { name: "Barnet finnes i en annen sak" })).toBeVisible();
    });

    test("viser valideringsfeil i modalen uten å sende inn", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page);
        const component = await mount<typeof Modal>(STORY, { ident: barnUnder18.ident, rolle: "BA" });
        const dialog = await åpneModal(page, component);
        await åpneSøskenflokker(dialog);

        await dialog.getByRole("button", { name: /Opprett$/ }).click();

        await expect(dialog.getByText("Du må registrere bidragspliktig eller velge ukjent")).toBeVisible();
        await expect(dialog.getByTestId("innsendingsfeil")).toContainText("Saken kan ikke opprettes. Se feilene over.");
        await expect(dialog.getByTestId("innsendingsfeil")).toBeFocused();
        expect(requests.create).toBeUndefined();
    });

    test("viser feil for både bidragsmottaker og barn ved opprettingsforsøk", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page);
        const component = await mount<typeof Modal>(STORY, { ident: bp.ident, rolle: "BP" });
        const dialog = await åpneModal(page, component);
        await expect(dialog.getByRole("combobox", { name: "Velg bidragsmottaker" })).toBeVisible();
        await expect(dialog.getByText("0 valgt", { exact: true })).toBeVisible();

        await dialog.getByRole("button", { name: "Opprett", exact: true }).click();

        await expect(
            dialog.getByRole("alert").filter({ hasText: "Du må registrere bidragsmottaker eller velge ukjent" }),
        ).toBeVisible();
        await expect(dialog.getByRole("alert").filter({ hasText: "Du må velge minst ett barn." })).toBeVisible();
        await expect(
            dialog.getByRole("heading", { name: "Saken kan ikke opprettes. Se feilene over.", level: 2 }),
        ).toBeVisible();
        await expect(dialog.getByTestId("innsendingsfeil")).toBeFocused();
        expect(requests.create).toBeUndefined();
    });

    test("Avbryt lukker modalen uten å opprette sak", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page, foreldreTilBarn);
        const component = await mount<typeof Modal>(STORY, { ident: barnUnder18.ident, rolle: "BA" });
        const dialog = await åpneModal(page, component);
        await åpneSøskenflokker(dialog);

        await dialog
            .getByRole("group", { name: "Bidragspliktig" })
            .getByRole("combobox", { name: "Velg bidragspliktig" })
            .selectOption({ label: bp.visningsnavn });
        await velgBidragsmottaker(dialog);
        await expect(
            dialog.getByRole("group", { name: "Bidragsmottaker" }).getByText(bm.visningsnavn, { exact: true }),
        ).toBeVisible();
        await dialog.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("barnet_selv");
        await dialog.getByRole("button", { name: "Avbryt" }).click();

        await expect(dialog).toBeHidden();
        await expect(component.getByTestId("lukket")).toHaveValue("true");
        await expect(component.getByTestId("opprettet-saksnummer")).toHaveValue("");
        expect(requests.create).toBeUndefined();
    });

    test("modalen kan ikke lukkes mens saken sendes inn", async ({ mount, page }) => {
        await mockOpprettSakApi(page, foreldreTilBarn);
        let svar: () => void = () => undefined;
        await page.route(/\/proxy\/bidrag-sak\/sak$/, async (route) => {
            await new Promise<void>((resolve) => {
                svar = resolve;
            });
            await route.fulfill({ json: { saksnummer: "1234567" } });
        });
        const component = await mount<typeof Modal>(STORY, {
            ident: barnUnder18.ident,
            rolle: "BA",
            initialForelderIdent: bp.ident,
        });
        const dialog = await åpneModal(page, component);
        await velgBidragsmottaker(dialog);
        await åpneSøskenflokker(dialog);

        await dialog.getByRole("button", { name: /Opprett$/ }).click();
        await expect(dialog.getByRole("button", { name: "Avbryt" })).toBeDisabled();
        await page.keyboard.press("Escape");
        await expect(dialog).toBeVisible();
        await expect(component.getByTestId("lukket")).toHaveValue("false");

        svar();
        await expect(component.getByTestId("opprettet-saksnummer")).toHaveValue("1234567");
    });

    test("viser avvik når arbeidsfordelingen gir en annen enhet enn eierfogd", async ({ mount, page }) => {
        await mockOpprettSakApi(page, foreldreTilBarn);
        const component = await mount<typeof Modal>(STORY, {
            ident: barnUnder18.ident,
            rolle: "BA",
            initialForelderIdent: bp.ident,
            eierfogd: "9999",
        });
        const dialog = await åpneModal(page, component);
        await åpneSøskenflokker(dialog);

        await expect(
            dialog.getByText("Arbeidsfordelingen gir en annen enhet enn 9999.", { exact: false }),
        ).toBeVisible();
    });
});
