import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { isPartyId } from "@/lib/party";
import PartyRoom from "@/components/party/PartyRoom";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Watch Party room",
};

export default async function PartyRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isPartyId(id)) notFound();
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=/party/${id}`);
  return (
    <div className="pt-4">
      <PartyRoom roomId={id.toLowerCase()} />
    </div>
  );
}
