import { callApi } from "@zayne-labs/callapi";
import { Image } from "fumadocs-core/framework";
import { GithubInfo } from "fumadocs-ui/components/github-info";
import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";
import type { DocsLayoutProps } from "fumadocs-ui/layouts/spacious";
import { NewspaperIcon, TagIcon } from "lucide-react";
import { z } from "zod";
import { IconBox, NavLinkEphemeral } from "@/components/common";
import { Button } from "@/components/ui/button";
import { source } from "@/lib/source";
import logo from "@/public/logo.png";
import { packageName, packageScope, repoName, repoOwner } from "./github";

/**
 * Shared layout configurations
 */

const getBaseOptions = () => {
	return {
		githubUrl: `https://github.com/${repoOwner}/${repoName}`,

		nav: {
			title: (
				<div className="flex items-center gap-3">
					<Image
						alt="CallApi"
						src={logo}
						width={18}
						height={18}
						className="size-4.5 rounded-[5px]"
						aria-label="CallApi"
					/>
					<p className="text-base font-medium tracking-tight in-[header]:text-[15px]">CallApi</p>
				</div>
			),

			url: "/docs",
		},
	} satisfies BaseLayoutProps;
};

export const getBlogOptions = () => {
	const baseOptions = getBaseOptions();

	return {
		...baseOptions,

		links: [
			{ active: "nested-url", text: "Docs", url: "/docs" },
			{ active: "nested-url", text: "Blog", url: "/blog" },
		],

		nav: {
			...baseOptions.nav,
			url: "/",
		},
	} satisfies BaseLayoutProps;
};

export const getDocsOptions = () => {
	const npmDataPromise = callApi(`https://registry.npmjs.org/${packageScope}/${packageName}/latest`, {
		extraFetchOptions: { next: { revalidate: 60 } },
		schema: { data: z.object({ version: z.string() }) },
	});

	const descriptionPromise = npmDataPromise.then((result) => `v${result.data?.version ?? "x.x.x"}`);

	const baseOptions = getBaseOptions();

	return {
		links: [
			{
				icon: <NewspaperIcon />,
				text: "Blog",
				url: "/blog",
			},

			{
				children: (
					<NavLinkEphemeral href="/llms-full.txt">
						<Button theme="link" className="text-xs">
							<span className="size-4.5">
								<IconBox icon="material-symbols:robot-2-outline-rounded" className="size-full" />
							</span>
							LLMs.txt
						</Button>
					</NavLinkEphemeral>
				),
				type: "custom",
			},

			{
				children: <GithubInfo owner={repoOwner} repo={repoName} />,
				type: "custom",
			},
		],

		nav: {
			...baseOptions.nav,
			url: "/",
		},

		tabs: [
			{
				description: descriptionPromise,
				icon: (
					<span className="flex size-full items-center justify-center rounded-lg max-md:border max-md:bg-fd-primary/10 max-md:p-1.5">
						<TagIcon className="size-full text-fd-primary" />
					</span>
				),
				title: "Latest",
				url: "/docs",
			},
		],

		tree: source.getPageTree(),
	} satisfies DocsLayoutProps;
};
