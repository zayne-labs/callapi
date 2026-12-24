/**
 * @description Fills in the keys that a plugin context leaves out with the ones from the default context
 */
export type ResolvePluginContext<TDefaultContext, TContext> = Omit<
	Required<TDefaultContext>,
	keyof TContext
>
	& Required<TContext>;
