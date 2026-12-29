/**
 * pdfExtractor.js
 *
 * Step 1 of the RAG ingestion pipeline:
 *  - Because the frontend uploads files DIRECTLY to S3 using a presigned URL,
 *    the backend downloads the file bytes from S3 using `GetObjectCommand`.
 *  - Extracts text page-by-page (via `unpdf` / PDF.js) so we keep `pageNumber`
 *    metadata for citations later.
 *  - Cleans noisy whitespace / line breaks before chunking.
 */

import path from 'path';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { extractText } from 'unpdf';
import { s3Client, S3_BUCKET_NAME } from '../s3.js';

const TEXT_MIME_TYPES = new Set([
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
]);

const TEXT_EXTENSIONS = new Set(['.txt', '.md', '.csv', '.json']);

/**
 * Downloads an object from S3 into a Uint8Array (memory).
 */
export async function downloadFileFromS3(s3Key) {
  const command = new GetObjectCommand({
    Bucket: S3_BUCKET_NAME,
    Key: s3Key,
  });

  const response = await s3Client.send(command);

  if (!response.Body) {
    throw new Error(`S3 object "${s3Key}" returned an empty body.`);
  }

  // AWS SDK v3 stream helper → returns Uint8Array directly
  return response.Body.transformToByteArray();
}

/**
 * Cleans raw extracted PDF/text content while preserving paragraph breaks ("\n\n")
 * so the recursive chunker can split on natural boundaries.
 */
export function cleanExtractedText(rawText = '') {
  return String(rawText)
    .replace(/\u0000/g, '')                   // strip null bytes
    .replace(/\r\n?/g, '\n')                  // normalize Windows/Mac line endings
    .replace(/(\w)-\n(\w)/g, '$1$2')          // rejoin hyphenated line wraps
    .replace(/[ \t]+/g, ' ')                  // collapse repeated spaces/tabs
    .replace(/[ \t]*\n[ \t]*/g, '\n')         // trim spaces around newlines
    .replace(/\n{3,}/g, '\n\n')               // preserve paragraph breaks, drop huge gaps
    .trim();
}

/**
 * Extracts text from a PDF Uint8Array page-by-page using `unpdf`.
 * Returns `{ totalPages, pages: [{ pageNumber, text }] }`.
 */
export async function extractPdfPages(pdfBytes) {
  // Always copy into a fresh Uint8Array because PDF.js may detach the buffer
  const { totalPages, text } = await extractText(new Uint8Array(pdfBytes), {
    mergePages: false,
  });

  const rawPages = Array.isArray(text) ? text : [text || ''];

  const pages = rawPages.map((pageText, index) => ({
    pageNumber: index + 1,
    text: cleanExtractedText(pageText),
  }));

  return {
    totalPages: totalPages || pages.length,
    pages,
  };
}

/**
 * Downloads the uploaded document from S3 and extracts cleaned page-level text.
 */
export async function extractDocumentPagesFromS3({ s3Key, fileType, fileName }) {
  const ext = path.extname(fileName || '').toLowerCase();
  const normalizedType = (fileType || '').split(';')[0].trim().toLowerCase();

  const isPdf = normalizedType === 'application/pdf' || ext === '.pdf';
  const isText = TEXT_MIME_TYPES.has(normalizedType) || TEXT_EXTENSIONS.has(ext);

  if (!isPdf && !isText) {
    const err = new Error(
      `Text extraction currently supports PDF and plain-text files (.txt, .md, .csv, .json). Received "${fileType || ext}".`
    );
    err.statusCode = 400;
    throw err;
  }

  const fileBytes = await downloadFileFromS3(s3Key);

  if (isPdf) {
    return extractPdfPages(fileBytes);
  }

  const decoded = new TextDecoder('utf-8').decode(fileBytes);
  return {
    totalPages: 1,
    pages: [{ pageNumber: 1, text: cleanExtractedText(decoded) }],
  };
}
