import { PathUtils } from "fumadocs-core/source";
import * as Twoslash from "fumadocs-twoslash/ui";
import {
	DocsBody,
	DocsDescription,
	DocsPage,
	DocsTitle,
	PageLastUpdate,
} from "fumadocs-ui/layouts/spacious/page";
import type { Metadata } from "next";
import { AIToolCard } from "@/components/ai/ai-tool-card";
import {
	MarkdownCopyButton,
	MarkdownURLCopyButton,
	ViewOptionsPopover,
} from "@/components/ai/page-actions";
import { DocsNotFound } from "@/components/common/DocsNotFound";
import { EditOnGithub } from "@/components/common/EditOnGithub";
import { getMDXComponents } from "@/components/common/MdxComponents";
import { NavLink } from "@/components/common/NavLink";
import { HoverCard } from "@/components/ui";
import { repoName, repoOwner } from "@/lib/github";
import { createMetadata, defaultDescription, defaultDocsTitle, getPageImage } from "@/lib/metadata";
import { source } from "@/lib/source";

export const revalidate = false;
async function Page({ params }: PageProps<"/docs/[[...slug]]">) {
	const { slug } = await params;

	const page = source.getPage(slug);

	if (!page) {
		return <DocsNotFound slug={slug ?? []} />;
	}

	const { lastModified } = page.data;
	const { body: MDX, toc } = await page.data.load();

	const githubURL = `https://github.com/${repoOwner}/${repoName}/blob/main/apps/docs/content/docs/${page.path}`;
	const markdownURL = `${page.url}.mdx`;

	return (
		<DocsPage
			toc={toc}
			tableOfContent={{
				footer: <AIToolCard />,
				style: "clerk",
			}}
			full={page.data.full}
		>
			<DocsTitle>{page.data.title}</DocsTitle>
			<DocsDescription className="mb-0">{page.data.description}</DocsDescription>

			<div className="flex flex-row items-center gap-2 border-b pt-2 pb-6">
				<MarkdownCopyButton markdownURL={markdownURL} />
				<MarkdownURLCopyButton markdownURL={markdownURL} />
				<ViewOptionsPopover markdownURL={markdownURL} githubURL={githubURL} />
			</div>

			<DocsBody>
				<MDX
					components={getMDXComponents({
						...Twoslash,
						a: (innerProps) => {
							const { children, href, ...restOfProps } = innerProps;

							const foundPage = source.getPageByHref(href ?? "", {
								dir: PathUtils.dirname(page.path),
							});

							if (!foundPage) {
								return (
									<NavLink href={href} {...restOfProps}>
										{children}
									</NavLink>
								);
							}

							return (
								<HoverCard.Root>
									<HoverCard.Trigger
										href={
											foundPage.hash ?
												`${foundPage.page.url}#${foundPage.hash}`
											:	foundPage.page.url
										}
										{...restOfProps}
									>
										{children}
									</HoverCard.Trigger>

									<HoverCard.Content>
										<p className="font-medium">{foundPage.page.data.title}</p>
										<p className="text-fd-muted-foreground">{foundPage.page.data.description}</p>
									</HoverCard.Content>
								</HoverCard.Root>
							);
						},
					})}
				/>
			</DocsBody>

			<EditOnGithub gitHubURL={githubURL} />

			{lastModified && <PageLastUpdate date={lastModified} />}
		</DocsPage>
	);
}

export default Page;

export async function generateMetadata({ params }: PageProps<"/docs/[[...slug]]">): Promise<Metadata> {
	const { slug = [] } = await params;

	const page = source.getPage(slug);

	if (!page) {
		return createMetadata({
			description: "The documentation page you requested could not be found.",
			title: "Not Found",
		});
	}

	const description = page.data.description ?? defaultDescription;

	const image = {
		height: 630,
		url: getPageImage(page).url,
		width: 1200,
	};

	const isIntroductionPage = page.slugs.length === 0;

	return createMetadata({
		alternates: { canonical: page.url },
		description,
		openGraph: {
			images: [image],
			url: page.url,
		},
		title: isIntroductionPage ? { absolute: defaultDocsTitle } : page.data.title,
		twitter: {
			images: [image],
		},
	});
}

export function generateStaticParams() {
	return source.generateParams();
}
