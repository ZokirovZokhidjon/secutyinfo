// server.js
import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(express.static(__dirname));

const MODELS_TO_TRY = [
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash-lite"
];

async function callGeminiWithFallback(prompt, apiKey) {
  let lastError = null;
  let lastStatus = 500;

  for (const model of MODELS_TO_TRY) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2
        }
      })
    });

    const data = await response.json();

    if (!response.ok) {
      lastStatus = response.status;
      lastError = data?.error?.message || `Модель (${model}) сўровида хатолик.`;
      if (response.status === 404 || response.status === 429 || response.status === 503) {
        continue;
      }
      throw { status: lastStatus, message: lastError };
    }

    const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    return JSON.parse(rawJson);
  }

  throw { status: lastStatus, message: lastError || "Модель топилмади." };
}

app.get("/api/analyze", (req, res) => {
  return res.status(405).json({ error: "Фақат POST сўров қабул қилинади." });
});

app.post("/api/analyze", async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;




    if (!apiKey) {
      return res.status(500).json({ error: "GEMINI_API_KEY муҳит ўзгарувчиси ўрнатилмаган." });
    }
    const { text, source, laws } = req.body || {};
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: "Матн бўш бўлмаслиги керак." });
    }

    const prompt = `
Сиз Ўзбекистон қонунчилиги контекстида ижтимоий тармоқ матнларини дастлабки саралайдиган таҳлилий ёрдамчисиз.
Якуний ҳуқуқий хулоса ёки айблов чиқарманг — фақат эътибор қаратиш керак бўлган йўналишлар, оҳанг, мавзу ва эҳтимолий тааллуқли қонун/кодекс моддалари/бандларини кўрсатинг.

Манба: ${source || "Ижтимоий тармоқ"}
Танланган йўналишлар: ${Array.isArray(laws) ? laws.join(", ") : ""}

Қуйидаги JSON форматида (бошқа ортиқча матнсиз) жавоб беринг:
{
  "verdictLevel": "high | warn | ok",
  "verdictLabel": "Қисқа саралаш белгиси",
  "verdictNote": "Қисқа тушунтириш",
  "tone": "Матн оҳанги",
  "topic": "Асосий мавзу",
  "cards": [
    {
      "category": "МЖтК | ЖК | Ахборот қонунчилиги | Конституция",
      "level": "high | warn | info",
      "badgeText": "Қисқа белги",
      "law": "Қонун ёки кодекс номи",
      "article": "Модда ва банд (эҳтимолий)",
      "quote": "Матндан қисқа иқтибос",
      "desc": "Нима учун эътибор қаратилгани ва нимани текшириш кераклиги"
    }
  ]
}

Таҳлил қилинадиган матн:
"""${text}"""
`;

    const parsed = await callGeminiWithFallback(prompt, apiKey);
    return res.json(parsed);
  } catch (err) {
    console.error(err);
    if (err && err.status && err.message) {
      return res.status(err.status).json({ error: err.message });
    }
    return res.status(500).json({ error: "Таҳлил жараёнида хатолик юз берди." });
  }
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/kabinet.html", (req, res) => {
  res.sendFile(path.join(__dirname, "kabinet.html"));
});

if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`SecretInfo сервер http://localhost:${PORT} да ишламоқда`);
  });
}

export default app;