import { expect, test } from "@bidrag/common/playwright/testing/ctTest.ts";
import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";
import { barnkurver, kjentOgUkjentBarnkurv, testpersoner } from "../../../../playwright/opprett-ny-sak/fixtures";
import {
    leggTilBarnOgÅpneSøskenflokker,
    mockBarnetsForeldre,
    mockOpprettSakApi,
    åpneSøskenflokker,
} from "../../../../playwright/opprett-ny-sak/network";
import { ANNEN_FORELDER_FLAGG } from "../../../felles/relasjon/useRelasjonsregler";
import type { ForelderMedBarn } from "./Barnebidrag.story";

const STORY = "opprett-ny-sak/flyt/barnebidrag/Barnebidrag";
const BEKREFT_RELASJON = "Jeg har kontrollert relasjonen mellom barna og foreldrene";
const BEKREFT_FORELDRE = "Jeg har kontrollert at foreldrene er riktige";

test("myndig barn er standard mottaker når saken opprettes med kjent BM", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm } = testpersoner;
    const requests = await mockOpprettSakApi(page);
    await mockBarnetsForeldre(page, [bp.ident, bm.ident]);
    const component = await mount(`${STORY}/BarnOver18`);
    await åpneSøskenflokker(component);
    const barnIdent = await component
        .getByRole("checkbox", { name: `Velg ${testpersoner.barnOver18.visningsnavn}` })
        .getAttribute("value");
    expect(barnIdent).toBeTruthy();
    const mottaker = component.getByRole("combobox", { name: "Hvem er reell mottaker?" });
    await expect(mottaker).toHaveValue("barnet_selv");
    await component.getByRole("combobox", { name: "Velg bidragspliktig" }).selectOption({ label: bp.visningsnavn });
    await component.getByRole("combobox", { name: "Velg bidragsmottaker" }).selectOption({ label: bm.visningsnavn });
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
    const { bidragspliktig: bp, bidragsmottaker: bm } = testpersoner;
    const requests = await mockOpprettSakApi(page);
    await mockBarnetsForeldre(page, [bp.ident, bm.ident]);
    const component = await mount(`${STORY}/BarnOver18`);
    await åpneSøskenflokker(component);
    const barnIdent = await component
        .getByRole("checkbox", { name: `Velg ${testpersoner.barnOver18.visningsnavn}` })
        .getAttribute("value");
    expect(barnIdent).toBeTruthy();
    await component.getByRole("combobox", { name: "Velg bidragspliktig" }).selectOption({ label: bp.visningsnavn });
    await component.getByRole("combobox", { name: "Velg bidragsmottaker" }).selectOption({ label: bm.visningsnavn });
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

test("krever at valgt annen reell mottaker registreres før opprettelse", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm } = testpersoner;
    const requests = await mockOpprettSakApi(page);
    await mockBarnetsForeldre(page, [bp.ident, bm.ident]);
    const component = await mount(`${STORY}/BarnOver18`);
    await åpneSøskenflokker(component);
    await component.getByRole("combobox", { name: "Velg bidragspliktig" }).selectOption({ label: bp.visningsnavn });
    await component.getByRole("combobox", { name: "Velg bidragsmottaker" }).selectOption({ label: bm.visningsnavn });
    await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("annen");
    await component.getByRole("button", { name: /Opprett$/ }).click();

    await expect(component.getByText("Du må registrere reell mottaker", { exact: true })).toBeVisible();
    expect(requests.create).toBeUndefined();
});

test("avviser BM valgt som annen reell mottaker ved opprettelse", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm } = testpersoner;
    const requests = await mockOpprettSakApi(page);
    await mockBarnetsForeldre(page, [bp.ident, bm.ident]);
    const component = await mount(`${STORY}/BarnOver18`);
    await åpneSøskenflokker(component);
    await component.getByRole("combobox", { name: "Velg bidragspliktig" }).selectOption({ label: bp.visningsnavn });
    await component.getByRole("combobox", { name: "Velg bidragsmottaker" }).selectOption({ label: bm.visningsnavn });
    await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("annen");
    const søk = component.getByRole("searchbox", { name: "Person- eller samhandlerident" });
    await søk.fill(bm.ident);
    await søk.press("Enter");
    await component.getByRole("button", { name: /Opprett$/ }).click();

    await expect(
        component.getByText("Bidragspliktig og bidragsmottaker kan ikke registreres som reell mottaker."),
    ).toBeVisible();
    expect(requests.create).toBeUndefined();
});

