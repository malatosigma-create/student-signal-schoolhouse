import { createFileRoute } from "@tanstack/react-router";
import { LoginScreen } from "@/components/app/LoginScreen";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Student Portal — Burka Harbu Special Secondary School" },
      { name: "description", content: "Student sign in for Burka Harbu Special Secondary School results." },
      { property: "og:title", content: "Student Portal — Burka Harbu Special Secondary School" },
      { property: "og:description", content: "Student sign in for school results, rosters and report cards." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <LoginScreen portal="student" />,
});
