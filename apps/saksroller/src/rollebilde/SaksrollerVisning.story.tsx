import { SaksrollerStoryRouter } from "../../playwright/saksroller/StoryRouter.tsx";
import { RedigeringsvisningProvider } from "../felles/RedigeringsRamme.tsx";
import { ANNEN_FORELDER_FLAGG } from "../felles/relasjon/useRelasjonsregler.ts";
import SaksrollerVisning from "./SaksrollerVisning.tsx";

export const Standard = () => <SaksrollerStoryRouter content={<SaksrollerVisning saksnummer="2024/1" />} />;

export const MedInlineRedigering = () => (
    <SaksrollerStoryRouter
        content={
            <RedigeringsvisningProvider>
                <SaksrollerVisning saksnummer="2024/1" />
            </RedigeringsvisningProvider>
        }
    />
);

export const AnnenForelderTillatt = () => (
    <SaksrollerStoryRouter content={<SaksrollerVisning saksnummer="2024/1" />} flagg={[ANNEN_FORELDER_FLAGG]} />
);
