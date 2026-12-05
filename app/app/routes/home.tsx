import type { Route } from "./+types/home";

export function meta({}: Route.MetaArgs) {
	return [{ title: "c0mpiled15 dry-run" }];
}

export default function Home() {
	return (
		<main>
			<h1>c0mpiled15 dry-run</h1>
		</main>
	);
}
