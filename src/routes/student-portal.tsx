import { createFileRoute } from "@tanstack/react-router";
import { LoginScreen } from "@/components/app/LoginScreen";
export const Route = createFileRoute("/student-portal")({
  head: () => ({ meta: [
    { title: "Student Sign In — Burka Harbu SSS" },
    { name: "description", content: "Private student access to approved school results and transcripts." },
    { property: "og:title", content: "Student Sign In — Burka Harbu SSS" },
    { property: "og:description", content: "Access your own approved school record." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: () => <LoginScreen portal="student" />,
});
