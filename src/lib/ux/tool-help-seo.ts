// Mode d'emploi et FAQ d'un outil : lus par le prérendu (HTML statique,
// JSON-LD) et par <Seo> dans le navigateur. Mêmes fonctions que le bloc
// « Comment ça marche » de la page : aucun écart possible entre le texte
// indexé et le texte affiché.

import { toolConfigs } from '@/lib/pdf/tool-config';
import type { ToolHelpContent } from '@/lib/seo/routes';
import { buildFaq, buildHowItWorks } from './tool-help';

export function toolHelpContent(toolId: string): ToolHelpContent | undefined {
  const config = toolConfigs[toolId];
  if (!config) return undefined;
  return { steps: buildHowItWorks(config), faq: buildFaq(config) };
}
