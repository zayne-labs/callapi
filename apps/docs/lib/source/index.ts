import { loader, type InferPageType } from "fumadocs-core/source";
import { lucideIconsPlugin } from "fumadocs-core/source/lucide-icons";
import { metaSchema, pageSchema } from "fumadocs-core/source/schema";
import { defineCollections, defineDocs } from "fumadocs-mdx/macro";
import type { RemarkAutoTypeTableOptions } from "fumadocs-typescript";
import { z } from "zod";
import { highlighter } from "../highlighter";

export const docs = defineDocs({
	dir: "content/docs",

	docs: {
		async: true,
		compiler: "satteri",

		lastModified: true,

		postprocess: {
			extractLinkReferences: true,
			includeProcessedMarkdown: true,
		},

		satteriOptions: async () => {
			const [
				{ defaultTwoslashOptions },
				{ rehypeCodeDefaultOptions },
				{ rehypeCodeFromHighlighter },
				{ transformerTwoslash },
				{ createFileSystemGeneratorCache, createGenerator },
				{ createFileSystemTypesCache },
				{ remarkAutoTypeTable },
			] = await Promise.all([
				import("@shikijs/twoslash"),
				import("fumadocs-core/mdx-plugins/rehype-code.core"),
				import("@fumadocs/satteri/rehype-code"),
				import("fumadocs-twoslash"),
				import("fumadocs-typescript"),
				import("fumadocs-twoslash/cache-fs"),
				import("@fumadocs/satteri/remark-auto-type-table"),
			]);

			const typeTableGenerator = createGenerator({
				cache: createFileSystemGeneratorCache(".next/cache/fumadocs-typescript"),
			});

			const typeTableOptions: RemarkAutoTypeTableOptions = {
				generator: typeTableGenerator,
				highlighter,
			};

			const defaultTwoSlashOptions = defaultTwoslashOptions();

			return {
				hastPlugins: [
					rehypeCodeFromHighlighter(({ transformers }) => highlighter.override({ transformers }), {
						inline: "tailing-curly-colon",
						transformers: [
							...(rehypeCodeDefaultOptions().transformers ?? []),
							transformerTwoslash({
								twoslashOptions: {
									// == Spreading default twoslash options from shiki cuz it contains the support for annotation tags like `@annotate`.
									...defaultTwoSlashOptions,
									compilerOptions: {
										noErrorTruncation: true,
										types: ["node"],
									},
								},
								typesCache: createFileSystemTypesCache(),
							}),
						],
					}),
				],

				mdastPlugins: (plugins) => [remarkAutoTypeTable(typeTableOptions), ...plugins],

				rehypeCodeOptions: false,

				remarkCodeTabOptions: {
					parseMdx: true,
				},

				remarkNpmOptions: {
					persist: {
						id: "package-manager",
					},
				},
			};
		},

		schema: pageSchema,
	},

	meta: {
		schema: metaSchema,
	},
});

export const source = loader({
	baseUrl: "/docs",
	plugins: [lucideIconsPlugin()],
	source: docs.toFumadocsSource(),
});

export type Page = InferPageType<typeof source>;

const blogPosts = defineCollections({
	async: true,
	compiler: "satteri",
	dir: "content/blog",

	satteriOptions: async () => {
		const [{ rehypeCodeDefaultOptions }, { rehypeCodeFromHighlighter }] = await Promise.all([
			import("fumadocs-core/mdx-plugins/rehype-code.core"),
			import("@fumadocs/satteri/rehype-code"),
		]);

		return {
			hastPlugins: [
				rehypeCodeFromHighlighter(({ transformers }) => highlighter.override({ transformers }), {
					inline: "tailing-curly-colon",
					transformers: rehypeCodeDefaultOptions().transformers,
				}),
			],

			rehypeCodeOptions: false as const,
		};
	},

	schema: pageSchema.extend({
		author: z.string(),
		date: z.iso.date().or(z.date()),
	}),

	type: "doc",
});

export const blogSource = loader({
	baseUrl: "/blog",
	source: blogPosts.toFumadocsSource(),
});

export const getBlogPosts = () => {
	return blogSource
		.getPages()
		.toSorted((a, b) => new Date(b.data.date).getTime() - new Date(a.data.date).getTime());
};
