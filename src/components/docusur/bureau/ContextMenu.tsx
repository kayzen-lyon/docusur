import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import * as Menu from "@radix-ui/react-context-menu";
import {
  ArrowLeft, ArrowRight, ClipboardPaste, Copy, ExternalLink, LayoutGrid, Link2, Maximize2, Minus, Moon, MousePointerClick,
  Scissors, Search, Sun, TextSelect, X, type LucideIcon,
} from "lucide-react";
import { useHistoryPosition } from "@/hooks/use-history-position";
import { commander } from "@/lib/bureau/fenetre";
import { contexteDe, type Champ, type Contexte } from "@/lib/bureau/menu";
import { SITE_URL } from "@/lib/site";
import { toggleThemeMode, useThemeMode } from "../ThemeToggle";

interface ItemProps {
  icon: LucideIcon | string | null;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  onSelect: () => void;
}

function Item({ icon: Icon, label, shortcut, disabled, danger, onSelect }: ItemProps) {
  return (
    <Menu.Item className="menu-ligne" data-danger={danger || undefined} disabled={disabled} onSelect={onSelect}>
      {typeof Icon === "string" ? (
        // Pictogramme recopié d'un bouton de cette même page.
        <span className="menu-icone" aria-hidden="true" dangerouslySetInnerHTML={{ __html: Icon }} />
      ) : (
        <span className="menu-icone" aria-hidden="true">{Icon && <Icon />}</span>
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {shortcut && <kbd>{shortcut}</kbd>}
    </Menu.Item>
  );
}

const Title = ({ children }: { children: ReactNode }) => <Menu.Label className="menu-titre">{children}</Menu.Label>;
const Line = () => <Menu.Separator className="menu-trait" />;

const copy = (text: string) => void navigator.clipboard.writeText(text).catch(() => undefined);

async function paste(field: Champ) {
  const text = await navigator.clipboard.readText().catch(() => "");
  if (!text) return;
  field.focus();
  // Seule façon d'écrire en gardant Ctrl + Z et les écouteurs du champ.
  document.execCommand("insertText", false, text);
}

/** Menu du clic droit de l'application Windows, à la place de celui d'Edge. */
export function AppContextMenu() {
  const navigate = useNavigate();
  const { canGoBack, canGoForward } = useHistoryPosition();
  const theme = useThemeMode();
  const trigger = useRef<HTMLSpanElement>(null);
  /** Action à exécuter une fois le menu fermé et le focus rendu. */
  const pending = useRef<(() => void) | null>(null);
  const origin = useRef<HTMLElement | null>(null);
  const [context, setContext] = useState<Contexte>({ type: "page" });

  useEffect(() => {
    const open = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (event.defaultPrevented || !target || target === trigger.current) return;
      event.preventDefault();
      if (target.closest(".menu-app")) return;
      setContext(contexteDe(target));
      origin.current = document.activeElement as HTMLElement | null;
      // Touche Menu du clavier : pas de position, on part de l'élément.
      const box = target.getBoundingClientRect();
      const keyboard = event.clientX === 0 && event.clientY === 0;
      const position = keyboard ? { clientX: box.left + 12, clientY: box.bottom } : { clientX: event.clientX, clientY: event.clientY };
      trigger.current?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, ...position }));
    };
    document.addEventListener("contextmenu", open);
    return () => document.removeEventListener("contextmenu", open);
  }, []);

  const later = (action: () => void) => () => { pending.current = action; };
  const inField = (field: Champ, action: string) => later(() => { field.focus(); document.execCommand(action); });

  const content = () => {
    switch (context.type) {
      case "champ": {
        const { champ, selection, copiable, modifiable } = context;
        return (
          <>
            <Item icon={Scissors} label="Couper" shortcut="Ctrl+X" disabled={!selection || !copiable || !modifiable} onSelect={inField(champ, "cut")} />
            <Item icon={Copy} label="Copier" shortcut="Ctrl+C" disabled={!selection || !copiable} onSelect={inField(champ, "copy")} />
            <Item icon={ClipboardPaste} label="Coller" shortcut="Ctrl+V" disabled={!modifiable} onSelect={later(() => void paste(champ))} />
            <Line />
            <Item icon={TextSelect} label="Tout sélectionner" shortcut="Ctrl+A" onSelect={inField(champ, "selectAll")} />
          </>
        );
      }
      case "texte":
        return <Item icon={Copy} label="Copier" shortcut="Ctrl+C" onSelect={later(() => copy(context.texte))} />;
      case "zone":
        return (
          <>
            {context.nom && <Title>{context.nom}</Title>}
            {context.actions.map((action) => (
              <Item key={action.libelle} icon={action.icone} label={action.libelle} danger={action.danger} onSelect={later(action.agir)} />
            ))}
          </>
        );
      case "lien": {
        const { adresse, interne, ouvrir } = context;
        const publique = interne ? SITE_URL + adresse.pathname + adresse.hash : adresse.href;
        const mail = adresse.protocol === "mailto:";
        return (
          <>
            {interne && <Item icon={MousePointerClick} label="Ouvrir" onSelect={later(ouvrir)} />}
            <Item
              icon={ExternalLink}
              label={mail ? "Écrire à cette adresse" : "Ouvrir dans le navigateur"}
              onSelect={later(() => void window.open(publique, "_blank", "noopener"))}
            />
            <Line />
            <Item icon={Link2} label={mail ? "Copier l'adresse" : "Copier le lien"} onSelect={later(() => copy(mail ? decodeURIComponent(adresse.pathname) : publique))} />
          </>
        );
      }
      case "barre":
        return (
          <>
            <Item icon={Minus} label="Réduire" onSelect={later(() => void commander("reduire"))} />
            <Item icon={Maximize2} label="Agrandir ou restaurer" onSelect={later(() => void commander("agrandir"))} />
            <Line />
            <Item icon={X} label="Fermer" shortcut="Alt+F4" danger onSelect={later(() => void commander("fermer"))} />
          </>
        );
      default:
        return (
          <>
            <Item icon={ArrowLeft} label="Page précédente" shortcut="Alt+←" disabled={!canGoBack} onSelect={later(() => navigate(-1))} />
            <Item icon={ArrowRight} label="Page suivante" shortcut="Alt+→" disabled={!canGoForward} onSelect={later(() => navigate(1))} />
            <Line />
            <Item icon={Search} label="Rechercher un outil" shortcut="Ctrl+K" onSelect={later(() => window.dispatchEvent(new Event("open-command-palette")))} />
            <Item icon={LayoutGrid} label="Tous les outils" onSelect={later(() => navigate("/outils"))} />
            <Line />
            <Item
              icon={theme === "dark" ? Sun : Moon}
              label={theme === "dark" ? "Passer au thème clair" : "Passer au thème sombre"}
              onSelect={later(toggleThemeMode)}
            />
          </>
        );
    }
  };

  return (
    <Menu.Root modal={false}>
      <Menu.Trigger asChild><span ref={trigger} className="sr-only" aria-hidden="true" /></Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          className="menu-app"
          collisionPadding={8}
          loop
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const action = pending.current;
            pending.current = null;
            if (origin.current?.isConnected) origin.current.focus({ preventScroll: true });
            action?.();
          }}
        >
          {content()}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
