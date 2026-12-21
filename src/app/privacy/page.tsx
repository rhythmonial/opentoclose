import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Policy | OTC Setup with Josie",
  description: "How OTC Setup with Josie (Rhythmonial LLC) collects, uses and protects your information.",
};

const EMAIL = "rhythmonial@gmail.com";

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="December 21, 2026"
      sections={[
        {
          heading: "Who we are",
          body: (
            <p>
              OTC Setup with Josie is run by Rhythmonial LLC (formerly TC Optimize) (&ldquo;we&rdquo;, &ldquo;us&rdquo;). This
              policy explains what information we collect through this website and our services, how we use it, and the
              choices you have. Questions? Email <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.
            </p>
          ),
        },
        {
          heading: "What we collect",
          body: (
            <ul>
              <li>Contact and account details: your name, email, phone number and business name.</li>
              <li>
                What you tell us to do your setup or audit: answers on our forms, your workflow, documents and files you
                upload, and, if you choose to share them, login details for your Open To Close account (stored encrypted
                and used only to do the work you asked for).
              </li>
              <li>Your progress in our training, steps and resources, and messages you send our team.</li>
              <li>
                Payment details are entered on Stripe&rsquo;s secure checkout. We see what you paid and when, but never your
                full card number.
              </li>
              <li>
                Email activity: when we email you, we may see whether it was delivered and opened, so we know it reached
                you.
              </li>
              <li>Cookies that keep you signed in. We don&rsquo;t use advertising cookies.</li>
            </ul>
          ),
        },
        {
          heading: "How we use it",
          body: (
            <ul>
              <li>To provide the services you sign up for: setups, audits, training and support.</li>
              <li>To run your account, take payments and send receipts.</li>
              <li>To email you about your work with us and, if you&rsquo;ve opted in, news and offers. Every marketing email has an unsubscribe link.</li>
              <li>To keep the site secure and improve it.</li>
            </ul>
          ),
        },
        {
          heading: "Who we share it with",
          body: (
            <>
              <p>We don&rsquo;t sell your information. We share it only with the services that help us run this site, and only as needed:</p>
              <ul>
                <li>Supabase (our database and sign-in), Vercel (hosting) and Amazon Web Services (file storage and email)</li>
                <li>Stripe (payments)</li>
                <li>Anyone you ask us to work with, such as your team members</li>
              </ul>
              <p>We may also share information if the law requires it.</p>
            </>
          ),
        },
        {
          heading: "Google and YouTube",
          body: (
            <>
              <p>
                This site uses YouTube API Services so that our own team can publish our videos to our own YouTube channel.
                It doesn&rsquo;t connect to clients&rsquo; Google or YouTube accounts.
              </p>
              <p>
                When our channel is connected, we keep the access Google gives us encrypted on our server and use it only
                to upload our videos and show which channel is connected. We don&rsquo;t share it with anyone. Access can be
                removed at any time from the site or from{" "}
                <a href="https://security.google.com/settings/security/permissions" target="_blank" rel="noopener noreferrer">
                  Google&rsquo;s security settings
                </a>
                .
              </p>
              <p>
                Our use of information received from Google APIs follows the{" "}
                <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">
                  Google API Services User Data Policy
                </a>
                , including its Limited Use requirements. By using YouTube features you also agree to the{" "}
                <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">
                  YouTube Terms of Service
                </a>
                , and Google&rsquo;s handling of data is covered by the{" "}
                <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
                  Google Privacy Policy
                </a>
                .
              </p>
            </>
          ),
        },
        {
          heading: "How long we keep it, and your choices",
          body: (
            <>
              <p>
                We keep your information while you&rsquo;re a client and as long as needed afterward for our records and the
                law. You can ask us to see, correct or delete your information at any time by emailing{" "}
                <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.
              </p>
            </>
          ),
        },
        {
          heading: "Security",
          body: (
            <p>
              We use encrypted connections, encrypt sensitive details like passwords, and limit who on our team can see
              client information. No system is perfectly secure, but we work to protect yours.
            </p>
          ),
        },
        {
          heading: "Children",
          body: <p>Our services are for businesses and aren&rsquo;t meant for anyone under 18.</p>,
        },
        {
          heading: "Changes",
          body: (
            <p>
              If we change this policy, we&rsquo;ll update the date at the top of this page. Big changes will also be emailed
              to clients.
            </p>
          ),
        },
      ]}
    />
  );
}
