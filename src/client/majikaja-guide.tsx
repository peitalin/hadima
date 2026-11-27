import * as store from "./store";

type GuideKind = "progress" | "import" | "search" | "settings";
const messages: Record<GuideKind, { en: string; fr: string }> = {
  progress: {
    en: "Here’s how your practice is growing. Review your activity and see which cards are ready next.",
    fr: "Voici les progrès de votre pratique. Consultez votre activité et les prochaines cartes à réviser.",
  },
  import: {
    en: "Choose your Markdown notes and any audio or images together. Choose a folder to keep everything connected.",
    fr: "Choisissez vos notes Markdown avec leurs fichiers audio et images. Un dossier permet de conserver leurs liens.",
  },
  search: {
    en: "Find a collection, deck, or topic to practice.",
    fr: "Trouvez une collection, un paquet ou un thème à pratiquer.",
  },
  settings: {
    en: "Make this space yours. Adjust your study preferences and manage your backups here.",
    fr: "Personnalisez votre espace. Réglez vos préférences et gérez vos sauvegardes ici.",
  },
};
export function MajikajaGuide({ kind }: { kind: GuideKind }) {
  return (
    <aside className={`majikaja-guide majikaja-guide-${kind}`}>
      <img src="/images/majikaja-guide.png" alt="" width={112} height={144} />
      <div>
        <strong>Majikaja</strong>
        <p>{messages[kind][store.locale() === "fr" ? "fr" : "en"]}</p>
      </div>
    </aside>
  );
}
