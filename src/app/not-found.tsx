import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[65vh] max-w-lg flex-col items-center justify-center text-center">
      <p className="wordmark text-[0.6rem] text-[#61627a]">Miraveil · 404</p>
      <h1 className="display mt-4 text-6xl">
        This door is
        <span className="serif block text-gradient">locked.</span>
      </h1>
      <p className="mt-4 text-[0.84rem] leading-relaxed text-[#8b8b9e]">
        The page does not exist, moved, or belongs to another night. Try the home page or the search.
      </p>
      <div className="mt-5 flex gap-2">
        <Link href="/" className="btn btn-primary">Go home</Link>
        <Link href="/anime" className="btn">Browse anime</Link>
      </div>
    </div>
  );
}
