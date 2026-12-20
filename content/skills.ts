import type { SkillGroup } from "@/lib/types";

export const skills: SkillGroup[] = [
  {
    category: "Languages",
    icon: "code",
    skills: ["TypeScript", "JavaScript", "Python", "Java", "SQL", "HTML", "CSS"],
  },
  {
    category: "Fundamentals",
    icon: "layers",
    skills: ["Data structures", "Algorithms", "OO design"],
  },
  {
    category: "Frameworks",
    icon: "layout",
    skills: [
      "React",
      "Next.js",
      "Redux Toolkit",
      "Tailwind CSS",
      "Node.js",
      "Express",
      "REST",
      "GraphQL",
      "OpenAPI",
    ],
  },
  {
    category: "Data and auth",
    icon: "database",
    skills: [
      "PostgreSQL (Prisma)",
      "MongoDB",
      "Firebase",
      "JWT",
      "NextAuth",
    ],
  },
  {
    category: "Testing and delivery",
    icon: "flask",
    skills: ["Jest", "Vitest", "Supertest", "GitHub Actions", "Git", "Vercel"],
  },
  {
    category: "AI",
    icon: "bolt",
    skills: [
      "Claude API",
      "LLM agents",
      "Reinforcement learning",
      "Translation evaluation (chrF++)",
    ],
  },
];
