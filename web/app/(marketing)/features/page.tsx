import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import {
  AlarmClock,
  Award,
  BadgeCheck,
  CalendarCheck,
  CalendarDays,
  CircleCheck,
  Clock,
  FileCheck,
  FileSearch,
  FileText,
  GraduationCap,
  Hourglass,
  IdCard,
  Network,
  ScanLine,
  ScrollText,
  Timer,
  UserCheck,
  Users,
} from "lucide-react";

import { brand } from "@brand";

import { PreviewList, type PreviewRow } from "@/components/marketing/preview-list";
import { ProductShot } from "@/components/marketing/product-shot";
import { Band, CtaBand, Hero } from "@/components/marketing/sections";
import { SIGN_UP } from "@/lib/marketing-nav";

export const metadata: Metadata = pageMetadata(
  "/features",
  "Features",
  `What ${brand.name} does: employee records, right to work, leave, attendance, rota, documents, training, recruitment and sponsor licence compliance.`,
);

interface Module {
  id: string;
  shot: string;
  eyebrow: string;
  title: string;
  lead: string;
  points: readonly string[];
  preview: { caption: string; rows: readonly PreviewRow[] };
}

const MODULES: readonly Module[] = [
  {
    id: "people",
    shot: "people",
    eyebrow: "Basic and Premium",
    title: "Employee records",
    lead: "One complete record for every person, from the offer letter to the last day.",
    points: [
      "Personal details, employment, pay and documents in one place.",
      "Sensitive details encrypted with AES-256, and every change logged.",
      "An organisation chart that follows the reporting lines.",
    ],
    preview: {
      caption: "People, recently updated",
      rows: [
        {
          icon: Users,
          title: "Amira Hassan",
          detail: "Care team lead, Leeds",
          badge: "Active",
          tone: "success",
        },
        {
          icon: IdCard,
          title: "Passport details updated",
          detail: "Encrypted, change logged",
          badge: "Today",
          tone: "info",
        },
        {
          icon: Network,
          title: "Reports to: Sam Patel",
          detail: "Organisation chart",
          badge: "3 reports",
          tone: "neutral",
        },
      ],
    },
  },
  {
    id: "sponsor-compliance",
    shot: "compliance",
    eyebrow: "Premium",
    title: "Sponsor licence compliance",
    lead: "Everything your licence needs attention for, in one list, soonest first.",
    points: [
      "Expiring visas and certificates of sponsorship for every sponsored worker.",
      "Reporting duties with their 10 working day deadlines and the evidence alongside.",
      "An audit-ready sponsor file for a Home Office visit.",
    ],
    preview: {
      caption: "Licence, needs attention",
      rows: [
        {
          icon: Hourglass,
          title: "Visa expiry: J. Okafor",
          detail: "Skilled Worker",
          badge: "In 28 days",
          tone: "warning",
        },
        {
          icon: FileText,
          title: "Change of job title",
          detail: "Report on the sponsor system",
          badge: "4 days left",
          tone: "danger",
        },
        {
          icon: ScrollText,
          title: "Sponsor file",
          detail: "All records and evidence",
          badge: "Ready",
          tone: "success",
        },
      ],
    },
  },
  {
    id: "right-to-work",
    shot: "right-to-work",
    eyebrow: "Basic and Premium",
    title: "Right to work checks",
    lead: "Record every check the way the Home Office expects, and never miss a follow-up.",
    points: [
      "Online share code, digital ID and manual document checks, each with its evidence.",
      "Reminders 90, 60 and 30 days before a follow-up check is due.",
      "A full, dated history for every person.",
    ],
    preview: {
      caption: "Right to work",
      rows: [
        {
          icon: BadgeCheck,
          title: "Share code check",
          detail: "Checked by Sam Patel",
          badge: "Verified",
          tone: "success",
        },
        {
          icon: AlarmClock,
          title: "Follow-up check",
          detail: "Time-limited permission",
          badge: "Due in 60 days",
          tone: "warning",
        },
        {
          icon: FileCheck,
          title: "Evidence saved",
          detail: "PDF from GOV.UK",
          badge: "Stored",
          tone: "info",
        },
      ],
    },
  },
  {
    id: "leave",
    shot: "leave",
    eyebrow: "Basic and Premium",
    title: "Leave and absence",
    lead: "Requests, approvals and balances that get the UK rules right.",
    points: [
      "Entitlement worked out for part-time and part-year staff.",
      "Bank holidays for England and Wales, Scotland or Northern Ireland.",
      "A team calendar shows clashes before you approve.",
    ],
    preview: {
      caption: "Leave requests",
      rows: [
        {
          icon: CalendarCheck,
          title: "Priya, 3 days",
          detail: "Bank holiday counted",
          badge: "Approved",
          tone: "success",
        },
        {
          icon: CalendarDays,
          title: "Tom, 1 day",
          detail: "No clash in the team",
          badge: "Waiting",
          tone: "warning",
        },
        {
          icon: CircleCheck,
          title: "Balance: 18.5 days",
          detail: "Part-time, pro rata",
          badge: "This year",
          tone: "info",
        },
      ],
    },
  },
  {
    id: "attendance",
    shot: "attendance",
    eyebrow: "Basic and Premium",
    title: "Attendance and work log",
    lead: "Clock in and out, and keep the hours that matter for sponsored staff.",
    points: [
      "Clock in from a phone or a shared screen.",
      "Import hours from another system and review them in batches.",
      "A work log that supports weekly-hours checks.",
    ],
    preview: {
      caption: "Today",
      rows: [
        {
          icon: Clock,
          title: "Clocked in 08:58",
          detail: "Front desk screen",
          badge: "On shift",
          tone: "success",
        },
        {
          icon: Timer,
          title: "This week: 37.5 hours",
          detail: "Contracted 37.5",
          badge: "On track",
          tone: "info",
        },
        {
          icon: UserCheck,
          title: "Timesheet approved",
          detail: "By your manager",
          badge: "Done",
          tone: "neutral",
        },
      ],
    },
  },
  {
    id: "rota",
    shot: "rota",
    eyebrow: "Basic and Premium",
    title: "Rota and shifts",
    lead: "Plan the week's shifts and publish them to the people working them.",
    points: [
      "Drag shifts across the week and see the hours as you go.",
      "Rules flag rest-break and weekly-hours problems before you publish.",
      "Publishing tells each person their shifts.",
    ],
    preview: {
      caption: "Next week",
      rows: [
        {
          icon: CalendarDays,
          title: "Mon to Fri, 42 shifts",
          detail: "Planned",
          badge: "Published",
          tone: "success",
        },
        {
          icon: Hourglass,
          title: "Rest break too short",
          detail: "Thursday, late to early",
          badge: "Check",
          tone: "warning",
        },
        {
          icon: Users,
          title: "Everyone notified",
          detail: "By email and in the app",
          badge: "Sent",
          tone: "info",
        },
      ],
    },
  },
  {
    id: "documents",
    shot: "documents",
    eyebrow: "Documents in Basic, policies in Premium",
    title: "Documents and policies",
    lead: "Company files with review dates, and proof of who has read each policy.",
    points: [
      "Every file is virus-scanned on upload.",
      "Policies are assigned and each acceptance is recorded.",
      "Review dates bring old documents back to the top.",
    ],
    preview: {
      caption: "Policies",
      rows: [
        {
          icon: ScanLine,
          title: "Handbook 2026.pdf",
          detail: "Scanned, no threats",
          badge: "Safe",
          tone: "success",
        },
        {
          icon: FileCheck,
          title: "Data protection policy",
          detail: "24 of 26 accepted",
          badge: "92%",
          tone: "info",
        },
        {
          icon: AlarmClock,
          title: "Lone working policy",
          detail: "Review date passed",
          badge: "Review",
          tone: "warning",
        },
      ],
    },
  },
  {
    id: "learning",
    shot: "learning",
    eyebrow: "Premium",
    title: "Compliance training",
    lead: "Short compliance courses, with certificates anyone can check.",
    points: [
      "Assign a course to a person or a whole team.",
      "See who has finished and who is overdue.",
      "Every certificate carries a code anyone can verify.",
    ],
    preview: {
      caption: "Training",
      rows: [
        {
          icon: GraduationCap,
          title: "Right to work basics",
          detail: "Assigned to 12 people",
          badge: "10 done",
          tone: "success",
        },
        {
          icon: AlarmClock,
          title: "GDPR refresher",
          detail: "2 people overdue",
          badge: "Overdue",
          tone: "danger",
        },
        {
          icon: Award,
          title: "Certificate issued",
          detail: "Verifiable code",
          badge: "New",
          tone: "info",
        },
      ],
    },
  },
  {
    id: "recruitment",
    shot: "recruitment",
    eyebrow: "Premium",
    title: "Recruitment",
    lead: "Post a role, collect applications and move people through stages.",
    points: [
      "Your own careers page, ready to share.",
      "Candidates, interviews and notes together.",
      "A job code and salary check for sponsored roles before you offer.",
    ],
    preview: {
      caption: "Care assistant, Leeds",
      rows: [
        {
          icon: Users,
          title: "18 applications",
          detail: "From your careers page",
          badge: "New",
          tone: "info",
        },
        {
          icon: CalendarCheck,
          title: "4 interviews booked",
          detail: "This week",
          badge: "Booked",
          tone: "success",
        },
        {
          icon: FileSearch,
          title: "Job code 6135 checked",
          detail: "Salary meets the rules",
          badge: "Meets rules",
          tone: "success",
        },
      ],
    },
  },
];

export default function FeaturesPage() {
  return (
    <>
      <Hero
        eyebrow="Features"
        title="Everything your HR needs, working together"
        highlight="working together"
        lead="Each part is useful on its own and better with the rest. Basic covers everyday HR; Premium adds every sponsor licence duty."
        actions={[
          { label: SIGN_UP.label, href: SIGN_UP.href },
          { label: "Compare plans", href: "/pricing", variant: "gray" },
        ]}
      />
      {MODULES.map((module, index) => (
        <div key={module.id} id={module.id}>
          <Band
            tone={index % 2 === 0 ? "raised" : "page"}
            mediaFirst={index % 2 === 1}
            eyebrow={module.eyebrow}
            title={module.title}
            lead={module.lead}
            points={module.points}
            media={
              <ProductShot
                name={module.shot}
                alt={`The ${module.title.toLowerCase()} screen in ${brand.name}`}
                fallback={
                  <PreviewList caption={module.preview.caption} rows={module.preview.rows} />
                }
              />
            }
          />
        </div>
      ))}
      <CtaBand
        title="Try it with your own team"
        lead="Create your account for free. Choose a plan when you are ready."
        actions={[{ label: SIGN_UP.label, href: SIGN_UP.href }]}
      />
    </>
  );
}
