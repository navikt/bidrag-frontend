import type { BehandlingDtoV2 } from "@bidrag/api/BidragBehandlingApiV1";

// Begrunnelsene for virkningstidspunkt lagres for seg. De beholdes fra cachen når et svar oppdaterer behandlingen, slik at et eldre svar
// ikke erstatter en nyere begrunnelse.
export const medBegrunnelserFraCache = (
    currentData: BehandlingDtoV2 | undefined,
    response: BehandlingDtoV2,
): BehandlingDtoV2 => ({
    ...currentData,
    ...response,
    virkningstidspunktV3: {
        ...response.virkningstidspunktV3,
        barn: response.virkningstidspunktV3.barn.map((barn) => {
            const currentBarn = currentData?.virkningstidspunktV3?.barn.find(({ rolle }) => rolle.id === barn.rolle.id);
            return {
                ...barn,
                begrunnelse: currentBarn?.begrunnelse,
                begrunnelseVurderingAvSkolegang: currentBarn?.begrunnelseVurderingAvSkolegang,
            };
        }),
    },
});
