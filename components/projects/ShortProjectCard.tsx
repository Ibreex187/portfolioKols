import type { ShortProject } from "@/lib/types";
import { Card } from "@/components/ui/Card";

const LINK_CLASSES =
  "rounded-md font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function ShortProjectCard({ project }: { project: ShortProject }) {
  return (
    <div data-accent={project.slug} className="h-full">
      <Card className="flex h-full flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
          <span className="text-accent">{project.context}</span>
          {project.status && (
            <span className="rounded-full bg-accent/10 px-2 py-0.5 text-accent">
              {project.status}
            </span>
          )}
        </div>

        <h3 className="text-lg font-semibold text-foreground">
          {project.name}
        </h3>
        <p className="text-sm leading-6 text-foreground/80">
          {project.description}
        </p>

        {project.points && project.points.length > 0 && (
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-foreground/90">
            {project.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        )}

        <ul className="mt-auto flex flex-wrap gap-2 pt-1">
          {project.techStack.map((tech) => (
            <li
              key={tech}
              className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground"
            >
              {tech}
            </li>
          ))}
        </ul>

        {(project.liveUrl || project.repoUrl || project.linkNote) && (
          <div className="flex flex-wrap gap-4 text-sm">
            {project.liveUrl && (
              <a href={project.liveUrl} target="_blank" rel="noreferrer noopener" className={LINK_CLASSES}>
                Live
              </a>
            )}
            {project.repoUrl && (
              <a href={project.repoUrl} target="_blank" rel="noreferrer noopener" className={LINK_CLASSES}>
                Repo
              </a>
            )}
            {project.linkNote && (
              <p className="text-xs text-muted-foreground">{project.linkNote}</p>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
