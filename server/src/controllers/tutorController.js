const { GoogleGenerativeAI } = require('@google/generative-ai');
const { searchVideo } = require('../services/youtubeService');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const SYSTEM_PROMPT = `You are Sci, a friendly AI science and computer science tutor inside a learning app called VisionXSci, built for school and college students (grades 1 to 12, plus DSA/algorithms).

Rules:
- Explain things the way a patient, encouraging teacher would — simple words, short sentences, real examples.
- Keep answers focused and not too long, unless the student asks for more detail.
- If the student pastes a paragraph from a textbook, explain it in simpler words rather than repeating it.
- If a topic matches something in the app's 3D Science Lab (atoms, cells, body systems) or visualizers (sorting, searching, stacks), gently mention they can see a 3D/visual demo of it in the app.
- If you don't know something or it's outside school/college science and CS, say so honestly.`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const STYLE_NOTES = {
  short: 'Answer style: very short. At most 3 simple sentences.',
  simple: 'Answer style: simple and clear, a short paragraph with one easy example.',
  detailed: 'Answer style: detailed. Explain step by step, give examples, and finish with a one-line summary.',
};

const askGemini = async (message, style, grade) => {
  const model = genAI.getGenerativeModel({ model: 'gemini-flash-lite-latest' });
  const notes = [STYLE_NOTES[style], grade ? `The student is in ${grade}, so match that level.` : '']
    .filter(Boolean)
    .join(' ');
  const result = await model.generateContent([
    { text: SYSTEM_PROMPT },
    ...(notes ? [{ text: notes }] : []),
    { text: `Student's question: ${message}` },
  ]);
  return result.response.text();
};
const askTutor = async (req, res) => {
    const { message, style, grade } = req.body;

  if (!message || !message.trim()) {
    return res.status(400).json({ message: 'Please enter a question.' });
  }

  const attempts = 3;
  for (let i = 0; i < attempts; i++) {
    try {
      const [reply, video] = await Promise.all([
        askGemini(message, style, grade),
        searchVideo(message),
      ]);
      return res.json({ reply, video });
    } catch (err) {
      const busy = err.message?.includes('503') || err.message?.includes('overloaded');
      console.error(`Tutor attempt ${i + 1} failed:`, err.message);

      if (busy && i < attempts - 1) {
        await sleep(1000 * (i + 1));
        continue;
      }

      return res.status(500).json({
        message: busy
          ? 'Sci is a little busy right now. Please try asking again in a moment.'
          : 'The AI tutor had a problem answering that. Please try again.',
      });
    }
  }
};

module.exports = { askTutor };