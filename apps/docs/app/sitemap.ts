import type { MetadataRoute } from "next";
import { baseURL } from "@/lib/metadata";
import { blogSource, source } from "@/lib/source";

export const revalidate = false;

const url = (path: string): string => new URL(path, baseURL).href;

const sitemap = (): MetadataRoute.Sitemap => {
	const docsSiteMap = source.getPages().map(
		(page) =>
			({
				changeFrequency: "weekly",
				lastModified: page.data.lastModified?.toISOString(),
				priority: 0.5,
				url: url(page.url),
			}) satisfies MetadataRoute.Sitemap[number]
	);

	const blogSiteMap = blogSource.getPages().map(
		(page) =>
			({
				changeFrequency: "yearly",
				lastModified: new Date(page.data.date).toISOString(),
				priority: 0.5,
				url: url(page.url),
			}) satisfies MetadataRoute.Sitemap[number]
	);

	return [
		{
			changeFrequency: "monthly",
			priority: 1,
			url: url("/"),
		},
		{
			changeFrequency: "monthly",
			priority: 0.8,
			url: url("/docs"),
		},

		{
			changeFrequency: "monthly",
			priority: 0.5,
			url: url("/blog"),
		},

		...docsSiteMap,
		...blogSiteMap,
	];
};

export default sitemap;
