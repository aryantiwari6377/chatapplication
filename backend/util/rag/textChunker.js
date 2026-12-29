/**
 * textChunker.js
 *
 * Industry-standard Recursive Character Text Splitter (with overlap).
 * Zero external dependencies so you can read and understand every step.
 *
 * How it works:
 *  1. Try splitting on the coarsest separator first (paragraphs "\n\n").
 *  2. If a piece is still larger than `chunkSize`, recursively split it with
 *     finer separators: lines ("\n") → sentences (". ") → words (" ") → chars ("").
 *  3. Merge small adjacent pieces back together until adding another would
 *     exceed `chunkSize`.
 *  4. Keep `chunkOverlap` characters from the end of the previous chunk at the
 *     start of the next chunk so context across chunk boundaries is preserved.
 */

const DEFAULT_SEPARATORS = ['\n\n', '\n', '. ', ' ', ''];

/**
 * Splits a string recursively into atomic pieces each <= chunkSize (when possible).
 */
function recursiveSplit(text, chunkSize, separators) {
  if (!text) return [];
  if (text.length <= chunkSize) return [text];

  // Pick the first separator that actually exists in this text
  let chosenSep = separators[separators.length - 1];
  let nextSeps = [];

  for (let i = 0; i < separators.length; i++) {
    const sep = separators[i];
    if (sep === '' || text.includes(sep)) {
      chosenSep = sep;
      nextSeps = separators.slice(i + 1);
      break;
    }
  }

  // Last resort: hard character slicing when no separator worked
  if (chosenSep === '') {
    const slices = [];
    for (let i = 0; i < text.length; i += chunkSize) {
      slices.push(text.slice(i, i + chunkSize));
    }
    return slices;
  }

  const rawParts = text.split(chosenSep);
  const result = [];

  for (let i = 0; i < rawParts.length; i++) {
    // Re-attach sentence period so sentences keep punctuation (". ")
    const part =
      chosenSep === '. ' && i < rawParts.length - 1
        ? `${rawParts[i]}.`
        : rawParts[i];

    const trimmed = part.trim();
    if (!trimmed) continue;

    if (trimmed.length <= chunkSize) {
      result.push(trimmed);
    } else if (nextSeps.length > 0) {
      result.push(...recursiveSplit(trimmed, chunkSize, nextSeps));
    } else {
      for (let j = 0; j < trimmed.length; j += chunkSize) {
        result.push(trimmed.slice(j, j + chunkSize));
      }
    }
  }

  return result;
}

/**
 * Takes the trailing `overlap` characters of `text`, nudged forward to a word
 * boundary so the overlapped chunk doesn't begin mid-word.
 */
function getOverlapTail(text, overlap) {
  if (overlap <= 0 || !text) return '';
  if (text.length <= overlap) return text;

  const rawTail = text.slice(text.length - overlap);
  const firstSpace = rawTail.indexOf(' ');
  // Snap forward to next space if it's in the first half of the tail
  if (firstSpace !== -1 && firstSpace < rawTail.length / 2) {
    return rawTail.slice(firstSpace + 1).trim();
  }
  return rawTail.trim();
}

/**
 * Splits a single text block into overlapping chunks.
 *
 * @param {string} text
 * @param {object} [options]
 * @param {number} [options.chunkSize=1000]
 * @param {number} [options.chunkOverlap=150]
 * @returns {string[]}
 */
export function splitTextIntoChunks(
  text,
  { chunkSize = 1000, chunkOverlap = 150, separators = DEFAULT_SEPARATORS } = {}
) {
  if (!text || !text.trim()) return [];
  if (chunkSize <= 0) throw new Error('chunkSize must be greater than 0.');
  if (chunkOverlap < 0 || chunkOverlap >= chunkSize) {
    throw new Error('chunkOverlap must be >= 0 and less than chunkSize.');
  }

  const pieces = recursiveSplit(text.trim(), chunkSize, separators);
  const chunks = [];
  let current = '';

  for (const piece of pieces) {
    const candidate = current ? `${current} ${piece}` : piece;

    if (candidate.length <= chunkSize) {
      current = candidate;
      continue;
    }

    if (current) {
      chunks.push(current.trim());
      const overlapPrefix = getOverlapTail(current, chunkOverlap);
      // Avoid duplicating if piece alone + overlap still overflows
      const withOverlap = overlapPrefix ? `${overlapPrefix} ${piece}` : piece;
      current = withOverlap.length <= chunkSize ? withOverlap : piece;
    } else {
      chunks.push(piece.trim());
      current = '';
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
}

/**
 * Splits page-by-page extracted content while preserving `pageNumber`
 * and assigning a document-wide sequential `chunkIndex`.
 *
 * @param {Array<{ pageNumber: number, text: string }>} pages
 * @param {object} [options]
 * @param {number} [options.chunkSize=1000]
 * @param {number} [options.chunkOverlap=150]
 * @returns {Array<{ pageNumber: number, chunkIndex: number, text: string, charCount: number }>}
 */
export function chunkPages(pages, { chunkSize = 1000, chunkOverlap = 150 } = {}) {
  const allChunks = [];
  let chunkIndex = 0;

  for (const page of pages) {
    if (!page?.text?.trim()) continue;

    const pageChunks = splitTextIntoChunks(page.text, { chunkSize, chunkOverlap });
    for (const chunkText of pageChunks) {
      allChunks.push({
        pageNumber: page.pageNumber,
        chunkIndex,
        text: chunkText,
        charCount: chunkText.length,
      });
      chunkIndex += 1;
    }
  }

  return allChunks;
}
