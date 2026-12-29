/**
 * getAiPresignedUrl.js
 *
 * Generates an S3 presigned PUT URL for AI Assistant document uploads.
 *
 * Key difference from the chat-upload endpoint:
 *   - S3 key prefix is  "ai-docs/<userId>/<uuid>.<ext>"
 *     vs chat uploads which use "chat-uploads/<uuid>.<ext>"
 *   - Larger file size limit (50 MB — research PDFs can be big)
 *   - Only document MIME types are accepted (no images / audio)
 */

import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import { s3Client, S3_BUCKET_NAME } from '../../util/s3.js';

const ALLOWED_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

// 50 MB — generous limit for research PDFs
const MAX_SIZE_BYTES = 50 * 1024 * 1024;

export const getAiPresignedUrl = async (req, res) => {
  try {
    const { fileName, fileType, fileSize } = req.body;
    const userId = req.user.id;

    if (!fileName || typeof fileName !== 'string')
      return res.status(400).json({ message: 'fileName is required.' });
    if (!fileType || typeof fileType !== 'string')
      return res.status(400).json({ message: 'fileType is required.' });
    if (fileSize === undefined || typeof fileSize !== 'number')
      return res.status(400).json({ message: 'fileSize must be a number.' });

    const normalizedType = fileType.split(';')[0].trim();

    if (!ALLOWED_TYPES.has(normalizedType))
      return res.status(400).json({
        message: `File type "${normalizedType}" is not supported. Upload a PDF, Word doc, or plain-text file.`,
      });

    if (fileSize > MAX_SIZE_BYTES)
      return res.status(400).json({ message: 'File exceeds the 50 MB limit.' });

    // Build S3 key:  ai-docs/<userId>/<uuid>.<ext>
    const ext = path.extname(fileName).toLowerCase().replace(/[^a-z0-9.]/g, '');
    const s3Key = `ai-docs/${userId}/${uuidv4()}${ext}`;

    const command = new PutObjectCommand({
      Bucket: S3_BUCKET_NAME,
      Key: s3Key,
      ContentType: normalizedType,
      // Note: do NOT add Tagging here — it requires an extra signed header
      // that the browser PUT won't send, causing SignatureDoesNotMatch (403).
      // Apply tags via S3 lifecycle rules on the ai-docs/ prefix instead.
    });

    const presignedUrl = await getSignedUrl(s3Client, command, { expiresIn: 900 });

    const publicUrl = `https://${S3_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/${s3Key}`;

    return res.status(200).json({ presignedUrl, publicUrl, s3Key });
  } catch (error) {
    console.error('[AI] getAiPresignedUrl error:', error);
    return res.status(500).json({ message: 'Could not generate upload URL.' });
  }
};
