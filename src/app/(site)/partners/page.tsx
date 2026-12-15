import Link from "next/link";
import { ContactForm } from "../contact/ContactForm";
import { DEFAULT_OG_IMAGE, DEFAULT_OG_IMAGE_ARRAY } from "@/lib/seo";

// For doulas, lactation consultants, birth workers, shops and creators who
// want to share Rest & Rise. Deliberately names no prices or commissions:
// those are set per partner in the reply, so the page can never promise a
// number that is out of date. Enquiries go through /api/contact like any
// other message (topic "book partner").

const TITLE = "Partner With Me | Rest & Rise | Half Pint Mama";
const DESCRIPTION =
  "Doulas, lactation consultants, birth workers, shops and creators: share Rest & Rise, the make-ahead postpartum cookbook, with the families you serve.";
const URL = "https://halfpintmama.com/partners";

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: {
    images: DEFAULT_OG_IMAGE_ARRAY,
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    url: URL,
  },
  twitter: {
    images: [DEFAULT_OG_IMAGE.url],
    card: "summary_large_image" as const,
    title: TITLE,
    description: DESCRIPTION,
  },
};

const WAYS = [
  {
    title: "Client gifts",
    body: "Doulas, lactation consultants, midwives and birth centers: signed copies at a partner price for client gift baskets, when you order five or more. The book is on Amazon now; signed copies ship in late January.",
  },
  {
    title: "Your shop",
    body: "Boutiques, studios and wellness shops: signed copies for your shelf or checkout counter, at the same partner price.",
  },
  {
    title: "A referral link",
    body: "Your own link to the shop page, so I can see every family you send my way.",
  },
  {
    title: "Creators and podcasts",
    body: "Bakers, meal-prep and postpartum creators, and podcast hosts: ask me about a copy for honest content or a guest spot. I'm a pediatric ER nurse and mom of three, happy to talk about feeding yourself in the fourth trimester.",
  },
];

export default function PartnersPage() {
  return (
    <div className="bg-cream">
      <ContactForm
        defaultSubject="book partner"
        heading="Partner With Me"
        intro="Rest & Rise helps families stock the freezer before baby arrives, so the first weeks are about rest, not dinner. If you care for expecting and new mamas, I would love to work with you."
        messagePlaceholder="Who you are, where you're based, and which of these you're interested in."
      >
        <section className="mb-12" aria-label="Ways to partner">
          <div className="grid sm:grid-cols-2 gap-6">
            {WAYS.map((w) => (
              <div key={w.title} className="bg-white rounded-2xl p-6 shadow-md">
                <h2 className="font-[family-name:var(--font-crimson)] text-xl text-deep-sage font-semibold mb-2">
                  {w.title}
                </h2>
                <p className="text-charcoal/80 text-sm">{w.body}</p>
              </div>
            ))}
          </div>
          <p className="text-charcoal/80 text-center mt-8">
            Tell me a little about you and the families you serve, and I&apos;ll reply personally with details.{" "}
            <Link href="/shop" className="text-terracotta hover:text-deep-sage font-medium">
              See the book
            </Link>
            .
          </p>
        </section>
      </ContactForm>
    </div>
  );
}
