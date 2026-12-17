import { expect, test } from "@bidrag/common/playwright/testing/ctTest.ts";
import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";
import { barnkurver, kjentOgUkjentBarnkurv, testpersoner } from "../../../../playwright/opprett-ny-sak/fixtures";
import {
    expectNoAxeViolations,
    mockOpprettSakApi,
    åpneSøskenflokker,
} from "../../../../playwright/opprett-ny-sak/network";
import { ANNEN_FORELDER_FLAGG } from "../../../felles/relasjon/useRelasjonsregler";
import type { ForelderMedBarn, ForelderUtenBarn } from "./Barnebidrag.story";

const STORY = "opprett-ny-sak/flyt/barnebidrag/Barnebidrag";
const { bidragspliktig: bp, bidragsmottaker: bm, annenForelder, barnUnder18 } = testpersoner;

/** Storyen genererer egne identer, så barnet i storyen får foreldrene uansett ident. */
async function barnetsForeldre(
    page: import("@playwright/test").Page,
    foreldre: string[],
    onBarnIdent?: (ident: string) => void,
) {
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

function barnCheckboxer(component: import("@playwright/test").Locator) {
    return component.getByRole("checkbox", { name: /^Velg (?!alle)/ });
}

const BEKREFT_RELASJON = "Jeg har kontrollert relasjonen mellom barna og foreldrene";
const BEKREFT_FORELDRE = "Jeg har kontrollert at foreldrene er riktige";

async function bekreftRelasjon(component: import("@playwright/test").Locator) {
    await component.getByRole("checkbox", { name: BEKREFT_RELASJON }).check();
}

async function velgForelder(
    kort: import("@playwright/test").Locator,
    rolle: "bidragspliktig" | "bidragsmottaker",
    navn: string,
) {
    await kort.getByRole("combobox", { name: `Velg ${rolle}` }).selectOption({ label: navn });
}

test.describe("Start fra forelder med barn", () => {
    test("beholder valgt BM når et søsken velges", async ({ mount, page }) => {
        await mockOpprettSakApi(page);
        const første = { ...testpersoner.barnOver18, visningsnavn: "Første myndige barn" };
        const andre = { ...testpersoner.barnOver18, ident: genererFnr(), visningsnavn: "Andre myndige barn" };
        const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
            person: bp,
            relasjoner: [{ forelderrolleMotpart: "MOR", motpart: bm, fellesBarn: [første, andre] }],
        });
        await åpneSøskenflokker(component);

        await component.getByRole("checkbox", { name: `Velg ${første.visningsnavn}` }).check();
        const førsteMottaker = component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).first();
        await førsteMottaker.selectOption("ingen");
        await component.getByRole("checkbox", { name: `Velg ${andre.visningsnavn}` }).check();
        await expect(førsteMottaker).toHaveValue("ingen");
        await expect(component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).last()).toHaveValue(
            "barnet_selv",
        );
    });

    test("nytt myndig barn får standardvalg etter at et annet barn er fjernet", async ({ mount, page }) => {
        await mockOpprettSakApi(page);
        const første = { ...testpersoner.barnOver18, visningsnavn: "Første myndige barn" };
        const andre = { ...testpersoner.barnOver18, ident: genererFnr(), visningsnavn: "Andre myndige barn" };
        const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
            person: bp,
            relasjoner: [{ forelderrolleMotpart: "MOR", motpart: bm, fellesBarn: [første, andre] }],
        });
        await åpneSøskenflokker(component);

        const førsteValg = component.getByRole("checkbox", { name: `Velg ${første.visningsnavn}` });
        await førsteValg.check();
        await expect(component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).first()).toHaveValue(
            "barnet_selv",
        );
        await førsteValg.uncheck();
        await component.getByRole("checkbox", { name: `Velg ${andre.visningsnavn}` }).check();
        await expect(component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).last()).toHaveValue(
            "barnet_selv",
        );
    });

    for (const status of [401, 500]) {
        test(`nytt manuelt barn avvises ved ${status} uten å fjerne eksisterende barn og foreldre`, async ({
            mount,
            page,
        }) => {
            const kandidat = { ident: genererFnr(), visningsnavn: "Test Avvist Barn", fødselsdato: "2018-01-01" };
            const requests = await mockOpprettSakApi(page, { personOverrides: { [kandidat.ident]: kandidat } });
            await page.route(/\/proxy\/bidrag-person\/forelderbarnrelasjon$/, async (route) => {
                if (route.request().postDataJSON().ident === kandidat.ident) await route.fulfill({ status });
                else await route.fulfill({ json: { forelderBarnRelasjon: [] } });
            });
            const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
                person: bp,
                relasjoner: barnkurver,
            });
            await åpneSøskenflokker(component);
            const gammeltBarn = component.getByRole("checkbox", {
                name: `Velg ${barnUnder18.visningsnavn}`,
                exact: true,
            });
            await gammeltBarn.check();
            const valgtIdent = await gammeltBarn.getAttribute("value");
            await bekreftRelasjon(component);
            await component.getByRole("button", { name: "Legg til nytt barn" }).click();
            const søk = component.getByRole("searchbox", { name: "Søk etter barn" });
            await søk.fill(kandidat.ident);
            await søk.press("Enter");
            await component.getByRole("button", { name: "Legg til", exact: true }).click();
            await expect(
                component.getByText(status === 401 ? /Du er ikke logget inn/ : /tidligere valg er beholdt/).first(),
            ).toBeVisible();
            await expect(component.getByText("1 valgt", { exact: true })).toBeVisible();
            await expect(component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}` })).toBeChecked();
            expect(await gammeltBarn.getAttribute("value")).toBe(valgtIdent);
            await expect(
                component.getByRole("group", { name: "Bidragspliktig" }).getByText(bp.visningsnavn, { exact: true }),
            ).toBeVisible();
            await expect(
                component.getByRole("group", { name: "Bidragsmottaker" }).getByText(bm.visningsnavn, { exact: true }),
            ).toBeVisible();
            if (status === 401) {
                await component.getByRole("button", { name: /Opprett$/ }).click();
                await expect(component.getByText(/Du er ikke logget inn/).first()).toBeVisible();
                expect(requests.create).toBeUndefined();
                await component.getByRole("button", { name: "Kontroller på nytt" }).click();
                await expect(component.getByRole("button", { name: "Kontroller på nytt" })).toHaveCount(0);
                await component.getByRole("button", { name: /Opprett$/ }).click();
                await expect
                    .poll(() => requests.create?.roller)
                    .toEqual([
                        expect.objectContaining({ type: "BP", fodselsnummer: bp.ident }),
                        expect.objectContaining({ type: "BM", fodselsnummer: bm.ident }),
                        expect.objectContaining({ type: "BA", fodselsnummer: valgtIdent }),
                    ]);
            }
        });
    }
    test("søskenflokker starter lukket og åpnes når både BP og BM er valgt", async ({ mount, page }) => {
        await mockOpprettSakApi(page);
        const component = await mount(`${STORY}/ForelderMedBarn`);
        const flokker = component.getByRole("region", { name: "Søskenflokker" });
        await expect(flokker.getByRole("button", { expanded: false })).toHaveCount(2);
        await expect(flokker.getByRole("button", { expanded: true })).toHaveCount(0);
        await expect(barnCheckboxer(component)).toHaveCount(0);
        const flokk = flokker.getByRole("button", { name: `${bp.visningsnavn} og ${bm.visningsnavn}` });
        await expect(flokk).toBeVisible();

        await velgForelder(
            component.getByRole("group", { name: "Bidragsmottaker" }),
            "bidragsmottaker",
            bm.visningsnavn,
        );
        await expect(flokk).toHaveAttribute("aria-expanded", "true");
        await flokk.click();
        await expect(flokk).toHaveAttribute("aria-expanded", "true");
        const barn = barnCheckboxer(component).first();
        await barn.check();
        await flokk.click();
        await expect(flokk).toHaveAttribute("aria-expanded", "true");
        await expect(barn).toBeChecked();
    });

    test("skjuler andre søskenflokker etter barnvalg uten å vise laster ved henting av foreldrerelasjon", async ({
        mount,
        page,
    }) => {
        await mockOpprettSakApi(page);
        let slippForeldresvar!: () => void;
        const ventendeForeldresvar = new Promise<void>((resolve) => {
            slippForeldresvar = resolve;
        });
        await page.route(/\/proxy\/bidrag-person\/forelderbarnrelasjon$/, async (route) => {
            await ventendeForeldresvar;
            await route.fallback();
        });
        const component = await mount(`${STORY}/ForelderMedBarn`);
        const flokker = component.getByRole("region", { name: "Søskenflokker" });
        const valgtFlokk = flokker.getByRole("button", {
            name: `${bp.visningsnavn} og ${bm.visningsnavn}`,
            exact: true,
        });
        const annenFlokk = flokker.getByRole("button", {
            name: `${bp.visningsnavn} og ${annenForelder.visningsnavn}`,
            exact: true,
        });

        await åpneSøskenflokker(component);
        const foreldresvar = page.waitForRequest(/\/proxy\/bidrag-person\/forelderbarnrelasjon$/);
        try {
            await component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}`, exact: true }).check();
            await foreldresvar;

            await expect(component.getByText("Henter barn...", { exact: true })).toHaveCount(0);
            await expect(valgtFlokk).toBeVisible();
            await expect(valgtFlokk).toHaveAttribute("aria-expanded", "true");
            await expect(annenFlokk).toHaveCount(0);
        } finally {
            slippForeldresvar();
        }
    });

    test("eneste søskenflokk er alltid åpen, også når bare én forelder er valgt", async ({ mount, page }) => {
        await mockOpprettSakApi(page);
        const component = await mount(`${STORY}/ForelderUkjentBidragsmottaker`);
        await expect(component.getByText("Henter barn...", { exact: true })).toHaveCount(0);
        const flokker = component.getByRole("region", { name: "Søskenflokker" });

        await expect(flokker.getByRole("button", { expanded: true })).toHaveCount(1);
        await expect(flokker.getByRole("button", { expanded: false })).toHaveCount(0);
        await expect(barnCheckboxer(component)).toHaveCount(1);
        await flokker.getByRole("button", { expanded: true }).click();
        await expect(flokker.getByRole("button", { expanded: true })).toHaveCount(1);
    });

    test("valgt kurv holdes åpen uten å åpne andre kurver ved forelder- eller mottakerendringer", async ({
        mount,
        page,
    }) => {
        await mockOpprettSakApi(page);
        const component = await mount(`${STORY}/ForelderMedBarn`);
        await åpneSøskenflokker(component);
        await component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}`, exact: true }).check();
        const flokker = component.getByRole("region", { name: "Søskenflokker" });
        await component
            .getByRole("group", { name: "Bidragsmottaker", exact: true })
            .getByRole("button", { name: "Endre bidragsmottaker" })
            .click();
        await expect(flokker.getByRole("button", { expanded: false })).toHaveCount(1);
        await expect(flokker.getByRole("button", { expanded: true })).toHaveCount(1);
        await expect(
            flokker.getByRole("button", { name: `${bp.visningsnavn} og ${annenForelder.visningsnavn}` }),
        ).toHaveAttribute("aria-expanded", "false");
        await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("barnet_selv");
        await expect(flokker.getByRole("button", { expanded: true })).toHaveCount(1);
        await expect(
            component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}`, exact: true }),
        ).toBeChecked();
    });

    test("foreldreforslag følger aktuelle opplysninger, uten historikk fra tidligere foreldre", async ({
        mount,
        page,
    }) => {
        await mockOpprettSakApi(page);
        await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
            const { ident } = route.request().postDataJSON() as { ident: string };
            await route.fulfill({
                json: { person: { ...annenForelder, ident }, personensMotpartBarnRelasjon: [] },
            });
        });
        const component = await mount(`${STORY}/ForelderMedBarn`);
        const bmKort = component.getByRole("group", { name: "Bidragsmottaker" });
        const bmValg = bmKort.getByRole("combobox", { name: "Velg bidragsmottaker" });
        await expect(bmValg.getByRole("option", { name: bm.visningsnavn })).toHaveCount(1);
        await expect(bmValg.getByRole("option", { name: annenForelder.visningsnavn })).toHaveCount(1);

        await bmValg.selectOption({ label: bm.visningsnavn });
        await bmKort.getByRole("button", { name: "Endre bidragsmottaker" }).click();
        await expect(bmValg.getByRole("option", { name: bm.visningsnavn })).toHaveCount(1);
        await expect(bmValg.getByRole("option", { name: annenForelder.visningsnavn })).toHaveCount(1);
        await bmValg.selectOption({ label: annenForelder.visningsnavn });
        await expect(
            component.getByRole("button", { name: `${bp.visningsnavn} og ${annenForelder.visningsnavn}` }),
        ).toBeVisible();

        const bpKort = component.getByRole("group", { name: "Bidragspliktig" });
        await bpKort.getByRole("button", { name: "Endre bidragspliktig" }).click();
        const bpValg = bpKort.getByRole("combobox", { name: "Velg bidragspliktig" });
        await expect(bpValg.getByRole("option", { name: bp.visningsnavn })).toHaveCount(0);
        await expect(bpValg.getByRole("option", { name: bm.visningsnavn })).toHaveCount(0);
        await expect(bpValg.getByRole("option", { name: annenForelder.visningsnavn })).toHaveCount(1);
    });

    test("reell mottaker er deaktivert og uten valgt alternativ når barnet ikke er valgt", async ({ mount }) => {
        const component = await mount(`${STORY}/ForelderMedBarn`);
        await åpneSøskenflokker(component);
        const barnValg = barnCheckboxer(component).first();
        const mottakerValg = component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).first();

        await expect(mottakerValg).toBeVisible();
        await expect(mottakerValg).toBeDisabled();
        await expect(mottakerValg).toHaveValue("");

        await barnValg.check();
        await expect(mottakerValg).toBeEnabled();
        await expect(mottakerValg).toHaveValue("ingen");
        await mottakerValg.selectOption("annen");
        await expect(mottakerValg).toHaveValue("annen");

        await barnValg.uncheck();
        await expect(mottakerValg).toBeDisabled();
        await expect(mottakerValg).toHaveValue("");
    });

    for (const erVerge of [true, false]) {
        test(`registrerer og sender vergevalget ${erVerge ? "Ja" : "Nei"} uten å endre barnevalget`, async ({
            mount,
            page,
        }) => {
            const requests = await mockOpprettSakApi(page);
            const component = await mount(`${STORY}/ForelderMedBarn`);
            await åpneSøskenflokker(component);
            const barn = component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}` });
            await barn.check();
            await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).first().selectOption("annen");

            const søk = component.getByRole("searchbox", { name: "Person- eller samhandlerident" });
            await søk.fill(annenForelder.ident);
            await søk.press("Enter");

            const verge = component.getByRole("checkbox", {
                name: `Reell mottaker er verge for ${barnUnder18.visningsnavn}`,
            });
            await expect(verge).toBeVisible();
            await expect(verge).not.toBeChecked();
            await verge.click();

            await expect(verge).toBeChecked();
            await expect(barn).toBeChecked();
            await verge.press("Space");
            await expect(verge).not.toBeChecked();
            await expect(verge).toBeFocused();
            await expect(barn).toBeChecked();
            if (erVerge) {
                await verge.press("Space");
                await expect(verge).toBeChecked();
                await expect(verge).toBeFocused();
            }
            await søk.focus();
            await expect(verge).toBeChecked({ checked: erVerge });
            await expect(barn).toBeChecked();
            await expectNoAxeViolations(page, component);
            await bekreftRelasjon(component);
            await component.getByRole("button", { name: /Opprett$/ }).click();
            await expect
                .poll(() => requests.create?.roller)
                .toEqual(
                    expect.arrayContaining([
                        expect.objectContaining({
                            type: "BA",
                            reellMottaker: { ident: annenForelder.ident, verge: erVerge },
                        }),
                    ]),
                );
        });
    }

    test("viser ikke Velg alle når hver kurv bare har ett barn", async ({ mount }) => {
        const component = await mount(`${STORY}/ForelderMedBarn`);
        await åpneSøskenflokker(component);
        await expect(component.getByRole("checkbox", { name: /^Velg alle/ })).toHaveCount(0);
        await expect(barnCheckboxer(component)).toHaveCount(2);
    });

    test("valgt motpart viser bare felles barn, Endre gir alle kurvene tilbake", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page);
        const component = await mount(`${STORY}/ForelderMedBarn`);
        await åpneSøskenflokker(component);
        const førsteBarnValg = component.getByRole("checkbox", {
            name: `Velg ${barnUnder18.visningsnavn}`,
            exact: true,
        });
        const andreBarnValg = component.getByRole("checkbox", {
            name: `Velg ${testpersoner.barnUnder18NummerTo.visningsnavn}`,
            exact: true,
        });
        const førsteBarnIdent = await førsteBarnValg.getAttribute("value");
        const andreBarnIdent = await andreBarnValg.getAttribute("value");

        await expect(component.getByRole("heading", { name: "Bidragsmottaker og bidragspliktig" })).toBeVisible();
        const bidragspliktigKort = component.getByRole("group", { name: "Bidragspliktig" });
        await expect(bidragspliktigKort.getByRole("button", { name: "Endre bidragspliktig" })).toBeVisible();

        await førsteBarnValg.check();
        await expect(component.getByRole("searchbox", { name: /Søk etter bidragsmottaker/ })).toHaveCount(0);
        await expect(andreBarnValg).toHaveCount(0);

        await component
            .getByRole("group", { name: "Bidragsmottaker" })
            .getByRole("button", { name: "Endre bidragsmottaker" })
            .click();
        await åpneSøskenflokker(component);
        await andreBarnValg.check();
        await expect(førsteBarnValg).toHaveCount(0);
        await expectNoAxeViolations(page, component);

        await bekreftRelasjon(component);
        await component.getByRole("button", { name: /Opprett$/ }).click();
        await expect.poll(() => requests.create).toBeTruthy();
        expect(requests.create?.eierfogd).toBe("4806");
        const roller = requests.create?.roller as { type: string; fodselsnummer: string }[];
        expect(roller.map((r) => r.type)).toEqual(["BP", "BM", "BA"]);
        expect(roller[2]?.fodselsnummer).toBe(andreBarnIdent);
        expect(JSON.stringify(requests.create)).not.toContain(førsteBarnIdent);
        await expect(component.getByText("Sak opprettet med saksnummer 1234567.")).toBeVisible();
        await expect(component.getByRole("button", { name: /^Opprett/ })).toHaveCount(0);
    });

    test("viser tilgangsadvarsel, men ikke relasjonsadvarsel, når bidragsmottaker er ukjent", async ({
        mount,
        page,
    }) => {
        await mockOpprettSakApi(page, { accessAllowed: false });
        const component = await mount(`${STORY}/ForelderUkjentBidragsmottaker`);
        await åpneSøskenflokker(component);
        const bpIdent = await component
            .getByRole("group", { name: "Bidragspliktig" })
            .locator(".personident")
            .first()
            .textContent();
        await barnetsForeldre(page, [bpIdent?.replace(/\D/g, "") ?? ""]);

        await barnCheckboxer(component).first().check();

        await expect(component.getByText(/ikke tilgang til å opprette sak uten bidragsmottaker/)).toBeVisible();
        await expect(component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).first()).toBeVisible();
        await expect(component.getByText(/manglende eller ufullstendig relasjon/)).toHaveCount(0);
    });

    test("🔴 krever bekreftelse av ufullstendig relasjon før saken opprettes", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page);
        await barnetsForeldre(page, [annenForelder.ident]);
        const component = await mount(`${STORY}/ForelderUkjentBidragsmottaker`);
        await åpneSøskenflokker(component);

        await barnCheckboxer(component).first().check();
        await expect(component.getByText(/manglende eller ufullstendig relasjon/)).toBeVisible();
        await component.getByRole("button", { name: /Opprett$/ }).click();

        await expect(component.getByText("Du må bekrefte at du har kontrollert relasjonene")).toBeVisible();
        expect(requests.create).toBeUndefined();

        await bekreftRelasjon(component);
        await expect(component.getByText("Du må bekrefte at du har kontrollert relasjonene")).toHaveCount(0);

        await barnCheckboxer(component).first().uncheck();
        await barnCheckboxer(component).first().check();
        await expect(component.getByRole("checkbox", { name: BEKREFT_RELASJON })).not.toBeChecked();
        await component.getByRole("button", { name: /Opprett$/ }).click();
        await expect(component.getByText("Du må bekrefte at du har kontrollert relasjonene")).toBeVisible();
        expect(requests.create).toBeUndefined();
    });

    test("🔴 teknisk relasjonsfeil sperrer opprettelse uten bekreftelse", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page);
        await page.route(/\/proxy\/bidrag-person\/forelderbarnrelasjon$/, (route) => route.fulfill({ status: 500 }));
        const component = await mount(`${STORY}/ForelderUkjentBidragsmottaker`);
        await åpneSøskenflokker(component);

        await barnCheckboxer(component).first().check();
        await expect(component.getByRole("heading", { name: /Kunne ikke kontrollere relasjonene/ })).toBeVisible();
        await expect(component.getByText(/manglende eller ufullstendig relasjon/)).toHaveCount(0);
        await expect(component.getByRole("checkbox", { name: "Jeg har kontrollert relasjonene selv" })).toHaveCount(0);
        await component.getByRole("button", { name: /Opprett$/ }).click();
        expect(requests.create).toBeUndefined();
    });

    test("🔴 relasjonsoppslag fjernes etter vellykket ny henting", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page);
        let status = 500;
        let relasjonskall = 0;
        await page.route(/\/proxy\/bidrag-person\/forelderbarnrelasjon$/, async (route) => {
            relasjonskall += 1;
            await route.fulfill(status === 500 ? { status } : { json: { forelderBarnRelasjon: [] } });
        });
        const component = await mount(`${STORY}/ForelderUkjentBidragsmottaker`);
        await åpneSøskenflokker(component);
        const barn = barnCheckboxer(component).first();

        await barn.check();
        await expect(component.getByRole("heading", { name: /Kunne ikke kontrollere relasjonene/ })).toBeVisible();
        const feiledeOppslag = relasjonskall;
        status = 200;
        await barn.uncheck();
        await barn.check();

        await expect.poll(() => relasjonskall).toBeGreaterThan(feiledeOppslag);
        await expect(component.getByRole("heading", { name: /Kunne ikke kontrollere relasjonene/ })).toHaveCount(0);
        expect(requests.create).toBeUndefined();
    });

    test("🔴 401 sperrer opprettelse med innloggingsmelding, ikke skjult forelder", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page);
        await page.route(/\/proxy\/bidrag-person\/forelderbarnrelasjon$/, (route) => route.fulfill({ status: 401 }));
        const component = await mount(`${STORY}/ForelderUkjentBidragsmottaker`);
        await åpneSøskenflokker(component);

        await barnCheckboxer(component).first().check();
        await expect(component.getByRole("heading", { name: "Innloggingen er ikke gyldig" })).toBeVisible();
        await expect(component.getByRole("heading", { name: /Kunne ikke kontrollere relasjonene/ })).toHaveCount(0);
        await expect(
            component.getByRole("checkbox", { name: "Jeg forstår at saken må behandles av en enhet som har tilgang" }),
        ).toHaveCount(0);
        await expect(component.getByRole("checkbox", { name: "Jeg har kontrollert relasjonene selv" })).toHaveCount(0);

        await component.getByRole("button", { name: /Opprett$/ }).click();
        expect(requests.create).toBeUndefined();
    });

    test("🔴 stopper opprettelse når barnet har en annen forelder i Folkeregisteret", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page);
        await barnetsForeldre(page, [bm.ident, annenForelder.ident]);
        const component = await mount(`${STORY}/ForelderMedBarn`);
        await velgForelder(
            component.getByRole("group", { name: "Bidragsmottaker" }),
            "bidragsmottaker",
            bm.visningsnavn,
        );
        await åpneSøskenflokker(component);

        await barnCheckboxer(component).first().check();
        await expect(
            component.getByText(/har en annen forelder i Folkeregisteret.*Saken kan ikke opprettes/),
        ).toBeVisible();
        await expect(component.getByText(/manglende eller ufullstendig relasjon/)).toHaveCount(0);
        await expect(component.getByRole("checkbox", { name: BEKREFT_FORELDRE })).toHaveCount(0);
        await component.getByRole("button", { name: /Opprett$/ }).click();

        expect(requests.create).toBeUndefined();
    });

    test("🔴 krever bekreftelse av annen forelder når flagget tillater det", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page);
        await barnetsForeldre(page, [bm.ident, annenForelder.ident]);
        const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
            flagg: [ANNEN_FORELDER_FLAGG],
        });
        await velgForelder(
            component.getByRole("group", { name: "Bidragsmottaker" }),
            "bidragsmottaker",
            bm.visningsnavn,
        );
        await åpneSøskenflokker(component);

        await barnCheckboxer(component).first().check();
        await expect(component.getByRole("checkbox", { name: BEKREFT_FORELDRE })).toBeVisible();
        await expect(component.getByText(/Saken kan ikke opprettes/)).toHaveCount(0);
        await component.getByRole("button", { name: /Opprett$/ }).click();

        await expect(component.getByText("Du må bekrefte at du har kontrollert foreldrene")).toBeVisible();
        expect(requests.create).toBeUndefined();

        await component.getByRole("checkbox", { name: BEKREFT_FORELDRE }).check();
        await expect(component.getByText("Du må bekrefte at du har kontrollert foreldrene")).toHaveCount(0);
        await component.getByRole("button", { name: /Opprett$/ }).click();
        await expect.poll(() => requests.create).toBeTruthy();
    });

    test("🔴 forelder saksbehandler ikke har tilgang til må bekreftes før saken opprettes", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page);
        await barnetsForeldre(page, [bm.ident, testpersoner.bidragspliktig.ident]);
        await page.route(/\/proxy\/bidrag-person\/informasjon\/?$/, async (route) => {
            const { ident } = route.request().postDataJSON() as { ident: string };
            if (ident === bm.ident) {
                await route.fulfill({ status: 403 });
                return;
            }
            await route.fallback();
        });
        const component = await mount(`${STORY}/ForelderUkjentBidragsmottaker`);
        await åpneSøskenflokker(component);

        await barnCheckboxer(component).first().check();

        await expect(component.getByText(/har en forelder du ikke har tilgang til/)).toBeVisible();
        await expect(component.getByRole("checkbox", { name: BEKREFT_RELASJON })).toHaveCount(0);
        await component.getByRole("button", { name: /Opprett$/ }).click();
        await expect(component.getByText("Du må bekrefte at saken kan flyttes til en annen enhet")).toBeVisible();

        await component
            .getByRole("checkbox", { name: "Jeg forstår at saken må behandles av en enhet som har tilgang" })
            .check();
        await expect(component.getByText("Du må bekrefte at saken kan flyttes til en annen enhet")).toHaveCount(0);

        await component.getByRole("button", { name: /Opprett$/ }).click();
        await expect.poll(() => requests.create).toBeTruthy();
    });

    test("flere barn med ukjent forelder kan velges", async ({ mount, page }) => {
        const { bidragspliktig: bp, barnUnder18NummerTo: andre, barnOver18: eldste } = testpersoner;
        const requests = await mockOpprettSakApi(page, {
            parentRelations: { [andre.ident]: [bp.ident], [eldste.ident]: [bp.ident] },
        });
        const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
            person: bp,
            relasjoner: kjentOgUkjentBarnkurv,
        });
        await åpneSøskenflokker(component);
        const ukjentKurv = component.getByRole("group", { name: "Velg barn med ukjent forelder" });
        const barnNummerTo = ukjentKurv.getByRole("checkbox", {
            name: `Velg ${testpersoner.barnUnder18NummerTo.visningsnavn}`,
        });
        const barnOver18 = ukjentKurv.getByRole("checkbox", { name: `Velg ${testpersoner.barnOver18.visningsnavn}` });

        await expect(component.getByRole("checkbox", { name: /^Velg alle: Velg barn med Test/ })).toHaveCount(0);

        await barnNummerTo.check();
        await expect(barnNummerTo).toBeChecked();
        await expect(
            component.getByRole("group", { name: "Bidragsmottaker" }).getByText("Bidragsmottaker markert som ukjent"),
        ).toBeVisible();

        await barnOver18.check();
        await expect(barnOver18).toBeChecked();
        await expect(barnNummerTo).toBeChecked();
        await expect(component.getByText("2 valgt", { exact: true })).toBeVisible();
        await component
            .getByRole("combobox", { name: "Hvem er reell mottaker?" })
            .filter({
                has: page.getByRole("option", {
                    name: `${testpersoner.barnOver18.visningsnavn} (barnet selv)`,
                    exact: true,
                }),
            })
            .selectOption("barnet_selv");
        await component.getByRole("button", { name: /Opprett$/ }).click();
        await expect.poll(() => requests.create).toBeTruthy();
        const roller = requests.create?.roller as { type: string }[];
        expect(roller.filter(({ type }) => type === "BA")).toHaveLength(2);
    });

    test("flere barn med ukjent forelder hos bidragsmottaker kan velges når bidragspliktig er kjent", async ({
        mount,
        page,
    }) => {
        const barnUtenFar = { ident: genererFnr(), visningsnavn: "Test Barn Uten Far", fødselsdato: "2016-03-01" };
        const søskenUtenFar = { ident: genererFnr(), visningsnavn: "Test Søsken Uten Far", fødselsdato: "2018-06-01" };
        const requests = await mockOpprettSakApi(page, {
            parentRelations: { [barnUtenFar.ident]: [bm.ident], [søskenUtenFar.ident]: [bm.ident] },
        });
        await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
            const { ident } = route.request().postDataJSON() as { ident: string };
            await route.fulfill({
                json:
                    ident === bm.ident
                        ? {
                              person: bm,
                              personensMotpartBarnRelasjon: [
                                  { motpart: null, fellesBarn: [barnUtenFar, søskenUtenFar] },
                              ],
                          }
                        : { person: bp, personensMotpartBarnRelasjon: barnkurver },
            });
        });
        const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
            person: bp,
            relasjoner: barnkurver,
        });
        await velgForelder(
            component.getByRole("group", { name: "Bidragsmottaker" }),
            "bidragsmottaker",
            bm.visningsnavn,
        );
        await åpneSøskenflokker(component);
        const barnValg = component.getByRole("checkbox", { name: `Velg ${barnUtenFar.visningsnavn}`, exact: true });
        const søskenValg = component.getByRole("checkbox", { name: `Velg ${søskenUtenFar.visningsnavn}`, exact: true });

        await expect(
            component.getByRole("button", { name: `${bm.visningsnavn} og ukjent forelder`, exact: true }),
        ).toBeVisible();
        await barnValg.check();
        await søskenValg.check();
        await expect(component.getByText("2 valgt", { exact: true })).toBeVisible();
        await expect(
            component.getByRole("group", { name: "Bidragspliktig" }).getByText(bp.visningsnavn, { exact: true }),
        ).toBeVisible();
        await bekreftRelasjon(component);
        await component.getByRole("button", { name: /Opprett$/ }).click();
        await expect.poll(() => requests.create).toBeTruthy();
        const roller = requests.create?.roller as { type: string }[];
        expect(roller.filter(({ type }) => type === "BA")).toHaveLength(2);
    });

    test("Velg alle i ukjent kurv velger og fjerner alle barn", async ({ mount, page }) => {
        await mockOpprettSakApi(page);
        const component = await mount(`${STORY}/ForelderMedKjentOgUkjentMotpart`);
        await åpneSøskenflokker(component);
        const velgAlle = component.getByRole("checkbox", { name: "Velg alle: Velg barn med ukjent forelder" });
        const ukjentKurv = component.getByRole("group", { name: "Velg barn med ukjent forelder" });
        const barnNummerTo = ukjentKurv.getByRole("checkbox", {
            name: `Velg ${testpersoner.barnUnder18NummerTo.visningsnavn}`,
        });
        const barnOver18 = ukjentKurv.getByRole("checkbox", { name: `Velg ${testpersoner.barnOver18.visningsnavn}` });

        await velgAlle.check();
        await expect(barnNummerTo).toBeChecked();
        await expect(barnOver18).toBeChecked();
        await expect(component.getByText("2 valgt", { exact: true })).toBeVisible();

        await velgAlle.uncheck();
        await expect(barnNummerTo).not.toBeChecked();
        await expect(barnOver18).not.toBeChecked();
        await expect(component.getByText("0 valgt", { exact: true })).toBeVisible();
    });

    test("Endre forelder viser kjente kurver igjen, og valg der erstatter barn med ukjent forelder", async ({
        mount,
        page,
    }) => {
        await mockOpprettSakApi(page);
        const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
            person: bp,
            relasjoner: kjentOgUkjentBarnkurv,
        });
        await åpneSøskenflokker(component);
        const ukjentBarn = component.getByRole("checkbox", { name: `Velg ${testpersoner.barnOver18.visningsnavn}` });
        await ukjentBarn.check();
        const bmKort = component.getByRole("group", { name: "Bidragsmottaker" });
        const kjentFlokk = component
            .getByRole("region", { name: "Søskenflokker" })
            .getByRole("button", { name: `${bp.visningsnavn} og ${bm.visningsnavn}` });
        await expect(kjentFlokk).toHaveCount(0);
        await bmKort.getByRole("button", { name: "Endre bidragsmottaker" }).click();

        await expect(kjentFlokk).toBeVisible();
        await kjentFlokk.click();
        await component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}` }).check();

        await expect(bmKort.getByText(bm.visningsnavn, { exact: true })).toBeVisible();
        await expect(ukjentBarn).toHaveCount(0);

        await bmKort.getByRole("button", { name: "Endre bidragsmottaker" }).click();
        const bmValg = bmKort.getByRole("combobox", { name: "Velg bidragsmottaker" });
        await expect(bmValg.getByRole("option", { name: "Ukjent" })).toHaveCount(1);
    });

    test("nullstiller ikke skjemaet ved forsøk på å legge til allerede valgt barn", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page);
        const component = await mount(`${STORY}/ForelderMedBarn`);
        await åpneSøskenflokker(component);
        await barnCheckboxer(component).first().check();
        const valgtIdent = await barnCheckboxer(component).first().getAttribute("value");

        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        const søk = page.getByRole("searchbox", { name: "Søk etter barn" });
        await søk.fill(valgtIdent ?? "");
        await søk.press("Enter");

        await expect(page.getByText(/er allerede lagt til/)).toBeVisible();
        await expect(barnCheckboxer(component).first()).toBeChecked();
        expect(requests.create).toBeUndefined();
    });
});

