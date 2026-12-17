# Changelog

## 1.16.0 — a pronoun for God takes a capital in the speaker's own words, never in a quotation (2026-12-17)

`SOURCE-OF-TRUTH.md` was amended first, in its own commit (4.2, 5, 6). The artifact's connector list does not change. The instructions sent with a guide grow by one line, 281 characters, and 33 more when the guide has a written script.

Published 2026-12-17. To go back: publish `dist/index.html` from the tag `v1.15.0`, which is byte for byte what was live before.

What happened
- Some "he" and "him" for Jesus came out small and some with a capital, in the same guide. There was no rule: the tool wrote God, Lord and Holy Spirit with a capital, and left every pronoun as Descript had it.
- The team's decision (Noah, 2026-12-17): in the written scripts the pronouns of God the Father, Jesus and the Holy Spirit always take a capital. Scripture is not touched: the NIV and the ESV print "he" and "him" small, and a quotation stays as its translation has it.

What changed
- **In the speaker's own words, a pronoun that stands for God, Jesus or the Holy Spirit is written with a capital**: He, Him, His, Himself, and You, Your, Yours, Yourself where the speaker is speaking to God, as in a closing prayer.
- **Nothing changes inside a quotation.** That is a quoted verse, and any other words in double quotation marks, because those may be Scripture the page has not placed. A quotation mark with no partner covers the rest of its paragraph. The page sees to this itself and does not rely on the edit pass.
- Who "he" is depends on meaning, so the edit pass says where, in an ordinary edit. The page takes the capital out of that edit and makes it itself, last, once it knows where the quotations are. Making it changes the first letter of the pronoun and nothing else.
- **Each place is listed** on the guide's card under its own heading, "places where a pronoun for God was capitalized", before and after, apart from the grammar changes. The summary counts them, and says how many were asked for inside a quotation and left as written there.
- The written script does not settle it either way. Written scripts saved before this decision have small letters; the capital is made all the same, and a written script is never edited.

What it does not do
- It does not take a capital off. One Descript wrote inside a verse stays.
- It does not add a capital nobody asked for. The page cannot tell Jesus from Peter; only the edit pass can, and where it is unsure the pronoun is left. So one can be missed, and one can land on the wrong "he". The list on the card is there to catch the second; **Edit by hand** puts either right.
- "I", "me" and "my" where God is quoted, and "who" and "whom", are not part of the rule.
- A guide already edited is not changed. **Redo this one** runs the edit pass again, which uses Claude usage; or the capitals can be put in with **Edit by hand**.

Checks
- `test/pronouns.test.js` (14, new): capitals made in the speaker's own words and nobody else's; nothing changed inside a verse, inside other quotation marks or after a quotation mark with no partner, whichever kind of row asks; a capital already there never taken off; an edit that also fixes a comma keeps its fix; an edit held back for changing a word still gives its capital; which words count; an answer that stopped part way; the instructions with and without a written script; numbers and verses as before; the card's list; markup shown as text, and 700 places on the longest transcript in well under the limit.
- `test/edit-rules.test.js`: the size of the fixed instructions is held at its new figure, 6,403 characters (6,122 before), and 7,182 with a written script.
- The instructions were tried on a real model twice, on a made-up guide of about 560 words in the house style: three NIV verses, a line the crowd says, Peter, the paralyzed man, the owner of the house, and a closing prayer. A first design, with a row of its own for each pronoun, failed: the model picked the right places and copied the words out without the capital, so nothing was made. With ordinary edits, 18 capitals were made without a written script and 21 with one whose pronouns are small. No verse changed, and no pronoun for the man, the owner or Peter took a capital. Without the written script one "he" for Jesus was missed.
- The built page was opened in a browser with a stand-in store and that answer: the edit ran, the four verses were set off unchanged, the list showed 7 places, nothing ran off a phone-width screen, and the console was clean.
- Not seen on the live page, and not tried on a real guide from the tool.

## 1.15.0 — a whole book's written scripts in one file, cut by chapter (2026-12-16)

`SOURCE-OF-TRUTH.md` was amended first, in its own commit (scope). None of this calls Claude, and the instructions sent with a guide do not change. The artifact's connector list does not change. This release carries 1.14.1, which was not published on its own.

Published 2026-12-16. To go back: publish `dist/index.html` from the tag `v1.14.0`, which is byte for byte what was live before.

What happened
- **Add files from this computer** was given one PDF holding every written script for Psalms, about 1,500 pages. It answered "is too long to keep in one piece. Save it as two files", and nothing could be done with it from there.
- Two things stood in the way. A file from the computer was always kept as one written script, and one written script may hold 200,000 characters; this file has over a million. And only the first 400 pages of a PDF were read, with nothing said about the rest.

What changed
- **One file that holds a whole book is cut into a written script for each chapter**, from the computer as it already was from Google Drive. Each chapter is listed under its own title before anything is saved, and each finds its audio guide by that title.
- **A PDF or a plain-text file can be cut too.** These have no heading styles, so a heading is a short line of its own that opens with the book and chapter: "Psalm 23 | The Lord Is My Shepherd", "PSALM 147", "Luke 24: The Empty Tomb", "Intro to Psalms | …". A PDF often runs a heading into the paragraph under it, so a bar straight after the chapter, or the book's name in capitals, marks one however long the line is. A sentence ("Psalm 1 by …"), a verse ("Psalm 24:1"), another book's name and a chapter the book does not have are not headings.
- **Every word is kept.** What stands before the first heading is a written script of its own when it is more than a line or two. A chapter whose heading is not found stays in the written script of the chapter before it.
- **A PDF is read to its last page, or not at all.** Up to 3,000 pages are read (it was 400, and a longer one was cut short without a word). A longer one is refused by name. While a long PDF is read, the line under it says which page it is on.
- A file kept by chapter is known again the next time: each chapter is marked as already in the library, and ticking it renews its text.
- A file with no chapter headings is kept whole, as before. One too long for that now says why: it has no chapter headings to cut it at.

What it does not do
- It does not guess where a chapter starts when no line says so. Tried on the words of the Psalms file as the page reads them: 109 of the 150 psalms have a heading and get a written script of their own, with the introduction and the notes before it; the other 41 have none in the file and stay with the psalm before them. Their audio guides can still be matched to that script by wording, and the card says "matched by wording". Adding a line such as "Psalm 6 | …" above each in the file, and bringing it in again, gives each its own.
- The single Add form still keeps one file as one written script.

Checks
- The Psalms file was read outside the page with a stand-in for the page's PDF reader that joins lines the same way, and the page's own code cut it: 111 pieces, none over the size one written script may hold (the largest about 56,000 characters), and no character dropped. It was not read in the live page; the first time it is brought in there is the last check, the reading of 1,500 pages in particular. None of its words are in this repository.
- `test/many-files.test.js` (15, was 11), all with made-up words: where a file is and is not cut; a whole book listed, saved and known again; a book too long to keep whole kept by chapter, a chapter too long named, a file with no headings refused by name; a PDF read to its last page or refused, with the page it is on.

## 1.14.1 — a whole book's PDF too large to send to Google Drive (2026-12-16)

`SOURCE-OF-TRUTH.md` was amended first, in its own commit (scope, 4.11). None of this calls Claude. The artifact's connector list does not change.

Not published on its own: it went out as part of 1.15.0 on 2026-12-16.

What happened
- **Send it all to one Google Drive folder**, with PDF ticked and one file for the whole book, answered "Nothing was sent. 1 could not be sent: genesis transcripts.pdf" for a book of 58 Final Transcripts. The Google Doc and the caption files for the same book had gone to the same folder minutes before.
- One call from the page to a connector can carry 1 MiB of input. That is the viewer's own limit, written in its notes for page authors. A whole book's PDF is packed inside the call, which makes it a third larger, and at about fifty guides it passes the limit. The viewer refused the call, and the page could only say the file was not sent.
- 1.7.0 said this was the one thing not tried: "the first send made there is the last check, in particular for a large PDF of a whole book."

