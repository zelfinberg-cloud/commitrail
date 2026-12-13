import Link from "next/link";
import { Mark } from "@/components/brand";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-6">
      <div className="text-center">
        <div className="flex justify-center"><Mark size={40} /></div>
        <h1 className="mt-4 text-[22px] font-bold">Page not found</h1>
        <p className="mt-2 text-[14px] text-muted">The page you are looking for does not exist.</p>
        <Link href="/" className="btn btn-secondary mt-6">Back to CommitRail</Link>
      </div>
    </div>
  );
}
