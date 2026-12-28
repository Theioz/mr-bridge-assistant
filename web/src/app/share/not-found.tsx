import { NotFoundMessage } from "@/components/ui/not-found-message";

/** Read by visitors without an account, on a host that serves nothing else: no link to follow. */
export default function NotFound() {
  return (
    <main>
      <NotFoundMessage
        title="This link does not work"
        detail="It may have been turned off by the person who shared it."
      />
    </main>
  );
}
