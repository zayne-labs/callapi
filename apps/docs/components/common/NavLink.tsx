import { Link } from "fumadocs-core/framework";
import { cnMerge } from "@/lib/utils/cn";

type NavLinkProps = React.ComponentProps<typeof Link>;

export function NavLink(props: NavLinkProps) {
	return <Link {...props} />;
}

export function NavLinkEphemeral(props: NavLinkProps) {
	const { className, ...restOfProps } = props;

	return <NavLink className={cnMerge("contents", className)} {...restOfProps} />;
}
