import { NotFoundMessage } from "@/components/ui/not-found-message";

export default function NotFound() {
  return (
    <NotFoundMessage
      title="That title is not in your library"
      detail="It may have been deleted."
      link={{ href: "/library", label: "Back to the library" }}
    />
  );
}
