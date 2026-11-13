import { Link } from "react-router-dom";
import type { LucideIcon } from "lucide-react";

interface ToolCardProps {
  id: string;
  name: string;
  description: string;
  icon: LucideIcon;
  color: string;
}

export function ToolCard({ id, name, description, icon: Icon, color }: ToolCardProps) {
  return (
    <Link
      to={`/outils/${id}`}
      className="group flex h-full flex-col items-center text-center gap-3 rounded-2xl border border-border bg-card p-5 shadow-e1 transition-all duration-300 ease-apple hover:-translate-y-1 hover:border-primary/40 hover:shadow-e3 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <span
        className={`w-12 h-12 rounded-xl flex items-center justify-center bg-secondary ${color} transition-colors duration-300 group-hover:bg-primary group-hover:text-primary-foreground`}
      >
        <Icon className="w-6 h-6" aria-hidden="true" />
      </span>
      <span className="space-y-1">
        <span className="block font-display text-sm font-bold leading-snug text-navy group-hover:text-primary transition-colors">
          {name}
        </span>
        <span className="block text-xs text-muted-foreground line-clamp-2 leading-relaxed">{description}</span>
      </span>
    </Link>
  );
}
