import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import MangaReader from "./MangaReader";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reader",
  description: "Read your own CBZ and ZIP manga files in a local, private reader.",
};

export default async function ReadPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
  const user = await getSessionUser();
  const mangaIdRaw = Number.parseInt(one(params.mangaId), 10);
  const mangaId = Number.isFinite(mangaIdRaw) && mangaIdRaw > 0 ? mangaIdRaw : null;

  return (
    <MangaReader
      initialMangaId={mangaId}
      initialTitle={one(params.title).slice(0, 160)}
      signedIn={Boolean(user)}
    />
  );
}
