// Layout for every signed-in admin page. It calls requireAdmin(), but the
// layout check is not enough on its own: layouts don't re-run on client
// navigation. Every page, action and route handler inside must call
// requireAdmin() too.
import { requireAdmin } from "@/lib/admin/auth";
import { SignOutButton } from "@/components/admin/SignOutButton";

export default async function ProtectedAdminLayout({
  children,
}: LayoutProps<"/admin">) {
  const admin = await requireAdmin();

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-foreground/10 pb-4">
        <p className="text-sm text-foreground/70">
          Signed in as <span className="font-medium text-foreground">@{admin.githubLogin}</span>
        </p>
        <SignOutButton />
      </div>
      {children}
    </div>
  );
}
