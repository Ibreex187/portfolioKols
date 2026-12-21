// /admin: the admin home. For now it only confirms you're signed in; About
// editing and CV upload are added in later steps.
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin/auth";

export const metadata: Metadata = { title: "Dashboard" };

export default async function AdminHomePage() {
  // Checked here as well as in the layout: see lib/admin/auth.ts.
  await requireAdmin();

  return (
    <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
      Admin
    </h1>
  );
}
