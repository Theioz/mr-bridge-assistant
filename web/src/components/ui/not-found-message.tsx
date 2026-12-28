import Link from "next/link";
import { SearchX } from "lucide-react";

export function NotFoundMessage({
  title,
  detail,
  link,
}: {
  title: string;
  detail: string;
  link?: { href: string; label: string };
}) {
  return (
    <div className="max-w-sm mx-auto text-center" style={{ padding: "48px var(--space-4)" }}>
      <SearchX
        size={32}
        style={{ color: "var(--color-text-faint)", margin: "0 auto 12px" }}
        aria-hidden
      />
      <h1
        className="font-heading font-semibold"
        style={{ fontSize: "var(--t-h2)", marginBottom: "var(--space-2)" }}
      >
        {title}
      </h1>
      <p style={{ color: "var(--color-text-muted)", marginBottom: "var(--space-5)" }}>{detail}</p>
      {link && (
        <Link
          href={link.href}
          className="inline-flex items-center"
          style={{ minHeight: 44, color: "var(--accent-text)", textDecoration: "underline" }}
        >
          {link.label}
        </Link>
      )}
    </div>
  );
}
