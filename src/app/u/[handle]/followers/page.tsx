import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getProfile } from "@/lib/community";
import { Avatar } from "@/app/community/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const { handle } = await params;
  return { title: `@${handle} · People` };
}

export default async function PeoplePage({
  params,
  searchParams,
}: {
  params: Promise<{ handle: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { handle } = await params;
  const { tab } = await searchParams;
  const viewer = await getSessionUser();
  const data = await getProfile(handle.toLowerCase().replace(/[^a-z0-9_]/g, ""), viewer?.id ?? "");
  if (!data) notFound();
  const showing = tab === "following" ? "following" : "followers";
  const people = showing === "following" ? data.following : data.followers;

  return (
    <div className="mx-auto max-w-2xl pb-10">
      <p className="eyebrow">@{data.user.handle}</p>
      <h1 className="display mt-1 text-[clamp(1.6rem,3vw,2.3rem)]">People</h1>
      <div className="mt-4 flex gap-2">
        <Link href={`/u/${data.user.handle}/followers`} className={`btn btn-sm ${showing === "followers" ? "btn-primary" : ""}`}>
          Followers {data.counts.followers}
        </Link>
        <Link href={`/u/${data.user.handle}/followers?tab=following`} className={`btn btn-sm ${showing === "following" ? "btn-primary" : ""}`}>
          Following {data.counts.following}
        </Link>
      </div>

      <div className="panel mt-5 divide-y divide-white/[0.06]">
        {people.map((person) => (
          <Link key={person.id} href={`/u/${person.handle}`} className="flex items-center gap-3 p-3.5 hover:bg-white/[0.03]">
            <Avatar src={person.avatarUrl} name={person.displayName} size={38} />
            <span className="min-w-0">
              <span className="block truncate text-[0.84rem]">{person.displayName}</span>
              <span className="block text-[0.7rem] text-[#8b8b9e]">@{person.handle}</span>
            </span>
          </Link>
        ))}
        {people.length === 0 && (
          <p className="p-8 text-center text-[0.8rem] text-[#8b8b9e]">
            {showing === "following" ? "Not following anyone yet." : "No followers yet."}
          </p>
        )}
      </div>
      <Link href={`/u/${data.user.handle}`} className="btn btn-sm mt-4">
        Back to profile
      </Link>
    </div>
  );
}
