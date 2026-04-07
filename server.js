require("dotenv").config()
const express = require("express")
const cors = require("cors")
const mongoose = require("mongoose")
const path = require("path")

const app = express()

app.use(cors())
app.use(express.json())

// Serve frontend folder statically
app.use(express.static(path.join(__dirname, "../frontend")))

// MongoDB connection
mongoose.connect("mongodb://127.0.0.1:27017/aigenerator")
  .then(() => console.log("✅ MongoDB connected"))
  .catch((err) => console.error("❌ MongoDB error:", err))

const Prompt = require("./models/Prompt")

// Serve index.html on root
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend", "index.html"))
})

// Generate image route
app.post("/generate", async (req, res) => {
  try {
    const { prompt } = req.body

    if (!prompt || prompt.trim() === "") {
      return res.status(400).json({ error: "Prompt is required" })
    }

    // Save prompt to MongoDB
    const newPrompt = new Prompt({ prompt })
    await newPrompt.save()

    // Call Hugging Face API
    const hfResponse = await fetch(
      "https://router.huggingface.co/hf-inference/models/stabilityai/stable-diffusion-xl-base-1.0",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${process.env.HF_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ inputs: prompt })
      }
    )

    if (!hfResponse.ok) {
      const errText = await hfResponse.text()
      console.error("HF Status:", hfResponse.status)
      console.error("HF Error Body:", errText)
      throw new Error(`Hugging Face error ${hfResponse.status}: ${errText}`)
    }

    // Convert binary image to base64
    const imageBuffer = await hfResponse.arrayBuffer()
    const base64Image = Buffer.from(imageBuffer).toString("base64")
    const imageUrl = `data:image/jpeg;base64,${base64Image}`

    res.json({ image: imageUrl })

  } catch (error) {
    console.error("Error:", error.message)
    res.status(500).json({ error: error.message })
  }
})

// Get recent prompts history
app.get("/history", async (req, res) => {
  try {
    const prompts = await Prompt.find().sort({ createdAt: -1 }).limit(10)
    res.json(prompts)
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch history" })
  }
})

app.delete("/history/:id", async (req, res) => {
  try {
    await Prompt.findByIdAndDelete(req.params.id) 
    res.json({ message: "Deleted successfully" })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: "Delete failed" })
  }
})

const PORT = process.env.PORT || 5000
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`)
})