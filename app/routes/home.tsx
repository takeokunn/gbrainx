import type { Route } from "./+types/home";
import { cloudflareContext } from "../cloudflare-context";
import { Welcome } from "../welcome/welcome";

export function meta() {
	return [
		{ title: "c0mpiled15 factory trial run" },
		{ name: "description", content: "A trial run of the spec-to-URL factory loop." },
	];
}

export function loader({ context }: Route.LoaderArgs) {
	return { message: context.get(cloudflareContext).env.VALUE_FROM_CLOUDFLARE };
}

export default function Home({ loaderData }: Route.ComponentProps) {
	return (
		<>
			<h1>c0mpiled15 factory trial run</h1>
			<p>This page was changed by lane 1 during the factory trial run.</p>
			<Welcome message={loaderData.message} />
		</>
	);
}
