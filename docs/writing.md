# Documentation language

All documents in this repository are in English and use ASD-STE100 Simplified Technical English (STE). STE makes text easy to read for persons who do not speak English as a first language. The full specification is free from the [ASD-STE100 site](https://www.asd-ste100.org/).

## Primary rules
- Use a maximum of 20 words in an instruction and 25 words in a description.
- Write one instruction in each sentence. Start it with a verb.
- Use the active voice. Use the passive voice only when the person or item that does the action is not important.
- Use the simple present, simple past or simple future tense.
- Do not use the `-ing` form of a verb, unless it is part of a technical name.
- Do not use contractions or semicolons.
- Use one word for one meaning, and use the same word each time.
- Use "must" for a mandatory action and "can" for a possible action. Do not use "should" or "may".
- Use a maximum of three nouns together.
- Use a maximum of six sentences in a paragraph.
- Use a list for a sequence or for many items.

## Technical names
STE permits the technical names and technical verbs of a subject. In this project they include:
- Padel words: rally, serve, volley, lob, smash, bandeja, víbora, split step, glass, court, racket.
- Software words: commit, push, merge, pull request, workflow, branch, click, load.
- Names on the screen, such as "Settings".

## Exceptions
- A text that the owner wrote keeps its words. Put it between `<!-- owner text: start -->` and `<!-- owner text: end -->`. The document check then ignores it.
- Legal texts keep their official words: `LICENSE`, `vendor/three.LICENSE` and `CODE_OF_CONDUCT.md`.
- The text that a user of the app sees is Russian in the code, because it is the translation key. Refer to [CONTRIBUTING.md](../CONTRIBUTING.md).

## Automatic check
`npm run lint:docs` finds long sentences, long paragraphs, contractions, semicolons and some words that STE does not permit. It also finds links to files that do not exist. It does not know the full STE dictionary. Thus a reviewer must also read the text.
