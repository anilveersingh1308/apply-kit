import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
      <h1 className="text-4xl font-extrabold">This page doesn&apos;t exist</h1>
      <p className="mt-3 text-lg text-muted">
        The link may be old or mistyped. Your saved applications are safe in your browser.
      </p>
      <Link href="/" className="btn btn-main mt-6">
        Go to the application writer
      </Link>
    </div>
  );
}
