// POST /api/portal { licenceKey } → { url } : portail client Stripe (moyen de
// paiement, factures, résiliation). Retour vers <site>/premium.

import type { PortalRequest, PortalResponse } from '../src/lib/premium/contract.js';
import { createHandler } from './_lib/handler.js';
import { ApiError, jsonResponse } from './_lib/http.js';
import { StripeError, createPortalSession } from './_lib/stripe.js';
import { verifyLicenceKey } from './_lib/tokens.js';
import { parsePortalBody } from './_lib/validate.js';

const handler = createHandler<PortalRequest>({
  name: 'portal',
  maxPerMinute: 10,
  parse: parsePortalBody,
  async handle({ config, body, siteOrigin }) {
    const licence = verifyLicenceKey(body.licenceKey, config.keys.publicKey);
    if (!licence) throw new ApiError('invalid_licence');

    try {
      const url = await createPortalSession(config.stripeSecretKey, {
        customer: licence.cus,
        returnUrl: `${siteOrigin}/premium`,
      });
      const response: PortalResponse = { url };
      return jsonResponse(response);
    } catch (error) {
      // Client supprimé chez Stripe : il n'y a plus d'abonnement à gérer.
      if (error instanceof StripeError && error.notFound) throw new ApiError('inactive');
      throw error;
    }
  },
});

export default { fetch: handler };
