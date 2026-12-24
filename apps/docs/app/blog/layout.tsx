import { HomeLayout } from "fumadocs-ui/layouts/home";
import { getBlogOptions } from "@/lib/layout.shared";

function Layout({ children }: LayoutProps<"/blog">) {
	return <HomeLayout {...getBlogOptions()}>{children}</HomeLayout>;
}

export default Layout;
