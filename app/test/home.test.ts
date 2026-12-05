import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "../app/routes/home";

describe("Home", () => {
	it("renders exactly one h1 reading 'c0mpiled15 dry-run'", () => {
		const html = renderToString(createElement(Home));
		const h1s = html.match(/<h1[^>]*>(.*?)<\/h1>/g) ?? [];
		expect(h1s).toEqual(["<h1>c0mpiled15 dry-run</h1>"]);
	});
});
