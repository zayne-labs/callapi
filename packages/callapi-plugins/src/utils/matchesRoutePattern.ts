export type RoutePattern<TRoute extends `/${string}` = `/${string}`> = `${string}/**` | TRoute;

/**
 * @description Checks whether the current page pathname matches a route pattern.
 * `/dashboard/**` matches `/dashboard` and anything nested under it. Always `false` outside the browser.
 *
 * Exported for tests
 * @internal
 */
export const matchesRoutePattern = (pattern: RoutePattern) => {
	if (!("location" in globalThis)) {
		return false;
	}

	const pathname = globalThis.location.pathname;

	if (pattern.endsWith("/**")) {
		const baseRoute = pattern.slice(0, -3);

		return pathname === baseRoute || pathname.startsWith(`${baseRoute}/`);
	}

	return pathname === pattern;
};

export const matchesSomeRoutePattern = (patterns: RoutePattern[] | undefined) => {
	return Boolean(patterns?.some((pattern) => matchesRoutePattern(pattern)));
};
