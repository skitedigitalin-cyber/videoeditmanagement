import { Shell } from "@/components/shell";
import { requireRole } from "@/lib/auth";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const me = await requireRole("admin", "editor");
  return (
    <Shell
      user={{ name: me.full_name, role: me.role === "admin" ? "Admin" : "Editor" }}
      nav={[
        { href: "/admin", label: "Dashboard" },
        ...(me.role === "admin" ? [{ href: "/admin/users", label: "Team" }] : []),
      ]}
      action={me.role === "admin" ? { href: "/admin?status=unassigned", label: "Open queue" } : undefined}
    >
      {children}
    </Shell>
  );
}
