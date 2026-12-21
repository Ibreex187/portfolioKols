// Wraps every /admin route, including the sign-in page, so it holds no auth
// check (that would make the sign-in page unreachable). Protected routes live
// in the (protected) route group, whose layout calls requireAdmin().
import type { Metadata } from "next";
import { Container } from "@/components/ui/Container";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | Admin" },
  // Sends <meta name="robots" content="noindex, nofollow"> on every admin page.
  // next.config.ts also sends an X-Robots-Tag header. robots.ts deliberately
  // does not disallow /admin, so crawlers can see both signals.
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <Container className="py-12">{children}</Container>;
}
