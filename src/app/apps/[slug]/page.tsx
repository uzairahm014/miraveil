import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { labApp } from "@/lib/labs-catalog";
import LabApp from "@/components/labs/LabApp";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const app = labApp(slug);
  if (!app) return { title: "App not found" };
  return {
    title: `${app.name} · Miraveil Apps`,
    description: app.tagline,
    alternates: { canonical: `/apps/${app.slug}` },
  };
}

export default async function AppPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const app = labApp(slug);
  if (!app) notFound();
  const user = await getSessionUser();
  if (!user) {
    return (
      <div className="mx-auto max-w-xl pt-10 text-center">
        <p className="eyebrow">Miraveil Apps</p>
        <h1 className="display mt-2 text-3xl">Sign in to open {app.name}.</h1>
        <p className="mt-2 text-sm text-[#9a9ab0]">Apps save their work to your Miraveil account.</p>
      </div>
    );
  }
  return <LabApp slug={app.slug} />;
}
