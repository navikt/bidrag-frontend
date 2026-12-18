import { expect, test } from "@bidrag/common/playwright/testing/ctTest.ts";
import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";
import type { Page } from "@playwright/test";
import { samhandler } from "../../playwright/opprett-ny-sak/fixtures.ts";
import {
    barnMedLagretReellMottaker,
    lagOppfostringsbidragSak,
    lagRolle,
    lagretReellMottaker,
    lagSak,
    oppfostringsbidragPersoner,
    testpersoner,
} from "../../playwright/saksroller/fixtures.ts";
import { mockSaksrollerApi } from "../../playwright/saksroller/network.ts";

const STORY = "rollebilde/SaksrollerVisning/Standard";

const utenBidragspliktig = [
    lagRolle({ fodselsnummer: testpersoner.bidragsmottaker.ident, type: "BM", rolleType: "BM" }),
    lagRolle({ fodselsnummer: testpersoner.barn.ident, type: "BA", rolleType: "BA" }),
];

test("avviser BP valgt som reell mottaker ved lagring", async ({ mount, page }) => {
    const { requests } = await mockSaksrollerApi(page);
    const component = await mount(STORY);
    await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
    await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("annen");
    const søk = component.getByRole("searchbox", { name: "Person- eller samhandlerident" });
    await søk.fill(testpersoner.bidragspliktig.ident);
    await søk.press("Enter");
    await component.getByRole("button", { name: "Legg til", exact: true }).click();
    await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();

    await expect(
        component.getByText("Bidragspliktig og bidragsmottaker kan ikke registreres som reell mottaker.").first(),
    ).toBeVisible();
    expect(requests.update).toBeUndefined();
});

async function leggTilBidragspliktig(component: import("@playwright/test").Locator, ident: string) {
    await component.getByRole("button", { name: "Legg til person" }).click();
    await component.getByRole("searchbox", { name: "Søk etter bidragspliktig" }).fill(ident);
    await component.getByRole("button", { name: "Søk", exact: true }).click();
}

async function leggTilBarn(component: import("@playwright/test").Locator, ident: string) {
    await component.getByRole("button", { name: "Legg til nytt barn" }).click();
    const søk = component.getByRole("searchbox", { name: "Søk etter barn" });
    await søk.fill(ident);
    await søk.press("Enter");
    await component.getByRole("button", { name: "Legg til", exact: true }).click();
}

async function mockLagretMottakerSomBp(page: Page) {
    const mottaker = { ident: genererFnr(), visningsnavn: "Test Mottaker Som BP", fødselsdato: "1980-01-01" };
    const sak = lagSak({
        roller: [...utenBidragspliktig, lagRolle({ type: "RM", rolleType: "RM", fodselsnummer: mottaker.ident })],
    });
    const { requests } = await mockSaksrollerApi(page, {
        sak,
        personOverrides: { [mottaker.ident]: mottaker },
        foreldreTilBarn: () => [testpersoner.bidragsmottaker.ident],
    });
    return { mottaker, requests };
}

test("lagret RM som legges til som BP utløser kontroll av lagrede barn", async ({ mount, page }) => {
    const { mottaker, requests } = await mockLagretMottakerSomBp(page);
    const component = await mount(STORY);
    await leggTilBidragspliktig(component, mottaker.ident);
    await expect(component.getByText(/har manglende eller ufullstendig relasjon/)).toBeVisible();
    await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
    await expect(component.getByText("Du må bekrefte at du har kontrollert relasjonene")).toBeVisible();
    expect(requests.update).toBeUndefined();
});

