const Session = require('../models/Session');
const Question = require('../models/Question');
const { options } = require('../routes/authRoutes');

// @desc    Create a new session and linked questions
// @route   POST /api/sessions/create
// @access  Private
exports.createSession = async (req, res) => {
    try {
        const { role, experience, topicsToFocus, description } = req.body;
        let { questions } = req.body;
        const userId = req.user.id; // ✅ use .id consistently

        console.log("📥 Incoming Questions:", typeof questions);

        // 🧹 Step 1: Normalize questions input
        if (typeof questions === "string") {
            try {
                let cleaned = questions.replace(/```json|```/g, "").trim();

                // Try direct JSON parse first
                try {
                    questions = JSON.parse(cleaned);
                } catch {
                    // Fallback → extract only first array
                    const arrayMatch = cleaned.match(/\[[\s\S]*\]/);
                    if (!arrayMatch) throw new Error("No JSON array found");
                    questions = JSON.parse(arrayMatch[0]);
                }

                if (questions.questions) questions = questions.questions; // handle { questions: [...] }
            } catch (err) {
                console.error("❌ Failed to parse AI response:", err.message);
                return res.status(400).json({
                    success: false,
                    message: "Invalid questions format",
                    error: err.message,
                });
            }
        }

        // 🛑 Step 2: Validate array
        if (!Array.isArray(questions) || questions.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Questions must be a non-empty array",
            });
        }

        // ✅ Step 3: Validate each question
        for (const q of questions) {
            if (!q.question || !q.answer) {
                return res.status(400).json({
                    success: false,
                    message: "Each question must include 'question' and 'answer'",
                    invalidQuestion: q,
                });
            }
        }

        // ✅ Step 4: Create session
        const session = await Session.create({
            user: userId,
            role,
            experience,
            topicsToFocus,
            description,
        });

        // ✅ Step 5: Bulk insert questions
        const questionDocs = await Question.insertMany(
            questions.map(q => ({
                session: session._id,
                question: q.question,
                answer: q.answer,
            }))
        );

        // ✅ Step 6: Link session to questions
        session.questions = questionDocs.map(q => q._id);
        await session.save();

        // 🎉 Step 7: Respond
        res.status(201).json({
            success: true,
            session,
            questions: questionDocs,
        });

    } catch (error) {
        console.error("❌ Session creation failed:", error.message);
        res.status(500).json({
            success: false,
            message: "Server Error",
            error: error.message,
        });
    }
};


// @desc   Get all sessions for the logged-in user
// @route  GET /api/sessions/my-sessions
// @access Private
exports.getMySessions = async (req, res) => {
    try {
        const sessions = await Session.find({ user: req.user.id })
            .sort({ createdAt: -1 })
            .populate('questions');
        res.status(200).json(sessions);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Server Error",
        });
    }
};

// @desc   Get a session by id with populated questions
// @route  GET /api/sessions/:id
// @access Private
exports.getSessionById = async (req, res) => {
    try {
        const session = await Session
            .findById(req.params.id)
            .populate({
                path: 'questions',
                options: {
                    sort: { isPinned: -1, createdAt: -1 }
                },
            }).exec();

        if (!session) {
            return res.status(404).json({
                success: false,
                message: "Session not found",
            });
        }
        res.status(200).json({
            success: true,
            session,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Server Error",
        });
    }
};

// @desc   Delete a session and its linked questions
// @route  DELETE /api/sessions/:id
// @access Private
exports.deleteSession = async (req, res) => {
    try {
        const session = await Session.findById(req.params.id);
        if (!session) {
            return res.status(404).json({
                success: false,
                message: "Session not found",
            });
        }

        //Check if the logged-in user owns this session
        if (session.user.toString() !== req.user.id) {
            return res.status(401).json({
                success: false,
                message: "Not authorized to delete this session",
            });
        }

        // First delete all questions linked to this session
        await Question.deleteMany({ session: session._id });

        // Then, Delete session
        await session.deleteOne();

        res.status(200).json({
            success: true,
            message: "Session deleted successfully",
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Server Error",
        });
    }
};