import { BookOpen, Languages, X } from "lucide-react";
import type { Card, Locale } from "../domain/model";
import { answerContent } from "../domain/card-content";
import {
  learningContext,
  type LearningContext,
  type LearningPhrase,
} from "../domain/learning-context";
import {
  Drawer,
  DrawerTrigger,
  DrawerContent,
  DrawerClose,
  DrawerTitle,
  DrawerDescription,
} from "./ui/drawer";

export function WordDrawers({ card, locale }: { card: Card; locale: Locale }) {
  const french = locale === "fr";
  const result = learningContext(card);
  return (
    <div className="word-drawer-triggers">
      <Drawer swipeDirection="right">
        <DrawerTrigger className="secondary">
          <BookOpen size={16} />
          {french ? "En contexte" : "Word context"}
        </DrawerTrigger>
        <DrawerContent>
          <header className="learning-drawer-header">
            <DrawerTitle>{french ? "En contexte" : "Word context"}</DrawerTitle>
            <DrawerDescription>
              {french
                ? "Un exemple pour comprendre l’usage."
                : "See how the word works in a sentence."}
            </DrawerDescription>
            <DrawerClose
              className="drawer-close"
              aria-label={french ? "Fermer" : "Close"}
            >
              <X size={20} />
            </DrawerClose>
          </header>
          <div className="learning-drawer-body">
            <p className="drawer-word" lang={card.promptLanguage}>
              {card.front}
            </p>
            <p lang={card.answerLanguage}>{answerContent(card).reference}</p>
            {result.kind === "ready" ? (
              <>
                <h3>{french ? "Exemple" : "Example sentence"}</h3>
                <p className="context-sentence" lang="ja">
                  {result.context.phrases.map(japanesePhrase)}
                </p>
                <p lang="en">
                  {englishPhrases(result.context).map(englishText).join(" ")}
                </p>
                <p className="usage-note">{result.context.usage}</p>
              </>
            ) : (
              <p className="usage-note">
                {result.kind === "invalid"
                  ? french
                    ? "Les données de contexte sont invalides dans le fichier Markdown."
                    : "The context data in this Markdown card is invalid."
                  : french
                    ? "Cette carte n’a pas encore d’exemple. Ajoutez un champ Context dans son fichier Markdown."
                    : "This card has no example yet. Add a Context field to its Markdown file."}
              </p>
            )}
          </div>
        </DrawerContent>
      </Drawer>
      {(result.kind === "ready" ||
        card.promptLanguage === "en" ||
        card.answerLanguage === "en") && (
        <Drawer swipeDirection="right">
          <DrawerTrigger className="secondary">
            <Languages size={16} />
            {french ? "Traduction anglaise" : "English translation"}
          </DrawerTrigger>
          <DrawerContent>
            <header className="learning-drawer-header">
              <DrawerTitle>
                {french ? "Traduction anglaise" : "English translation"}
              </DrawerTitle>
              <DrawerDescription>
                {french
                  ? "Les couleurs et les numéros relient les groupes de mots."
                  : "Colors and numbers connect matching phrases."}
              </DrawerDescription>
              <DrawerClose
                className="drawer-close"
                aria-label={french ? "Fermer" : "Close"}
              >
                <X size={20} />
              </DrawerClose>
            </header>
            <div className="learning-drawer-body">
              {result.kind === "ready" ? (
                <>
                  <p className="small">
                    {french ? "Exemple en contexte" : "Example in context"}
                  </p>
                  <h3>{french ? "Japonais" : "Japanese"}</h3>
                  <div className="aligned-sentence" lang="ja">
                    {result.context.phrases.map(coloredJapanese)}
                  </div>
                  <h3>English</h3>
                  <div className="aligned-sentence" lang="en">
                    {englishPhrases(result.context).map(coloredEnglish)}
                  </div>
                  <p className="usage-note">{result.context.usage}</p>
                </>
              ) : (
                <>
                  <p className="drawer-word" lang={card.promptLanguage}>
                    {card.front}
                  </p>
                  <p lang={card.answerLanguage}>
                    {answerContent(card).reference}
                  </p>
                  <p className="usage-note">
                    {french
                      ? "Aucun groupe de mots associé pour cette carte."
                      : "This card has no authored phrase matches yet."}
                  </p>
                </>
              )}
            </div>
          </DrawerContent>
        </Drawer>
      )}
    </div>
  );
}
function japanesePhrase(phrase: LearningPhrase) {
  return (
    <span key={phrase.id}>
      {phrase.reading ? (
        <ruby>
          {phrase.ja}
          <rt>{phrase.reading}</rt>
        </ruby>
      ) : (
        phrase.ja
      )}
    </span>
  );
}
function coloredJapanese(phrase: LearningPhrase) {
  return (
    <span
      className={`phrase-chip phrase-${phrase.id}`}
      data-phrase={phrase.id}
      key={phrase.id}
    >
      <sup>{phrase.id}</sup>
      {japanesePhrase(phrase)}
    </span>
  );
}
function coloredEnglish(phrase: LearningPhrase) {
  return (
    <span
      className={`phrase-chip phrase-${phrase.id}`}
      data-phrase={phrase.id}
      key={phrase.id}
    >
      <sup>{phrase.id}</sup>
      {phrase.en}
    </span>
  );
}
function englishText(phrase: LearningPhrase): string {
  return phrase.en;
}
function findPhrase(context: LearningContext, id: number): LearningPhrase {
  const phrase = context.phrases.find(matchesId.bind(null, id));
  if (!phrase) throw new Error("Validated phrase is missing");
  return phrase;
}
function matchesId(id: number, phrase: LearningPhrase): boolean {
  return id === phrase.id;
}
function englishPhrases(context: LearningContext): LearningPhrase[] {
  return context.englishOrder.map(findPhrase.bind(null, context));
}
