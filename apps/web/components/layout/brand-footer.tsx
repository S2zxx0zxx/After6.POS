import Link from "next/link";

export function BrandFooter({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className="border-t border-sidebar-border px-3 py-3 text-xs text-sidebar-foreground/80">
      <Link href="/docs" aria-label="After 6 POS documentation" className="flex min-h-9 items-center justify-center rounded-md px-2 font-medium hover:bg-sidebar-accent">
        {collapsed ? "A6" : "AFTER 6 POS · Help"}
      </Link>
    </div>
  );
}
