import type { Metadata } from "next";
import { NavLink } from "@/components/common/NavLink";
import { createMetadata } from "@/lib/metadata";
import { getBlogPosts } from "@/lib/source";
import { formatDate } from "@/lib/utils/date";

const description = "Releases, migration guides and news about CallApi.";

export const metadata: Metadata = createMetadata({
	alternates: { canonical: "/blog" },
	description,
	openGraph: { url: "/blog" },
	title: "Blog",
});

function BlogPage() {
	const posts = getBlogPosts();

	return (
		<main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-4 py-12 md:py-16">
			<header className="flex flex-col gap-2">
				<h1 className="text-3xl font-semibold">Blog</h1>
				<p className="text-fd-muted-foreground">{description}</p>
			</header>

			<ul className="flex flex-col gap-4">
				{posts.map((post) => (
					<li key={post.url}>
						<NavLink
							href={post.url}
							className="flex flex-col gap-2 rounded-xl border bg-fd-card p-6 transition-colors
								hover:bg-fd-accent"
						>
							<time
								dateTime={new Date(post.data.date).toISOString()}
								className="text-sm text-fd-muted-foreground"
							>
								{formatDate(post.data.date)}
							</time>
							<h2 className="text-xl font-medium">{post.data.title}</h2>
							<p className="text-fd-muted-foreground">{post.data.description}</p>
						</NavLink>
					</li>
				))}
			</ul>
		</main>
	);
}

export default BlogPage;
