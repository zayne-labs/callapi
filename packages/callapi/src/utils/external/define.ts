import { fallBackRouteSchemaKey } from "../../constants";
import type { Middleware } from "../../middlewares";
import type { CallApiPlugin } from "../../plugins";
import type { CallApiContext, ContextTag } from "../../types/callapi-context";
import type { DefaultCallApiContext } from "../../types/default-types";
import type { BaseCallApiConfig, CallApiConfig } from "../../types/options-types";
import type { NonNullableUnknown, Satisfies, Writeable } from "../../types/type-helpers";
import type {
	BaseCallApiSchemaAndConfig,
	BaseCallApiSchemaRoutes,
	CallApiSchema,
	CallApiSchemaConfig,
} from "../../validation";

export const defineSchema = <
	const TBaseSchemaRoutes extends BaseCallApiSchemaRoutes,
	const TSchemaConfig extends CallApiSchemaConfig,
>(
	routes: TBaseSchemaRoutes,
	config?: Satisfies<TSchemaConfig, CallApiSchemaConfig>
) => {
	return {
		routes: defineSchemaRoutes(routes),
		// eslint-disable-next-line perfectionist/sort-objects -- I need routes to be first
		config: defineSchemaConfig(config as NonNullable<typeof config>),
	} satisfies BaseCallApiSchemaAndConfig;
};

export const defineSchemaRoutes = <const TSchemaRoutes extends BaseCallApiSchemaRoutes>(
	routes: TSchemaRoutes
) => {
	return routes as Writeable<typeof routes, "deep">;
};

export const defineMainSchema = <const TSchema extends CallApiSchema>(
	mainSchema: Satisfies<TSchema, CallApiSchema>
) => {
	return mainSchema as Writeable<typeof mainSchema, "deep">;
};

export const defineSchemaConfig = <const TSchemaConfig extends CallApiSchemaConfig>(
	config: Satisfies<TSchemaConfig, CallApiSchemaConfig>
) => {
	return config as Writeable<typeof config, "deep">;
};

export const definePluginWithContext = <
	const TCallApiContext extends CallApiContext = NonNullableUnknown,
>() => {
	return <const TPlugin extends CallApiPlugin<TCallApiContext>>(plugin: TPlugin) =>
		plugin as NonNullableUnknown extends TCallApiContext ? Writeable<TPlugin, "deep">
		:	ContextTag<Writeable<TPlugin, "deep">, TCallApiContext>;
};

export const definePlugin = <const TPlugin extends CallApiPlugin<NonNullableUnknown>>(plugin: TPlugin) =>
	plugin as Writeable<TPlugin, "deep">;

export const defineMiddlewareWithContext = <TCallApiContext extends CallApiContext>() => {
	return (middleware: Middleware<TCallApiContext>) =>
		middleware as ContextTag<Middleware<TCallApiContext>, TCallApiContext>;
};

export const defineMiddleware = <TCallApiContext extends CallApiContext = DefaultCallApiContext>(
	middleware: Middleware<TCallApiContext>
) => middleware;

export const defineBaseConfig = <const TBaseConfig extends BaseCallApiConfig>(
	baseConfig: Satisfies<TBaseConfig, BaseCallApiConfig>
) => {
	return baseConfig as Writeable<typeof baseConfig, "deep">;
};

export const defineInstanceConfig = <const TInstanceConfig extends CallApiConfig>(
	config: TInstanceConfig
) => {
	return config as Writeable<typeof config, "deep">;
};

export const defineFallbackRouteSchema = <const TSchema extends CallApiSchema>(schema: TSchema) => {
	return defineSchemaRoutes({
		[fallBackRouteSchemaKey]: schema,
	});
};
