import {
  type DiscoveryRequest,
  type DiscoveryResponse,
  discoveryResponseSchema,
} from "@english-learning/shared";
import { apiJsonBody } from "@/lib/api";

/** POST /api/discovery/cards — five ephemeral cards for a type and topic. */
export async function generateDiscoveryCards(
  input: DiscoveryRequest,
  token: string | null,
): Promise<DiscoveryResponse> {
  return apiJsonBody(
    "/api/discovery/cards",
    token,
    "POST",
    input,
    discoveryResponseSchema,
  );
}
