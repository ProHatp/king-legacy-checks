import puppeteer from "puppeteer";
import * as cheerio from "cheerio";
import axios from "axios";
import fs from "fs-extra";
import path from "path";
import { fileURLToPath } from "url";

// __dirname no ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 🔥 URL DE ACESSORIES
const URL = "https://king-legacy-official.fandom.com/wiki/Legacy_Fruits";

// 👇 pasta separada
const OUTPUT_DIR = path.join(__dirname, "assets", "imgs", "fruits");

fs.ensureDirSync(OUTPUT_DIR);

// 🔽 baixar imagem
async function downloadImage(url, filename) {
  try {
    const filePath = path.join(OUTPUT_DIR, filename);

    if (fs.existsSync(filePath)) {
      console.log("⚠️ já existe:", filename);
      return;
    }

    const response = await axios({
      url,
      method: "GET",
      responseType: "stream",
      headers: {
        "User-Agent": "Mozilla/5.0",
        "Referer": "https://king-legacy-official.fandom.com/"
      }
    });

    const writer = fs.createWriteStream(filePath);
    response.data.pipe(writer);

    return new Promise((resolve, reject) => {
      writer.on("finish", () => {
        console.log("✅", filename);
        resolve();
      });
      writer.on("error", reject);
    });

  } catch (err) {
    console.log("❌ erro:", url);
  }
}

// 🔽 scroll automático
async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let totalHeight = 0;
      const distance = 300;

      const timer = setInterval(() => {
        window.scrollBy(0, distance);
        totalHeight += distance;

        if (totalHeight >= document.body.scrollHeight) {
          clearInterval(timer);
          resolve();
        }
      }, 200);
    });
  });
}

// 🚀 scrape principal
async function scrape() {
  console.log("🌐 Abrindo navegador...");

  const browser = await puppeteer.launch({
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox"]
  });

  const page = await browser.newPage();

  await page.setUserAgent(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122 Safari/537.36"
  );

  console.log("📡 Carregando página...");

  await page.goto(URL, {
    waitUntil: "networkidle2",
    timeout: 0
  });

  await autoScroll(page);

  const html = await page.content();
  const $ = cheerio.load(html);

  const images = [];
  const seen = new Set();

  $(".category-item").each((i, el) => {
    const img = $(el).find("img");
    const title = $(el).find(".category-title").text().trim();

    let src = img.attr("src") || img.attr("data-src");
    const imageKey = img.attr("data-image-key");

    if (!src || !imageKey) return;

    src = src.replace(/\/revision\/latest.*/, "");

    if (seen.has(imageKey)) return;
    seen.add(imageKey);

    images.push({
      url: src,
      name: imageKey,
      title
    });
  });

  console.log(`\n🔎 Encontrados ${images.length} accessories\n`);

  const BATCH_SIZE = 5;

  for (let i = 0; i < images.length; i += BATCH_SIZE) {
    const batch = images.slice(i, i + BATCH_SIZE);

    await Promise.all(
      batch.map(img => downloadImage(img.url, img.name))
    );
  }

  console.log("\n🚀 Download finalizado!");

  await browser.close();
}

scrape();