test("beholder valgt BM når et søsken velges", async ({ mount, page }) => {
    await mockOpprettSakApi(page);
    const { bidragspliktig: bp, bidragsmottaker: bm } = testpersoner;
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
    const { bidragspliktig: bp, bidragsmottaker: bm } = testpersoner;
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
    const barnNummerTo = ukjentKurv.getByRole("checkbox", { name: `Velg ${andre.visningsnavn}` });
    const barnOver18 = ukjentKurv.getByRole("checkbox", { name: `Velg ${eldste.visningsnavn}` });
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
        .filter({ has: page.getByRole("option", { name: `${eldste.visningsnavn} (barnet selv)`, exact: true }) })
        .selectOption("barnet_selv");
    await component.getByRole("button", { name: /Opprett$/ }).click();
    await expect.poll(() => requests.create).toBeTruthy();
    const roller = requests.create?.roller as { type: string; fodselsnummer: string }[];
    expect(roller.filter(({ type }) => type === "BA")).toEqual(
        expect.arrayContaining([
            expect.objectContaining({ fodselsnummer: andre.ident }),
            expect.objectContaining({ fodselsnummer: eldste.ident }),
        ]),
    );
    expect(roller.filter(({ type }) => type === "BA")).toHaveLength(2);
});

test("flere barn med ukjent forelder hos bidragsmottaker kan velges når bidragspliktig er kjent", async ({
    mount,
    page,
}) => {
    const { bidragspliktig: bp, bidragsmottaker: bm } = testpersoner;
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
                          personensMotpartBarnRelasjon: [{ motpart: null, fellesBarn: [barnUtenFar, søskenUtenFar] }],
                      }
                    : { person: bp, personensMotpartBarnRelasjon: barnkurver },
        });
    });
    const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
        person: bp,
        relasjoner: barnkurver,
    });
    await component
        .getByRole("group", { name: "Bidragsmottaker" })
        .getByRole("combobox", { name: "Velg bidragsmottaker" })
        .selectOption({ label: bm.visningsnavn });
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
    await component.getByRole("checkbox", { name: BEKREFT_RELASJON }).check();
    await component.getByRole("button", { name: /Opprett$/ }).click();
    await expect.poll(() => requests.create).toBeTruthy();
    const roller = requests.create?.roller as { type: string }[];
    expect(roller.filter(({ type }) => type === "BA")).toHaveLength(2);
});

