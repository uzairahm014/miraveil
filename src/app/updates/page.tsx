import type { Metadata } from "next";
import { loadUpdates } from "@/lib/updates";
import UpdatesClient from "./UpdatesClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Updates",
  description: "The latest Miraveil update, what changed, and the option to install it.",
  alternates: { canonical: "/updates" },
};

export default function UpdatesPage() {
  const log = loadUpdates();
  return <UpdatesClient log={log} />;
}
