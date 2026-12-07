import { createFileRoute } from "@tanstack/react-router";

import veniceImg from "@/assets/journeys/venice_canal.jpg";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { PaymentForm } from "@/components/payment-form";
import {
  CtaBand,
  Footer,
  Nav,
  Reveal,
  ScrollProgress,
} from "@/components/site-chrome";
import { PAGE_META, buildPageHead, payGraphJsonLd } from "@/lib/seo";

export const Route = createFileRoute("/pay")({
  head: () => buildPageHead({ ...PAGE_META.pay, noIndex: true }),
  component: PayPage,
});

function PayPage() {
  return (
    <main className="bg-background font-sans">
      <JsonLd data={payGraphJsonLd()} />
      <ScrollProgress />
      <Nav />
      <section className="contact-page-hero relative flex items-end overflow-hidden">
        <img
          src={veniceImg}
          alt="Venice canal"
          width={1600}
          height={1067}
          loading="eager"
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(180deg, rgba(74,15,19,0.55), rgba(20,12,16,0.72))",
          }}
          aria-hidden="true"
        />
        <div className="content-shell relative z-10 w-full px-4 pb-28 pt-[7.5rem] text-center sm:px-6 sm:pb-32 sm:pt-[8.5rem] md:px-8">
          <Reveal>
            <Breadcrumbs
              light
              items={[
                { name: "Home", path: "/" },
                { name: "Pay" },
              ]}
            />
            <h1 className="mx-auto mt-6 max-w-[16ch] font-display text-[clamp(2.5rem,6vw,4.5rem)] font-medium leading-[1.05] text-[#FBF3EE]">
              Pay for your <span className="italic text-[#F7EDE6]">journey</span>
            </h1>
            <p className="mx-auto mt-5 max-w-[46ch] text-[15px] leading-relaxed text-[#FBF3EE]/90 sm:text-[17px]">
              Enter your card details below.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="pay-section">
        <div className="pay-shell">
          <Reveal>
            <PaymentForm />
          </Reveal>
        </div>
      </section>
      <CtaBand />
      <Footer />
    </main>
  );
}