test("stopper oppretting når samme BP og BM har en EEN-sak med et annet barn", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm, barnUnder18 } = testpersoner;
    const annetBarnISaken = genererFnr();
    const requests = await mockOpprettSakApi(page);
    await mockBarnetsForeldre(page, [bp.ident, bm.ident]);
    await page.route(/\/proxy\/bidrag-sak\/person\/sak$/, async (route) => {
        await route.fulfill({
            json: [
                {
                    saksnummer: "7654321",
                    arbeidsfordeling: "EEN",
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
    await component
        .getByRole("group", { name: "Bidragsmottaker" })
        .getByRole("combobox", { name: "Velg bidragsmottaker" })
        .selectOption({ label: bm.visningsnavn });
    await component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}`, exact: true }).check();

    await expect(component.getByRole("alert").filter({ hasText: "Eksisterende sak funnet" })).toContainText("7654321");
    await expect(component.getByRole("alert").filter({ hasText: "Barnet finnes i en annen sak" })).toHaveCount(0);
    await component.getByRole("button", { name: /Opprett$/ }).click();
    await expect(component.getByTestId("innsendingsfeil")).toBeFocused();
    expect(requests.create).toBeUndefined();
});

test("varsler om barn i en EEN-sak med andre foreldre, men lar opprette", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm, annenForelder, barnUnder18 } = testpersoner;
    const requests = await mockOpprettSakApi(page, {
        parentRelations: { [barnUnder18.ident]: [bp.ident, bm.ident] },
    });
    const saker = new Map([
        [
            barnUnder18.ident,
            [
                {
                    saksnummer: "7654321",
                    arbeidsfordeling: "EEN",
                    roller: [
                        { fodselsnummer: annenForelder.ident, type: "BP" },
                        { fodselsnummer: genererFnr(), type: "BM" },
                        { fodselsnummer: barnUnder18.ident, type: "BA" },
                    ],
                },
            ],
        ],
    ]);
    await page.route(/\/proxy\/bidrag-sak\/person\/sak$/, (route) =>
        route.fulfill({ json: saker.get(route.request().postDataJSON()) ?? [] }),
    );
    const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
        person: bp,
        relasjoner: [{ motpart: bm, forelderrolleMotpart: "MOR", fellesBarn: [barnUnder18] }],
    });
    await åpneSøskenflokker(component);
    await component
        .getByRole("group", { name: "Bidragsmottaker" })
        .getByRole("combobox", { name: "Velg bidragsmottaker" })
        .selectOption({ label: bm.visningsnavn });
    await component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}`, exact: true }).check();

    const varsel = component.getByRole("alert").filter({ hasText: "Barnet finnes i en annen sak" });
    await expect(varsel).toBeVisible();
    await expect(varsel).toContainText(barnUnder18.visningsnavn);
    await component.getByRole("button", { name: /Opprett$/ }).click();
    await expect.poll(() => requests.create).toBeTruthy();
});

test("🔴 blokkerer ukjent bidragsmottaker når tilgang mangler", async ({ mount, page }) => {
    const { bidragspliktig: bp } = testpersoner;
    const requests = await mockOpprettSakApi(page, { accessAllowed: false });
    await mockBarnetsForeldre(page, [bp.ident]);
    const component = await mount(`${STORY}/BarnUnder18`);
    await åpneSøskenflokker(component);
    const bmKort = component.getByRole("group", { name: "Bidragsmottaker" });
    await component
        .getByRole("group", { name: "Bidragspliktig" })
        .getByRole("combobox", { name: "Velg bidragspliktig" })
        .selectOption({ label: bp.visningsnavn });
    await expect(bmKort.getByRole("combobox", { name: "Velg bidragsmottaker" })).toBeVisible();
    await bmKort.getByRole("combobox", { name: "Velg bidragsmottaker" }).selectOption({ label: "Ukjent" });

    await expect(
        component
            .locator(".aksel-base-alert")
            .filter({ hasText: /ikke tilgang til å opprette sak uten bidragsmottaker/ }),
    ).toHaveAttribute("data-color", "danger");
    await component.getByRole("button", { name: /Opprett$/ }).click();
    await expect(component.getByText(/ikke tilgang til å opprette sak uten bidragsmottaker/)).toBeVisible();
    await expect(component.getByTestId("innsendingsfeil")).toBeFocused();
    expect(requests.create).toBeUndefined();
});

test("avviser manuelt barn med en annen registrert mor og beholder tidligere valg", async ({ mount, page }) => {
    const { bidragsmottaker: mor, annenForelder, barnUnder18, barnUnder18NummerTo: annetBarn } = testpersoner;
    const requests = await mockOpprettSakApi(page);
    await page.route(/\/proxy\/bidrag-person\/forelderbarnrelasjon$/, async (route) => {
        const { ident } = route.request().postDataJSON() as { ident: string };
        const relatertPersonsIdent = ident === barnUnder18.ident ? mor.ident : annenForelder.ident;
        await route.fulfill({
            json: {
                forelderBarnRelasjon: [
                    { minRolleForPerson: "BARN", relatertPersonsIdent, relatertPersonsRolle: "MOR" },
                ],
            },
        });
    });
    const component = await mount(`${STORY}/ForelderUtenBarn`);
    await leggTilBarnOgÅpneSøskenflokker(component, barnUnder18.ident);
    await component.getByRole("button", { name: "Legg til nytt barn" }).click();
    const søk = component.getByRole("searchbox", { name: "Søk etter barn" });
    await søk.fill(annetBarn.ident);
    await søk.press("Enter");
    await component.getByRole("button", { name: "Legg til", exact: true }).click();

    await expect(component.getByText("Velg barn fra bare én registrert søskenflokk.")).toBeVisible();
    await expect(component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}` })).toBeChecked();
    expect(requests.create).toBeUndefined();
});

test("avviser manuelt barn med to foreldre når valgt barn har én registrert forelder", async ({ mount, page }) => {
    const { bidragspliktig: far, bidragsmottaker: mor, barnUnder18, barnUnder18NummerTo: annetBarn } = testpersoner;
    const requests = await mockOpprettSakApi(page, {
        parentRelations: { [barnUnder18.ident]: [far.ident], [annetBarn.ident]: [far.ident, mor.ident] },
    });
    const component = await mount(`${STORY}/ForelderUtenBarn`);
    await leggTilBarnOgÅpneSøskenflokker(component, barnUnder18.ident);
    await component.getByRole("button", { name: "Legg til nytt barn" }).click();
    const søk = component.getByRole("searchbox", { name: "Søk etter barn" });
    await søk.fill(annetBarn.ident);
    await søk.press("Enter");
    await component.getByRole("button", { name: "Legg til", exact: true }).click();

    await expect(component.getByText(/ett barn har én registrert forelder og et annet har to/)).toBeVisible();
    await expect(component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}` })).toBeChecked();
    await expect(component.getByRole("checkbox", { name: `Velg ${annetBarn.visningsnavn}` })).toHaveCount(0);
    expect(requests.create).toBeUndefined();
});

