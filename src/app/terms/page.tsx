import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Terms of Service | OTC Setup with Josie",
  description: "The terms for using OTC Setup with Josie (Rhythmonial LLC) and its services.",
};

const EMAIL = "rhythmonial@gmail.com";

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      updated="December 23, 2026"
      sections={[
        {
          heading: "Agreement",
          body: (
            <p>
              These terms apply to this website and the services of OTC Setup with Josie, run by Rhythmonial LLC
              (&ldquo;we&rdquo;, &ldquo;us&rdquo;). By using the site or buying a service, you agree to them. If you buy a service with
              its own written agreement or proposal, that agreement also applies, and it wins where the two differ.
            </p>
          ),
        },
        {
          heading: "Open To Close",
          body: (
            <p>
              We help businesses set up and use Open To Close. We aren&rsquo;t Open To Close and aren&rsquo;t affiliated with or
              endorsed by it. Open To Close is a separate product with its own terms, and you&rsquo;re responsible for your
              own subscription to it.
            </p>
          ),
        },
        {
          heading: "Your account",
          body: (
            <ul>
              <li>Keep your login to yourself and tell us if you think someone else has used it.</li>
              <li>Give us accurate information. Your setup is built from what you tell us.</li>
              <li>You&rsquo;re responsible for what happens in your account, including what your team members do.</li>
            </ul>
          ),
        },
        {
          heading: "Services and payment",
          body: (
            <>
              <p>
                What&rsquo;s included in each service and its price are shown when you buy it (see{" "}
                <Link href="/pricing">Pricing</Link>) or in your proposal. Payments are taken through Stripe. Subscriptions
                renew until you cancel them.
              </p>
              <p>
                Setups depend on what you share with us and when. Timelines are estimates.
              </p>
            </>
          ),
        },
        {
          heading: "No refunds",
          body: (
            <>
              <p>
                <strong>All sales are final.</strong> Because our work starts as soon as you buy (scheduling, reviewing your
                account and setting it up), we don&rsquo;t give refunds, in full or in part, for anything you buy from us. This
                includes:
              </p>
              <ul>
                <li>The OTC Audit fee.</li>
                <li>Setups, hour bundles (including the 10-hour bundle) and hours bought by the hour, used or not.</li>
                <li>
                  Monthly plans: you can cancel any time to stop future charges, and you keep access until the end of the
                  month you&rsquo;ve paid for. The current month isn&rsquo;t refunded.
                </li>
              </ul>
              <p>
                <strong>Hours expire 12 months after you buy them.</strong> Hours not used by then are forfeited.
              </p>
              <p>
                If our work together ends on good terms, we may, at our choice, let you use what&rsquo;s left of your purchase
                as 1-on-1 time with Josie at $125 per hour. This is a courtesy, not a refund or a right, and it&rsquo;s used
                within the same 12 months.
              </p>
              <p>
                By paying, you agree to this policy. If you have a problem with a charge, please contact us first so we can
                help.
              </p>
            </>
          ),
        },
        {
          heading: "Our training and materials",
          body: (
            <p>
              Our videos, guides, templates and other materials are for your own business&rsquo;s use while you&rsquo;re a client.
              Please don&rsquo;t download, copy, resell or share them outside your business. We keep all rights to them.
              Anything you give us (your documents and information) stays yours.
            </p>
          ),
        },
        {
          heading: "Acceptable use",
          body: (
            <p>
              Don&rsquo;t misuse the site: no trying to get into other people&rsquo;s accounts or data, disrupting the site, or
              using it for anything illegal. We may suspend accounts that do.
            </p>
          ),
        },
        {
          heading: "Disclaimers and limits",
          body: (
            <>
              <p>
                We work hard to get every setup right, but the site and services are provided &ldquo;as is.&rdquo; We
                can&rsquo;t guarantee specific business results, and you&rsquo;re responsible for checking that your transactions,
                deadlines and compliance are correct.
              </p>
              <p>
                To the extent the law allows, we aren&rsquo;t liable for indirect or lost-profit damages, and our total
                liability for any claim is limited to what you paid us in the 12 months before it.
              </p>
            </>
          ),
        },
        {
          heading: "Ending",
          body: (
            <p>
              You can stop using our services at any time. We may end access if these terms are broken. Sections about
              materials, disclaimers and limits continue after that.
            </p>
          ),
        },
        {
          heading: "Changes and contact",
          body: (
            <p>
              If we change these terms, we&rsquo;ll update the date above. Questions? Email{" "}
              <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. See also our <Link href="/privacy">Privacy Policy</Link>.
            </p>
          ),
        },
      ]}
    />
  );
}
