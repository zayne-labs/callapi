import { SparklesIcon } from "lucide-react";
import { NavLink } from "../common/NavLink";

const linkClassName = "font-mono text-fd-foreground underline underline-offset-4";

export function AIToolCard() {
	return (
		<div
			className="relative mt-6 overflow-hidden rounded-xl border bg-fd-card p-4 text-sm
				before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-px
				before:bg-linear-to-r before:from-transparent before:via-fd-primary/60 before:to-transparent"
		>
			<p className="flex items-center gap-2 font-medium text-fd-foreground">
				<SparklesIcon className="size-4 text-fd-primary" />
				Using an AI tool?
			</p>

			<p className="mt-2 text-fd-muted-foreground">
				Point it at{" "}
				<NavLink href="/llms.txt" className={linkClassName}>
					/llms.txt
				</NavLink>{" "}
				for a list of every page, or{" "}
				<NavLink href="/llms-full.txt" className={linkClassName}>
					/llms-full.txt
				</NavLink>{" "}
				for all the docs in one file.
			</p>
		</div>
	);
}
