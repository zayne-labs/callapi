import type { Middleware } from "../middlewares";
import type { CallApiPlugin } from "../plugins";
import type { CallApiContext } from "./callapi-context";

export type DefaultDataType = unknown;

export type DefaultPluginArray = CallApiPlugin[];

export type DefaultMiddlewareArray<TCallApiContext extends CallApiContext = DefaultCallApiContext> = Array<
	Middleware<TCallApiContext>
>;

// == `Middleware[]` here would make inline base middlewares lose their plugin options
export type DefaultBaseMiddlewareArray = unknown[];

export type DefaultThrowOnError = boolean;

export type DefaultMetaObject = Record<string, unknown>;

export type DefaultInferredExtraOptions = unknown;

export type DefaultCallApiContext = Omit<CallApiContext, "Meta">;
