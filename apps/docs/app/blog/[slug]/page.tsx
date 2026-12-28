import { InlineTOC } from "fumadocs-ui/components/inline-toc";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMDXComponents } from "@/components/common/MdxComponents";
import { NavLink } from "@/components/common/NavLink";
import { createMetadata } from "@/lib/metadata";
import { blogSource } from "@/lib/source";
import { formatDate } from "@/lib/utils/date";

export const revalidate = false;

async function BlogPostPage({ params }: PageProps<"/blog/[slug]">) {
	const { slug } = await params;

	const post = blogSource.getPage([slug]);

	if (!post) {
		notFound();
	}

	const { author, date, description, title } = post.data;
	const { body: MDX, toc } = await post.data.load();

	return (
		<main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-12 md:py-16">
			<header className="flex flex-col gap-3 border-b pb-8">
				<NavLink href="/blog" className="text-sm text-fd-muted-foreground hover:text-fd-foreground">
					← All posts
				</NavLink>
				<h1 className="text-3xl font-semibold md:text-4xl">{title}</h1>
				<p className="text-lg text-fd-muted-foreground">{description}</p>
				<p className="text-sm text-fd-muted-foreground">
					{author} · <time dateTime={new Date(date).toISOString()}>{formatDate(date)}</time>
				</p>
			</header>

			<InlineTOC items={toc} />

			<article className="prose min-w-0">
				<MDX components={getMDXComponents()} />
			</article>
		</main>
	);
}

export default BlogPostPage;

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
	const { slug } = await params;

	const post = blogSource.getPage([slug]);

	if (!post) {
		return createMetadata({ title: "Not Found" });
	}

	return createMetadata({
		alternates: { canonical: post.url },
		description: post.data.description,
		openGraph: { type: "article", url: post.url },
		title: post.data.title,
	});
}

export function generateStaticParams() {
	return blogSource.getPages().map((page) => ({ slug: page.slugs[0] }));
}
