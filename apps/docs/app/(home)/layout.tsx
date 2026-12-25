import type { Metadata } from "next";
import { createMetadata, defaultTitle } from "@/lib/metadata";

function Layout({ children }: LayoutProps<"/">) {
	return <>{children}</>;
}

export default Layout;

export const metadata: Metadata = createMetadata({
	alternates: { canonical: "/" },
	title: { absolute: defaultTitle },
});
