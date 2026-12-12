"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

const TitleComments = dynamic(() => import("@/components/TitleComments"), { ssr: false });

export default function CommentsGate(props: { kind: "anime" | "manga"; titleId: number; signedIn: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShow(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref}>{show ? <TitleComments {...props} /> : <div className="h-24" />}</div>;
}
