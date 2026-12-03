import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "10mb" }));

  // Initialize Gemini client on server-side
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY || "",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  // API Routes
  app.post("/api/gemini/summarize", async (req, res) => {
    try {
      const { title, transcript, participants } = req.body;

      if (!transcript || !Array.isArray(transcript) || transcript.length === 0) {
        return res.status(400).json({ error: "Transcript is empty or missing." });
      }

      const transcriptText = transcript
        .map((item: any) => `[${item.timestamp}] ${item.speaker}: ${item.text}`)
        .join("\n");

      const prompt = `You are Vinxa Live AI Meeting Intelligence Assistant. Analyze the following meeting transcript and provide a structured JSON response.

Meeting Title: ${title || "Untitled Meeting"}
Participants: ${participants ? participants.join(", ") : "General Participants"}

Transcript:
${transcriptText}

You must return a valid JSON object with the following exact keys:
{
  "summary": "A concise professional executive summary of the meeting (3-5 sentences).",
  "keyTopics": ["Topic 1", "Topic 2", "Topic 3"],
  "decisions": ["Decision 1", "Decision 2"],
  "actionItems": [
    {
      "task": "Task description",
      "assignee": "Person responsible or Unassigned",
      "deadline": "Suggested deadline or ASAP"
    }
  ],
  "sentiment": "Productive / Strategic / Technical / Casual / Urgent"
}`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction: "You are an expert AI meeting analyst. Always return strictly valid JSON matching the requested structure.",
          responseMimeType: "application/json",
        },
      });

      const responseText = response.text || "{}";
      let parsed;
      try {
        parsed = JSON.parse(responseText);
      } catch (err) {
        // Fallback if markdown fenced json
        const cleaned = responseText.replace(/```json/g, "").replace(/```/g, "").trim();
        parsed = JSON.parse(cleaned);
      }

      res.json(parsed);
    } catch (error: any) {
      console.error("Gemini summarize error:", error);
      res.status(500).json({
        error: error.message || "Failed to generate meeting summary from AI.",
      });
    }
  });

  app.post("/api/gemini/qa", async (req, res) => {
    try {
      const { question, transcript, summary } = req.body;

      if (!question) {
        return res.status(400).json({ error: "Question is required." });
      }

      const transcriptText = transcript
        ? transcript.map((item: any) => `[${item.timestamp}] ${item.speaker}: ${item.text}`).join("\n")
        : "";

      const prompt = `You are Vinxa Live AI Assistant. Based on the meeting summary and transcript below, answer the user's question accurately and helpfully.

Meeting Summary: ${summary || "N/A"}

Transcript:
${transcriptText}

User Question: ${question}
`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction: "You are a helpful meeting assistant. Answer concisely and accurately based only on the provided transcript and summary.",
        },
      });

      res.json({ answer: response.text || "I couldn't find an answer in the meeting transcript." });
    } catch (error: any) {
      console.error("Gemini QA error:", error);
      res.status(500).json({ error: error.message || "Failed to answer question." });
    }
  });

  // Vite middleware for development, static serving in production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Vinxa Live running on http://localhost:${PORT}`);
  });
}

startServer();
