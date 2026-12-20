import type { Metadata } from "next";
import { Container } from "@/components/ui/Container";
import { Card } from "@/components/ui/Card";
import { IconBadge } from "@/components/ui/IconBadge";
import { Reveal } from "@/components/ui/Reveal";
import { certifications, education } from "@/content/education";

export const metadata: Metadata = {
  title: "Education",
  description: "Degrees, training and certifications.",
};

export default function EducationPage() {
  return (
    <Container className="py-12">
      <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
        Education
      </h1>

      <div className="mt-10 flex flex-col gap-6">
        {education.map((entry) => (
          <Reveal key={entry.institution}>
            <Card>
              <div className="flex items-start gap-4">
                <IconBadge icon="graduationCap" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    {entry.startDate} – {entry.endDate}
                    {entry.status && (
                      <span className="ml-2 rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">
                        {entry.status}
                      </span>
                    )}
                  </p>
                  <h2 className="mt-1 text-lg font-semibold text-foreground">
                    {entry.qualification}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {entry.institution}, {entry.location}
                  </p>
                  {entry.note && (
                    <p className="mt-2 text-sm text-foreground/80">
                      {entry.note}
                    </p>
                  )}
                </div>
              </div>
            </Card>
          </Reveal>
        ))}
      </div>

      <h2 className="mt-16 text-xl font-semibold text-foreground">
        Certifications
      </h2>
      <div className="mt-6 flex flex-col gap-6">
        {certifications.map((cert) => (
          <Reveal key={cert.url}>
            <Card>
              <div className="flex items-start gap-4">
                <IconBadge icon="trophy" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    {cert.date}
                  </p>
                  <h3 className="mt-1 text-lg font-semibold text-foreground">
                    {cert.title}
                  </h3>
                  <p className="text-sm text-muted-foreground">{cert.issuer}</p>
                  <a
                    href={cert.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="mt-2 inline-block rounded-md text-sm font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    View certificate
                  </a>
                </div>
              </div>
            </Card>
          </Reveal>
        ))}
      </div>
    </Container>
  );
}