test("sender inn manuelt valgte barn når nytt barn mangler relasjon", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm, barnUnder18, barnUnder18NummerTo: annetBarn } = testpersoner;
    const requests = await mockOpprettSakApi(page, {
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
    await leggTilBarnOgÅpneSøskenflokker(component, barnUnder18.ident);
    await component.getByRole("button", { name: "Legg til nytt barn" }).click();
    const søk = page.getByRole("searchbox", { name: "Søk etter barn" });
    await søk.fill(annetBarn.ident);
    await søk.press("Enter");
    await component.getByRole("button", { name: "Legg til", exact: true }).click();
    await expect(component.getByText("2 valgt", { exact: true })).toBeVisible();
    await expect(
        component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}`, exact: true }),
    ).toBeChecked();
    await expect(
        component.getByRole("checkbox", { name: `Velg ${annetBarn.visningsnavn}`, exact: true }),
    ).toBeChecked();
    await expect(
        component.getByRole("group", { name: "Bidragspliktig" }).getByText(bp.visningsnavn, { exact: true }),
    ).toHaveCount(1);
    await component
        .getByRole("group", { name: "Bidragsmottaker" })
        .getByRole("combobox", { name: "Velg bidragsmottaker" })
        .selectOption({ label: bm.visningsnavn });
    await component
        .getByRole("group", { name: "Bidragspliktig" })
        .getByRole("combobox", { name: "Velg bidragspliktig" })
        .selectOption({ label: bp.visningsnavn });
    await expect(component.getByText("2 valgt", { exact: true })).toBeVisible();
    await component.getByRole("checkbox", { name: BEKREFT_RELASJON }).check();
    await component.getByRole("button", { name: /Opprett$/ }).click();
    await expect
        .poll(() => requests.create?.roller)
        .toEqual(
            expect.arrayContaining([
                expect.objectContaining({ type: "BA", fodselsnummer: barnUnder18.ident }),
                expect.objectContaining({ type: "BA", fodselsnummer: annetBarn.ident }),
            ]),
        );
});

test("🔴 stopper opprettelse når barnet har en annen forelder i Folkeregisteret", async ({ mount, page }) => {
    const { bidragsmottaker: bm, annenForelder } = testpersoner;
    const requests = await mockOpprettSakApi(page);
    await mockBarnetsForeldre(page, [bm.ident, annenForelder.ident]);
    const component = await mount(`${STORY}/ForelderMedBarn`);
    await component
        .getByRole("group", { name: "Bidragsmottaker" })
        .getByRole("combobox", { name: "Velg bidragsmottaker" })
        .selectOption({ label: bm.visningsnavn });
    await åpneSøskenflokker(component);

    await component
        .getByRole("checkbox", { name: /^Velg (?!alle)/ })
        .first()
        .check();
    await expect(
        component.getByText(/har en annen forelder i Folkeregisteret.*Saken kan ikke opprettes/),
    ).toBeVisible();
    await expect(component.getByText(/manglende eller ufullstendig relasjon/)).toHaveCount(0);
    await expect(component.getByRole("checkbox", { name: BEKREFT_FORELDRE })).toHaveCount(0);
    await component.getByRole("button", { name: /Opprett$/ }).click();

    expect(requests.create).toBeUndefined();
});

test("🔴 krever bekreftelse av annen forelder når flagget tillater det", async ({ mount, page }) => {
    const { bidragsmottaker: bm, annenForelder } = testpersoner;
    const requests = await mockOpprettSakApi(page);
    await mockBarnetsForeldre(page, [bm.ident, annenForelder.ident]);
    const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
        flagg: [ANNEN_FORELDER_FLAGG],
    });
    await component
        .getByRole("group", { name: "Bidragsmottaker" })
        .getByRole("combobox", { name: "Velg bidragsmottaker" })
        .selectOption({ label: bm.visningsnavn });
    await åpneSøskenflokker(component);

    await component
        .getByRole("checkbox", { name: /^Velg (?!alle)/ })
        .first()
        .check();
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
    const { bidragspliktig: bp, bidragsmottaker: bm } = testpersoner;
    const requests = await mockOpprettSakApi(page);
    await mockBarnetsForeldre(page, [bm.ident, bp.ident]);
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

    await component
        .getByRole("checkbox", { name: /^Velg (?!alle)/ })
        .first()
        .check();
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

test("varsler når valgt barn finnes i en sak med andre foreldre", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm, annenForelder, barnUnder18 } = testpersoner;
    await mockOpprettSakApi(page, { parentRelations: { [barnUnder18.ident]: [bp.ident, bm.ident] } });
    await page.route(/\/proxy\/bidrag-sak\/person\/sak$/, async (route) => {
        const ident = route.request().postDataJSON() as string;
        await route.fulfill({
            json:
                ident === barnUnder18.ident
                    ? [
                          {
                              saksnummer: "7654321",
                              roller: [
                                  { fodselsnummer: annenForelder.ident, type: "BP" },
                                  { fodselsnummer: genererFnr(), type: "BM" },
                                  { fodselsnummer: barnUnder18.ident, type: "BA" },
                              ],
                          },
                      ]
                    : [],
        });
    });
    const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
        person: bp,
        relasjoner: barnkurver,
    });
    await åpneSøskenflokker(component);
    await component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}`, exact: true }).check();

    await expect(component.getByRole("alert").filter({ hasText: "Barnet finnes i en annen sak" })).toBeVisible();
    await expect(component.getByText(/7654321/)).toBeVisible();
});

