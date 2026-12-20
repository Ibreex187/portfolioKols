import type { Certification, EducationEntry } from "@/lib/types";

export const education: EducationEntry[] = [
  {
    institution: "Teesside University",
    location: "Middlesbrough, UK",
    qualification: "MSc Computer Science with Advanced Practice",
    startDate: "Sep 2026",
    endDate: "Sep 2028",
    status: "In progress",
  },
  {
    institution: "Soft Quest Incorporation (SQI)",
    location: "Osogbo, Nigeria",
    qualification: "JavaScript Native course",
    startDate: "Sep 2025",
    endDate: "Sep 2026",
    note: "Full-stack training course, not employment.",
  },
  {
    institution: "Imo State University",
    location: "Owerri, Nigeria",
    qualification: "BSc Computer Science",
    startDate: "Jun 2020",
    endDate: "Sep 2024",
  },
];

export const certifications: Certification[] = [
  {
    title: "Responsive Web Design Developer Certification",
    issuer: "freeCodeCamp",
    date: "Apr 2025",
    url: "https://www.freecodecamp.org/certification/ibrakolade/responsive-web-design",
  },
];