test.describe("Start fra forelder uten registrerte barn", () => {
    test("manuelt valgt person over 24 beholdes med RM og verge når et yngre helsøsken velges", async ({
        mount,
        page,
    }) => {
        const eldre = { ident: genererFnr(), visningsnavn: "Test Eldre Søknadsperson", fødselsdato: "1990-01-01" };
        const yngre = { ident: genererFnr(), visningsnavn: "Test Yngre Helsøsken", fødselsdato: "2017-01-01" };
        const requests = await mockOpprettSakApi(page, {
            parentRelations: { [eldre.ident]: [bp.ident, bm.ident], [yngre.ident]: [bp.ident, bm.ident] },
            personOverrides: { [eldre.ident]: eldre, [yngre.ident]: yngre },
        });
        await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
            const { ident } = route.request().postDataJSON();
            await route.fulfill({
                json: {
                    person: ident === bp.ident ? bp : bm,
                    personensMotpartBarnRelasjon: [
                        {
                            motpart: ident === bp.ident ? bm : bp,
                            forelderrolleMotpart: "FORELDER",
                            fellesBarn: [yngre],
                        },
                    ],
                },
            });
        });
        const component = await mount<typeof ForelderUtenBarn>(`${STORY}/ForelderUtenBarn`, { person: bp });
        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        const søk = component.getByRole("searchbox", { name: "Søk etter barn" });
        await søk.fill(eldre.ident);
        await søk.press("Enter");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await expect(
            component.getByRole("checkbox", { name: `Velg ${eldre.visningsnavn}`, exact: true }),
        ).toBeChecked();
        await velgForelder(
            component.getByRole("group", { name: "Bidragsmottaker" }),
            "bidragsmottaker",
            bm.visningsnavn,
        );
        await component
            .getByRole("combobox", { name: "Hvem er reell mottaker?" })
            .filter({
                has: page.getByRole("option", { name: `${eldre.visningsnavn} (barnet selv)`, exact: true }),
            })
            .selectOption("annen");
        const mottakersøk = component.getByRole("searchbox", { name: "Person- eller samhandlerident" });
        await mottakersøk.fill(annenForelder.ident);
        await mottakersøk.press("Enter");
        await component.getByRole("checkbox", { name: /^Reell mottaker er verge for/ }).check();
        await component.getByRole("checkbox", { name: `Velg ${yngre.visningsnavn}`, exact: true }).check();
        await expect(
            component.getByRole("checkbox", { name: `Velg ${eldre.visningsnavn}`, exact: true }),
        ).toBeChecked();
        await expect(component.getByText("2 valgt", { exact: true })).toBeVisible();
        await expect(component.getByRole("checkbox", { name: /^Reell mottaker er verge for/ })).toBeChecked();
        await page.evaluate(() =>
            document.dispatchEvent(new KeyboardEvent("keydown", { key: "ø", ctrlKey: true, bubbles: true })),
        );
        await expect(component.locator(".personinfo").filter({ hasText: "over maksalderen" })).toHaveCSS(
            "filter",
            "blur(5px)",
        );
        await expect(component.getByRole("checkbox", { name: /^Reell mottaker er verge for/ })).toBeEnabled();
        await page.evaluate(() =>
            document.dispatchEvent(new KeyboardEvent("keydown", { key: "ø", ctrlKey: true, bubbles: true })),
        );
        await component.getByRole("button", { name: /Opprett$/ }).click();
        await expect
            .poll(() => requests.create?.roller)
            .toEqual([
                expect.objectContaining({ type: "BP", fodselsnummer: bp.ident }),
                expect.objectContaining({ type: "BM", fodselsnummer: bm.ident }),
                expect.objectContaining({
                    type: "BA",
                    fodselsnummer: eldre.ident,
                    reellMottaker: { ident: annenForelder.ident, verge: true },
                }),
                expect.objectContaining({ type: "BA", fodselsnummer: yngre.ident }),
            ]);
    });
    const leggTilBarn = async (
        component: import("@playwright/test").Locator,
        page: import("@playwright/test").Page,
    ) => {
        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        const søk = page.getByRole("searchbox", { name: "Søk etter barn" });
        await søk.fill(barnUnder18.ident);
        await søk.press("Enter");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await åpneSøskenflokker(component);
        await page.mouse.move(0, 0);
    };

    test("manuelt lagt til barn forsvinner ved bortvalg og må legges til på nytt", async ({ mount, page }) => {
        await mockOpprettSakApi(page, { parentRelations: { [barnUnder18.ident]: [bm.ident] } });
        const component = await mount<typeof ForelderUtenBarn>(`${STORY}/ForelderUtenBarn`, { person: bp });
        await åpneSøskenflokker(component);
        await leggTilBarn(component, page);

        const barnValg = component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}` });
        await expect(component.getByText("Lagt til manuelt", { exact: true })).toHaveCount(0);
        await expect(barnValg).toBeChecked();

        await barnValg.click();
        await expect(barnValg).toHaveCount(0);
        await expect(component.getByText("0 valgt", { exact: true })).toBeVisible();
        await leggTilBarn(component, page);
        await expect(barnValg).toBeChecked();
    });

    test("nytt manuelt barn uten dokumentert søskenrelasjon erstatter tidligere flokk", async ({ mount, page }) => {
        const annetBarn = testpersoner.barnUnder18NummerTo;
        await mockOpprettSakApi(page, {
            parentRelations: { [barnUnder18.ident]: [bp.ident, bm.ident] },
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
                            fellesBarn: [barnUnder18],
                        },
                    ],
                },
            });
        });
        const component = await mount(`${STORY}/ForelderUtenBarn`);
        await leggTilBarn(component, page);
        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        const søk = page.getByRole("searchbox", { name: "Søk etter barn" });
        await søk.fill(annetBarn.ident);
        await søk.press("Enter");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await expect(component.getByText("1 valgt", { exact: true })).toBeVisible();
        await expect(
            component.getByRole("region", { name: "Søskenflokker" }).getByRole("button", { expanded: true }),
        ).toHaveCount(1);
        await expect(
            component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}`, exact: true }),
        ).toHaveCount(0);
        await expect(
            component.getByRole("checkbox", { name: `Velg ${annetBarn.visningsnavn}`, exact: true }),
        ).toBeChecked();
        await expect(
            component.getByRole("group", { name: "Bidragspliktig" }).getByText(bp.visningsnavn, { exact: true }),
        ).toHaveCount(0);
    });

    test("samler helsøsken bare mens det manuelt tillagte barnet er valgt", async ({ mount, page }) => {
        const manueltBarn = {
            ident: genererFnr(),
            visningsnavn: "Test Manuelt Barn",
            fødselsdato: "2014-05-01",
        };
        const helsøsken = { ident: genererFnr(), visningsnavn: "Test Helsøsken", fødselsdato: "2016-06-01" };
        const halvsøsken = { ident: genererFnr(), visningsnavn: "Test Halvsøsken", fødselsdato: "2018-07-01" };
        await mockOpprettSakApi(page, {
            parentRelations: { [manueltBarn.ident]: [bp.ident, bm.ident] },
            personOverrides: {
                [manueltBarn.ident]: manueltBarn,
                [helsøsken.ident]: helsøsken,
                [halvsøsken.ident]: halvsøsken,
            },
        });
        await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
            const { ident } = route.request().postDataJSON() as { ident: string };
            const person = ident === bm.ident ? bm : bp;
            await route.fulfill({
                json: {
                    person,
                    personensMotpartBarnRelasjon:
                        ident === bp.ident
                            ? [
                                  {
                                      forelderrolleMotpart: "MOR",
                                      motpart: bm,
                                      fellesBarn: [manueltBarn, helsøsken],
                                  },
                                  { forelderrolleMotpart: "FAR", motpart: annenForelder, fellesBarn: [halvsøsken] },
                              ]
                            : [
                                  {
                                      forelderrolleMotpart: "FAR",
                                      motpart: bp,
                                      fellesBarn: [manueltBarn, helsøsken],
                                  },
                              ],
                },
            });
        });
        const component = await mount<typeof ForelderUtenBarn>(`${STORY}/ForelderUtenBarn`, { person: bp });
        await åpneSøskenflokker(component);

        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        const søk = page.getByRole("searchbox", { name: "Søk etter barn" });
        await søk.fill(manueltBarn.ident);
        await søk.press("Enter");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await åpneSøskenflokker(component);
        await velgForelder(
            component.getByRole("group", { name: "Bidragsmottaker" }),
            "bidragsmottaker",
            bm.visningsnavn,
        );
        await expect(
            component.getByRole("group", { name: "Bidragsmottaker" }).getByRole("button", {
                name: "Endre bidragsmottaker",
            }),
        ).toBeVisible();

        const helsøskenValg = component.getByRole("checkbox", { name: `Velg ${helsøsken.visningsnavn}` });
        await expect(helsøskenValg).toHaveCount(1);
        await expect(helsøskenValg).toBeVisible();
        await expect(helsøskenValg).not.toBeChecked();
        await expect(component.getByRole("checkbox", { name: `Velg ${halvsøsken.visningsnavn}` })).toHaveCount(0);
        await expect(component.getByRole("checkbox", { name: `Velg ${manueltBarn.visningsnavn}` })).toBeChecked();
        await expect(
            component.getByRole("button", {
                name: /Test Bidragspliktig og Test Bidragsmottaker|Test Bidragsmottaker og Test Bidragspliktig/,
            }),
        ).toBeVisible();
        await expect(component.getByText("Barn lagt til manuelt", { exact: true })).toHaveCount(0);

        await component.getByRole("button", { name: "Endre bidragsmottaker" }).click();
        await component.getByRole("button", { name: "Endre bidragspliktig" }).click();
        const manueltBarnValg = component.getByRole("checkbox", { name: `Velg ${manueltBarn.visningsnavn}` });
        await manueltBarnValg.click();
        await expect(component.getByText("0 valgt", { exact: true })).toBeVisible();
        await expect(manueltBarnValg).toHaveCount(0);
        await expect(helsøskenValg).toHaveCount(0);
        await expect(component.getByRole("button", { name: "Foreldre ikke valgt", exact: true })).toHaveCount(0);
        const flokk = component.getByRole("button", {
            name: /Test Bidragspliktig og Test Bidragsmottaker|Test Bidragsmottaker og Test Bidragspliktig/,
        });
        await expect(flokk).toHaveCount(0);
        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        const nyttSøk = page.getByRole("searchbox", { name: "Søk etter barn" });
        await nyttSøk.fill(manueltBarn.ident);
        await nyttSøk.press("Enter");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await expect(manueltBarnValg).toBeChecked();
        await expect(helsøskenValg).toBeVisible();
    });

    test("viser ikke søsken når begge foreldrene ikke er kjent", async ({ mount, page }) => {
        const manueltBarn = {
            ident: genererFnr(),
            visningsnavn: "Test Manuelt Barn",
            fødselsdato: "2014-05-01",
        };
        const førsteSøsken = { ident: genererFnr(), visningsnavn: "Test Søsken 1", fødselsdato: "2016-06-01" };
        const andreSøsken = { ident: genererFnr(), visningsnavn: "Test Søsken 2", fødselsdato: "2018-07-01" };
        await mockOpprettSakApi(page, {
            parentRelations: { [manueltBarn.ident]: [bm.ident] },
            personOverrides: {
                [manueltBarn.ident]: manueltBarn,
                [førsteSøsken.ident]: førsteSøsken,
                [andreSøsken.ident]: andreSøsken,
            },
        });
        await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
            const { ident } = route.request().postDataJSON() as { ident: string };
            await route.fulfill({
                json: {
                    person: bm,
                    personensMotpartBarnRelasjon:
                        ident === bm.ident
                            ? [
                                  {
                                      forelderrolleMotpart: "UKJENT",
                                      motpart: null,
                                      fellesBarn: [manueltBarn, førsteSøsken],
                                  },
                                  {
                                      forelderrolleMotpart: "UKJENT",
                                      motpart: null,
                                      fellesBarn: [manueltBarn, andreSøsken],
                                  },
                              ]
                            : [],
                },
            });
        });
        const component = await mount(`${STORY}/ForelderUtenBarn`);
        await åpneSøskenflokker(component);

        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        const søk = page.getByRole("searchbox", { name: "Søk etter barn" });
        await søk.fill(manueltBarn.ident);
        await søk.press("Enter");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await åpneSøskenflokker(component);

        const ukjentForelderGruppe = component.getByRole("group", { name: "Foreldre ikke valgt" });
        await expect(ukjentForelderGruppe.getByRole("checkbox")).toHaveCount(1);
        await expect(
            ukjentForelderGruppe.getByRole("checkbox", { name: `Velg ${manueltBarn.visningsnavn}` }),
        ).toBeChecked();
        await expect(component.getByRole("checkbox", { name: `Velg ${førsteSøsken.visningsnavn}` })).toHaveCount(0);
        await expect(component.getByRole("checkbox", { name: `Velg ${andreSøsken.visningsnavn}` })).toHaveCount(0);
        await expect(component.getByText("Barn lagt til manuelt", { exact: true })).toHaveCount(0);
        await expect(component.getByText(/ukjent forelder \d+/i)).toHaveCount(0);
    });

    test("legger til barn og velger forelder eksplisitt før saken opprettes", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page, { parentRelations: { [barnUnder18.ident]: [bm.ident] } });
        const component = await mount(`${STORY}/ForelderUtenBarn`);
        await åpneSøskenflokker(component);
        const hint = component.getByText("Velg barn nedenfor for å få forslag til foreldre.");
        await expect(hint).toBeVisible();
        await leggTilBarn(component, page);
        await expect(hint).toBeVisible();

        const bmKort = component.getByRole("group", { name: "Bidragsmottaker" });
        await expect(bmKort.getByRole("combobox", { name: "Velg bidragsmottaker" })).toHaveValue("");
        await velgForelder(bmKort, "bidragsmottaker", bm.visningsnavn);
        await expect(bmKort.getByText(bm.visningsnavn, { exact: true })).toBeVisible();
        await expect(bmKort.getByRole("combobox", { name: "Velg bidragsmottaker" })).toHaveCount(0);
        await expect(component.getByRole("searchbox", { name: /Søk etter bidragsmottaker/ })).toHaveCount(0);
        const bpSøk = component.getByRole("searchbox", { name: "Søk etter bidragspliktig" });
        await bpSøk.fill(bp.ident);
        await bpSøk.press("Enter");
        await expectNoAxeViolations(page, component);

        await bekreftRelasjon(component);
        await component.getByRole("button", { name: /Opprett$/ }).click();
        await expect.poll(() => requests.create).toBeTruthy();
        expect(requests.create?.roller).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ fodselsnummer: bm.ident, type: "BM" }),
                expect.objectContaining({ fodselsnummer: barnUnder18.ident, type: "BA" }),
            ]),
        );
        await expect(component.getByText("Sak opprettet med saksnummer 1234567.")).toBeVisible();
    });

    test("viser datakvalitetsfeil ved mer enn to registrerte foreldre", async ({ mount, page }) => {
        await mockOpprettSakApi(page, {
            parentRelations: { [barnUnder18.ident]: [bp.ident, bm.ident, annenForelder.ident] },
        });
        const component = await mount(`${STORY}/ForelderUtenBarn`);
        await åpneSøskenflokker(component);
        await leggTilBarn(component, page);

        await expect(component.getByText(/har flere enn 2 registrerte foreldre/)).toBeVisible();
    });
});