test("flytter ikke fokus når advarselen om en annen sak vises", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm, barnUnder18 } = testpersoner;
    await mockOpprettSakApi(page, { parentRelations: { [barnUnder18.ident]: [bp.ident, bm.ident] } });
    let slippSaker: () => void = () => {};
    const ventPåSaker = new Promise<void>((resolve) => {
        slippSaker = resolve;
    });
    await page.route(/\/proxy\/bidrag-sak\/person\/sak$/, async (route) => {
        await ventPåSaker;
        await route.fulfill({
            json: [
                {
                    saksnummer: "7654321",
                    roller: [
                        { fodselsnummer: bp.ident, type: "BP" },
                        { fodselsnummer: bm.ident, type: "BM" },
                        { fodselsnummer: barnUnder18.ident, type: "BA" },
                    ],
                },
            ],
        });
    });
    const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
        person: bp,
        relasjoner: barnkurver,
    });
    await åpneSøskenflokker(component);
    await component.getByRole("checkbox", { name: `Velg ${barnUnder18.visningsnavn}`, exact: true }).check();
    const opprett = component.getByRole("button", { name: /Opprett$/ });
    await opprett.focus();
    await expect(opprett).toBeFocused();
    slippSaker();

    await expect(component.getByRole("alert").filter({ hasText: "Barnet finnes i en annen sak" })).toBeVisible();
    await expect(opprett).toBeFocused();
});

test("🔴 krever bekreftelse av ufullstendig relasjon før saken opprettes", async ({ mount, page }) => {
    const requests = await mockOpprettSakApi(page);
    await page.route(/\/proxy\/bidrag-person\/forelderbarnrelasjon$/, (route) =>
        route.fulfill({
            json: {
                forelderBarnRelasjon: [
                    { minRolleForPerson: "BARN", relatertPersonsIdent: testpersoner.annenForelder.ident },
                ],
            },
        }),
    );
    const component = await mount(`${STORY}/ForelderUkjentBidragsmottaker`);
    await åpneSøskenflokker(component);
    const barn = component.getByRole("checkbox", { name: /^Velg (?!alle)/ }).first();

    await barn.check();
    await expect(component.getByText(/manglende eller ufullstendig relasjon/)).toBeVisible();
    await component.getByRole("button", { name: /Opprett$/ }).click();

    await expect(component.getByText("Du må bekrefte at du har kontrollert relasjonene")).toBeVisible();
    await expect(component.getByTestId("innsendingsfeil")).toBeFocused();
    expect(requests.create).toBeUndefined();

    await component.getByRole("checkbox", { name: BEKREFT_RELASJON }).check();
    await expect(component.getByText("Du må bekrefte at du har kontrollert relasjonene")).toHaveCount(0);

    await barn.uncheck();
    await barn.check();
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

    await component
        .getByRole("checkbox", { name: /^Velg (?!alle)/ })
        .first()
        .check();
    await expect(component.getByRole("heading", { name: /Kunne ikke kontrollere relasjonene/ })).toBeVisible();
    await expect(component.getByText(/manglende eller ufullstendig relasjon/)).toHaveCount(0);
    await expect(component.getByRole("checkbox", { name: "Jeg har kontrollert relasjonene selv" })).toHaveCount(0);
    await component.getByRole("button", { name: /Opprett$/ }).click();
    expect(requests.create).toBeUndefined();
});