test("maskering skjuler relasjonsvarselet uten å sperre bekreftelsen", async ({ mount, page }) => {
    const { mottaker } = await mockLagretMottakerSomBp(page);
    const component = await mount(STORY);
    await leggTilBidragspliktig(component, mottaker.ident);
    await expect(component.getByText(/har manglende eller ufullstendig relasjon/)).toBeVisible();
    await page.evaluate(() =>
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "ø", ctrlKey: true, bubbles: true })),
    );
    const varsel = component.locator(".personinfo").filter({ hasText: "har manglende eller ufullstendig relasjon" });
    await expect(varsel).toHaveCSS("filter", "blur(5px)");
    const bekreft = component.getByRole("checkbox", {
        name: "Jeg har kontrollert relasjonen mellom barna og foreldrene",
    });
    await expect(bekreft).toBeEnabled();
    await bekreft.check();
    await expect(bekreft).toBeChecked();
});

test("fjerning av nylig lagt til BP etterlater ingen endringer å lagre", async ({ mount, page }) => {
    const { mottaker, requests } = await mockLagretMottakerSomBp(page);
    const component = await mount(STORY);
    await leggTilBidragspliktig(component, mottaker.ident);
    await expect(component.getByRole("button", { name: "Fjern forelder" })).toBeVisible();
    await component.getByRole("button", { name: "Fjern forelder" }).click();
    await expect(component.getByRole("button", { name: "Fjern forelder" })).toHaveCount(0);
    await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
    await expect(component.getByText("Ingen endringer å lagre.", { exact: true })).toBeVisible();
    expect(requests.update).toBeUndefined();
});

test("🔴 lagrede barn kontrolleres når bidragspliktig legges til", async ({ mount, page }) => {
    const nyBp = { ident: genererFnr(), visningsnavn: "Ny Bidragspliktig", fødselsdato: "1980-01-01" };
    const { requests } = await mockSaksrollerApi(page, {
        sak: lagSak({ roller: utenBidragspliktig }),
        personOverrides: { [nyBp.ident]: nyBp },
        foreldreTilBarn: () => [testpersoner.bidragsmottaker.ident],
    });
    const component = await mount(STORY);
    await expect(component.getByText(/manglende eller ufullstendig relasjon/)).toHaveCount(0);
    await leggTilBidragspliktig(component, nyBp.ident);
    await expect(
        component.getByText(`${testpersoner.barn.visningsnavn} har manglende eller ufullstendig relasjon`, {
            exact: false,
        }),
    ).toBeVisible();
    await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
    await expect(component.getByText("Du må bekrefte at du har kontrollert relasjonene")).toBeVisible();
    expect(requests.update).toBeUndefined();
});

test("🔴 bekreftet relasjon må bekreftes på nytt når bidragspliktig legges til", async ({ mount, page }) => {
    const nyBp = { ident: genererFnr(), visningsnavn: "Ny Bidragspliktig", fødselsdato: "1980-01-01" };
    const nyttBarn = { ident: genererFnr(), visningsnavn: "Nytt Barn", fødselsdato: "2016-05-01" };
    await mockSaksrollerApi(page, {
        sak: lagSak({ roller: utenBidragspliktig }),
        personOverrides: { [nyttBarn.ident]: nyttBarn, [nyBp.ident]: nyBp },
        foreldreTilBarn: () => [testpersoner.bidragsmottaker.ident],
    });
    const component = await mount(STORY);
    await leggTilBarn(component, nyttBarn.ident);
    const bekreft = component.getByRole("checkbox", {
        name: "Jeg har kontrollert relasjonen mellom barna og foreldrene",
    });
    await bekreft.check();
    await leggTilBidragspliktig(component, nyBp.ident);
    await expect(bekreft).not.toBeChecked();
});

test("🔴 barnet søkt opp som samhandler blir barnet selv, uten verge", async ({ mount, page }) => {
    await mockSaksrollerApi(page);
    const component = await mount(STORY);
    await expect(component.getByText(testpersoner.barn.visningsnavn, { exact: true })).toBeVisible();
    await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
    const rmValg = component.getByRole("combobox", { name: "Hvem er reell mottaker?" });
    await rmValg.selectOption("annen");
    const søk = component.getByRole("searchbox", { name: "Person- eller samhandlerident" });
    await søk.fill(testpersoner.barn.ident);
    await søk.press("Enter");

    await expect(rmValg).toHaveValue("barnet_selv");
    await expect(component.getByRole("checkbox", { name: /^Reell mottaker er verge for/ })).toHaveCount(0);
});

