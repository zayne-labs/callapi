import darkPlus from "@pierre/highlights/themes/dark-plus";
import lightPlus from "@pierre/highlights/themes/light-plus";
import { createHighlights } from "fumadocs-core/highlight/highlights";

export const highlighter = createHighlights({
	themes: { dark: darkPlus, light: lightPlus },
});