test("🔴 401 sperrer opprettelse med innloggingsmelding, ikke skjult forelder", async ({ mount, page }) => {
    const requests = await mockOpprettSakApi(page);
    await page.route(/\/proxy\/bidrag-person\/forelderbarnrelasjon$/, (route) => route.fulfill({ status: 401 }));
    const component = await mount(`${STORY}/ForelderUkjentBidragsmottaker`);
    await åpneSøskenflokker(component);

    await component
        .getByRole("checkbox", { name: /^Velg (?!alle)/ })
        .first()
        .check();
    await expect(component.getByRole("heading", { name: "Innloggingen er ikke gyldig" })).toBeVisible();
    await expect(component.getByRole("heading", { name: /Kunne ikke kontrollere relasjonene/ })).toHaveCount(0);
    await expect(
        component.getByRole("checkbox", { name: "Jeg forstår at saken må behandles av en enhet som har tilgang" }),
    ).toHaveCount(0);
    await expect(component.getByRole("checkbox", { name: "Jeg har kontrollert relasjonene selv" })).toHaveCount(0);

    await component.getByRole("button", { name: /Opprett$/ }).click();
    expect(requests.create).toBeUndefined();
});

test("advarer når oppslag etter barnets saker feiler, men lar opprette", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm, barnUnder18: barn } = testpersoner;
    const requests = await mockOpprettSakApi(page, { parentRelations: { [barn.ident]: [bp.ident, bm.ident] } });
    const logger: string[] = [];
    await page.route("**/log/secure", (route) => {
        logger.push(route.request().postData() ?? "");
        return route.fulfill({ status: 200 });
    });
    await page.route(/\/proxy\/bidrag-sak\/person\/sak$/, (route) =>
        route.request().postDataJSON() === barn.ident ? route.fulfill({ status: 403 }) : route.fulfill({ json: [] }),
    );
    const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
        person: bp,
        relasjoner: [{ motpart: bm, forelderrolleMotpart: "MOR", fellesBarn: [barn] }],
    });
    await åpneSøskenflokker(component);
    await component.getByRole("checkbox", { name: `Velg ${barn.visningsnavn}`, exact: true }).check();
    const varsel = component.getByRole("alert").filter({
        hasText: "Kunne ikke kontrollere eksisterende saker for alle valgte barn.",
    });
    await expect(varsel.getByRole("heading")).toBeVisible();
    await expect(varsel.locator("svg")).toBeVisible();
    const saklogger = logger.filter((melding) => melding.includes("saker for person"));
    expect(saklogger.join(" ")).toContain("Ingen tilgang til saker for person");
    await component.getByRole("button", { name: /Opprett$/ }).click();
    await expect.poll(() => requests.create).toBeTruthy();
});

