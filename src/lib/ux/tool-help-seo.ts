// Mode d'emploi et FAQ d'un outil tels que les voit un visiteur sans licence :
// lus par le prérendu (HTML statique, JSON-LD) et par <Seo> dans le navigateur.
// Mêmes fonctions que le bloc « Comment ça marche » de la page : aucun écart
// possible entre le texte indexé et le texte affiché.

import { toolConfigs } from '@/lib/pdf/tool-config';
import { effectiveLimits, isPremiumEnabled, isPremiumOnlyTool } from '@/lib/premium/plans';
import type { ToolHelpContent } from '@/lib/seo/routes';
import { PREMIUM_TOOL_FAQ, buildFaq, buildHowItWorks, type HelpPlan } from './tool-help';

export function toolHelpContent(toolId: string): ToolHelpContent | undefined {
  const config = toolConfigs[toolId];
  if (!config) return undefined;
  const enabled = isPremiumEnabled();
  const plan: HelpPlan = { limits: effectiveLimits({ enabled, premium: false }), free: enabled };
  const faq = buildFaq(config, plan);
  return {
    steps: buildHowItWorks(config, plan),
    faq: enabled && isPremiumOnlyTool(toolId) ? [PREMIUM_TOOL_FAQ, ...faq] : faq,
  };
}