test("🔴 OPS: ny samhandler kan lagres uten å endre uendret RM uten mottakertype", async ({ mount, page }) => {
    const nyttBarn = { ident: genererFnr(), visningsnavn: "Nytt Barn", fødselsdato: "2016-05-01" };
    const { requests } = await mockSaksrollerApi(page, {
        sak: lagOppfostringsbidragSak(),
        personOverrides: { ...oppfostringsbidragPersoner, [nyttBarn.ident]: nyttBarn },
        foreldreTilBarn: () => [testpersoner.bidragspliktig.ident],
    });
    await page.route(/\/proxy\/bidrag-samhandler\/samhandler$/, (route) => route.fulfill({ json: samhandler }));
    const component = await mount(STORY);
    await expect(component.getByText(barnMedLagretReellMottaker.visningsnavn, { exact: true })).toBeVisible();

    await component.getByRole("button", { name: "Legg til nytt barn" }).click();
    const barnSøk = component.getByRole("searchbox", { name: "Søk etter barn" });
    await barnSøk.fill(nyttBarn.ident);
    await barnSøk.press("Enter");
    const search = component.getByRole("searchbox", { name: "Person- eller samhandlerident" });
    await search.fill(samhandler.samhandlerId);
    await search.press("Enter");
    await expect(component.getByText(samhandler.navn).first()).toBeVisible();
    await component.getByRole("button", { name: "Legg til", exact: true }).click();
    await expect(component.getByText(/manglende eller ufullstendig relasjon/)).toBeVisible();
    await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
    await expect(component.getByText("Du må bekrefte at du har kontrollert relasjonene")).toBeVisible();
    expect(requests.update).toBeUndefined();
    await component
        .getByRole("checkbox", { name: "Jeg har kontrollert relasjonen mellom barna og foreldrene" })
        .check();
    await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();

    await expect
        .poll(() => requests.update?.roller)
        .toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    fodselsnummer: barnMedLagretReellMottaker.ident,
                    type: "BA",
                    reellMottaker: { ident: lagretReellMottaker.ident, verge: true },
                }),
                expect.objectContaining({
                    fodselsnummer: nyttBarn.ident,
                    type: "BA",
                    reellMottaker: { ident: samhandler.samhandlerId, verge: false },
                }),
            ]),
        );
});

test("🔴 OPS: avviser person som endret RM og godtar registrert samhandler", async ({ mount, page }) => {
    const nyPersonMottaker = {
        ident: genererFnr(),
        visningsnavn: "Test Ny Personmottaker",
        fødselsdato: "1981-01-01",
    };
    const { requests } = await mockSaksrollerApi(page, {
        sak: lagOppfostringsbidragSak(),
        personOverrides: { ...oppfostringsbidragPersoner, [nyPersonMottaker.ident]: nyPersonMottaker },
        foreldreTilBarn: () => [testpersoner.bidragspliktig.ident],
    });
    await page.route(/\/proxy\/bidrag-samhandler\/samhandler$/, (route) => route.fulfill({ json: samhandler }));
    const component = await mount(STORY);
    await expect(component.getByText(barnMedLagretReellMottaker.visningsnavn, { exact: true })).toBeVisible();
    await component.getByRole("button", { name: "Endre reell mottaker" }).click();

    const search = component.getByRole("searchbox", { name: "Person- eller samhandlerident" });
    await search.fill(nyPersonMottaker.ident);
    await search.press("Enter");
    await expect(
        component.getByText("Velg mottakeren med samhandler-ID, ikke personident.", { exact: true }),
    ).toBeVisible();
    await component.getByRole("button", { name: "Legg til", exact: true }).click();
    await expect(component.getByText("Velg eller søk opp en reell mottaker før du legger til.")).toBeVisible();
    expect(requests.update).toBeUndefined();
    await search.fill(samhandler.samhandlerId);
    await search.press("Enter");
    await expect(component.getByText(samhandler.navn).first()).toBeVisible();
    await expect(component.getByText("Velg eller søk opp en reell mottaker før du legger til.")).toHaveCount(0);
    await component.getByRole("button", { name: "Legg til", exact: true }).click();
    await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();

    await expect
        .poll(() => requests.update?.roller)
        .toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    fodselsnummer: barnMedLagretReellMottaker.ident,
                    type: "BA",
                    reellMottaker: { ident: samhandler.samhandlerId, verge: false },
                }),
            ]),
        );
});