test("viser både treff og feil når oppslag for flere barn gir ulike svar", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm, barnUnder18: barn, barnUnder18NummerTo: annetBarn } = testpersoner;
    await mockOpprettSakApi(page, {
        parentRelations: { [barn.ident]: [bp.ident, bm.ident], [annetBarn.ident]: [bp.ident, bm.ident] },
    });
    await page.route(/\/proxy\/bidrag-sak\/person\/sak$/, (route) => {
        const ident = route.request().postDataJSON() as string;
        if (ident === annetBarn.ident) return route.fulfill({ status: 500 });
        if (ident === barn.ident)
            return route.fulfill({
                json: [{ saksnummer: "7654321", roller: [{ fodselsnummer: barn.ident, type: "BA" }] }],
            });
        return route.fulfill({ json: [] });
    });
    const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
        person: bp,
        relasjoner: [{ motpart: bm, forelderrolleMotpart: "MOR", fellesBarn: [barn, annetBarn] }],
    });
    await åpneSøskenflokker(component);
    await component.getByRole("checkbox", { name: `Velg ${barn.visningsnavn}`, exact: true }).check();
    await component.getByRole("checkbox", { name: `Velg ${annetBarn.visningsnavn}`, exact: true }).check();

    await expect(component.getByText("Kunne ikke kontrollere eksisterende saker for alle valgte barn.")).toBeVisible();
    await expect(component.getByRole("alert").filter({ hasText: "Barnet finnes i en annen sak" })).toContainText(
        "7654321",
    );
});

test("viser hvilket barn og hvilken sak hvert treff gjelder", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm, barnUnder18: barn, barnUnder18NummerTo: søsken } = testpersoner;
    await mockOpprettSakApi(page, {
        parentRelations: { [barn.ident]: [bp.ident, bm.ident], [søsken.ident]: [bp.ident, bm.ident] },
    });
    const saker = new Map([
        [barn.ident, [{ saksnummer: "7654321", roller: [{ type: "BA", fodselsnummer: barn.ident }] }]],
        [søsken.ident, [{ saksnummer: "7654322", roller: [{ type: "BA", fodselsnummer: søsken.ident }] }]],
    ]);
    await page.route(/\/proxy\/bidrag-sak\/person\/sak$/, (route) =>
        route.fulfill({ json: saker.get(route.request().postDataJSON()) ?? [] }),
    );
    const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
        person: bp,
        relasjoner: [{ motpart: bm, forelderrolleMotpart: "MOR", fellesBarn: [barn, søsken] }],
    });
    await åpneSøskenflokker(component);
    await component.getByRole("checkbox", { name: `Velg ${barn.visningsnavn}`, exact: true }).check();
    await component.getByRole("checkbox", { name: `Velg ${søsken.visningsnavn}`, exact: true }).check();
    const varsel = component.getByRole("alert").filter({ hasText: "Barn i eksisterende saker" });
    await expect(varsel).toHaveCount(1);
    await expect(varsel.locator("p").filter({ hasText: "7654321" })).toContainText(barn.visningsnavn);
    await expect(varsel.locator("p").filter({ hasText: "7654322" })).toContainText(søsken.visningsnavn);
});

test("samler flere saker for samme barn i ett varsel", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm, barnUnder18: barn } = testpersoner;
    await mockOpprettSakApi(page, { parentRelations: { [barn.ident]: [bp.ident, bm.ident] } });
    await page.route(/\/proxy\/bidrag-sak\/person\/sak$/, (route) =>
        route.fulfill({
            json:
                route.request().postDataJSON() === barn.ident
                    ? [
                          { saksnummer: "7654321", roller: [{ type: "BA", fodselsnummer: barn.ident }] },
                          {
                              saksnummer: "7654322",
                              begrensetTilgang: true,
                              roller: [{ type: "BA", fodselsnummer: barn.ident }],
                          },
                          { saksnummer: "7654323", roller: [{ type: "BA", fodselsnummer: barn.ident }] },
                      ]
                    : [],
        }),
    );
    const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
        person: bp,
        relasjoner: [{ motpart: bm, forelderrolleMotpart: "MOR", fellesBarn: [barn] }],
    });
    await åpneSøskenflokker(component);
    await component.getByRole("checkbox", { name: `Velg ${barn.visningsnavn}`, exact: true }).check();

    const varsel = component.getByRole("alert").filter({ hasText: "Barn i eksisterende saker" });
    await expect(varsel).toHaveCount(1);
    await expect(varsel).toContainText("7654321");
    await expect(varsel).toContainText("7654322");
    await expect(varsel).toContainText("7654323");
    await expect(varsel).toContainText("7654322 (begrenset tilgang)");
    await expect(varsel.getByRole("link", { name: "Åpne sak 7654322 i Bisys" })).toHaveCount(0);
    const førsteLenke = varsel.getByRole("link", { name: "Åpne sak 7654321 i Bisys" });
    const andreLenke = varsel.getByRole("link", { name: "Åpne sak 7654323 i Bisys" });
    await førsteLenke.focus();
    await page.keyboard.press("Tab");
    await expect(andreLenke).toBeFocused();
});

