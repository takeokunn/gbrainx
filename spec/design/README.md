# Screen index

The HTML in `spec/design/` is the source of truth for appearance; `spec/SPEC.md` is the source of truth for behavior. Text dictionaries are in `spec/data/i18n.*.json`.

| File | Screen | Implementation |
| --- | --- | --- |
| `demo.dc.html` | Three `/demo` screens: factory, Claude Code, and revenue (SPEC A-1–A-3) | `app/routes/demo.tsx`, `app/demo/` |
| `lp.dc.html` | `/` LP (SPEC A-5) | `app/routes/home.tsx`, `app/lp/` |
| `lp-sell.dc.html` | `/sell` LP for sellers (SPEC A-6) | `app/routes/sell.tsx`, `app/sell/` |
| `pitch/*.dc.html` | Presentation boards (overview, overall flow, screen specifications, highlights, and research on existing services) | Not implemented |

## Reading `*.dc.html`

These files use a design tool template format and do not run in a browser on their own. Read them as follows instead of copying them.

- Appearance: reproduce each element’s inline styles (color, spacing, rounded corners, and font size).
- `{{t.xxx}}`: a text dictionary key.
- `<sc-if value="{{cond}}">`: conditional display. `<sc-for list="{{items}}">`: repetition.
- `renderVals()`, `_compile()`, and `_play()` in the final `<script type="text/x-dc">`: reference implementations for state calculation and timing. They match the table in SPEC A-3.
- `href="Main.dc.html"`, `"LP.dc.html"`, and `"LPSell.dc.html"` link to `/demo`, `/`, and `/sell`, respectively.
- For MCP commands, use the actual package name.
