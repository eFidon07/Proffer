import Link from "next/link";
import { Logo } from "@/components/ui/misc";
import { PaperStack } from "@/features/landing/paper-stack";
import { site } from "@/lib/site";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Link href="/" aria-label={`${site.name} home`} className="self-start"><Logo /></Link>
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">{children}</main>
      </div>
      <div className="hidden items-center justify-center overflow-hidden bg-brand-900 p-16 lg:flex"><PaperStack className="w-full max-w-lg" /></div>
    </div>
  );
}
