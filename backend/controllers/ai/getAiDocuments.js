/**
 * getAiDocuments.js
 *
 * Returns all AI documents uploaded by the current user,
 * newest first. Used to populate the Document Library in the frontend.
 */

import AiDocument from '../../models/aidocumentmodel.js';

export const getAiDocuments = async (req, res) => {
  try {
    const userId = req.user.id;

    const docs = await AiDocument.find({ userId })
      .sort({ uploadedAt: -1 })
      .select('-extractedText') // skip large text field for the list view
      .lean();

    return res.status(200).json({ documents: docs });
  } catch (error) {
    console.error('[AI] getAiDocuments error:', error);
    return res.status(500).json({ message: 'Could not fetch documents.' });
  }
};
