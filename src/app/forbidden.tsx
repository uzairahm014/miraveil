import Link from "next/link";
import { ShieldX } from "lucide-react";

export default function ForbiddenPage() {
  return (
    <main className="mx-auto max-w-lg py-20 text-center" data-testid="forbidden-page">
      <ShieldX className="mx-auto h-10 w-10 text-[#fbbf24]" />
      <p className="eyebrow mt-4">403 · Forbidden</p>
      <h1 className="display mt-2 text-3xl">This desk belongs to the owner.</h1>
      <p className="mt-3 text-[0.82rem] leading-relaxed text-[#8b8b9e]">
        Your account cannot open the content admin. You can return to Miraveil.
      </p>
      <Link href="/" className="btn btn-primary mt-5">Back to Miraveil</Link>
    </main>
  );
}
