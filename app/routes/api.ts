import { cloudflareContext } from "../cloudflare-context";
import { handleApi } from "../server/api/handler";
import type { Route } from "./+types/api";

export function loader({ request, context }: Route.LoaderArgs) {
  return handleApi(request, context.get(cloudflareContext).env);
}

export function action({ request, context }: Route.ActionArgs) {
  return handleApi(request, context.get(cloudflareContext).env);
}
