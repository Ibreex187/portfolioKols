import type { Metadata } from "next";
import { Container } from "@/components/ui/Container";
import { Card } from "@/components/ui/Card";
import { IconBadge } from "@/components/ui/IconBadge";
import { Reveal } from "@/components/ui/Reveal";
import { siteConfig } from "@/content/site-config";
import { getPublicAbout } from "@/lib/about/current";

export const metadata: Metadata = {
  title: "About",
  description: `About ${siteConfig.name}.`,
};

// The page is prerendered and served statically. It is refreshed on demand
// when the admin saves or restores a version (updateTag("about")). This hourly
// revalidation is only a safety net: if the database was unreachable when the
// page was last rendered (so it showed content/about.ts), it retries within
// the hour without needing a redeploy.
export const revalidate = 3600;

export default async function AboutPage() {
  // Never throws: falls back to content/about.ts (see lib/about/current.ts).
  const { chapters: aboutChapters } = await getPublicAbout();

  return (
    <Container className="py-12">
      <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
        About
      </h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">
        I&rsquo;m {siteConfig.name}, though most people call me{" "}
        {siteConfig.shortName}. Here&rsquo;s the short version of how I got
        here.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2">
        {/* Index key: admin-edited titles aren't guaranteed to be unique. */}
        {aboutChapters.map((chapter, i) => (
          <Reveal key={i}>
            <Card className="h-full">
              <IconBadge icon={chapter.icon} />
              <h2 className="mt-4 text-lg font-semibold text-foreground">
                {chapter.title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-foreground/80">
                {chapter.body}
              </p>
            </Card>
          </Reveal>
        ))}
      </div>

      {siteConfig.rightToWork && (
        <p className="mt-8 text-sm text-muted-foreground">
          {siteConfig.rightToWork}
        </p>
      )}
    </Container>
  );
}
