import { getPublicPeachConfig, type PeachEnv } from "../../lib/peachBackend";

export async function onRequestGet(context: { env: PeachEnv }): Promise<Response> {
  return Response.json(getPublicPeachConfig(context.env), {
    headers: { "Cache-Control": "no-store" },
  });
}