test("farskapssak uten barn gir advarsel i stedet for informasjon om tom liste", async ({ mount, page }) => {
    await mockSaksrollerApi(page, {
        sak: lagSak({
            arbeidsfordeling: "FRS",
            roller: [lagRolle({ fodselsnummer: testpersoner.bidragsmottaker.ident, type: "BM", rolleType: "BM" })],
        }),
    });
    const component = await mount(STORY);

    await expect(component.getByText("Saken har ingen barn.")).toBeVisible();
    await expect(component.getByText("Ingen barn registrert i saken ennå")).toHaveCount(0);
});

test("flere barn i farskap gir advarsel, men stopper ikke lagring", async ({ mount, page }) => {
    const { requests } = await mockSaksrollerApi(page, {
        sak: lagSak({
            arbeidsfordeling: "FRS",
            roller: [
                lagRolle({ fodselsnummer: testpersoner.bidragsmottaker.ident, type: "BM", rolleType: "BM" }),
                lagRolle({ fodselsnummer: testpersoner.bidragspliktig.ident, type: "BP", rolleType: "BP" }),
                lagRolle({ fodselsnummer: testpersoner.barn.ident, type: "BA", rolleType: "BA" }),
                lagRolle({ fodselsnummer: genererFnr(), type: "BA", rolleType: "BA", objektnummer: "2" }),
            ],
        }),
    });
    const component = await mount(STORY);

    await expect(component.getByText("Farskap", { exact: true })).toBeVisible();
    await expect(component.getByText("En farskapssak bør bare gjelde ett barn.")).toBeVisible();
    await component.getByRole("button", { name: "Legg til reell mottaker" }).first().click();
    await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("barnet_selv");
    await component.getByRole("button", { name: "Legg til", exact: true }).click();
    await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();

    await expect.poll(() => requests.update?.roller).toHaveLength(4);
    await expect(component.getByText("En farskapssak kan bare gjelde ett barn.")).toHaveCount(0);
});

test("🔴 lagret barn med annen forelder stopper lagring ved endring av reell mottaker", async ({ mount, page }) => {
    const annenForelderIdent = genererFnr();
    const { requests } = await mockSaksrollerApi(page, {
        foreldreTilBarn: () => [testpersoner.bidragsmottaker.ident, annenForelderIdent],
    });
    const component = await mount(STORY);

    await expect(component.getByText(/har en annen forelder i Folkeregisteret.*Saken kan ikke lagres/)).toBeVisible();
    await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
    await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("barnet_selv");
    await component.getByRole("button", { name: "Legg til", exact: true }).click();
    await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();

    expect(requests.update).toBeUndefined();
});

