
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export const handleAiQuery = async (req, res) => {
    try {
        const { question } = req.body;

        if (!question || typeof question !== "string" || !question.trim()) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid question"
            });
        }

      const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    contents: question.trim()
});

        return res.status(200).json({
            success: true,
            answer: response.text
        });

    } catch (err) {
        console.error("Gemini error:", err.message);

        return res.status(500).json({
            success: false,
            message: "Unable to generate an answer"
        });
    }
};