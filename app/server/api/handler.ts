// Exchange API entry (SPEC B-3). T11 replaces the body and keeps the signature.
// Mounted at /api/* by app/routes/api.ts, so "POST /packs/compile" is "/api/packs/compile".
export async function handleApi(request: Request, _env: unknown): Promise<Response> {
  return Response.json({ error: "not_found", path: new URL(request.url).pathname }, { status: 404 });
}
