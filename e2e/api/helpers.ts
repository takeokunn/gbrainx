// Placeholder for level-B API E2E (SPEC B-3): shared helpers go here once the API exists.
import type { APIRequestContext } from "@playwright/test";

export async function getJson(request: APIRequestContext, path: string): Promise<unknown> {
	const response = await request.get(path);
	if (!response.ok()) throw new Error(`GET ${path} -> ${response.status()}`);
	return response.json();
}
