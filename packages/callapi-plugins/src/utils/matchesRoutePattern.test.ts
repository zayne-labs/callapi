import { afterEach, expect, test, vi } from "vitest";
import { matchesRoutePattern } from "./matchesRoutePattern";

afterEach(() => {
	vi.unstubAllGlobals();
});

test("matchesRoutePattern - returns false outside the browser", () => {
	expect(matchesRoutePattern("/**")).toBe(false);
});

test("matchesRoutePattern - exact routes match only the same pathname", () => {
	vi.stubGlobal("location", { pathname: "/dashboard" });

	expect(matchesRoutePattern("/dashboard")).toBe(true);
	expect(matchesRoutePattern("/dash")).toBe(false);
	expect(matchesRoutePattern("/board")).toBe(false);
});

test("matchesRoutePattern - catch-all routes match the base route and nested routes", () => {
	vi.stubGlobal("location", { pathname: "/dashboard/settings/profile" });

	expect(matchesRoutePattern("/dashboard/**")).toBe(true);
	expect(matchesRoutePattern("/dashboard/settings/**")).toBe(true);
	expect(matchesRoutePattern("/dash/**")).toBe(false);
	expect(matchesRoutePattern("/**")).toBe(true);

	vi.stubGlobal("location", { pathname: "/dashboard" });

	expect(matchesRoutePattern("/dashboard/**")).toBe(true);
});
