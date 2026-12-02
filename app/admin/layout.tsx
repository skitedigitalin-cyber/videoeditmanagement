import { Shell } from "@/components/shell";
import { requireRole } from "@/lib/auth";

// Every /admin page is editors-only. RLS protects the data anyway; this protects the screens.
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const me = await requireRole("admin");
  return (
    <Shell
      user={{ name: me.full_name, role: "Editor" }}
      nav={[
        { href: "/admin", label: "Dashboard" },
        { href: "/admin/users", label: "Team" },
      ]}
      action={{ href: "/admin?status=unassigned", label: "Open queue" }}
    >
      {children}
    </Shell>
  );
}
