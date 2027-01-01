import { ChevronRight } from "lucide-react";
import foodHygiene from "./food-hygiene-lessons.json";
import { t } from "./i18n";

type LessonPage = (typeof foodHygiene)[number];

// Study pages with explanations, diagrams and practice tests. Each page is a
// static file under public/lessons, so a link leaves the app, and the page has
// a link back. The pages and the list come from another repository: see
// "Lesson pages" in the README.
export function LessonPages() {
  return (
    <section className="deck-page">
      <header className="deck-head">
        <h1>{t("lessonsTitle")}</h1>
      </header>
      <div className="lesson-pages">
        <h2 id="food-hygiene">Food hygiene · 食品衛生責任者</h2>
        <p className="small">{t("lessonPagesHelp")}</p>
        <ol aria-labelledby="food-hygiene">{foodHygiene.map(lessonLink)}</ol>
      </div>
    </section>
  );
}
function lessonLink(lesson: LessonPage) {
  return (
    <li key={lesson.number}>
      <a href={lesson.href}>
        <span className="lesson-page-number" aria-hidden="true">
          {lesson.number}
        </span>
        <span className="lesson-page-title">
          {lesson.title}
          <small>{lesson.chapter}</small>
        </span>
        <ChevronRight size={17} aria-hidden="true" />
      </a>
    </li>
  );
}
