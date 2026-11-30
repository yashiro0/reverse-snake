// Load secrets from the .env file when running on your own computer.
// (On Render, you set them in the dashboard instead.)
require('dotenv').config();

const path = require('path');
const express = require('express');
const mongoose = require('mongoose');

const app = express();

// ===== Middleware =====
app.use(express.json());                                   // read JSON sent by the browser
app.use(express.static(path.join(__dirname, 'public'))); // serve the game files

// ===== Database model =====
// Each saved score is one document in the "scores" collection.
const scoreSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 20 },
    score: { type: Number, required: true, min: 0 },
  },
  { timestamps: true } // adds createdAt / updatedAt automatically
);
const Score = mongoose.model('Score', scoreSchema);

// ===== API routes =====

// GET /api/scores -> the top 10 scores, highest first
app.get('/api/scores', async (req, res) => {
  try {
    const topScores = await Score.find()
      .sort({ score: -1, createdAt: 1 }) // ties: whoever got it first ranks higher
      .limit(10)
      .select('name score -_id');
    res.json(topScores);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load scores' });
  }
});

// POST /api/scores -> save a new score. Body: { "name": "Ana", "score": 12 }
app.post('/api/scores', async (req, res) => {
  try {
    const { name, score } = req.body;
    if (!name || typeof score !== 'number') {
      return res.status(400).json({ error: 'Name and score are required' });
    }
    const saved = await Score.create({ name, score });
    res.status(201).json(saved);
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: 'Could not save score' });
  }
});

// ===== Start the server =====
const PORT = process.env.PORT || 3000; // Render sets PORT for you

mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => {
    console.log('Connected to MongoDB');
    app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('Could not connect to MongoDB:', err.message);
    process.exit(1);
  });
