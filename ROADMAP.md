# Roadmap

The next three improvements, from gaps in the app as it is today.

## 1. Import Word resumes (`.docx`) in the browser

The upload control accepts only `.pdf` and `.txt` (`index.html`, `#resFile`). The only extractor is `pdfToText` in `assets/js/files.js`, and it stops after 10 pages. `textToBuilder` in `assets/js/resume.js` only treats a line as a bullet when it starts with `-`, `•`, or a number, so a Word file saved as PDF often comes back with no bullets and the Bullets tool refuses to run.

Read the `.docx` in the browser (it is a zip; paragraphs and numbered lists live in `word/document.xml`). Do not send the file anywhere. Turn real list items into bullets `extractBullets` can id, then use the same import path as a pasted resume.

## 2. Keep a local history of each job

`assets/js/store.js` has one slot, `grok-career-coach:v1`. `persist()` in `assets/js/app.js` overwrites the job post, resume, results, and accept/reject decisions on every change. Opening a second posting deletes the first analysis, and running it again spends another few cents.

Save a short list in localStorage: a title line from the job, the match score, the date, and the saved results. Let the user reopen a past run with no new API call. Cap the list (about 20) and surface a message when a write fails. `saveState` currently swallows that error, so a full quota looks like a successful save.

## 3. Download the tailored resume as a text PDF

Export (`renderExport` in `assets/js/app.js`) can download a Resume Builder `.json` (`applyBullets`), a cover-letter PDF, or one Markdown report. There is no printable resume in this app. pdfmake and the Inter fonts are already vendored for the letter (`coverLetterPdf` in `assets/js/files.js`).

Add a US Letter resume PDF built in the browser from the accepted bullets, with selectable text, using that same library. Rejected bullets stay as the originals. The file should not require a trip through Resume Builder.
