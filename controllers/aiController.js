const { GoogleGenerativeAI } = require("@google/generative-ai");
const { conceptExplainPrompt, questionAnswerPrompt } = require("../utils/prompts");

// ✅ Initialize Gemini client
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

/**
 * @desc Generate interview questions and answers
 * @route POST /api/ai/generate-questions
 */
const generateInterviewQuestions = async (req, res) => {
  try {
    const { role, experience, topicsToFocus, numberOfQuestions } = req.body;

    if (!role || !experience || !topicsToFocus || !numberOfQuestions) {
      return res.status(400).json({ success: false, message: "All fields are required" });
    }

    const prompt = questionAnswerPrompt(role, experience, topicsToFocus, numberOfQuestions);
    const result = await model.generateContent(prompt);

    const rawText = result.response.text();
    if (!rawText) {
      throw new Error("Empty response from Gemini API");
    }

    // 🧹 Clean markdown fences
    let cleaned = rawText.replace(/```json|```/g, "").trim();

    // 🛡️ Try to extract first valid JSON object/array
    const match = cleaned.match(/\[.*\]|\{.*\}/s);
    if (match) cleaned = match[0];

    let data;
    try {
      data = JSON.parse(cleaned);
    } catch (err) {
      return res.status(500).json({
        success: false,
        message: "Failed to parse AI response",
        raw: cleaned,
        error: err.message,
      });
    }

    return res.status(200).json(data);

  } catch (error) {
    console.error("❌ Interview Qs Error:", error.message);

    if (error.message.includes("503") || error.message.includes("Service Unavailable")) {
      return res.status(503).json({
        success: false,
        message: "AI service temporarily unavailable. Please try again later.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to Generate Questions",
      error: error.message,
    });
  }
};

/**
 * @desc Generate explanation for a question
 * @route POST /api/ai/generate-explanation
 */
const generateConceptExplanation = async (req, res) => {
  try {
    const { question } = req.body;

    if (!question) {
      return res.status(400).json({ success: false, message: "Question is required" });
    }

    const prompt = conceptExplainPrompt(question);
    const result = await model.generateContent(prompt);

    const rawText = result.response.text();
    if (!rawText) {
      throw new Error("Empty response from Gemini API");
    }

    let cleaned = rawText.replace(/```json|```/g, "").trim();

    let data;
    try {
      data = JSON.parse(cleaned);
      return res.status(200).json(data);
    } catch {
      // If not JSON → return plain markdown
      return res.status(200).send(rawText);
    }

  } catch (error) {
    console.error("❌ Concept Explanation Error:", error.message);

    if (error.message.includes("503")) {
      return res.status(503).json({
        success: false,
        message: "AI service temporarily unavailable. Please try again later.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to generate explanation",
      error: error.message,
    });
  }
};

module.exports = { generateInterviewQuestions, generateConceptExplanation };
