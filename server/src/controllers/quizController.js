const { GoogleGenerativeAI } = require('@google/generative-ai');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const DIFFICULTIES = ['easy', 'medium', 'hard'];

const buildPrompt = (topic, difficulty, count) => `You are Sci, the quiz maker of a learning app called VisionXSci for school and college students (grades 1 to 12, plus DSA/algorithms).

Create exactly ${count} multiple-choice questions about: "${topic}".
Difficulty: ${difficulty}.

Rules:
- Each question has exactly 4 options and exactly 1 correct option.
- Wrong options must be believable, not silly.
- Questions must be clear, factually correct, and different from each other.
- "explanation" is 1 or 2 short, simple sentences saying why the answer is right.
- Do not put letters like "A)" or numbers in front of the options.

Reply ONLY with a JSON array, no extra text, in this exact shape:
[
  { "question": "...", "options": ["...", "...", "...", "..."], "answerIndex": 0, "explanation": "..." }
]`;

// Keep only well-formed questions and shuffle the options
// (so the right answer is not always in the same place).
const cleanQuestions = (raw) => {
  if (!Array.isArray(raw)) return [];
  const out = [];
  raw.forEach((q) => {
    if (!q || typeof q.question !== 'string' || !Array.isArray(q.options)) return;
    if (q.options.length !== 4 || q.options.some((o) => typeof o !== 'string' || !o.trim())) return;
    if (!Number.isInteger(q.answerIndex) || q.answerIndex < 0 || q.answerIndex > 3) return;
    if (new Set(q.options.map((o) => o.trim().toLowerCase())).size !== 4) return;

    const correct = q.options[q.answerIndex];
    const options = [...q.options];
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    out.push({
      question: q.question.trim(),
      options: options.map((o) => o.trim()),
      answerIndex: options.indexOf(correct),
      explanation: typeof q.explanation === 'string' ? q.explanation.trim() : '',
    });
  });
  return out;
};

const askGemini = async (topic, difficulty, count) => {
  const model = genAI.getGenerativeModel({
    model: 'gemini-flash-lite-latest',
    generationConfig: { responseMimeType: 'application/json', temperature: 0.8 },
  });
  const result = await model.generateContent(buildPrompt(topic, difficulty, count));
  let text = result.response.text().trim();
  text = text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  return cleanQuestions(JSON.parse(text));
};

const generateQuiz = async (req, res) => {
  const topic = (req.body.topic || '').trim();
  const difficulty = DIFFICULTIES.includes(req.body.difficulty) ? req.body.difficulty : 'medium';
  const count = Math.min(10, Math.max(3, parseInt(req.body.count, 10) || 5));

  if (!topic) {
    return res.status(400).json({ message: 'Please enter a topic for the quiz.' });
  }
  if (topic.length > 120) {
    return res.status(400).json({ message: 'That topic is too long. Keep it short.' });
  }

  const attempts = 3;
  for (let i = 0; i < attempts; i++) {
    try {
      const questions = await askGemini(topic, difficulty, count);
      if (questions.length < 3) throw new Error('Not enough valid questions');
      return res.json({ topic, difficulty, questions });
    } catch (err) {
      const busy = err.message?.includes('503') || err.message?.includes('overloaded');
      console.error(`Quiz attempt ${i + 1} failed:`, err.message);

      if (i < attempts - 1) {
        await sleep(1000 * (i + 1));
        continue;
      }

      return res.status(500).json({
        message: busy
          ? 'Sci is a little busy right now. Please try again in a moment.'
          : 'Could not make the quiz this time. Please try again.',
      });
    }
  }
};

module.exports = { generateQuiz, cleanQuestions };