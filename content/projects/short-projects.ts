import type { ShortProject } from "@/lib/types";

/**
 * Compact cards shown first on /projects, above the case studies.
 * Order matters: ICA-Translate is deliberately first.
 */
export const shortProjects: ShortProject[] = [
  {
    slug: "ica-translate",
    name: "ICA-Translate",
    context: "MSc coursework",
    description:
      "Translates PDF, Word, Excel and PowerPoint files into five languages, including Yoruba and Nigerian Pidgin, while keeping the original layout.",
    points: [
      "Yoruba scored 32.0 chrF++, against 11.4 reported for ChatGPT (Robinson et al., 2023).",
      "Manual checks caught three silent Yoruba-only failures.",
      "Ran 1,200 PDF segments with zero failures for $0.79.",
    ],
    techStack: ["Python", "Claude API", "PyMuPDF"],
    linkNote: "Private coursework, so the repo isn't public.",
  },
  {
    slug: "class-attendance-rl-agent",
    name: "Class-attendance RL agent",
    context: "Personal project",
    status: "In progress",
    description:
      "A 2D campus simulation where an agent learns to reach classes on time.",
    techStack: ["Python"],
  },
];
