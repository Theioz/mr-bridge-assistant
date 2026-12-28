import { NotFoundMessage } from "@/components/ui/not-found-message";

export default function NotFound() {
  return (
    <main>
      <NotFoundMessage
        title="There is no page here"
        detail="The address may be mistyped, or the page has moved."
        link={{ href: "/dashboard", label: "Go to the dashboard" }}
      />
    </main>
  );
}
