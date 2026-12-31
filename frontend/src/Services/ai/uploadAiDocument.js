/**
 * uploadAiDocument.js
 *
 * Full upload flow for AI Assistant documents:
 *   1. POST /api/ai/get-presigned-url  → get a short-lived S3 PUT URL
 *   2. PUT  <presignedUrl>             → upload file bytes directly to S3
 *   3. POST /api/ai/documents          → save metadata to MongoDB
 *
 * Returns the saved document record from MongoDB on success.
 */

import axios from 'axios';
import axiosInstance from '../axiosInstance';

const EXT_MIME_MAP = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

const resolveFileMimeType = (file) => {
  const raw = (file.type || '').split(';')[0].trim().toLowerCase();
  if (raw && raw !== 'application/octet-stream') return raw;
  const ext = (file.name || '').split('.').pop()?.toLowerCase();
  return EXT_MIME_MAP[ext] || raw || 'application/octet-stream';
};

/**
 * @param {File}     file         - The File object from the input / drop
 * @param {Function} onProgress   - (percent: 0-100) => void   optional
 * @returns {Promise<object>}     - The document record saved in MongoDB
 */
export const uploadAiDocument = async (file, onProgress) => {
  if (!file) throw new Error('No file provided.');

  const normalizedType = resolveFileMimeType(file);

  // ── Step 1: Get presigned PUT URL from our backend ───────────────────────
  const { data: urlData } = await axiosInstance.post('/ai/get-presigned-url', {
    fileName: file.name,
    fileType: normalizedType,
    fileSize: file.size,
  });

  const { presignedUrl, publicUrl, s3Key } = urlData;

  // ── Step 2: PUT file directly to S3 (no auth header — URL is self-signed) ─
  await axios.put(presignedUrl, file, {
    headers: { 'Content-Type': normalizedType },
    onUploadProgress: (e) => {
      if (onProgress && e.total) {
        onProgress(Math.round((e.loaded * 100) / e.total));
      }
    },
  });

  // ── Step 3: Save metadata to MongoDB ─────────────────────────────────────
  const { data: saveData } = await axiosInstance.post('/ai/documents', {
    fileName: file.name,
    fileType: normalizedType,
    fileSize: file.size,
    s3Key,
    publicUrl,
  });

  return saveData.document; // { id, fileName, fileType, fileSize, s3Key, publicUrl, status, uploadedAt }
};

/**
 * Fetch all AI documents belonging to the current user.
 * @returns {Promise<object[]>}
 */
export const fetchAiDocuments = async () => {
  const { data } = await axiosInstance.get('/ai/documents');
  return data.documents || [];
};

const EXTRACTABLE_EXTENSIONS = new Set(['pdf', 'txt', 'md', 'csv', 'json']);

/**
 * Returns true if the backend RAG pipeline can extract & embed this file.
 */
export const isExtractableDocument = (fileOrDoc) => {
  if (!fileOrDoc) return false;
  const name = fileOrDoc.name || fileOrDoc.fileName || '';
  const type = (fileOrDoc.type || fileOrDoc.fileType || '').split(';')[0].trim().toLowerCase();
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return (
    type === 'application/pdf' ||
    type === 'text/plain' ||
    type === 'text/markdown' ||
    type === 'text/csv' ||
    type === 'application/json' ||
    EXTRACTABLE_EXTENSIONS.has(ext)
  );
};

/**
 * Trigger backend RAG ingestion for an uploaded document:
 *   S3 download → extract text → chunk → generate embeddings → store in Atlas Vector Search
 *
 * @param {string} documentId
 * @param {object} [options] - Optional { chunkSize, chunkOverlap }
 * @returns {Promise<object>}
 */
export const processAiDocument = async (documentId, options = {}) => {
  const { data } = await axiosInstance.post(`/ai/documents/${documentId}/process`, options);
  return data;
};
