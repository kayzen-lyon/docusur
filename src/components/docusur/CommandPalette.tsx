import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem,
} from "@/components/ui/command";
import { tools } from "@/constants/tools";

// Palette de commandes globale (⌘K / Ctrl+K) : recherche instantanée parmi tous les outils.
export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("open-command-palette", onOpen);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("open-command-palette", onOpen);
    };
  }, []);

  const go = (path: string) => {
    setOpen(false);
    navigate(path);
  };

  const byCategory = tools.reduce<Record<string, typeof tools>>((acc, t) => {
    (acc[t.category] ||= []).push(t);
    return acc;
  }, {});

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Rechercher un outil… (fusionner, OCR, protéger…)" />
      <CommandList>
        <CommandEmpty>Aucun outil trouvé.</CommandEmpty>
        <CommandGroup heading="Navigation">
          <CommandItem value="tous les outils suite" onSelect={() => go("/outils")}>Tous les outils</CommandItem>
          <CommandItem value="securite" onSelect={() => go("/securite")}>Sécurité</CommandItem>
          <CommandItem value="tarifs" onSelect={() => go("/tarifs")}>Tarifs</CommandItem>
        </CommandGroup>
        {Object.entries(byCategory).map(([cat, list]) => (
          <CommandGroup key={cat} heading={cat}>
            {list.map((t) => (
              <CommandItem key={t.id} value={`${t.name} ${t.description}`} onSelect={() => go(`/outils/${t.id}`)}>
                <t.icon className={`mr-2 h-4 w-4 ${t.color}`} />
                {t.name}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  );
}
