import {
  D1PeachStore,
  LiveKeygenAdminGateway,
  ResendEmailGateway,
  type CloudflarePeachEnv,
} from "../../lib/cloudflareAdapters";
import {
  deactivateCustomerDevice,
  requestManageLink,
  resolveManageSession,
} from "../../lib/peachBackend";

export async function onRequestPost(context: {
  request: Request;
  env: CloudflarePeachEnv;
}): Promise<Response> {
  if (!context.env.PEACH_DB || !context.env.EMAIL_API_KEY || !context.env.EMAIL_FROM) {
    return Response.json({ error: "License management not configured." }, { status: 503 });
  }
  const body = (await context.request.json()) as { email?: string };
  const store = new D1PeachStore(context.env.PEACH_DB);
  const mailer = new ResendEmailGateway(context.env.EMAIL_API_KEY, context.env.EMAIL_FROM);
  return Response.json(await requestManageLink(context.env, store, mailer, body.email ?? ""));
}

export async function onRequestGet(context: {
  request: Request;
  env: CloudflarePeachEnv;
}): Promise<Response> {
  if (
    !context.env.PEACH_DB ||
    !context.env.KEYGEN_ACCOUNT_ID ||
    !context.env.KEYGEN_ADMIN_TOKEN ||
    !context.env.KEYGEN_PEACH_POLICY_ID
  ) {
    return Response.json({ error: "License management not configured." }, { status: 503 });
  }
  const url = new URL(context.request.url);
  const token = url.searchParams.get("token") ?? "";
  const store = new D1PeachStore(context.env.PEACH_DB);
  const keygen = new LiveKeygenAdminGateway(
    context.env.KEYGEN_ACCOUNT_ID,
    context.env.KEYGEN_ADMIN_TOKEN,
    context.env.KEYGEN_PEACH_POLICY_ID,
  );
  const session = await resolveManageSession(store, keygen, token);
  if (!session) {
    return Response.json({ error: "Invalid or expired management link." }, { status: 401 });
  }
  return Response.json(session);
}

export async function onRequestDelete(context: {
  request: Request;
  env: CloudflarePeachEnv;
}): Promise<Response> {
  if (
    !context.env.PEACH_DB ||
    !context.env.KEYGEN_ACCOUNT_ID ||
    !context.env.KEYGEN_ADMIN_TOKEN ||
    !context.env.KEYGEN_PEACH_POLICY_ID
  ) {
    return Response.json({ error: "License management not configured." }, { status: 503 });
  }
  const body = (await context.request.json()) as { token?: string; machineId?: string };
  const store = new D1PeachStore(context.env.PEACH_DB);
  const keygen = new LiveKeygenAdminGateway(
    context.env.KEYGEN_ACCOUNT_ID,
    context.env.KEYGEN_ADMIN_TOKEN,
    context.env.KEYGEN_PEACH_POLICY_ID,
  );
  const res = await deactivateCustomerDevice(
    store,
    keygen,
    body.token ?? "",
    body.machineId ?? "",
  );
  if (!res.ok) {
    return Response.json({ error: "Invalid or expired management link." }, { status: 401 });
  }
  return Response.json(res);
}