test("🔴 nytt barn med annen forelder i Folkeregisteret stopper lagring", async ({ mount, page }) => {
    const nyttBarn = { ident: genererFnr(), visningsnavn: "Nytt Barn", fødselsdato: "2016-05-01" };
    const annenForelderIdent = genererFnr();
    const { requests } = await mockSaksrollerApi(page, {
        personOverrides: { [nyttBarn.ident]: nyttBarn },
        foreldreTilBarn: (ident) =>
            ident === nyttBarn.ident
                ? [testpersoner.bidragsmottaker.ident, annenForelderIdent]
                : [testpersoner.bidragsmottaker.ident, testpersoner.bidragspliktig.ident],
    });
    const component = await mount(STORY);
    await leggTilBarn(component, nyttBarn.ident);

    await expect(
        component.getByText(/Nytt Barn har en annen forelder i Folkeregisteret.*Saken kan ikke lagres/),
    ).toBeVisible();
    await expect(component.getByText(/manglende eller ufullstendig relasjon/)).toHaveCount(0);
    await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
    await expect(component.getByTestId("lagringsfeil")).toBeFocused();
    expect(requests.update).toBeUndefined();
});

test("🔴 annen forelder må bekreftes før lagring når flagget tillater det", async ({ mount, page }) => {
    const nyttBarn = { ident: genererFnr(), visningsnavn: "Nytt Barn", fødselsdato: "2016-05-01" };
    const annenForelderIdent = genererFnr();
    const { requests } = await mockSaksrollerApi(page, {
        personOverrides: { [nyttBarn.ident]: nyttBarn },
        foreldreTilBarn: (ident) =>
            ident === nyttBarn.ident
                ? [testpersoner.bidragsmottaker.ident, annenForelderIdent]
                : [testpersoner.bidragsmottaker.ident, testpersoner.bidragspliktig.ident],
    });
    const component = await mount("rollebilde/SaksrollerVisning/AnnenForelderTillatt");
    await leggTilBarn(component, nyttBarn.ident);

    await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
    await expect(component.getByText("Du må bekrefte at du har kontrollert foreldrene")).toBeVisible();
    expect(requests.update).toBeUndefined();

    await component.getByRole("checkbox", { name: "Jeg har kontrollert at foreldrene er riktige" }).check();
    await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
    await expect.poll(() => requests.update).toBeTruthy();
});

test("🔴 lagret barn med ufullstendig relasjon krever ikke ny bekreftelse", async ({ mount, page }) => {
    const { requests } = await mockSaksrollerApi(page, {
        foreldreTilBarn: () => [testpersoner.bidragsmottaker.ident],
    });
    const component = await mount(STORY);
    await expect(component.getByText(testpersoner.barn.visningsnavn, { exact: true })).toBeVisible();
    await component.getByRole("button", { name: "Legg til reell mottaker" }).click();
    await component.getByRole("combobox", { name: "Hvem er reell mottaker?" }).selectOption("barnet_selv");
    await component.getByRole("button", { name: "Legg til", exact: true }).click();

    await expect(component.getByText(/manglende eller ufullstendig relasjon/)).toHaveCount(0);
    await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
    await expect.poll(() => requests.update).toBeTruthy();
});

test("🔴 nytt barn med ufullstendig relasjon må bekreftes før lagring", async ({ mount, page }) => {
    const nyttBarn = { ident: genererFnr(), visningsnavn: "Nytt Barn", fødselsdato: "2016-05-01" };
    const { requests } = await mockSaksrollerApi(page, {
        personOverrides: { [nyttBarn.ident]: nyttBarn },
        foreldreTilBarn: (ident) =>
            ident === nyttBarn.ident
                ? [testpersoner.bidragsmottaker.ident]
                : [testpersoner.bidragsmottaker.ident, testpersoner.bidragspliktig.ident],
    });
    const component = await mount(STORY);
    await leggTilBarn(component, nyttBarn.ident);

    await expect(component.getByText(/Nytt Barn har manglende eller ufullstendig relasjon/)).toBeVisible();
    await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
    await expect(component.getByText("Du må bekrefte at du har kontrollert relasjonene")).toBeVisible();
    expect(requests.update).toBeUndefined();

    await component
        .getByRole("checkbox", { name: "Jeg har kontrollert relasjonen mellom barna og foreldrene" })
        .check();
    await component.getByRole("button", { name: /lagre/i }).filter({ hasNotText: "og" }).click();
    await expect.poll(() => requests.update).toBeTruthy();
});

