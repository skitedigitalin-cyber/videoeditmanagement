import { Shell } from "@/components/shell";
import { requireRole } from "@/lib/auth";

export default async function CreatorLayout({ children }: LayoutProps<"/dashboard">) {
  const me = await requireRole("influencer");
  return (
    <Shell
      user={{ name: me.full_name, role: "Creator" }}
      nav={[
        { href: "/dashboard", label: "My videos" },
      ]}
      action={{ href: "/dashboard/new", label: "New request" }}
    >
      {children}
    </Shell>
  );
}