What changed
- **A file too large for one call is still sent.** Where the viewer can carry a file beside a call (it says so itself, and then allows 16 MiB), the PDF goes whole, as one file, the same file as before.
- **Where it cannot, or refuses, the file goes as numbered parts**: `genesis transcripts (part 1 of 2).pdf` and so on, the fewest parts that each fit, split only between guides and in the book's order. The message says so: "… was too large to send as one file, so it went as 2 parts, split between guides."
- The web page (`.html`) for a whole book is treated the same way.
- A file that fits is sent exactly as it was. Caption files and one-PDF-per-guide are never near the limit.
- A single file that is too large and cannot be split is named, with what to do, instead of "could not be sent".

What it does not do
- If the viewer gives no answer in time for the whole file, the page does not then send parts: the file may already be in Drive, and that would leave two copies. It is named as not sent, as before.
- The Google Doc is not changed. "One Doc, each guide on a new page" sends the whole book in one call too, and a very long book could pass the same limit; a tab for each guide, the usual choice, does not.

Checks
- The limit and the route for large files are taken from the viewer's own notes (runtime contract 0.2.96), not from a send on the live page. The first send of a large book from the live page is the last check: whether it arrives whole or as parts depends on the viewer.
- From outside the page, Google Drive itself took a made-up PDF of 733,136 bytes whole (58 made-up guides, laid out by the page's own code); it was moved to the trash afterwards. So the refusal was between the page and Drive, not Drive's.
- `test/drive-folder.test.js` (14, was 10). The stand-in for Drive now refuses a call over 1 MiB, as the viewer does. New: a large book's PDF goes whole beside the call; with no such route it goes as parts that each fit, every guide in exactly one part and in order, PDF and web page both; a refusal falls back to parts and an unknown outcome does not; a file that fits is sent as before, and one that cannot be split is named.

## 1.14.0 — a guide with no written script is still edited, and the page asks first (2026-12-16)

`SOURCE-OF-TRUTH.md` was amended first, in its own commit (4.9). None of this calls Claude, and the instructions sent with a guide do not change. The artifact's connector list does not change.

Published 2026-12-16. To go back: publish `dist/index.html` from the tag `v1.13.0`, which is byte for byte what was live before.

What happened
- A book had written scripts for some chapters and not for others. The page said which chapters had none, and the chapters with none were then left out of the edit, as if they could not be edited without one.
- Nothing in the page leaves a guide out for that reason: **Edit All Guides** has always taken every guide that needs an edit, and a guide with no written script is sent the same instructions as any other. But nothing said so, the rule was not written down, and the badge on such a guide read "the edit pass has nothing to compare the transcript with", which is easy to take as "this cannot be edited".

What changed
- **The rule is written down (4.9).** A missing written script is never a reason to leave a guide out of a run, and it is never passed over quietly.
- **Edit All Guides asks first.** When guides it is about to edit have no written script, the page names them (the first twelve, then a count) and asks whether to go ahead. **Edit all** edits every guide in the run, with or without a written script. **Not yet** starts nothing, so the written scripts can be added first. The question comes back each time there are guides with none.
- A guide a person set to "Use none for this guide" is not asked about: that was a choice. A guide already edited is not in the run, so it is not asked about either.
- Clicked before the written scripts have been read, the page reads them first, so a guide is not edited without a script it has.
- The "No script" badge and the How it works panel now say the guide is still edited in full.
- "Redo this one" and "Try again" on a card do not ask: the card already says the guide has no written script.

What it does not do
- If the written scripts cannot be read at all, the page claims nothing and the run starts, as before.
- A guide edited without a written script is not edited again by itself once one is added. Its card says "Script not used yet", and Redo uses it.

Tests
- `test/edit-run.test.js` (35, was 30): the question names the guides and nothing starts while it is open; saying no leaves every guide as it was; going ahead makes one call per guide, and the guides with none are sent the same rules; no question when nothing is missing, when "none" was chosen, or for an edited guide; the wording for one guide, a whole book and a long list; a click before the written scripts are read.

## 1.13.0 — every verse found is set in bold, and one that is not says why (2026-12-15)

`SOURCE-OF-TRUTH.md` was amended first, in its own commit (6). None of this calls Claude, and the instructions sent with a guide do not change. The artifact's connector list does not change.

Published 2026-12-15. To go back: publish `dist/index.html` from the tag `v1.12.0`, which is byte for byte what was live before.

What happened
- On guides in Matthew, some verses were listed under **Scripture used** but were not block-quoted or bold in the transcript: "6 of 9 set in bold (the rest could not be found in the text)". They were often the same verses that had a reference to check, so it looked as if a doubted reference kept a verse out of the bolding, and correcting the reference did not bring it back.
- The two are separate. The edit pass names each verse by its first and last few words *as they would read after its own changes*. The page then looks for those words in the text. Where the page had held one of those changes back because it would have altered what the speaker said, the words were no longer in the text, and the page gave up on the whole verse:
  - Matthew 14:1-2: the edit pass gave "At that time, Herod the tetrarch"; the transcript still read "At that time, Herod, the Trekarch".
  - Matthew 18:16-20: the edit pass gave "there am I with them", as the NIV prints it; the speaker said "there I am with them", and the page rightly kept that.
- A teacher who paraphrases a verse a little sets both off at once: the written script's reference is doubted, and the edit pass's words do not match. That is why the two went together.
- A verse that was not placed also lost its protection from the number rule of 1.12.0: "if two of you" became "if 2 of you" inside the verse.

What changed
- **A verse is placed by the closest match when its words are not in the text exactly.** The same words in the same order, setting aside punctuation, capitals and whether a number is a word or a digit, and allowing one word that differs, is missing, is added or has changed places with the next (two, where eight or more words were given). Fewer than four words must all match. Words that are in the text exactly are always used first. No word of the transcript changes: this decides only which of the speaker's words are shown as the quotation.
- **The card says so.** A verse placed this way has a line under it in the list of quotations: "Set in bold by its closest match … Check where it starts and ends." The heading counts them.
- **A verse that still cannot be found says so on its own row**: "Not set in bold: the page could not find these words in the transcript. This is separate from the reference." The old heading said only that "the rest could not be found", not which.
- **A person can place a verse by hand.** **Place it by hand** (or **Change its words** on a closest match) opens two boxes: the first few words of the verse and its last few, as they stand in the transcript. It is refused, with the reason, if the words are not there or run into the verse before. It is listed as a change made by hand, and the guide goes back to an Edited Transcript until it is approved again.
- Numbers inside a verse placed by the closest match stay as the Bible prints them, from the next edit on.
- **Looking for a guide's verses is quicker.** The page kept working out the same prepared copy of the transcript for every verse it looked for. It now keeps the copy for the text last searched. On a 480,000-character transcript written to be slow, 40 verses took about 2 seconds and now take about 0.6; an ordinary guide was never slow. GitHub's first check of this version failed on that timing alone (4.3 seconds against a limit of 4), which is how it was found.
- **The build refuses two functions or two variables with one name.** Every module shares one scope, so the later of two silently replaces the earlier. A helper written for this change had the name of one in the captions code, and only a test of the whole page saw it. One pair already in the code (`NUMBERED_BOOKS`, in the edit rules and in the Descript names) worked only because of the order the modules load in; the first is now `NUMBERED_BOOK_NAMES`. Nothing it does has changed.

What it does not do
- It does not fix the misheard word. "Trekarch" stays "Trekarch" until a person corrects it by hand or the edit pass's fix is one the page accepts. The verse is set off either way.
- It cannot place a verse whose first or last words are off by more than the rule allows, or one the edit pass gave no last words for. Those say "Not set in bold" and can be placed by hand.
- A closest match can start or end a word out. That is why it is marked.
- Guides already edited are placed by the new rule as soon as the page is reloaded, with no new edit. Numbers already written in digits inside a verse ("if 2 of you") stay that way until the guide is edited again or corrected by hand.
- The reference checks are unchanged. "The written script has Matthew 14:3 beside this quotation" on a verse that is Matthew 14:1-2 is a separate question, about how the written script is laid out.

Tests
- `test/verse-placing.test.js` (15): both guides from the report, word for word; two more cases from a real guide in the store (Matthew 15, where 8 of 10 verses were placed before and all 10 are now); that no word of the transcript changes; what counts as a match and what does not; exact words first; verses in order; the reach; numbers inside a placed verse; what the card says; placing by hand and its refusals; one run through the edit pass with a change held back; markup shown as text; and a 480,000-character transcript of near-misses, timed.

## 1.12.0 — numbers in digits, numbered books, and verses read in part (2026-12-14)

`SOURCE-OF-TRUTH.md` was amended first, in its own commit (5, 6, 4.9).

Published 2026-12-14. To go back: publish `dist/index.html` from the tag `v1.11.0`, which is byte for byte what was live before.

What happened
- In a guide on 1 John the teacher listed ten verses as bare pairs of numbers, each followed by the opening words of the verse: "Two three, 'We know that…,' two five, …". None of the references was written in digits and none of the quotations was set off as a verse.
- Three things stopped it. The rule said "other numbers stay as spoken", and "two three" has no book, "chapter" or "verse" in it. The page's own check treated "two three" to "2:3", "forty-five thousand" to "45,000" and "First John" to "1st John" as changes to the speaker's words and held them back. And a quotation meant a whole verse, so the opening half of one did not count.

What changed
- **Every number that is said is written in digits**: `10 verses`, `45,000`, `3 days`. The page does this itself, after the edit pass, so no number can be missed and the edit pass spends no rows on it. Each distinct change is a row in the change table, and the summary counts them.
- **What stays a word**: the word "one" by itself ("no one", "one day"), which is a digit only in a reference, in a larger number, after "number", and beside another number ("1 or 2", "1, 2, 3"); ordinals ("first grade", "the twentieth time"); a number with a capital inside a sentence, which is part of a name ("the Twelve"); fractions and words that are not a count ("hundreds", "a dozen"); and everything inside quotation marks or a quoted verse, which stays as the Bible prints it ("forty days").
- **A chapter and verse said as a bare pair is a reference.** Where "two three" comes right before a verse the edit pass placed at chapter 2, verse 3, the page writes `2:3` itself. The edit pass is told the rule too, for a pair with no verse after it.
- **Numbered books**: `1st John`, `2nd Timothy` on their own or before the word "chapter"; `1 John 2:3` with the chapter straight after, and in the reference after a quotation. Never "First John". The page writes the ones it can be sure of; "at first John refused" and "in Acts 2 Peter stands up" are left alone, and the edit pass has the rule for the rest.
- **A verse read in part is set off like any other**, with its reference. The edit pass marks it with a new row, `P`. Where the teacher stopped in the middle of a sentence the quotation closes with three periods in place of the comma: `"We know that we have come to know him if..." (1 John 2:3)`. The periods are layout, like the reference: the saved transcript and the captions do not carry them.
- **The written script never holds a reference back.** A script that spells "two three" in words no longer strips the colon from `2:3` (the 1.10.0 punctuation rule left "2 3").
- **The page's own check lets these through**: a number in words and the same number in digits are the same wording, including thousands, "a hundred", a numbered book, and two numbers said back to back that are one number ("nineteen eighty-four" as 1984, "Psalm one nineteen" as Psalm 119). A different number is still held back.
- Two numbers said back to back with no verse after them ("three twenty-four", "nine thirty") are left as spoken unless the edit pass settles them: they may be a reference, a year or a time.

What it does not do
- A quotation that ends on a full stop gets no three periods, even where the verse goes on. The page carries no Bible to check that against, and Descript often puts a full stop where a teacher paused.
- Nothing is added where a quotation starts partway into a verse.
- Guides already edited are not changed. Edit a guide again to give it these rules.
- The instructions sent with every guide are 664 characters longer.

Tests
- `test/numbers.test.js` (24): the number rules, what stays a word, quotations left alone, the bare pair, numbered books and what is left for the edit pass, the page's check, the written script, verses read in part, the `P` row, and three runs through the edit pass.
- `test/edit-rules.test.js`: the instructions say the new rules, and their size is held at the new figure.

## 1.11.0 — verses read back to back share one reference (2026-12-14)

`SOURCE-OF-TRUTH.md` was amended first, in its own commit (6).

Published 2026-12-14. To go back: publish `dist/index.html` from the tag `v1.10.0`, which is byte for byte what was live before.

What was asked
- When a teacher read several verses one after another, every verse was followed by its own reference: `(John 13:21)`, then `(John 13:22)`. One reference for the whole passage reads better: `(John 13:21-22)`.

What changed
- **A run of verses gets one reference, after the last verse.** Each verse still sits in its own paragraph, in quotation marks, bold and set in, exactly as before. The earlier verses in the run show no reference; the last one shows the reference for all of them.
- **A run is verses read one straight after another**: in order, in one chapter, none skipped, none of the teacher's own words between them, and a reference the page is sure of for each.
- **Anything else is left as it was**, each verse with its own reference: the teacher speaks between two verses; a verse is skipped or read out of order; the reading goes into the next chapter; a reference the edit pass was unsure of, could not work out, or that the page's own checks flag.
- **Nothing else about the layout or the punctuation changed.** No word, quotation mark, comma, semicolon or parenthesis is handled differently. The edit pass and what is sent to Claude are the same.
- **It shows everywhere the laid-out transcript shows**: the guide's card, Copy for YouVersion, the Google Doc, the PDF and the web page.
- **Guides already edited pick it up without being edited again.** The layout is worked out from the saved transcript each time it is shown, so nothing saved changes. A file exported before this needs exporting again.
- **The list of quotations on a card is unchanged.** Every verse is still listed with its own reference, because that is where a reference is checked and changed. Changing one there re-draws the run.

Tests
- `test/edit-rules.test.js` (40): the run, longer runs, and each case that is not a run.
- `test/export.test.js` (12): a guide saved by an earlier version shows the one reference on its card, on the web page and in the PDF, with nothing saved changed.

## 1.10.0 — the written script settles punctuation the transcript already has right (2026-12-07)

`SOURCE-OF-TRUTH.md` was amended first, in its own commit (4.9).

Published 2026-12-07. To go back: publish `dist/index.html` from the tag `v1.9.0`, which is byte for byte what was live before.

What happened
- A few times the edit pass changed a mark and the meaning of the sentence went with it: "he's making a point. So in verse 11" became "he's making a point, so in verse 11". The teacher's written script had the sentence the way the transcript did.

What changed
- **Where the transcript follows the written script word for word and is punctuated the same way, that punctuation stays.** The page checks each change the edit pass proposes against the written script. If the three words before a mark and the three after it are the same in both, and the transcript already has the mark the script has, the change to that mark is not made. The rest of the same edit is still made.
- **What was left alone is listed.** The card has a new block, "Punctuation left as it was — the written script has it the same way", with the passage and the mark that was suggested. The summary counts them. If a suggestion is right after all, make it with Edit by hand.
- **Where the transcript differs from the script, nothing changes.** An ad-lib, a passage the script punctuates differently, a passage the script has twice in two ways, a line in the script that ends with no mark, an aside the script sets in brackets, a word the script starts with a capital where the transcript has a small letter: the check says nothing, and the suggestion is made as before.
- **It covers the marks that shape a sentence**: full stop, comma, semicolon, colon, question mark, exclamation mark, dash. Hyphens, apostrophes, quotation marks and capitals in names are not settled by the script.
- **A change the script backs is marked by the page itself.** Where the edit pass changes a mark to the one the written script has at that place, the row says "supported by the written script" whether or not the edit pass said so.
- **The edit pass is told the rule too**, in the instructions sent with a written script. They are no longer than before.
- The check only ever leaves the transcript's own punctuation in place. It never moves the transcript toward the script and never touches a word; a test tries 400 random cases to hold that.
- **"No mark" counts as punctuation too.** Where the transcript and the script both run straight on between two words, a comma or full stop the edit pass wants to add there is not added. A script that leaves out commas a reader would expect ("Welcome back my friends") will hold those commas back; they are listed, so they can be made by hand.

Found by trying to break it, and fixed before this was committed
- Three reviewers were set to break the first version, each from a different side. They found 19 cases, all with made-up text. The serious ones: a comma could land between a letter and an accent typed as its own character; a dash typed as a hyphen between spaces was left standing beside the mark that stayed; a full stop that stayed could move inside the bracket or quotation mark before it; a capital that came with a mark could be left behind when the mark was not made; lines a PDF had run together read as "the script has no mark here"; and a row could say the script supported it when one of its marks had never been looked at. Each is now a test.

Not covered
- A mark within three words of the very start or end of the transcript is not checked: there are too few words to be sure of the place.
- Where one text spells a word differently from the other within three words of the mark ("verse eleven" against "verse 11", "Jesus's" against "Jesus'"), the words do not match and the check says nothing.
- An edit that adds, drops, joins or splits a word is not checked. One that respells a word (a mishearing put right, a number put in digits) is.
- A guide with no written script is edited exactly as before.

Checked before publishing
- The test suite, with a new file, `test/script-punctuation.test.js`.
- Not tried on the live page with a real guide.

## 1.9.0 — a trash can that asks, three days to change your mind, and Testament folders (2026-12-03)

`SOURCE-OF-TRUTH.md` was amended first, in its own commit (4.5). None of this calls Claude. The artifact's connector list does not change.

Published 2026-12-03.

What happened
- On 2026-12-03 an approved guide (Galatians 1) was deleted from its book by one click on the control at the right of its card, and its saved transcripts went with it. The control was a minus sign, sat just above **Approve as Final**, and acted at once with no question. Nothing else in the page deletes a single guide, and approving a guide never hides or removes it.

Deleting
- **The control on a guide's card is now a trash can**, and it asks first: **"Are you sure you want to delete this?"** The question names the guide and what it holds, and offers **No, keep it** and **Yes, delete it**. Escape, or a click outside the question, is No.
- **A deleted guide goes to Recently deleted**, at the bottom of its book, with its transcripts, captions and approval exactly as they were. **Put back** returns it to its place. The list says how long each one has left.
- **A deleted book goes to Recently deleted on the front page**, with every guide in it, and can be put back the same way. A deleted book cannot be opened until it is put back.
- **Clearing a book** sends every guide in it to Recently deleted in the same way.
- **After three days a deleted guide or book is deleted for good.** Nothing runs on a timer: it is cleared out the next time someone opens that book, or the front page, after the three days are up.
- A deleted guide is not in the book's counts, its Google Doc, its downloads or its caption files while it waits.
- A card that holds nothing at all is still removed at once. A guide whose edit is still running cannot be deleted.

The front page
- **Old Testament and New Testament folders.** A book is put in its folder by its title, with nothing to set: "1-Corinthians", "titus" and "Song of Solomon" are each recognised. Inside a Testament the books are in the Bible's own order. Anything that is not a book of the Bible ("Advent w/ Luke", an untitled book) goes under **Other books and plans**.
- Each folder shows how many books, guides and Final Transcripts it holds. The folder holding the book worked on last starts open; after that each reader's own choice is remembered in their browser.

Checked before publishing
- 295 checks across sixteen test files. New: `recently-deleted.test.js` and `library-shelves.test.js`.
- In a browser with made-up data: a guide deleted, kept in storage, and put back still approved; a book put back from Recently deleted; the folders opened and closed.

Worth knowing
- Three days are counted on the clock of whoever opens the page. A computer whose date is set days ahead would clear things out early.
- A page still open on an older version deletes at once, as before, until it reloads.

## 1.8.3 — the written script always goes with the edit (2026-12-02)

Published 2026-12-02.

What changed
- **The lighter retry is gone.** In 1.8.1 and 1.8.2, after a call came back empty, the next try for that guide left the written script out. The edit now runs on the balanced model and answers in seconds, so there is no reason to leave it out. Every try sends the written script assigned to the guide.
- **The card says what the edit really did.** An edited guide whose edit did not use the script assigned now used to say "The edit pass ran before this was matched", which was wrong when the script had been set to "none" for the edit, or left out by the lighter retry. It now says "The edit pass ran without this written script. Redo this one to use it."
- **What counts as assigned is written down** (SOURCE-OF-TRUTH 4.9). The edit uses the script assigned to the guide when the pass starts. A match the page made counts. A script picked by hand before the edit is simply the assignment, with nothing to redo. "None" means the pass runs without one. The page already worked this way; a test now holds it in place.

Checked before publishing
- The test suite.
- Not measured on the live page: how long an edit takes on the balanced model when a written script goes with it. The two measured edits (about 9 seconds each) were both sent without one.

## 1.8.2 — the edit moves to the balanced model (2026-12-02)

Published 2026-12-02.

What 1.8.1 showed on the live page
- **Asking for less thinking made no difference on the quick model.** The wait before the first words stayed at 95 to 128 seconds, and three of four guides failed again.
- **Taking the written script out did not fix it either.** Of two guides sent without it, one finished after a 76-second wait and one came back empty at 125 seconds.
- Earlier, a guide with a third of its transcript left still waited 118 seconds. So neither the script nor the length of the transcript drives the wait. It is the quick model on this platform, or the instructions sent with every request.

What changed
- **Every edit call now asks for the balanced model tier** in place of the quick one (Noah's decision, 2026-12-02). It is documented to have a longer limit. It uses more of the reader's Claude usage per guide. Whether it is faster or more reliable here has not been measured: the attempt records will show it.
- **The lighter retry survives a stopped try.** In 1.8.1 a try that was stopped, or whose connection dropped, made the next try send the full request again. The check now looks past those.
- **The attempt record keeps the "sent without the written script" mark.** 1.8.1 set it and then lost it on saving.

Checked before publishing
- The test suite.
- Not measured: anything about the balanced model on the live page.

## 1.8.1 — guides that came back with nothing (2026-12-02)

`SOURCE-OF-TRUTH.md` was amended first, in its own commit: 4.13 now says what a call that returns nothing means, and what the next try does.

Published 2026-12-02.

What the first live pass on 1.8.0 showed
- The attempt records added in 1.8.0 were read for one book of 23 guides. Every call waited 100 to 130 seconds before its first words, then wrote its whole answer in 2 to 5 seconds. The platform ends a call at about 128 seconds. A call still thinking at that point came back with nothing ("Claude returned nothing"), or was cut short a few lines in.
- So the slow part of an edit was never the writing. It is Claude thinking before it writes, and 1.8.0 did not touch that. It also stopped the hidden second call, so guides that the second call used to rescue now showed as failed. That is why more guides failed, not fewer.
- Matching guides to written scripts was not the cause: every guide in that book was matched.

What changed
- **Every edit call asks for the least thinking the platform allows** (`effort: 'low'`), and the instructions tell the editor to write each row as it reaches it.
- **After a call that returned nothing, the next try is lighter.** It goes without the written script, the heaviest thing in the request. The card says so before the try, the summary of the Edited Transcript says so after it, and the attempt record marks it. **Redo this one** later sends the written script again.
- The card for an empty answer now says what happened: Claude ran out of time while still thinking.

Checked before publishing
- The test suite, with one new check for the lighter try.
- Not yet measured on the live page: whether the platform honours the request for less thinking. The attempt records will show it, as "first words after N s", on the first pass.

## 1.8.0 — guides that failed with "error", a quicker edit, and Descript names kept (2026-12-01)

`SOURCE-OF-TRUTH.md` was amended first, in its own commit: 4.13 is new (a failed edit says why, keeps what arrived, and is never repeated behind the reader's back), 4.5 and 4.6 say what that means for a redo and for cost, section 5 says the answer comes back as plain rows, and section 6 says a pulled guide keeps its Descript name. The artifact's connector list does not change. The edit pass still uses the same model.

Published 2026-12-01.

The guides that failed
- **The page no longer asks Claude a second time by itself.** Before, a guide whose answer could not be read was sent again without a word, the first answer was thrown away, and the guide held up the queue for about two calls before showing "error". Now each guide is one call.
- **What arrived is kept.** An answer that is cut short, or a call that drops part-way, is read for everything whole in it. The card says how far it got. **Try again** sends only the part of the transcript not yet covered, and the two parts are put together.
- **One bad line costs that line.** The answer now comes as plain rows, one change per line, not one block that is all or nothing. A line the page cannot read is listed on the card and not applied; the rest goes ahead.
- **Each failure says why**, in plain words, and each try is kept on the card: when, how long, how it ended. A later success does not erase it. This is the record that was missing when the team reported the failures.
- **A redo that fails leaves an Edited or Final guide as it was**, still in the Google Doc, with a note that the redo did not finish.

Quicker
- **A leaner answer.** The time a guide takes is the time Claude spends writing, and about a third of the old answer was field names and punctuation. Rows carry none of that, and the one-line summary is now counted by the page.
- **One queue.** The main button, Try again and Redo all go through it, never more than the Speed setting at once. Before, card retries ran on top of a pass and slowed everything.
- **A pass stops by itself** when the cause would fail every remaining guide, and says what to do, in place of failing each one in turn.
- While a guide is being edited its card shows seconds passed and characters received.

Buttons that tell the truth
- **Stop** stops every call in flight and empties the queue, including retries started from a card.
- A second click on the main button does not start a second pass.
- Nothing can leave the page stuck on "Editing…".

Descript names
- **A guide pulled from Descript keeps its project's name exactly**, so it matches the CMS without retyping. Two projects with the same name in one book: the later one is numbered, `name (2)`.
- The page still reads the book and chapter out of such names for its own checks; it never rewrites them.
- **Use Descript names (N)**, at the top of a book, gives guides pulled earlier their Descript names back. It asks first, and changes the name and nothing else.

Checked before publishing
- 281 checks across fourteen test files. New: `edit-run.test.js`, `descript-names.test.js`.
- Against saved copies of the live books, numbers only: every saved answer rewritten as rows gives the same result as before; cut at several points and carried on, the joined result equals the uncut one.
- The new instructions were sent to the model on three real guides and the answers run through the page.
- Not run from the live page itself: the first pass made there is the last check.

## 1.7.0 — everything for a book into one Google Drive folder (2026-11-25)

`SOURCE-OF-TRUTH.md` was amended first, in its own commit: 4.11 now lets the tool add new files to a Drive folder the reader names. It still never edits, moves or deletes a file it did not just create. None of this calls Claude (4.6). The artifact's connector list does not change.

Published 2026-11-25.

- **Send it all to one Google Drive folder**, at the foot of a book. Tick the kinds wanted: the **Google Doc**, **.srt** captions, **.vtt** captions, **PDF**, **web page**. Paste the link to a Drive folder, or leave it empty and a folder is made for the book. One button sends everything there, with a progress line and a Stop.
- The Google Doc is made straight into the folder, in whichever way is chosen above (tabs, pages, or one Doc per guide). The PDF and web page follow the choice above too (one file or one per guide).
- Caption files and web pages are kept as files, not turned into Google Docs.
- The Google Doc, PDF and web page hold Final Transcripts only. Caption files do not wait for approval. The message afterwards says what went, what could not, and what was left out, with a link to the folder.
- One file that cannot be sent is named and the rest still go. A folder that takes nothing, or a Drive that is not connected or not allowed, stops at once with the fix.
- Every file is added as new. Sending twice leaves two copies; nothing is replaced.
- 224 checks across twelve test files. New: `drive-folder.test.js`.

Run against Google Drive on 2026-11-25, before publishing: the requests the page builds for a one-guide book were sent through the Google Drive connector to a new test folder, and the folder was listed and read back.
- The `.srt` and `.vtt` files arrived as plain text files with their own endings, the same size to the byte, and were not turned into Google Docs. The web page arrived as an `.html` file.
- The PDF arrived whole (1,313 bytes sent, 1,313 stored), and Google's own reader read every word of it, accents and dashes included.
- The Google Doc was made inside the folder. A new folder's link is one the page can read back.
- Nothing needed changing. Not run from the live page itself: the first send made there is the last check, in particular for a large PDF of a whole book.

## 1.6.1 — the Glossary's waiting list in two parts (2026-11-25)

Published 2026-11-25. No rule changes: this is how the list is shown, not what a term does.

- **Waiting for approval** now holds only words a guide showed being misheard. Its count is of those.
- **Names seen in written scripts** are folded away beneath it, with their own "select all". They were the bulk of the old list, and approving them is optional: a term that is not approved has no effect, and a guide with its written script attached already shows the edit pass those names. The same Approve and Not a term buttons work on them.
- A search that finds only names opens the folded list. Left open, it stays open while you work.
- 214 checks across eleven test files.

## 1.6.0 — the Final Transcripts as a PDF or a web page, and whether a written script was used, at a glance (2026-11-25)

`SOURCE-OF-TRUTH.md` was amended first, each time in its own commit. None of this calls Claude (4.6) or touches Google Drive. The artifact's connector list does not change.

Published 2026-11-25.

- **Download the Final Transcripts**, at the foot of a book: as a **PDF** or a **web page (.html)**, and as **one file for the whole book** or **one file for each guide** in a `.zip`. Only Final Transcripts go in. The message after a download says how many were saved and how many guides not yet approved were left out.
- **The PDF is written by the page itself**, with no library to fetch: the guide's name as a heading, its paragraphs, each quoted verse bold and set in with its reference, the guide's name and a page number at the foot. US Letter, Helvetica. A whole book's PDF starts each guide on a new page and carries an outline to jump by.
- **A letter Helvetica does not have** (Hebrew, Greek, a macron) is drawn as its plain letter, or as "?", and the message says how many were. The web page keeps every character.
- "Download a copy instead" is replaced by this. If Google Drive is not connected, **Create Google Doc** still falls back to saving a web page, as before.

Was a written script used? (4.9)
- **A badge on every guide's card**, beside its stage and visible when the card is folded: **Script used: <title>**, **Script not used yet** (one is matched, but the Edited Transcript was made without it, or with another: Redo uses it), **Script ready: <title>** (matched, and the edit pass has not run), or **No script**. Resting the pointer on it says the rest, including how the script was matched (by title, by wording, or chosen by hand), which is what tells you whether it is the right one.
- **A count for the book**, above the guides: how many were edited against a written script, how many are matched but not used yet, how many wait for the edit pass, and how many have none. With no written scripts in the library at all, it says that.
- Nothing is claimed until the library has been read: if the list of written scripts cannot be read, no card says "No script" on a guess.
- This changes nothing about what a written script may do. It only shows what happened.

Checked before publishing
- 213 checks across eleven test files. New: `script-status.test.js`, and `export.test.js`, which reads each PDF back: its own table of where everything is, every line drawn, and that the words match the transcript in order.
- The PDF opened in macOS's own viewer and was looked at: margins, wrapping, the bold verse, quotes, dashes and accents.
- In a browser, with made-up data: all four choices downloaded from the page, and the PDF read back with pdf.js (pages, outline, title, text).
- A guide's name or words cannot put drawing commands of their own into the PDF: the test strips the words out and checks every remaining command is one the page writes.

## 1.5.0 — a glossary that learns, and many written-script files at once (2026-11-24)

`SOURCE-OF-TRUTH.md` was amended first, in its own commit: rule 4.12 is new. None of this calls Claude, so none of it adds to what a guide costs (4.6). The artifact's connector list does not change.

Published 2026-11-24.

The glossary
- **The page writes down what it could learn from.** When a guide is approved as a Final Transcript, the misheard words put right in it are recorded: by the edit pass, by hand, and by hand after the page had refused the change. A fix a person undid is recorded against the pair. When a written script is saved, the names in it are recorded.
- **Nothing takes effect until a person approves it.** The new **Glossary** page lists what is waiting, with how it was heard, in how many guides and written scripts, and in which books. **Approve**, or **Not a term**; a term turned down is not offered again. A term can be typed in, a single mishearing can be taken out, and the approved list can be copied as plain text for Descript's own vocabulary list.
- **An approved term is told to the edit pass**, only with a guide it bears on: names from the same book of the Bible (forty at most), and a known mishearing only when its words are in that transcript. A guide neither bears on is sent the same prompt as before, to the character.
- **The wording check accepts an approved term**, and an approved pair outright. The row for the change says "known from the glossary".
- **The page never replaces a word because the glossary lists it.** The edit pass decides in the sentence, as before.
- Counts are added up from the record each time, never stored, so two people approving guides at the same moment cannot lose one. Each ruling is read again before it is changed.
- **Scan written scripts for terms** on the Glossary page catches up the written scripts saved before this version.

Written scripts
- **Add files from this computer**: any number of files in one go, by the button or by dropping them on the page. Each is read in the page and listed with an editable title, the book and chapter the title will match, and its size. A file already in the library is marked and left unticked; ticking it renews its text and keeps its place and title. One file that cannot be saved does not stop the rest.
- **New kinds of file**: PDF, OpenDocument (.odt) and rich text (.rtf), beside Word (.docx) and plain text. The single Add form reads them too.
- A scanned PDF, an older .doc and a Pages file are each named with what to do. Nothing is guessed.
- Reading a PDF uses pdf.js 3.11.174, fetched from cdnjs only when a PDF is first chosen. Its worker half runs inside the page, because the viewer does not let a page start a worker from another site.

Checked before publishing
- 197 checks across nine test files. New: `glossary.test.js` (4.12) and `many-files.test.js`.
- The Word, OpenDocument and rich-text readers were run on files written by macOS itself, and each gave the same words as the plain-text original. A hand-made PDF and one printed by macOS were read with the real pdf.js in a browser.
- In a browser, with made-up data: a guide approved, its terms approved on the Glossary page, and the next edit pass given the hint, the fix applied and its row marked.
- In a browser, the Word, PDF and other readers through the real file box and by dropping files on the page.
- **pdf.js under the live viewer's own rules.** A private test page that loads the same pinned library the same way, and reads a small PDF, was opened in the viewer by Noah on 2026-11-24 and passed.
- **Found by that browser run: the built page did not parse**, though every test passed. A module's first line is dropped by the build, and the new module's opening comment ran on to a second line. The tests load the modules' own text, so none of them saw it. `build.js` now parses every script in the assembled page, on a build and on `--check`, and refuses a module whose first line is not a one-line comment.

Not yet checked
- The edit pass with real glossary hints. The prompt is unchanged where the glossary does not bear on a guide; where it does, one or two short lines are added, and the first real guide edited that way is the check.

## 1.4.0 — a tab for each guide, caption files by kind, written scripts in bulk (2026-11-24)

`SOURCE-OF-TRUTH.md` was amended first, in its own commit: rule 4.11 is new. None of this calls Claude, so none of it adds to what a guide costs (4.6).

Published 2026-11-24. The artifact's connector list gained two entries with it: Google Drive `search_files`, and Google Docs `update_doc`. Each person is asked once to allow them.

Run against Google on 2026-11-24, before publishing: the requests the page builds for a three-guide book were sent through the Google Drive and Google Docs connectors to a new test Doc, and the Doc was read back. Three tabs, each named for its guide, each heading and each bold verse exactly where it was meant to be, with an emoji and accented letters in the text. A folder listing and a Doc read were run the same way. The page itself has not yet made a Doc from claude.ai; the first one made there is the last check.

Found by that run (each has a test)
- **Google's connector hands back the new tabs' ids one level further down than the page was reading.** Every book would have fallen back to a page for each guide and left an empty Doc behind. Both shapes are now read.
- **Google refuses a tab label over 50 characters**, and one refusal stops every tab in the request. Labels were cut at 100. They are now cut at 50, and never through the middle of a character.
- Reading a Google Doc that has an emoji in it garbles the emoji and drops three characters from the very end of the text for each one. This is in how Drive hands the text over, and is not fixed here; it is listed under Known limits.

Found in review, before publishing (each has a test that fails on the code as it was)

Security
- **A stored value could be run as markup.** A guide's status was written straight into the page. Anyone able to save to the Scriptorium could have stored a status that ran script in a teammate's page, with that teammate's access to Google Drive and Descript. This was in 1.3.0 as published. The status is now read against a fixed list and the page never builds a class from it.
- Everything else that comes from the store, a connector or the model was checked and is shown as text. An attribute now also escapes the single quote.
- A stored list holding the wrong kind of thing could stop a book opening for everyone. Lists are now read as flat rows, a document named like part of the page's own machinery ("constructor") is ignored, and one guide that cannot be drawn shows a notice in its place.
- Text padded with tens of thousands of spaces froze the page for a minute or more (bringing in a written script, saving a hand correction, laying out a transcript). Fixed.

Consistency
- **Two saves of one guide could arrive out of order**, leaving the store with the older words while the page showed the newer. Saves to one document now go one at a time, and of those waiting only the newest is sent. Closing the page still sends at once.
- A guide a teammate added is kept if it has anything in it. Before, one with a name but no transcript yet could drop out of the book.
- A book cannot be left while it is being cleared.
- Bringing in many from Drive re-reads the library first, so a teammate's import made since the page was opened is renewed, not doubled.

Storage
- Sizes are measured in bytes before saving. The limits were counted in characters, and a character can be up to four bytes. The message names the item and its size.
- More than 1,000 written scripts are now listed. A whole Bible is more than a thousand.
- A written script whose listing fails to save no longer leaves its text behind in storage.
- The store-is-full message says the work is still on screen and what to do.

Google Doc and written scripts
- Characters Google drops from text (control characters, the private-use range) are taken out before positions are counted. One of them would have put the bold on the wrong words.
- A very long guide name is cut for the tab's label only. The heading inside keeps it whole.
- A heading that quotes a verse ("John 3:16") no longer cuts a written script in two.

The Google Doc
- **One Doc, a tab for each guide** is new, and is the choice a reader starts with. Drive makes an empty Doc; the Google Docs connector adds a tab named for each guide and writes each Final Transcript into its own, with the guide's name as a heading and each quoted verse bold and set in.
- **One Doc, a page for each guide** is the old "one Doc for the whole book", with every guide after the first starting on a new page.
- **One Doc per guide, in a folder** is unchanged.
- If the Google Docs connector is not connected, or Google will not add tabs, the page makes the one Doc with a page per guide instead and says why. A tab that could not be written is counted and named.
- The page writes only into the Doc it has just made. It never reads, edits, moves or deletes a file already in Drive (4.11).

Caption files
- **Download all caption files** already gave a whole book's `.srt` and `.vtt` files in one `.zip`, on Descript's timings. It now has a choice beside it: both kinds, `.srt` only, or `.vtt` only.
- The section has its own heading at the bottom of the book, and says how many guides have caption files ready. The message after a download says how many guides were left out.

Written scripts
- **Bring in many from Google Drive**, on the Written Scripts page. Paste the link to a folder and every Doc, Sheet, Word file, PDF and text file directly inside it is listed. Tick the ones to bring in. Each is read once and kept as its own written script, named for its file.
- A Doc that holds several written scripts is cut into one for each, at the headings that name a place in the Bible: "Luke 24", or "Chapter 3" in a file named for its book. Only when two or more headings name different places, and never inside a file whose own name already says which chapter it is. Every word of the file is kept. The report says which files were cut.
- A written script now remembers the Drive file it came from. One already in the library is marked and left unticked; ticking it renews the kept text and keeps its place and its title.
- A file that cannot be read is named with the reason and the rest still come in. If Drive is not connected or not allowed, the run stops at once with the fix.
- Drive is only listed and read (4.11).

## 1.3.0 — written scripts, checked references, and a sign-off for each guide (2026-11-23)

Published before the edit instructions were run against a transcript whose correct result is already known, which `SOURCE-OF-TRUTH.md` section 8 asks for when `09-prompts.js` changes. The first real edit pass on a guide that has a written script is that check: look at what it changed, and at what it listed under "Suggested but not applied".

`SOURCE-OF-TRUTH.md` was amended first, in its own commits: rules 4.9 and 4.10 are new, and each stage of a guide now has one name.

The words
- **Written script**: what the teacher wrote before recording. **1st Draft Transcript**: what Descript heard. **Edited Transcript**: that, after the edit pass and any corrections by hand. **Final Transcript**: an Edited Transcript a person has approved.
- "Script" on its own now always means the written script. A card in a book is an **audio guide**, so the page says "+ Add Guide" and "Edit All Guides".

Written scripts (4.9)
- A **Written Scripts** page, reached from the front page. Add one with a title and its text: pasted in, from a Google Doc or Sheet link, or from a Word (.docx) or text file on the computer. Search by title, book or chapter. Read one, rename it, delete it.
- Each guide is matched to its written script by title ("Luke 24") and by wording, and its card says which one and how. A person can change the match or use none.
- The written script travels in the guide's one edit call, and only for a guide that has one. It is evidence for a change the wording rule already allows; the row says "supported by the written script".
- The transcript is never made to match it. Where the two differ in wording, the transcript stays as spoken and the difference is listed under "Suggested but not applied", naming the written script as its source.
- Written scripts belong to no book. Clearing or deleting a book never touches them.

References (4.10)
- Luke 24:1 came back as Luke 1:1 with nothing to catch it. Every reference is now checked by the page, for free: that the chapter exists; that it agrees with the chapter the guide is on and with what was said aloud ("verse one" in the guide on Luke 24 is Luke 24:1); and against the reference written beside the same quotation in the written script.
- When a check disagrees the reference is marked, the reason is given in a sentence, and the likelier references are listed. Click one to use it, or **Change** to type your own. Either way it is listed under "Changed by hand".
- Nothing replaces a reference on its own. A guide edited before this version is checked too.
- Not built yet: matching a quotation's wording against a Bible carried in the page.

The sign-off
- **Approve as Final** on each guide replaces the one tick for the whole book. Changing a Final Transcript by hand, running the edit pass again, or changing a reference takes it back to Edited.
- Approving a guide that still has a reference marked to check asks first.
- **Only Final Transcripts go into the Google Doc** and the downloaded copy. Copy for YouVersion and caption files work on an Edited Transcript too.
- A book approved under the old tick keeps that approval for the guides it covered.

Found in a QA pass of 1.2.1. Each has a test that fails on the old code, except the double edit, which is guarded in code and was checked by reading.
- **A floating `'"` after a verse.** When speech inside a verse closed just before the verse did, the closing marks were left at the head of the next paragraph and the verse lost its own. Every variation (`""`, `" "`, `".`) is now kept with the verse.
- **Numbers could be regrouped.** The wording guard read "John 3:16" and "John 31:6" as the same words. Where one number ends and the next begins is now part of what was said.
- **"th" counted as "t".** "then" → "ten", "three" → "tree" and "wrath" → "rat" were allowed as sound-alikes. "th" is now its own sound, and may stand in for "t" only inside a long name ("Timoty" / "Timothy").
- **A word in another alphabet could be deleted.** The guard only counted Latin letters.
- **Leaving a field saved the guide.** Clicking into a name or transcript box and out again wrote the whole guide back, which could put an older copy over a teammate's newer one. Nothing is saved now unless something changed.
- **Typing during the edit pass hid the change.** A transcript edited while its pass was running was marked up to date. It is now marked as changed since.
- **A capital stranded mid-sentence.** A paragraph start was capitalised before the edit pass, then left that way when the break before it was closed up ("the spices Went to the tomb").
- **Two verses with the same opening words.** The second was not set in bold.
- **Words in capitals were lowered.** "LORD" and "JESUS" became "Lord" and "Jesus". A word already in capitals is now left alone.
- **"about .5" lost its space**, and a lone "i" before a comma was not capitalised.
- **"Song of Songs" projects were not named.** A book of several words was never recognised in a Descript project name.
- **A guide could be edited twice at once**, by clicking "Redo this one" while it waited its turn in Edit All.
- **The Google Doc included empty and unedited cards.** It now takes Final Transcripts only.

## 1.2.1 — fixes from a review of 1.2.0 (2026-11-19)

Ten findings from a review of the whole source. Each now has a test that fails on the old code.

The wording guard had three holes
- **Small words could be swapped.** Any two words with no consonant sounds counted as a mishearing of each other, so "we" → "you" and "why" → "how" were applied.
- **Vowels were ignored.** "the Son of God" → "the sin of God" and "a good man" → "a God man" were applied.
- **Words in capitals and bare numbers could be deleted.** The exception for section labels allowed removing anything without a lowercase letter.

What counts as sounding the same is now narrower and written out in `10-edit-pipeline.js`: known homophones word for word; the same sound once spelling is folded ("Eli who" / "Elihu"); a long word whose consonants match and whose vowels differ slightly ("sabians" / "Sabeans"); or, roughly, a name listed under Words to Search For. A section label may be removed only if it stands alone on a line of the transcript, in capitals, with no sentence punctuation.

The cost of being stricter: a real mishearing that fits none of those is now a suggestion rather than a change. Listing the name under Words to Search For and redoing the script lets it through.

The other seven
- **Long books.** Scripts, captions and books were read without saying how many to return. Every read now asks for up to 1,000 outright, so a long book cannot come back partly loaded.
- **The reference fix overreached.** It allowed a space after the colon, so "verse 3: one thing stands out" became "verse 3: 1 thing". It now needs the number right against the colon.
- **Two versions of one chapter got the same name.** The later arrival now says which it is: "Isaiah – Chapter 24 (v2, KRIS UPDATE)".
- **Projects in no folder could not be pulled.** The top of the Drive now has a "Not in a folder" row.
- **Long Descript folders were cut off silently.** The page now reads up to 1,000 projects per folder and says so when there are more.
- **The library's order ignored real work.** Pulling, typing and hand corrections now count as working on a book, not only an edit pass.
- **The saved Google Doc link was not checked.** Only an ordinary `https` link is ever shown as a link.

## 1.2.0 — the speaker's words, enforced (2026-11-19)

From Jared's review of real edits. `SOURCE-OF-TRUTH.md` was amended first, in its own commit.

The wording guard (4.1, 4.2)
- The edit pass changed a teacher's "wine vinegar" to "sour wine" to match a verse. Until now the rule against that lived only in the instructions. Now the page checks every edit the editor proposes, word by word: it may change punctuation, capitals, spacing, hyphens, or how a number is written, or replace words with words that sound the same. Anything else is **not applied** and is listed under "Suggested but not applied".
- A change cannot hide inside a longer edit: each run of changed words is judged on its own.
- A sound-alike swap the editor did not label is still shown as a misheard word.
- The instructions say the same: a correction must sound like what was transcribed, and a quotation is never changed to match a verse.

For the teacher (4.2)
- TTW teachers quote the NIV and sometimes the ESV. A quotation that seems to match neither is reported under "For the teacher" and left exactly as spoken.

References in digits (6)
- A number spelled out beside a reference colon is fixed in code: `Isaiah thirty-five:1` becomes `Isaiah 35:1`.
- Elsewhere the edit pass is told to write references in digits and keep the spoken words "chapter" and "verse". Code does not guess here: "Peter three times denied him" is not a reference. The guard checks that only the notation changed.

Names from Descript (6)
- A pulled script is named from its project: `ED_Isaiah_24_Jones_v1_DS` becomes `Isaiah – Chapter 24`. A project that does not start with a Bible book keeps its name. The Descript project name is kept and shown under the captions.
- An untitled book takes the name of the folder pulled from.

Hand corrections (4.4, 4.5)
- **Edit by hand** on a corrected script. Each change saved is listed under "Changed by hand" and carries into the Google Doc, the copy for YouVersion and the caption files.
- Redoing or re-editing a script that has hand corrections asks first. A book cannot be left with an unsaved hand correction.

Credits
- Fixed instructions are now about 5,470 characters (≈1,370 tokens), up from about 4,790: three sentences and one answer field. Hand corrections, the guard, names and the colon fix are code and cost nothing.

Code
- New `test/edit-rules.test.js` — 13 checks. `test/descript.test.js` grew to 14.

Not done
- Stray quotation marks outside verses: waiting on an example.
- The archive, search and backup ideas: not started.

## 1.1.0 — Pull from Descript (2026-11-18)

Descript
- **Pull from Descript** brings audio guides straight into a book: browse the TTW Drive's folders, tick the projects, pull. Each becomes a script with its transcript (Descript's plain-text export) and its timed captions (Descript's `.srt` export). `SOURCE-OF-TRUTH.md` 4.8.
- Reading only. The page may call three Descript tools — `list_folders`, `list_projects`, `export_transcript` — and no others.
- No call to Claude, so pulling costs no usage.
- Paced to Descript's limit of ten exports a minute (two per audio guide), with one retry for a failure that waiting can fix. An access problem stops the run instead of failing every remaining guide.
- Pulling the same audio guide again updates its script rather than adding a second. Each guide is saved as it arrives.
- Audio guides are listed in number order (chapter 2 before chapter 10).
- Each kind of failure says what fixes it: connect Descript, reconnect it, allow it for the page, or wait.

Runtime
- The live artifact moves from runtime contract 0.2.35 to the newest. The older contract does not let a page save a `.zip`, so the caption download added in 1.0.0 was refused there.

Code
- New `src/app/14-descript.js`; `14-events.js` renamed `15-events.js` so start-up still runs last.
- New `test/descript.test.js` — 12 checks against a stand-in connector that answers in the shapes the real one was seen to use.

## 1.0.0 — the first team release (2026-11-16)

The first version meant for the whole team, and the point where version numbers start over. Everything before it is a prototype (below).

A shared library of books
- The front page lists every book the team has. Each book is its own workbench: opening, clearing or deleting one never touches another. Before this there was a single workbench, and Clear All emptied it for everyone.
- Storage moved to `books/<book>`, `books/<book>/scripts/<script>` and `books/<book>/captions/<script>`.
- Work saved by the prototypes (`state/meta`, `scripts/<id>`, `captions/<id>`) is copied into a first book the first time 1.0 loads. The originals are left in place.
- New scripts get an id two people cannot both mint, so teammates adding a script to the same book at the same moment do not overwrite each other.
- A save that comes due after you have moved to another book is dropped rather than written into the wrong one. You cannot leave a book while its edit pass is running.
- The page shows its version at the foot.

Captions
- Each script can hold the timed captions Descript exports (`.srt`; `.vtt` is read too). After the edit pass the tool builds an `.srt` and a `.vtt` that carry the corrected script on Descript's timings. `SOURCE-OF-TRUTH.md` 4.7.
- Built in code, free: no call to Claude. Words are lined up with a standard diff; a corrected word takes the caption of the words it replaced. Timings are copied, never computed.
- Captions that belong to a different script are refused (under 70% of words lining up) rather than forced to fit.
- Downloads are a `.zip` holding both formats — per script, or the whole book — because the Claude viewer does not let a page save `.srt` or `.vtt` directly.
- Captions are saved beside each script, in a document of their own, so a script's own document stays well under the store's size cap. Removing a script or Clear All removes its captions.

Source of truth
- `SOURCE-OF-TRUTH.md` amended first, in its own commits: reading from Descript, caption files and the shared library are in scope; rules 4.7 and 4.8 added.
- The live artifact was carrying a redesign that was never committed: the page published on 2026-11-13 had the same code as prototype 3 but a different stylesheet and fonts (IBM Plex Sans, a neutral palette, a teal accent for scripture). That design is now `src/styles.css`, with the caption and library styles written to match it, so publishing from the repo no longer undoes it.
- The repository is now a real working tree. The two archives, `files/`, and the loose module copies at the root are gone; the two prototypes that could be recovered are git tags (`prototype-1`, `prototype-3`) instead.
- `.gitattributes` keeps every text file LF so `node build.js --check` compares the same bytes on every machine.
- GitHub runs `node build.js --check` and the caption tests on every push.

Code
- New `src/app/13-captions.js`; `13-events.js` renamed `14-events.js` so start-up still runs last.
- New `test/captions.test.js` — 19 checks, no dependencies.

Not done yet
- Pulling transcripts and captions from Descript. In scope, not built: the Descript connector's tool names and arguments are not published, and the artifact runtime forbids guessing them.
- Seeing a teammate's changes live. A book is read when you open it; two people typing in the same script at once means the last save wins.

---

# Before 1.0 — prototypes

## Prototype 3 — local mechanics pass (2026-11-13)

Credits
- Mechanical fixes now happen in code, free, BEFORE the text is sent: spacing before/after punctuation, curly→straight quotes, `...`→`…`, `--`→`—`, sentence-start capitals, "I", God / Lord / Holy Spirit, 25 names that are never ordinary words, Bible books before a chapter number (`job 2:4` → `Job 2:4`, but `his job` stays), and every name in Words to Search For. Claude sees cleaner text, so it returns fewer edits (fewer output tokens) and its `find` strings match more often.
- Prompt dropped the sentence-capitalization and quote-mark lines. Fixed overhead ≈ 4,790 chars (≈1,200 tokens); was 7,037 (≈1,760) in prototype 1.
- A paragraph that just stops gets its period locally — after joins, so a mid-thought break is closed up rather than ended.

Code
- One `MECH` table of regex rules replaces scattered string handling; `stripCues` folded into `mechanics`. All patterns compiled once.
- Every local change is still a visible row (grouped where there are many).

Not done, on purpose
- Run-ons and comma splices stay with the model. Deciding where a sentence breaks is a judgment about meaning, and code guessing at it would violate SSOT 4.1.

## Prototype 2 — cost-reduction pass (2026-11-05)

Credits
- Fixed prompt overhead cut from ~7,040 chars (≈1,760 tokens) to ~5,040 (≈1,260) per script, every rule kept. Removed the instruction to strip `[cues]` and `_` marks — the page already does that before sending.
- Verses now return as two short anchors (`startsWith` / `endsWith`) instead of the whole quotation; the page finds the span in the corrected text. Saves ~30–40 output tokens per verse.
- Grammar edits no longer carry `"kind"` or `"note"` (both defaulted locally anyway). Only misheard and verse-fix edits do.
- **Removed the full-rewrite fallback** (`buildFullPrompt` / `runFullEdit`). It cost a whole script's worth of output and showed no edit table. Unplaceable edits now stay listed under "check by hand" and the summary says how many; `Redo` is the user's choice. An unreadable answer gets exactly one retry on the same route.

Code
- `stripCues` runs once per script, not twice; `cueEdits` and `textForEdit` folded in. `finishSection` inlined.
- `isUncertain(v)` replaces six copies of `v.confidence === 'low' || !v.canonical`.
- `layoutBlocks` computed once per card instead of twice; `verseSpan` handles both anchor-style and legacy whole-quote verses.
- `wrapDoc` replaces three near-identical document wrappers.
- Change tables show the "Why" column only when a row has a note.

Unchanged on purpose
- `modelTier: 'quick'` — already the cheapest tier.
- Concurrency, saving, Google Doc build, copy-for-YouVersion, all rules in the prompt.

Flagged, not changed
- `fixCapitals` also capitalizes sentence starts inside a quoted verse. SSOT 4.2 says verse capitalization is untouched; in practice Descript lowercases what the Bible capitalizes, so this restores rather than changes. Left as is — raise it if you'd rather it skip verse spans.

## Prototype 1 — snapshot (2026-11-03 artifact)

The tool exactly as published, split into `src/` for review. Rebuilds byte-identical.
