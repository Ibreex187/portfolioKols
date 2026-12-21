// /admin: the admin home, linking to each editor.
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/auth";

export const metadata: Metadata = { title: "Dashboard" };

export default async function AdminHomePage() {
  // Checked here as well as in the layout: see lib/admin/auth.ts.
  await requireAdmin();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
        Admin
      </h1>
      <ul className="flex flex-col gap-2">
        <li>
          <Link href="/admin/about" className="text-accent underline underline-offset-2">
            Edit the About page
          </Link>
        </li>
        <li>
          <Link href="/admin/cv" className="text-accent underline underline-offset-2">
            Manage the CV
          </Link>
        </li>
      </ul>
    </div>
  );
}
