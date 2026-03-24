import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// __dirname no ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 🔥 base URL
const BASE_URL = "https://projectcnuvem.com/data/roblox/kinglegacy";

// 📁 pastas
const folders = [
  "accessories",
  "fightingstyles",
  "fruits",
  "races",
  "swords"
];

// 🧠 formatar nome bonito
function formatName(fileName) {
  return fileName
    .replace(".png", "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, l => l.toUpperCase());
}

// 🚀 gerar vector
function generateVector() {
  let output = "";

  for (const folder of folders) {
    const dirPath = path.join(__dirname, "assets", "imgs", folder);

    if (!fs.existsSync(dirPath)) continue;

    const files = fs.readdirSync(dirPath).filter(f => f.endsWith(".png"));

    output += `std::vector<std::pair<std::string, std::string>> ${folder} = {\n`;

    files.forEach((file, index) => {
      const name = formatName(file);
      const url = `${BASE_URL}/${folder}/${file}`;

      output += `    {"${name}", "${url}"}`;

      if (index < files.length - 1) output += ",";
      output += "\n";
    });

    output += "};\n\n";
  }

  return output;
}

// 💾 salvar
function save() {
  const data = generateVector();

  const outputPath = path.join(__dirname, "vectors.txt");

  fs.writeFileSync(outputPath, data);

  console.log("🚀 vectors.txt gerado!");
}

save();