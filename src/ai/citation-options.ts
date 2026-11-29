type CitationExcerpt = { path: string; text: string };

/** Verbatim alternatives for Chrome's constrained decoder. The first excerpt
 * is the current primary source; context selection rotates it. This validates
 * copying, not the semantic correctness of a question.
 */
export function citationOptions(files: CitationExcerpt[]) {
  const file = files[0];
  if (!file?.path || !file.text) throw new Error("No source excerpt to cite.");
  const quotes = [
    ...new Set(file.text.split(/\r?\n/).map((line) => line.trim())),
  ]
    .filter(
      (line) =>
        line.length >= 12 &&
        line.length <= 160 &&
        !/^(#|\/\/|\/\*|\*)/.test(line) &&
        file.text.indexOf(line, file.text.indexOf(line) + 1) < 0,
    )
    .slice(0, 24);
  if (!quotes.length) quotes.push(file.text.slice(0, 160));
  return { path: file.path, quotes };
}

export function lessonCitationOptions(files: CitationExcerpt[]) {
  if (!files.length) throw new Error("No source excerpt to cite.");
  return files.map((file) => {
    const { path, quotes } = citationOptions([file]);
    const unique = quotes.filter(
      (quote) =>
        !/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/u.test(quote) &&
        file.text.indexOf(quote, file.text.indexOf(quote) + 1) < 0,
    );
    // A whole bounded excerpt is a unique fallback for repeated or long lines.
    return { path, quotes: unique.length ? unique : [file.text] };
  });
}
