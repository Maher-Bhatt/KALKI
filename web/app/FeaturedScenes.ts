import { MARKETPLACE_CATALOG } from "@/lib/marketplace";

export const featured = ["monsoon-local", "salt-lake", "jellyfish-radio", "kite-festival"].map(id => {
  const item = MARKETPLACE_CATALOG.find(item => item.id === id)!;
  const { preset, bgTop, bgBottom, edition } = item.liveSpec!;
  return { id, name: item.name, live: { preset, bgTop, bgBottom, edition,
    glowA: item.previewAccent, glowB: bgTop, particleColor: "#ffffff" } };
});
