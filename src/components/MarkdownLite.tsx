import React from "react";

/** Small, safe Markdown renderer for AI answers. No raw HTML is ever injected. */
function inline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return <code key={i}>{part.slice(1, -1)}</code>;
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export default function MarkdownLite({ text, className = "" }: { text: string; className?: string }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (!list.length) return;
    blocks.push(
      <ul key={`ul-${blocks.length}`} className="ml-4 list-disc space-y-1">
        {list.map((item, i) => (
          <li key={i}>{inline(item)}</li>
        ))}
      </ul>,
    );
    list = [];
  };
  lines.forEach((raw, idx) => {
    const line = raw.trimEnd();
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (heading) {
      flush();
      const level = heading[1].length;
      const cls =
        level <= 2
          ? "mt-5 mb-2 text-[0.95rem] font-semibold tracking-tight text-[#f1effc]"
          : "mt-4 mb-1.5 text-[0.82rem] font-semibold uppercase tracking-[0.12em] text-[#c4b5fd]";
      blocks.push(
        <p key={`h-${idx}`} className={cls}>
          {inline(heading[2])}
        </p>,
      );
    } else if (bullet || numbered) {
      list.push((bullet ? bullet[1] : numbered ? numbered[1] : "").trim());
    } else if (!line.trim()) {
      flush();
    } else {
      flush();
      blocks.push(
        <p key={`p-${idx}`} className="my-2 leading-relaxed">
          {inline(line)}
        </p>,
      );
    }
  });
  flush();
  return <div className={`mv-md text-[0.82rem] text-[#d7d5e6] ${className}`}>{blocks}</div>;
}