test.describe("Start fra barn", () => {
    test("myndig barn er standard mottaker når saken opprettes med kjent BM", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page);
        await barnetsForeldre(page, [bp.ident, bm.ident]);
        const component = await mount(`${STORY}/BarnOver18`);
        await åpneSøskenflokker(component);

        const barnIdent = await component
            .getByRole("checkbox", { name: `Velg ${testpersoner.barnOver18.visningsnavn}` })
            .getAttribute("value");
        expect(barnIdent).toBeTruthy();
        const mottaker = component.getByRole("combobox", { name: "Hvem er reell mottaker?" });
        await expect(mottaker).toHaveValue("barnet_selv");
        await velgForelder(component.getByRole("group", { name: "Bidragspliktig" }), "bidragspliktig", bp.visningsnavn);
        await velgForelder(
            component.getByRole("group", { name: "Bidragsmottaker" }),
            "bidragsmottaker",
            bm.visningsnavn,
        );
        await expect(mottaker).toHaveValue("barnet_selv");
        await component.getByRole("button", { name: /Opprett$/ }).click();

        await expect
            .poll(() => requests.create?.roller)
            .toEqual(
                expect.arrayContaining([
                    expect.objectContaining({
                        type: "BA",
                        fodselsnummer: barnIdent,
                        reellMottaker: { ident: barnIdent, verge: false },
                    }),
                ]),
            );
    });

    test("valgt BM beholdes som mottaker for myndig barn ved opprettelse", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page);
        await barnetsForeldre(page, [bp.ident, bm.ident]);
        const component = await mount(`${STORY}/BarnOver18`);
        await åpneSøskenflokker(component);

        const barnIdent = await component
            .getByRole("checkbox", { name: `Velg ${testpersoner.barnOver18.visningsnavn}` })
            .getAttribute("value");
        expect(barnIdent).toBeTruthy();
        await velgForelder(component.getByRole("group", { name: "Bidragspliktig" }), "bidragspliktig", bp.visningsnavn);
        await velgForelder(
            component.getByRole("group", { name: "Bidragsmottaker" }),
            "bidragsmottaker",
            bm.visningsnavn,
        );
        const mottaker = component.getByRole("combobox", { name: "Hvem er reell mottaker?" });
        await expect(mottaker).toHaveValue("barnet_selv");
        await mottaker.selectOption("ingen");
        await expect(mottaker).toHaveValue("ingen");
        await component.getByRole("button", { name: /Opprett$/ }).click();

        await expect
            .poll(() => requests.create?.roller)
            .toEqual(
                expect.arrayContaining([
                    expect.objectContaining({
                        type: "BA",
                        fodselsnummer: barnIdent,
                        reellMottaker: null,
                    }),
                ]),
            );
    });

    test("bortvalgt startbarn må legges til igjen, og begge foreldre velges eksplisitt", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page);
        await barnetsForeldre(page, [bp.ident, bm.ident]);
        const component = await mount(`${STORY}/BarnUnder18`);
        await åpneSøskenflokker(component);
        const bpKort = component.getByRole("group", { name: "Bidragspliktig" });
        const bmKort = component.getByRole("group", { name: "Bidragsmottaker" });

        await expect(component.getByText(barnUnder18.visningsnavn).first()).toBeVisible();
        const startbarn = component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}` });
        await expect(startbarn).toBeChecked();
        await startbarn.click();
        await expect(startbarn).toHaveCount(0);
        await component.getByRole("button", { name: "Legg til nytt barn" }).click();
        const søk = page.getByRole("searchbox", { name: "Søk etter barn" });
        await søk.fill(barnUnder18.ident);
        await søk.press("Enter");
        await component.getByRole("button", { name: "Legg til", exact: true }).click();
        await åpneSøskenflokker(component);
        await expect(startbarn).toBeChecked();
        await expect(component.getByRole("button", { name: "Legg til nytt barn" })).toBeVisible();

        const bpValg = bpKort.getByRole("combobox", { name: "Velg bidragspliktig" });
        await expect(bpValg.getByRole("option", { name: bp.visningsnavn })).toHaveCount(1);
        await expect(bpValg.getByRole("option", { name: bm.visningsnavn })).toHaveCount(1);
        await expect(bpValg.getByRole("option", { name: "Ukjent", exact: true })).toHaveCount(1);

        await velgForelder(bpKort, "bidragspliktig", bp.visningsnavn);
        await expect(bmKort.getByRole("combobox", { name: "Velg bidragsmottaker" })).toHaveValue("");
        await velgForelder(bmKort, "bidragsmottaker", bm.visningsnavn);
        await expect(bmKort.getByText(bm.visningsnavn, { exact: true })).toBeVisible();

        // Bytter roller ved å velge BM-personen som BP.
        await bpKort.getByRole("button", { name: "Endre bidragspliktig" }).click();
        await velgForelder(bpKort, "bidragspliktig", bm.visningsnavn);
        await velgForelder(bmKort, "bidragsmottaker", bp.visningsnavn);
        await expect(bmKort.getByText(bp.visningsnavn, { exact: true })).toBeVisible();
        await expectNoAxeViolations(page, component);

        await component.getByRole("button", { name: /Opprett$/ }).click();
        await expect.poll(() => requests.create).toBeTruthy();
        expect(requests.create?.roller).toEqual([
            expect.objectContaining({ fodselsnummer: bm.ident, type: "BP" }),
            expect.objectContaining({ fodselsnummer: bp.ident, type: "BM" }),
            expect.objectContaining({ type: "BA" }),
        ]);
    });

    test("henter barn på nytt når en forelder velges", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page);
        let barnIdent = "";
        await barnetsForeldre(page, [bp.ident, bm.ident], (ident) => (barnIdent = ident));
        let relasjonskall = 0;
        await page.route(/\/proxy\/bidrag-person\/motpartbarnrelasjon$/, async (route) => {
            relasjonskall += 1;
            const { ident } = route.request().postDataJSON() as { ident: string };
            const forelder = ident === bp.ident ? bp : bm;
            const motpart = ident === bp.ident ? bm : bp;
            await route.fulfill({
                json: {
                    person: forelder,
                    personensMotpartBarnRelasjon: [
                        {
                            forelderrolleMotpart: "MOR",
                            motpart,
                            fellesBarn: [{ ...barnUnder18, ident: barnIdent }, testpersoner.barnUnder18NummerTo],
                        },
                        ...(ident === bp.ident
                            ? [
                                  {
                                      forelderrolleMotpart: "MOR",
                                      motpart: annenForelder,
                                      fellesBarn: [testpersoner.barnOver18],
                                  },
                              ]
                            : []),
                    ],
                },
            });
        });
        const component = await mount(`${STORY}/BarnUnder18`);
        await åpneSøskenflokker(component);
        const bmKort = component.getByRole("group", { name: "Bidragsmottaker" });

        const søsken = component.getByRole("checkbox", {
            name: `Velg ${testpersoner.barnUnder18NummerTo.visningsnavn}`,
        });
        const helsøskenflokker = component.getByRole("group", { name: /^Velg barn med / });
        await expect(helsøskenflokker).toHaveCount(1);
        await expect.poll(() => relasjonskall).toBeGreaterThan(0);
        const startbarn = component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}` });
        await expect(startbarn).toBeChecked();
        await expect(søsken).toHaveCount(1);
        await expect(søsken).toBeVisible();
        await expect(søsken).not.toBeChecked();
        await expect(component.getByText("Barn lagt til manuelt", { exact: true })).toHaveCount(0);
        await component
            .getByRole("group", { name: "Bidragspliktig" })
            .getByRole("combobox", { name: "Velg bidragspliktig" })
            .selectOption({ label: bp.visningsnavn });

        await expect(søsken).toHaveCount(1);
        await expect(component.getByRole("checkbox", { name: /Test Barn Over 18/ })).toHaveCount(0);
        await søsken.check();
        await expect(søsken).toBeChecked();
        await søsken.uncheck();
        await expect(søsken).not.toBeChecked();
        await søsken.check();

        await bmKort.getByRole("button", { name: "Endre bidragsmottaker" }).click();
        await expect(
            helsøskenflokker
                .nth(0)
                .getByRole("checkbox", { name: `Velg ${testpersoner.barnUnder18NummerTo.visningsnavn}` }),
        ).toBeChecked();
        await expect(component.getByRole("checkbox", { name: /Test Barn Over 18/ })).toHaveCount(0);
        await velgForelder(bmKort, "bidragsmottaker", bm.visningsnavn);
        await expect(component.getByRole("checkbox", { name: /Test Barn Over 18/ })).toHaveCount(0);
        await expect(
            helsøskenflokker
                .nth(0)
                .getByRole("checkbox", { name: `Velg ${testpersoner.barnUnder18NummerTo.visningsnavn}` }),
        ).toBeChecked();

        await component.getByRole("button", { name: /Opprett$/ }).click();
        await expect.poll(() => requests.create).toBeTruthy();
        const roller = requests.create?.roller as { type: string; fodselsnummer: string }[];
        expect(roller.filter((r) => r.type === "BA")).toHaveLength(2);
        expect(roller).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ fodselsnummer: testpersoner.barnUnder18NummerTo.ident, type: "BA" }),
            ]),
        );
    });

    test("eksisterende sak med samme BP og BM sperrer også for et annet barn, med bare én feilmelding", async ({
        mount,
        page,
    }) => {
        const annetBarnISaken = genererFnr();
        const requests = await mockOpprettSakApi(page);
        await barnetsForeldre(page, [bp.ident, bm.ident]);
        await page.route(/\/proxy\/bidrag-sak\/person\/sak$/, async (route) => {
            await route.fulfill({
                json: [
                    {
                        saksnummer: "7654321",
                        roller: [
                            { fodselsnummer: bp.ident, type: "BP" },
                            { fodselsnummer: bm.ident, type: "BM" },
                            { fodselsnummer: annetBarnISaken, type: "BA" },
                        ],
                    },
                ],
            });
        });
        const component = await mount(`${STORY}/BarnUnder18`);
        await åpneSøskenflokker(component);
        await component
            .getByRole("group", { name: "Bidragspliktig" })
            .getByRole("combobox", { name: "Velg bidragspliktig" })
            .selectOption({ label: bp.visningsnavn });
        await velgForelder(
            component.getByRole("group", { name: "Bidragsmottaker" }),
            "bidragsmottaker",
            bm.visningsnavn,
        );

        await expect(component.getByText(/7654321/)).toBeVisible();
        const varsel = component.getByRole("alert").filter({ hasText: "Eksisterende sak funnet" });
        await expect(varsel).toHaveCount(1);
        await expect(varsel).toContainText(
            "Sjekken gjelder BP og BM, ikke om det valgte barnet allerede er registrert i saken.",
        );
        await component.getByRole("button", { name: /Opprett$/ }).click();
        const innsendingsfeil = component.getByRole("alert").filter({ hasText: "Saken kan ikke opprettes" });
        await expect(innsendingsfeil).toHaveCount(1);
        await expect(innsendingsfeil).toBeFocused();
        await expect(varsel).toHaveCount(0);
        await expect(
            component.getByText(/identiske parter og roller|Kan ikke opprette saken\. Det finnes allerede/),
        ).toHaveCount(0);
        expect(requests.create).toBeUndefined();
        const mottaker = component.getByRole("combobox", { name: "Hvem er reell mottaker?" });
        await expect(mottaker).toHaveValue("ingen");
        await mottaker.selectOption("barnet_selv");
        await expect(varsel).toHaveCount(1);
        await expect(innsendingsfeil).toHaveCount(0);
        await mottaker.selectOption("ingen");
        await expect(varsel).toHaveCount(1);
        await expect(innsendingsfeil).toHaveCount(0);
    });

    test("🔴 blokkerer ukjent bidragsmottaker når tilgang mangler", async ({ mount, page }) => {
        const requests = await mockOpprettSakApi(page, { accessAllowed: false });
        await barnetsForeldre(page, [bp.ident]);
        const component = await mount(`${STORY}/BarnUnder18`);
        await åpneSøskenflokker(component);
        const bmKort = component.getByRole("group", { name: "Bidragsmottaker" });
        await component
            .getByRole("group", { name: "Bidragspliktig" })
            .getByRole("combobox", { name: "Velg bidragspliktig" })
            .selectOption({ label: bp.visningsnavn });
        await expect(bmKort.getByRole("combobox", { name: "Velg bidragsmottaker" })).toBeVisible();
        await velgForelder(bmKort, "bidragsmottaker", "Ukjent");

        await expect(component.getByText(/ikke tilgang til å opprette sak uten bidragsmottaker/)).toBeVisible();
        await component.getByRole("button", { name: /Opprett$/ }).click();
        await expect(component.getByRole("alert")).toContainText(
            "Du har ikke tilgang til å opprette sak uten bidragsmottaker",
        );
        expect(requests.create).toBeUndefined();
    });

    test("uten registrerte foreldre: søk og ukjent i begge kort, RM påkrevd for myndig barn", async ({
        mount,
        page,
    }) => {
        await mockOpprettSakApi(page);
        const component = await mount(`${STORY}/BarnOver18`);
        await åpneSøskenflokker(component);

        const bpKort = component.getByRole("group", { name: "Bidragspliktig" });
        const bmKort = component.getByRole("group", { name: "Bidragsmottaker" });
        await expect(bpKort.getByRole("searchbox", { name: "Søk etter bidragspliktig" })).toBeVisible();
        await expect(bmKort.getByRole("searchbox", { name: "Søk etter bidragsmottaker" })).toBeVisible();
        await expect(bpKort.getByRole("combobox", { name: "Velg bidragspliktig" })).toBeVisible();
        await expect(bmKort.getByRole("combobox", { name: "Velg bidragsmottaker" })).toBeVisible();
        await expect(bpKort.getByRole("option", { name: "Ukjent", exact: true })).toHaveCount(1);
        await expect(bmKort.getByRole("option", { name: "Ukjent", exact: true })).toHaveCount(1);
        await expect(component.getByRole("combobox", { name: "Hvem er reell mottaker?" })).toBeVisible();
        await expectNoAxeViolations(page, component);
    });
});