test("går til eksisterende sak uten å sende oppdatering når det ikke finnes endringer", async ({ mount, page }) => {
    const { requests } = await mockSaksrollerApi(page);
    const component = await mount(STORY);

    await component.getByRole("button", { name: "Lagre og gå til sak" }).click();

    await expect.poll(() => new URL(page.url()).pathname).toBe("/bisys/sak");
    await expect.poll(() => new URL(page.url()).searchParams.get("saksnr")).toBe("2024/1");
    expect(requests.update).toBeUndefined();
});

test("går ikke til sak med en åpen og ubekreftet redigering", async ({ mount, page }) => {
    const roller = [
        lagRolle({ fodselsnummer: testpersoner.bidragsmottaker.ident, type: "BM", rolleType: "BM" }),
        lagRolle({ fodselsnummer: testpersoner.barn.ident, type: "BA", rolleType: "BA" }),
    ];
    const { requests } = await mockSaksrollerApi(page, { sak: lagSak({ roller }) });
    const component = await mount("rollebilde/SaksrollerVisning/MedInlineRedigering");
    await component.getByRole("button", { name: "Legg til person" }).click();
    const søk = component.getByRole("searchbox", { name: "Søk etter bidragspliktig" });
    await søk.fill(genererFnr());

    await component.getByRole("button", { name: "Lagre og gå til sak" }).click();

    await expect(søk).toBeVisible();
    await expect(component.getByTestId("lagringsfeil")).toHaveText(/Fullfør eller avbryt redigeringen/);
    await expect(component.getByTestId("lagringsfeil")).toHaveAttribute("data-color", "warning");
    await expect(component.getByTestId("lagringsfeil")).toBeFocused();
    expect(new URL(page.url()).pathname).not.toBe("/bisys/sak");
    expect(requests.update).toBeUndefined();
});

test("går ikke til ny søknad med en åpen og ubekreftet redigering", async ({ mount, page }) => {
    const roller = [
        lagRolle({ fodselsnummer: testpersoner.bidragsmottaker.ident, type: "BM", rolleType: "BM" }),
        lagRolle({ fodselsnummer: testpersoner.barn.ident, type: "BA", rolleType: "BA" }),
    ];
    const { requests } = await mockSaksrollerApi(page, { sak: lagSak({ roller }) });
    const component = await mount("rollebilde/SaksrollerVisning/MedInlineRedigering");
    await component.getByRole("button", { name: "Legg til person" }).click();
    const søk = component.getByRole("searchbox", { name: "Søk etter bidragspliktig" });
    await søk.fill(genererFnr());

    await component.getByRole("button", { name: "Lagre og ny søknad" }).click();

    await expect(søk).toBeVisible();
    await expect(component.getByTestId("lagringsfeil")).toHaveText(/Fullfør eller avbryt redigeringen/);
    await expect(component.getByTestId("lagringsfeil")).toHaveAttribute("data-color", "warning");
    await expect(component.getByTestId("lagringsfeil")).toBeFocused();
    expect(new URL(page.url()).pathname).not.toBe("/bisys/soknad");
    expect(requests.update).toBeUndefined();
});

test("går til ny søknad uten å sende oppdatering når det ikke finnes endringer", async ({ mount, page }) => {
    const { requests } = await mockSaksrollerApi(page);
    const component = await mount(STORY);

    await component.getByRole("button", { name: "Lagre og ny søknad" }).click();

    await expect.poll(() => new URL(page.url()).pathname).toBe("/bisys/soknad");
    await expect.poll(() => new URL(page.url()).searchParams.get("saksnr")).toBe("2024/1");
    expect(requests.update).toBeUndefined();
});
