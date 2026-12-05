import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
	index("routes/home.tsx"),
	route("demo", "routes/demo.tsx"),
	route("sell", "routes/sell.tsx"),
	route("health", "routes/health.ts"),
	route("api/*", "routes/api.ts"),
] satisfies RouteConfig;
