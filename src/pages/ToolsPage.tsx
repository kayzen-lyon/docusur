import { useState, useEffect } from "react";
import { tools } from "@/constants/tools";
import { ToolCard } from "@/components/docusur/ToolCard";
import { Search } from "lucide-react";

const ToolsPage = () => {
  const categories = ["Tous", ...Array.from(new Set(tools.map((t) => t.category)))];
  const [activeCategory, setActiveCategory] = useState("Tous");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    document.title = "Tous les outils : PDF, images, Office — 100 % local | DocuSûr";
  }, []);

  const filteredTools = tools.filter((t) => {
    const matchesCategory = activeCategory === "Tous" || t.category === activeCategory;
    const q = searchQuery.toLowerCase();
    const matchesSearch = t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  // Regroupe les résultats par catégorie (dans l'ordre d'apparition)
  const grouped = categories
    .filter((c) => c !== "Tous")
    .map((cat) => ({ cat, list: filteredTools.filter((t) => t.category === cat) }))
    .filter((g) => g.list.length > 0);

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-7xl mx-auto px-4 md:px-6 py-14 md:py-20">
        <div className="text-center mb-4 fade-up">
          <p className="eyebrow mb-3">Tous les outils</p>
          <h1 className="text-4xl md:text-5xl mb-4">La Suite DocuSûr</h1>
          <p className="text-lg text-muted-foreground max-w-3xl mx-auto">
            {tools.length} outils pour gérer, convertir et sécuriser vos PDF, images et documents Office — 100 % dans votre navigateur.
          </p>
        </div>

        <div className="flex flex-col md:flex-row items-center justify-between gap-6 my-10 sticky top-[72px] md:top-20 z-30 bg-background/90 backdrop-blur-md py-3 -mx-2 px-2 rounded-xl">
          <div className="flex flex-wrap gap-2 justify-center md:justify-start">
            {categories.map((category) => (
              <button
                key={category}
                onClick={() => setActiveCategory(category)}
                className={`px-4 py-2 rounded-full text-sm font-semibold transition-all duration-200 ${
                  activeCategory === category
                    ? "bg-primary text-primary-foreground shadow-md"
                    : "bg-card text-muted-foreground hover:bg-secondary border border-border"
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Rechercher un outil..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-card border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary outline-none transition-all"
            />
          </div>
        </div>

        {grouped.map(({ cat, list }) => (
          <section key={cat} className="mb-12">
            <div className="flex items-baseline gap-3 mb-5">
              <h2 className="text-lg font-bold text-navy">{cat}</h2>
              <span className="text-xs font-semibold text-muted-foreground">{list.length} outil{list.length > 1 ? "s" : ""}</span>
              <div className="flex-1 h-px bg-border" />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {list.map((tool) => (
                <ToolCard key={tool.id} {...tool} />
              ))}
            </div>
          </section>
        ))}

        {filteredTools.length === 0 && (
          <div className="py-20 text-center">
            <p className="text-muted-foreground text-lg">Aucun outil ne correspond à votre recherche.</p>
            <button
              onClick={() => { setSearchQuery(""); setActiveCategory("Tous"); }}
              className="mt-3 text-primary font-bold hover:underline"
            >
              Réinitialiser les filtres
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ToolsPage;
