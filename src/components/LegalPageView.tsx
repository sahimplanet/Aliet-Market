import { ArrowLeft } from 'lucide-react';

interface LegalPageViewProps {
  page: 'privacy' | 'terms';
  onBack: () => void;
  onNavigateLegal: (page: 'privacy' | 'terms') => void;
}

const LAST_UPDATED = 'December 19, 2026';

export function LegalPageView({ page, onBack, onNavigateLegal }: LegalPageViewProps) {
  const isPrivacy = page === 'privacy';

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-8">
      <div className="mb-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#007185] hover:text-[#C7511F] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Aliet Mart</span>
        </button>

        <div className="flex items-center gap-2 text-xs">
          <a
            href="/privacy"
            onClick={(e) => {
              e.preventDefault();
              onNavigateLegal('privacy');
            }}
            className={`px-3 py-1.5 rounded border font-medium ${
              isPrivacy
                ? 'bg-[#232F3E] text-white border-[#232F3E]'
                : 'bg-white text-[#0F1111] border-[#D5D9D9] hover:bg-[#F7FAFA]'
            }`}
          >
            Privacy Policy
          </a>
          <a
            href="/terms"
            onClick={(e) => {
              e.preventDefault();
              onNavigateLegal('terms');
            }}
            className={`px-3 py-1.5 rounded border font-medium ${
              !isPrivacy
                ? 'bg-[#232F3E] text-white border-[#232F3E]'
                : 'bg-white text-[#0F1111] border-[#D5D9D9] hover:bg-[#F7FAFA]'
            }`}
          >
            Terms of Service
          </a>
        </div>
      </div>

      <article className="bg-white border border-[#D5D9D9] rounded-md p-6 sm:p-8 text-[#0F1111] space-y-6">
        <header className="border-b border-[#E7E7E7] pb-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#565959]">
            Aliet Mart Legal
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold mt-1">
            {isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
          </h1>
          <p className="text-xs text-[#565959] mt-2">Last updated: {LAST_UPDATED}</p>
        </header>

        {isPrivacy ? (
          <div className="space-y-6 text-sm leading-relaxed text-[#0F1111]">
            <section className="space-y-2">
              <h2 className="text-base font-bold">1. Overview</h2>
              <p className="text-[#333333]">
                Aliet Mart is a multi-seller online marketplace where individuals and businesses can
                open shops, list items, and process customer orders. This Privacy Policy explains
                what information we collect, how we use it, and how we protect it when you visit
                or use Aliet Mart.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold">2. Information We Collect</h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#333333]">
                <li>
                  <strong className="text-[#0F1111]">Account &amp; Sign-In Data:</strong> When you
                  register or sign in with Email &amp; Password or a connected identity provider
                  (Google, Microsoft, Meta, or GitHub via Supabase authentication), we receive your
                  verified email address, display name, and account provider identifier.
                </li>
                <li>
                  <strong className="text-[#0F1111]">Shop &amp; Listing Data:</strong> Store names,
                  descriptions, categories, currency settings, product listings, pricing, inventory
                  quantities, and images uploaded by store owners.
                </li>
                <li>
                  <strong className="text-[#0F1111]">Order &amp; Checkout Data:</strong> Buyer
                  name, email address, shipping address, purchased items, order totals, and order
                  status needed to fulfill purchases.
                </li>
                <li>
                  <strong className="text-[#0F1111]">Essential Session Cookies:</strong> We set
                  HTTP-only session cookies to keep you signed in securely and single-use OAuth
                  state cookies to protect sign-in callbacks from forgery.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold">3. How We Use Information</h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#333333]">
                <li>Authenticate your account and maintain secure signed-in sessions.</li>
                <li>Display public storefronts, listings, and seller shop directories.</li>
                <li>Process orders, track fulfillment status, and manage store inventory.</li>
                <li>Enforce account safety, including store-level buyer suspensions and rate limits.</li>
                <li>Prevent abuse, fraud, unauthorized access, and cross-origin attacks.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold">4. Data Sharing &amp; Access Controls</h2>
              <p className="text-[#333333]">
                We do not sell your personal information. Full buyer contact details and shipping
                addresses for an order are visible only to the buyer who placed the order and the
                owner of the shop fulfilling that order. Non-owners viewing a public shop console
                see masked customer names and emails and cannot access shipping addresses or
                modify store settings.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold">5. Third-Party Sign-In &amp; Integrations</h2>
              <p className="text-[#333333]">
                When you choose to sign in using Google, Microsoft, Meta, or GitHub, those
                providers process your sign-in under their own privacy policies and return only
                basic verified profile details required to sign you in. Store owners may also see
                optional Meta Ads Manager configuration fields inside Settings; advertising
                tracking is inactive unless explicitly connected and enabled.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold">6. Data Security &amp; Retention</h2>
              <p className="text-[#333333]">
                Passwords are stored using salted scrypt hashing, session cookies are marked{' '}
                <code className="px-1 py-0.5 bg-[#F0F2F2] rounded text-xs">HttpOnly</code>, and
                requests are protected with strict origin verification, security headers, and
                parameterized database queries. We retain account, shop, and order records only as
                long as needed to provide the marketplace service or satisfy legal obligations.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold">7. Your Choices &amp; Data Deletion</h2>
              <p className="text-[#333333]">
                You can sign out at any time to clear your active session cookie, remove product
                listings you own from your Shop Console, or request deletion of your account and
                associated data by contacting the Aliet Mart administrator.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold">8. Contact</h2>
              <p className="text-[#333333]">
                Questions about this Privacy Policy or data-deletion requests can be sent to{' '}
                <a
                  href="mailto:support@alietmart.example"
                  className="text-[#007185] hover:text-[#C7511F] hover:underline"
                >
                  support@alietmart.example
                </a>
                .
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-6 text-sm leading-relaxed text-[#0F1111]">
            <section className="space-y-2">
              <h2 className="text-base font-bold">1. Acceptance of Terms</h2>
              <p className="text-[#333333]">
                By accessing or using Aliet Mart, creating an account, opening a shop, or placing
                an order, you agree to be bound by these Terms of Service and our{' '}
                <a
                  href="/privacy"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateLegal('privacy');
                  }}
                  className="text-[#007185] hover:text-[#C7511F] hover:underline"
                >
                  Privacy Policy
                </a>
                . If you do not agree, do not use the service.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold">2. Accounts &amp; Security</h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#333333]">
                <li>
                  You must provide accurate information and keep your login credentials secure.
                </li>
                <li>
                  Accounts created through Google, Microsoft, Meta, or GitHub must use a verified
                  email address.
                </li>
                <li>
                  You are responsible for all activity carried out under your account and any shop
                  you own.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold">3. Seller Responsibilities</h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#333333]">
                <li>
                  Shop owners are responsible for accurate titles, descriptions, pricing, currency
                  selection, stock counts, and timely order fulfillment.
                </li>
                <li>
                  You may not list illegal, counterfeit, stolen, hazardous, deceptive, or
                  infringing items, or upload unauthorized or malicious content.
                </li>
                <li>
                  Only the owner of a shop may modify its settings, add or edit inventory, update
                  order statuses, or suspend customers within that shop.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold">4. Orders &amp; Buyer Conduct</h2>
              <p className="text-[#333333]">
                When you place an order, you agree to provide accurate contact and shipping
                information. All totals, shipping thresholds, and inventory deductions are
                calculated and verified on the server. Shop owners may pause new customer orders or
                suspend abusive buyer accounts from ordering from their shop.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold">5. Public Consoles &amp; Acceptable Use</h2>
              <p className="text-[#333333]">
                Public shops are view-only for non-owners. You agree not to scrape customer data,
                attempt to bypass authentication or CSRF protections, interfere with rate limits,
                or probe other merchants&apos; accounts or orders.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold">6. Suspension &amp; Termination</h2>
              <p className="text-[#333333]">
                We reserve the right to suspend or terminate accounts, remove listings, or restrict
                marketplace access for violations of these Terms, suspected fraud, or conduct that
                harms other users.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold">7. Disclaimers &amp; Limitation of Liability</h2>
              <p className="text-[#333333]">
                Aliet Mart is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo;
                basis without warranties of any kind. To the fullest extent permitted by law, Aliet
                Mart is not liable for indirect, incidental, or consequential damages arising from
                marketplace listings, third-party authentication providers, or seller transactions.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold">8. Changes to These Terms</h2>
              <p className="text-[#333333]">
                We may update these Terms from time to time. Continued use of Aliet Mart after an
                update is posted constitutes acceptance of the revised Terms. Questions may be sent
                to{' '}
                <a
                  href="mailto:support@alietmart.example"
                  className="text-[#007185] hover:text-[#C7511F] hover:underline"
                >
                  support@alietmart.example
                </a>
                .
              </p>
            </section>
          </div>
        )}
      </article>
    </div>
  );
}
