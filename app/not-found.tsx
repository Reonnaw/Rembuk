import Link from "next/link";
import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-5 pt-[14vh] sm:px-8">
      <h1 className="text-4xl font-medium tracking-tight">This page does not exist.</h1>
      <p className="mt-3 text-muted">The link may be old, or the address has a typo.</p>
      <Link href="/studio" className={`${buttonClass()} mt-8`}>
        Go to your catalogue
      </Link>
    </main>
  );
}
