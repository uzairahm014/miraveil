import type { Metadata } from "next";
import { Suspense } from "react";
import { SuspenseFallback } from "@/components/SuspenseFallback";
import AuthForm from "@/components/AuthForm";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect(`/u/${user.handle}`);
  return (
    <Suspense fallback={<SuspenseFallback />}>
      <AuthForm mode="login" />
    </Suspense>
  );
}
