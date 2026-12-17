/* 09-prompts.js — THE EDITING INSTRUCTIONS. The heart of the tool — see SOURCE-OF-TRUTH.md. */
  /* ------------------------------------------------------------------
     One prompt, sent once per script. Every character here is paid for on
     every call, so it says each rule once and nothing the page already
     does itself: cues, spacing, quote marks, ellipses, missing full stops,
     sentence-start capitals, "I", God/Lord, Bible books and listed names
     are all fixed locally before the text is sent (see mechanics,
     fixNames and fixCapitals).

     A pronoun for God is asked for, because who "he" is depends on
     meaning (SOURCE-OF-TRUTH 6). It comes back in an ordinary E row; the
     capital is made by the page (capitalizePronouns in 10-edit-pipeline.js).
     ------------------------------------------------------------------ */

  // `gloss` is what the glossary adds for this guide (glossaryFor): names from its book of the Bible, and the
  // approved mishearings whose words occur in this transcript. A guide neither bears on adds nothing (4.6, 4.12).
  function promptHeader(section, hasWritten, gloss) {
    var names = [String(state.wordsToSearchFor || '').trim()].concat((gloss && gloss.names) || []).filter(Boolean).join(', ');
    var hints = ((gloss && gloss.hints) || []).map(function (h) { return '"' + h.heard + '" = ' + h.term; }).join('; ');
    return 'Proofread this Descript AI transcript of a spoken audio guide. Descript captures the SOUND of words, not always the right words — unfamiliar names often come through as an ordinary phrase that sounds similar.\n\n' +
      'Book or plan: ' + (state.bookTitle || '(untitled)') + '\n' +
      'Script name: ' + (section.name || '(untitled section)') + '\n' +
      'Names or terms the speaker uses that may be misheard: ' + (names || '(none listed)') + '\n' +
      (hints ? 'Mishearings found in earlier guides (apply one only where this sentence means that term): ' + hints + '\n' : '') + '\n' +
      'Fix the following WITHOUT changing the speaker’s wording, meaning, tone, or intent:\n' +
      '1. GRAMMAR AND PUNCTUATION — the main job.\n' +
      '- Every question ends with a question mark, including rhetorical ones mid-flow ("Or was it a Big Bang?"); transcription flattens these to periods.\n' +
      '- Commas for direct address ("Welcome back, my friends"), introductory and interrupting phrases, and lists (serial comma).\n' +
      '- Statements end with periods; a full sentence in parentheses keeps its period inside. "?!" is fine for an exclaimed question.\n' +
      '- Hyphenate compound modifiers before a noun ("so-called", "well-meaning").\n' +
      '- CAPITALIZATION: names, places, and titles, consistently; ordinary nouns stay lowercase ("my dad", "the church").\n' +
      '- PRONOUNS for God, Jesus or the Holy Spirit take a capital in the speaker’s own words (He, Him, His, Himself; You, Your when speaking to God)' + (hasWritten ? ', whatever the written script has' : '') + ': give an E row for every one written small. Never for anyone else, when unsure who is meant, or inside a quoted verse or other quotation.\n' +
      '- Keep deliberate fragments and the casual voice ("No soapbox." "Then, 1964."). Never merge or complete them.\n' +
      '- RUN-ONS: where a sentence chains past two or three clauses on "and", "so", "but", "because", break it with punctuation and capitalization only — never new words: end at a natural boundary and start the next sentence with the conjunction, use a semicolon between closely linked statements, or set off an aside with an em dash (—). Keep the words in their order.\n' +
      '- Keep the dashes already there; add one only where it does grammatical work, never just for a pause.\n' +
      '- Remove a line that is only a section label in capitals (e.g. BEARINGS). Words spoken in capitals for emphasis stay.\n' +
      // SOURCE-OF-TRUTH 6. The page writes plain numbers in digits itself, after the answer (writeNumbers): only the ones that take judgment are asked for.
      '- Bible references in digits, never number words or a mix ("Isaiah 35:1", "chapter 12", "verse 3"); keep the words "chapter" and "verse" where spoken. Bare numbers said as chapter and verse are a reference ("two three" before a verse of chapter 2: "2:3"), whatever the written script has.\n' +
      '- Numbered books: "1st John" alone or before "chapter"; "1 John 2:3" with the chapter straight after. Never "First John".\n' +
      '- The page writes plain numbers in digits itself ("ten verses"): no row for those. Do give a year or time said as two numbers ("1984", "9:30"). "one" alone, ordinals ("first") and numbers inside a quoted verse stay words.\n' +
      '2. MISHEARD WORDS: plausible mishearings of a listed name or term ("Eli who" for Elihu, "so far" for Zophar), and other names where the sentence only makes sense with a different word. A correction must SOUND like what was transcribed — never swap in a different word that means the same.\n' +
      '3. SCRIPTURE: the speaker quotes Bible verses, usually after a reference ("Verse one", "Job 2:4", "Isaiah 3 verses two through four"). Inside a quoted verse fix ONLY misheard words ("the land of us" to "the land of Uz"); change nothing else — not wording, order, capitalization, or punctuation, even where it looks wrong. Translations read oddly on purpose. The speaker quotes the NIV, sometimes the ESV: never change a quotation to match a verse. If one matches neither translation in meaning or a key word, leave it and report it in a Q row.\n' +
      '4. Flag any sentence that still makes no sense after your edits, with your best guess at what is wrong.\n' +
      // SOURCE-OF-TRUTH 4.9. Sent only for a guide that has a written script, so no other call pays for it (4.6).
      (hasWritten ? '5. WRITTEN SCRIPT: what the teacher wrote before recording is given below. It was not read out word for word, so NEVER change the transcript to match it. ' +
        'Use it only as evidence for a fix rules 1 to 3 allow: a misheard word or name, a question mark, a comma, where a sentence or a quotation ends. Where the transcript matches it word for word and is punctuated the same way, keep that punctuation. End the row of an edit it supports with one more field: script. ' +
        'Where the transcript looks wrong against it in another way — a word dropped or misheard, NOT the speaker rewording — still give the edit, ending in script; the page only lists it as a suggestion.\n' : '') +
      '\n';
  }

  /* ------------------------------------------------------------------
     How the answer comes back — SOURCE-OF-TRUTH 4.6 and section 5.

     Plain rows, one change to a line, every kind together in the order of
     the transcript. Not JSON: the time a guide takes is the time Claude
     spends writing, and a third of a JSON answer was key names and
     punctuation. One unescaped quotation mark threw a whole JSON answer
     away; a damaged row costs that row, and an answer that is cut off keeps
     every row before the cut (4.13). parseAnswer in 10-edit-pipeline.js
     reads these rows, and must be changed with them.

     Nothing here asks for a summary: the page counts one from the rows.
     ------------------------------------------------------------------ */

  // A verse comes back as two short anchors, not the whole quotation: the page finds the span between
  // them in the corrected text itself (layoutBlocks), so Claude is never paid to re-type a verse.
  // The last field is written only when the reference is in doubt: its being there is what marks it low (4.3).
  function versesSpec() {
    return 'V | reference | first words | last words | canonical | doubt — every Bible quotation. reference: the reference phrase as spoken nearby, copied from the text ("Verse one", "Job 2:4"), or nothing between the bars if none. ' +
      'first words: the first 4 to 6 words of the quoted verse as it reads after your edits, copied exactly, without the opening quotation mark. last words: its last 4 to 6 words, likewise. ' +
      'canonical: Book Chapter:Verse, or Chapter:Verse-Verse for a span ("Luke 1:30-33"), worked out from the book this script covers, the spoken reference, and the quoted words (count the verses it runs through). ' +
      'doubt: a few words, ONLY when not sure of the canonical reference; when sure, end the row at canonical.\n' +
      'P | reference | first words | last words | canonical | doubt — the same, for a quotation that stops before its verse ends. Any part of a verse read out gets a V or P row, however short.\n' +
      'A quotation is the verse as it appears in the Bible, as far as the speaker reads it, including narration inside it ("How will this be," Mary asked, "since I am a virgin?"), never the speaker’s commentary. In the corrected text each quoted verse is wrapped in double quotation marks; speech inside a verse uses single quotation marks.\n';
  }
  function joinsSpec() {
    if (!repairParagraphs) return '';
    return 'J | last words | first words — a paragraph break that falls in the middle of one continuous thought (a breath, not a real new paragraph): the last five or so words before the break, then the first five or so words after it, copied exactly as the text reads after your edits. Leave genuine paragraph changes alone, and never join across the start or end of a quoted verse.\n';
  }

  var WRITTEN_PROMPT_MAX = 60000;      // characters of a written script sent with its guide
  // `later` is set when a call before this one stopped part-way: `text` is then only the part of the transcript
  // not yet covered, from the start of a paragraph, and the editor is told so (4.6, 4.13).
  function buildEditsPrompt(section, text, written, gloss, later) {
    written = String(written || '').trim().slice(0, WRITTEN_PROMPT_MAX);
    return promptHeader(section, !!written, gloss) +
      'Return your corrections as ROWS, not a rewrite: one row per line, every kind together in transcript order, top to bottom; fields separated by " | ". No JSON, no field names, nothing before or after the rows. Example: E | Welcome back my friends | Welcome back, my friends\n' +
      // 4.13: a call still thinking when the platform's time runs out returns nothing, so the editor is told to write as it goes.
      'Do not plan or draft first: write each row as you reach it, in one go.\n' +
      'E | find | replace — a grammar or punctuation edit. find: a run of text copied CHARACTER FOR CHARACTER from the transcript below (same quotes, apostrophes, spacing), long enough to be unambiguous, usually 3 to 15 words, never crossing a blank line. replace: the corrected version of exactly that run (nothing, to remove a label). One row per occurrence.\n' +
      'M | find | replace | note — the same for a misheard word or name, with a note of a few words.\n' +
      'F | find | replace | note — the same for a mishearing inside a quoted verse.\n' +
      versesSpec() +
      joinsSpec() +
      'Q | said | verse | reference — a quotation that matches neither the NIV nor the ESV: the speaker’s words, copied; how the verse reads; its reference.\n' +
      'N | sentence | issue — a sentence that still makes no sense after your edits, and what seems wrong.\n' +
      'END — always the last line, by itself: it marks the answer complete.\n\n' +
      (written ? 'WRITTEN SCRIPT (reference only — never copy its wording into the transcript):\n"""\n' + written + '\n"""\n\n' : '') +
      (later ? 'This is the LATER PART of a longer transcript; the part before it is already done. The rules are unchanged.\n' : '') +
      'TRANSCRIPT:\n"""\n' + text + '\n"""';
  }
