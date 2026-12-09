import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

export default function Rail({
  title,
  subtitle,
  href,
  linkLabel = "View all",
  children,
}: {
  title: string;
  subtitle?: string;
  href?: string;
  linkLabel?: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-11">
      <div className="section-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p className="mt-1 text-[0.74rem] text-[#8b8b9e]">{subtitle}</p>}
        </div>
        {href && (
          <Link href={href} className="flex items-center gap-1.5 text-[0.72rem] text-[#8b8b9e] transition-colors hover:text-white">
            {linkLabel} <ArrowRight size={13} />
          </Link>
        )}
      </div>
      <div className="scroll-row">{children}</div>
    </section>
  );
}
