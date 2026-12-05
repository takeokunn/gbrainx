import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Welcome } from "./welcome";

it("renders the message from the loader", () => {
  const html = renderToStaticMarkup(<Welcome message="Hello from Cloudflare" />);
  expect(html).toContain("Hello from Cloudflare");
});
