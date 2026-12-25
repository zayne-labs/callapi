import { NextProvider } from "fumadocs-core/framework/next";
import { TreeContextProvider } from "fumadocs-ui/contexts/tree";
import type { Metadata, Viewport } from "next";
import { Geist, JetBrains_Mono } from "next/font/google";
import { StructuredData } from "@/components/seo/structured-data";
import { baseURL, createMetadata, defaultSiteName, defaultTitle } from "@/lib/metadata";
import { source } from "@/lib/source";
import { cnJoin } from "@/lib/utils/cn";
import { Providers } from "./Providers";
import "../tailwind.css";

const geistSans = Geist({
	subsets: ["latin"],
	variable: "--font-geist-sans",
});

const jetBrainsMono = JetBrains_Mono({
	subsets: ["latin"],
	variable: "--font-jetbrains-mono",
});

function RootLayout({ children }: LayoutProps<"/">) {
	return (
		<html
			data-scroll-behavior="smooth"
			lang="en"
			className={cnJoin(geistSans.variable, jetBrainsMono.variable)}
			suppressHydrationWarning={true}
		>
			<head>
				<meta name="google-site-verification" content="rmU6PC2zhbh7_EYy2zvXm9NMmsxfpQvCcdzEKlryYKs" />
				<StructuredData variant="website" />
				<StructuredData variant="organization" />
			</head>
			<body>
				<NextProvider>
					<TreeContextProvider tree={source.getPageTree()}>
						<Providers>{children}</Providers>
					</TreeContextProvider>
				</NextProvider>
			</body>
		</html>
	);
}

export default RootLayout;

export const metadata: Metadata = createMetadata({
	metadataBase: new URL(baseURL),
	title: {
		default: defaultTitle,
		template: `%s | ${defaultSiteName}`,
	},
});

export const viewport: Viewport = {
	colorScheme: "dark light",
	themeColor: [
		{ color: "#0c0910", media: "(prefers-color-scheme: dark)" },
		{ color: "#fbf9fc", media: "(prefers-color-scheme: light)" },
	],
};