test("Ctrl+ø maskerer saksnummeret også når tilgangen er begrenset", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm, barnUnder18: barn } = testpersoner;
    await mockOpprettSakApi(page, { parentRelations: { [barn.ident]: [bp.ident, bm.ident] } });
    await page.route(/\/proxy\/bidrag-sak\/person\/sak$/, (route) =>
        route.fulfill({
            json:
                route.request().postDataJSON() === barn.ident
                    ? [
                          {
                              saksnummer: "7654321",
                              begrensetTilgang: true,
                              roller: [{ fodselsnummer: barn.ident, type: "BA" }],
                          },
                      ]
                    : [],
        }),
    );
    const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
        person: bp,
        relasjoner: [{ motpart: bm, forelderrolleMotpart: "MOR", fellesBarn: [barn] }],
    });
    await åpneSøskenflokker(component);
    await component.getByRole("checkbox", { name: `Velg ${barn.visningsnavn}`, exact: true }).check();

    const varsel = component.getByRole("alert").filter({ hasText: "Barnet finnes i en annen sak" });
    const saksnummer = varsel.getByText("7654321", { exact: true });
    await expect(varsel).toContainText("7654321 (begrenset tilgang)");
    await expect(varsel.getByRole("link")).toHaveCount(0);
    await expect(saksnummer).toHaveCSS("filter", "none");

    await page.evaluate(() =>
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "ø", ctrlKey: true, bubbles: true })),
    );
    await expect(saksnummer).toHaveCSS("filter", "blur(5px)");
});

test("varsler om barnets eksisterende sak når rollen har barnets tidligere ident", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm, barnUnder18: barn } = testpersoner;
    const tidligereIdent = genererFnr();
    await mockOpprettSakApi(page, { parentRelations: { [barn.ident]: [bp.ident, bm.ident] } });
    await page.route(/\/proxy\/bidrag-person\/personidenter$/, (route) =>
        route.request().postDataJSON().ident === barn.ident
            ? route.fulfill({
                  json: [
                      { ident: barn.ident, gruppe: "FOLKEREGISTERIDENT", historisk: false },
                      { ident: tidligereIdent, gruppe: "FOLKEREGISTERIDENT", historisk: true },
                  ],
              })
            : route.fallback(),
    );
    await page.route(/\/proxy\/bidrag-sak\/person\/sak$/, (route) =>
        route.fulfill({
            json:
                route.request().postDataJSON() === barn.ident
                    ? [{ saksnummer: "7654321", roller: [{ fodselsnummer: tidligereIdent, type: "BA" }] }]
                    : [],
        }),
    );
    const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
        person: bp,
        relasjoner: [{ motpart: bm, forelderrolleMotpart: "MOR", fellesBarn: [barn] }],
    });
    await åpneSøskenflokker(component);
    await component.getByRole("checkbox", { name: `Velg ${barn.visningsnavn}`, exact: true }).check();

    await expect(component.getByRole("alert").filter({ hasText: "Barnet finnes i en annen sak" })).toContainText(
        "7654321",
    );
});

test("varsler om ufullstendig kontroll når oppslag på barnets identer feiler", async ({ mount, page }) => {
    const { bidragspliktig: bp, bidragsmottaker: bm, barnUnder18: barn } = testpersoner;
    await mockOpprettSakApi(page, {
        parentRelations: { [barn.ident]: [bp.ident, bm.ident] },
        existingCases: [{ saksnummer: "7654321", roller: [{ fodselsnummer: barn.ident, type: "BA" }] }],
    });
    await page.route(/\/proxy\/bidrag-person\/personidenter$/, (route) =>
        route.request().postDataJSON().ident === barn.ident ? route.fulfill({ status: 403 }) : route.fallback(),
    );
    const component = await mount<typeof ForelderMedBarn>(`${STORY}/ForelderMedBarn`, {
        person: bp,
        relasjoner: [{ motpart: bm, forelderrolleMotpart: "MOR", fellesBarn: [barn] }],
    });
    await åpneSøskenflokker(component);
    await component.getByRole("checkbox", { name: `Velg ${barn.visningsnavn}`, exact: true }).check();

    await expect(component.getByText("Kunne ikke kontrollere eksisterende saker for alle valgte barn.")).toBeVisible();
    await expect(component.getByRole("link", { name: "Åpne sak 7654321 i Bisys" })).toBeVisible();
});
