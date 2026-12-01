import { BadgeCheck, FileText, Plane } from "lucide-react";

import { PreviewList } from "./preview-list";

/** What the reminders look like in the product, as an illustration (U6.1.8). Not live data. */
export function ReminderPreview() {
  return (
    <PreviewList
      caption="Example reminders, soonest first"
      rows={[
        {
          icon: BadgeCheck,
          title: "Right to Work follow-up check",
          detail: "Time-limited permission",
          badge: "Due in 6 days",
          tone: "warning",
        },
        {
          icon: Plane,
          title: "Visa expiry",
          detail: "Skilled Worker",
          badge: "In 28 days",
          tone: "info",
        },
        {
          icon: FileText,
          title: "Report a change of job",
          detail: "Sponsor reporting duty",
          badge: "Within 10 working days",
          tone: "danger",
        },
      ]}
    />
  );
}
