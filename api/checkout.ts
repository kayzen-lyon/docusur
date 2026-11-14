// POST /api/checkout { plan } → { url } : page de paiement Stripe Checkout,
// en mode abonnement. Appelée par la page des tarifs.

import type { CheckoutRequest, CheckoutResponse } from '../src/lib/premium/contract.js';
import { createHandler } from './_lib/handler.js';
import { jsonResponse } from './_lib/http.js';
import { createCheckoutSession } from './_lib/stripe.js';
import { parseCheckoutBody } from './_lib/validate.js';

const handler = createHandler<CheckoutRequest>({
  name: 'checkout',
  maxPerMinute: 10,
  parse: parseCheckoutBody,
  async handle({ config, body, siteOrigin }) {
    const url = await createCheckoutSession(config.stripeSecretKey, {
      priceId: config.prices[body.plan],
      siteOrigin,
    });
    const response: CheckoutResponse = { url };
    return jsonResponse(response);
  },
});

export default { fetch: handler };
