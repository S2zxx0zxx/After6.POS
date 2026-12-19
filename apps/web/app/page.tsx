"use client";

import Link from "next/link";
import { AuthRedirectGate } from "@/components/marketing/auth-redirect-gate";
import { Logo } from "@/components/layout/logo";
import { useSetupStatus } from "@/hooks/use-setup-status";

export default function AfterSixHomePage() {
  const { data, isLoading, isError } = useSetupStatus();
  const canSetUp = data?.isSetup === false && data.signupOpen;
  return (
    <>
      <AuthRedirectGate />
      <main className="flex min-h-[100dvh] items-center bg-[#1b1510] px-6 py-14 text-[#fff6e7] sm:px-12">
        <div className="mx-auto grid w-full max-w-6xl gap-12 lg:grid-cols-[1fr_0.8fr] lg:items-center">
          <section aria-labelledby="after6-title">
            <Logo size={74} />
            <p className="mt-7 text-xs font-semibold uppercase tracking-[0.28em] text-[#e7bb72]">After 6 Restaurant · Staff workspace</p>
            <h1 id="after6-title" className="mt-4 text-5xl font-medium tracking-tight sm:text-7xl">AFTER 6 POS</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#e3d2b9]">From the first table to the last bill. Keep floor service, kitchen tickets and checkout in one place.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link className="rounded-md bg-[#e7bb72] px-5 py-3 font-semibold text-[#1b1510] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e7bb72]" href="/login">Staff sign in</Link>
              {canSetUp && <Link className="rounded-md border border-[#ac8b57] px-5 py-3 font-medium focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e7bb72]" href="/signup">Set up restaurant</Link>}
            </div>
            <p role="status" className="mt-4 text-sm text-[#e3d2b9]">{isLoading ? "Checking server setup…" : isError ? "Could not check setup. Ask your local administrator if the POS server is down." : ""}</p>
          </section>
          <aside aria-label="Staff areas" className="rounded-xl border border-[#604a2d] bg-[#251c14] p-6 sm:p-8">
            {[
              ["01","Floor","Tables, walk-ins and reservations"],
              ["02","Kitchen","Order tickets and preparation status"],
              ["03","Checkout","Bills, receipts and shift close"],
            ].map(([number, title, description]) => (
              <div key={number} className="flex gap-5 border-b border-[#604a2d] py-5 last:border-b-0">
                <span className="text-sm font-semibold text-[#e7bb72]">{number}</span>
                <div><h2 className="text-lg font-semibold">{title}</h2><p className="mt-1 text-sm text-[#e3d2b9]">{description}</p></div>
              </div>
            ))}
            <div className="mt-5 flex flex-wrap gap-5 text-sm text-[#e7bb72]">
              <Link className="underline underline-offset-4" href="/docs">Staff documentation</Link>
              <a className="underline underline-offset-4" href="https://github.com/S2zxx0zxx/After6.POS">Source &amp; license</a>
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}
