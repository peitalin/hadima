# Instructions for agents

The card format, the audio rules and the deploy steps are in [README.md](README.md).

## Which cards to add

The learner studies Japanese to work at a bakery cafe in Japan. Each card must
help with that work or with daily life. A smaller deck of useful words is better
than a complete deck.

Ask this question for each word: will the learner hear it, read it or say it in a
normal week at work or in the city? If the answer is no, leave the word out.

**Add these first**

- Work at a bakery cafe: customers, orders, payment, ingredients, tools, baking
  steps, instructions from a manager, shifts, and polite phrases for service.
- Food safety: the words of the food hygiene decks and their test.
- Daily life: numbers, time, shops, trains, weather, health and small talk.
- Grammar. Keep each grammar form of a Genki lesson, with common words in its sentences.
- The main word lists of Genki, and the class phrases such as 手をあげてください. The
  learner does the Genki exercises, and they use these words.

**Leave these out**

- Words about customs, such as New Year dishes and greetings, Tanabata, kabuki and
  calligraphy. Keep the few that people use all the time: お正月, お祭り, 神社.
- Rare or formal words, such as 中近東, 勤勉な, 旅券 and 赤十字. A kanji page of a
  textbook often lists these only as examples of a reading.
- Medical words that the learner does not need at work: types of doctors, treatments and
  symptoms such as 整形外科, 抗生物質, 虫歯 and かゆい. Keep the few words to say that
  you are ill or hurt at work, such as 頭が痛い, 気分が悪い, 下痢, けが and やけど. The
  words must also be so basic that a child of 5 or 6 years knows them. The words of the
  food hygiene test stay.
- Jobs of famous people and specialists, words from the stories of a textbook, and rare
  colours, such as 大統領, 女優, 昔々, 願い and 銀色.
- Terms about grammar or textbooks, such as かたい言い方 and 〜行目.
- Names of people and places, and loanwords that need no study, such as アウトドア.
- A second card for a single word, if a card in the same deck group has the same
  meaning. A repeat of a common, useful phrase is good practice, so keep it: やめろ！,
  すみません and おねがいします can have two cards.

A textbook list is not a reason to add a word. If a rare word is in the work or the
food hygiene test, it is useful: 労働 stays because of 労働衛生.

## How the answer of a sentence looks

The learner reads English that keeps the Japanese grammar, to learn how the
Japanese sentence works. Use this style for almost every card with a sentence, or
with a phrase of two or more words. A card with one word does not need it.

After the answer is revealed, the card shows these lines, from top to bottom:

1. The Japanese sentence in parts. Each part has its own colour.
2. Under each part, its English meaning in the same colour.
3. The direct translation of the full sentence. It keeps the Japanese grammar.
4. The usual English, small.

```markdown
温泉に行ったことがあります。
?
I have been to a hot spring.
**Direct:** The experience of “went to a hot spring” exists.
**Words:** [["温泉に", "to a hot spring"], ["行った", "went", "いった"], ["ことが", "the experience of"], ["あります。", "exists"]]
**Reading:** おんせんにいったことがあります。
**Romaji:** onsen ni itta koto ga arimasu.
**Category:** 〜ことがある
```

The line below `?` is the usual English. The app sets the colours, so write only the
parts. Obey these rules:

- Give each sentence both a `**Direct:**` line and a `**Words:**` line.
- Cut the sentence where the grammar changes: a noun with its particle, a verb with
  its ending. Use 1 to 8 parts. Together, the parts must be the exact Japanese line.
- Let the English of a part show its particle: 温泉に is “to a hot spring”, 本を is
  “a book (object)”, 私は is “as for me,”.
- Do not change the grammar to make the English sound natural. The natural English
  has its own line.
- Put words that the Japanese leaves out in brackets: (I), (it).
- Use the same English for the same grammar on every card. The list is in the README,
  under “Direct translations”.
- If the answer is Japanese, the parts and the direct translation are those of the answer.
  The app then shows the direct translation below the Japanese answer.
- Explain a grammar form in one short `**Notes:**` line, if the form is new.
- In a grammar deck, also explain each new form under `## Grammar points`, with a table
  of the forms that go before it. The `###` title is the category of its cards.

## How to make a conversation card

The learner also practices to speak. A conversation card has a line that a customer, a
manager or a colleague says, and a good answer. The format is in the README, under
“Speak mode”. Obey these rules:

- Use only lines that people say in a normal week at a bakery cafe.
- Write in the `**Speak:**` line what to say, in simple English. Do not give Japanese
  words or the grammar.
- Keep the answer short: one or two sentences that the learner can say in five seconds.
- Give the answer a `**Direct:**` and a `**Words:**` line. Give the direct translation of
  the other person's line in the last `**Notes:**` line.

## How to make cards from a book or other content

1. List the words, the phrases and the grammar forms of the source. Remove those that
   the rules above leave out.
2. Search `decks/` for each word. Do not add a word that the same deck group has. A
   common phrase can come again.
3. Write one or more short sentences for each grammar form. Use words that the learner
   knows from this lesson or the lessons before it. Do not copy long passages of a
   book, because this repository is public.
4. Write each sentence card in the style above.
5. Make a recording of each prompt, each Japanese answer and each part, in both
   voices. Check the recordings for the faults in the README, under “Japanese
   pronunciation”.
6. Check that each card has four answer choices, and that no recording is missing.
7. Build a migration, test it on a copy of the data, and run the tests.
8. Show the learner the list of new cards, and the words that you left out.

## How to remove a card

1. Check that no sentence, note or test question needs the word.
2. Delete the card from its Markdown file. Do not use its ID again for a different card.
3. Build a migration with `npm run content-migration`. It archives the card, so its
   reviews stay and the card can come back.
4. Tell the learner which words you removed.

If you are not sure about a word, keep it and ask.
