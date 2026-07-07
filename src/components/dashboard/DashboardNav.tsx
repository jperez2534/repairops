import Link from "next/link";

const LINKS = [
  { href: "/dashboard/work-orders", label: "Work Orders" },
  { href: "/dashboard/leases", label: "Leases" },
  { href: "/dashboard/financials", label: "Financials" },
  { href: "/dashboard/reports", label: "Reports" },
];

export function DashboardNav({ active }: { active: string }) {
  return (
    <nav className="flex gap-4 text-sm">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className={
            active === link.href
              ? "font-medium text-primary"
              : "text-muted-foreground hover:text-foreground"
          }
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
