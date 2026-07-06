import express from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

// Resolve paths for ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname;

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "10mb" }));

// Establish file-based database path
const DATA_DIR = path.join(ROOT_DIR, "data");
const WORLDS_FILE = path.join(DATA_DIR, "worlds.json");

// Ensure the database directory and file exist with initial mock data
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const defaultWorlds = [
  {
    id: "world-island-1",
    name: "Misty Obsidian Volcanos",
    description: "A dark basaltic landscape of smoking thermal ridges and incandescent magma chambers.",
    prompt: "A dark volcanic chain of islands with glowing lava and smoke.",
    seed: 574391,
    terrain: {
      amplitude: 14.5,
      frequency: 0.08,
      octaves: 3,
      baseHeight: 4.0,
      type: "volcanic"
    },
    biomes: {
      waterColor: "#1a0a2a",
      waterHeight: 4.5,
      sandColor: "#221e25",
      sandHeight: 5.2,
      grassColor: "#4a3c31",
      stoneColor: "#22252a",
      stoneHeight: 11.0,
      snowColor: "#bf616a",
      snowHeight: 14.0,
      customBlockType: {
        name: "Lava Core",
        color: "#ff3c00",
        emissive: true,
        transparent: false,
        heightRange: [2.0, 5.0]
      }
    },
    structures: [
      {
        type: "ruin",
        color: "#181a1f",
        secondaryColor: "#ff9900",
        density: 0.03,
        heightRange: [6.0, 11.0]
      },
      {
        type: "cloud",
        color: "#2a2233",
        secondaryColor: "#ff4400",
        density: 0.015,
        heightRange: [15.0, 18.0]
      }
    ],
    atmosphere: {
      skyColor: "#0f0502",
      ambientLight: "#180a0a",
      ambientIntensity: 0.5,
      directionalLight: "#ff5500",
      directionalIntensity: 1.8,
      lightPosition: [20, 45, 20],
      fogColor: "#140705",
      fogDensity: 0.025
    },
    gameMode: "Survival Escape",
    createdAt: new Date().toISOString(),
    isPublic: true,
    likes: 12
  },
  {
    id: "world-cyber-2",
    name: "Neo Grid Metropolis",
    description: "Glowing circuit spires rising from a liquid synthwave sea of endless data code.",
    prompt: "A high-contrast cyberpunk cityscape made of glowing modular block columns and neon lights.",
    seed: 88472,
    terrain: {
      amplitude: 16.0,
      frequency: 0.12,
      octaves: 2,
      baseHeight: 3.5,
      type: "cyberpunk"
    },
    biomes: {
      waterColor: "#140134",
      waterHeight: 4.0,
      sandColor: "#330066",
      sandHeight: 5.0,
      grassColor: "#000814",
      stoneColor: "#051630",
      stoneHeight: 12.0,
      snowColor: "#00f0ff",
      snowHeight: 15.0,
      customBlockType: {
        name: "Neon Slabs",
        color: "#ff007f",
        emissive: true,
        transparent: false,
        heightRange: [4.0, 14.0]
      }
    },
    structures: [
      {
        type: "neon-pillar",
        color: "#00ffff",
        secondaryColor: "#ff00ff",
        density: 0.04,
        heightRange: [5.0, 16.0]
      },
      {
        type: "cloud",
        color: "#330044",
        secondaryColor: "#00f0ff",
        density: 0.02,
        heightRange: [16.0, 20.0]
      }
    ],
    atmosphere: {
      skyColor: "#020008",
      ambientLight: "#0c021a",
      ambientIntensity: 0.8,
      directionalLight: "#d946ef",
      directionalIntensity: 1.5,
      lightPosition: [-30, 60, -10],
      fogColor: "#070212",
      fogDensity: 0.02
    },
    gameMode: "Creative Exploration",
    createdAt: new Date().toISOString(),
    isPublic: true,
    likes: 24
  }
];

if (!fs.existsSync(WORLDS_FILE)) {
  fs.writeFileSync(WORLDS_FILE, JSON.stringify(defaultWorlds, null, 2));
}

// Lazy initialization of Gemini client
let geminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!geminiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required in your Secrets.");
    }
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return geminiClient;
}

// -------------------------------------------------------------
// Groq (gsk_) API Integration and Model Cooperation Helpers
// -------------------------------------------------------------

const WORLD_SCHEMA_INSTRUCTIONS = `
You are the ULTIMATE universal game generator. Create ANY game - 3D world or 2D arcade.
The output must be a valid JSON object matching this schema EXACTLY:
{
  "name": "string (A creative, immersive name, bilingual in English and Arabic if from Arabic prompt, e.g. 'Emerald Spires | قمم الزمرد')",
  "description": "string (A beautiful, evocative description of what the player sees)",
  "seed": "number (A unique random integer between 1 and 999999)",
  "terrain": {
    "amplitude": "number (Terrain height multiplier. Range 4.0 to 18.0. High values mean tall jagged peaks, low means flat plains.)",
    "frequency": "number (Noise frequency factor. Range 0.03 to 0.15. Low means broad hills, high means compact bumpy structures.)",
    "octaves": "number (Detail complexity. Range 1 to 4.)",
    "baseHeight": "number (Base altitude offset. Range 2.0 to 10.0.)",
    "type": "string (Must be one of: 'islands', 'canyon', 'mountains', 'flat', 'waves', 'cliffs', 'cyberpunk', 'volcanic', 'tundra')"
  },
  "biomes": {
    "waterColor": "string (Hex color for liquid blocks, e.g., '#0a40d0')",
    "waterHeight": "number (Liquid block height. Range 3.0 to 6.0.)",
    "sandColor": "string (Hex color for shoreline, e.g., '#efdfbc')",
    "sandHeight": "number (Shoreline limit. Range 4.0 to 7.0.)",
    "grassColor": "string (Hex color for standard ground level, e.g., '#308552')",
    "stoneColor": "string (Hex color for mountain elevations, e.g., '#5e6875')",
    "stoneHeight": "number (Height where stone layers show. Range 9.0 to 13.0.)",
    "snowColor": "string (Hex color for high peaks, e.g., '#ffffff')",
    "snowHeight": "number (Height where snow coverage triggers. Range 12.0 to 16.0.)",
    "customBlockType": {
      "name": "string (A highly thematic block name like 'Magma Core', 'Neon Quartz', etc.)",
      "color": "string (A brilliant hex color)",
      "emissive": "boolean (Does this block emit glowing light?)",
      "transparent": "boolean (Is this block glass-like and transparent?)",
      "heightRange": "array of 2 numbers [min, max] where these blocks scatter"
    }
  },
  "structures": [
    {
      "type": "string (Must be one of: 'tree', 'ruin', 'crystal', 'tower', 'cloud', 'shroom', 'neon-pillar')",
      "color": "string (Primary hex color)",
      "secondaryColor": "string (Secondary hex accent color)",
      "density": "number (Spawning probability. Range 0.005 to 0.08)",
      "heightRange": "array of 2 numbers [min, max] where they spawn"
    }
  ],
  "atmosphere": {
    "skyColor": "string (Atmosphere background hex color)",
    "ambientLight": "string (Soft overall sky light reflection hex color)",
    "ambientIntensity": "number (Value from 0.3 to 1.2)",
    "directionalLight": "string (Sun/moon source light hex color)",
    "directionalIntensity": "number (Value from 0.6 to 2.2)",
    "lightPosition": "array of 3 numbers [X, Y, Z] e.g., [40, 80, 20]",
    "fogColor": "string (Fog match color)",
    "fogDensity": "number (Fog scale. Range 0.005 to 0.035)"
  },
  "gameMode": "string (Must be one of: 'Creative Exploration', 'Platformer', 'Treasure Hunt', 'Survival Escape', 'Ambient Zen', 'Battle Royale', 'Soccer Sports', 'Racing Speed')",
  "entities": [
    {
      "type": "string (Must be one of: 'enemy_bot', 'civilian', 'ball', 'speed_booster', 'checkpoint', 'coin')",
      "behavior": "string (Must be one of: 'seek_and_destroy', 'patrol', 'chase_ball', 'stationary', 'bounce_physics')",
      "health": "number (Default starting HP, e.g. 100)",
      "speed": "number (Voxel movement speed factor. Range 3.0 to 12.0.)",
      "weaponSkin": "string (e.g. 'voxel_rifle', 'magma_blaster', 'none')",
      "spawnPoints": "string (e.g. 'random_distribution', 'high_peaks', 'perimeter')"
    }
  ],
  "specialMechanics": "array of strings (e.g. ['instant_voxel_wall', 'boost_drift', 'double_jump', 'laser_shoot'])",
  "game2d": {
    "enabled": "boolean (Set to true to generate a 2D game. Set to false for pure 3D worlds.)",
    "canvasWidth": "number (Width of the 2D game canvas, e.g. 800)",
    "canvasHeight": "number (Height of the 2D game canvas, e.g. 450)",
    "title": "string (Title of the 2D game, bilingual if Arabic)",
    "description": "string (Short description of the 2D game)",
    "gameConfig": {
      "type": "string (Game genre identifier. Can be ANYTHING: 'platformer', 'topdown_shooter', 'breakout', 'pong', 'snake', 'flappy_bird', 'space_shooter', 'dino_runner', 'pacman', 'tetris', 'survival_waves', 'boss_fight', 'pinball', 'arkanoid', 'runner', 'shmup', 'capture_flag', 'platform_shooter', 'custom', or any other game type you invent)",
      "...": "Game-specific parameters depend on the type. Include ALL fields needed for a complete, playable game. Examples: For 'platformer': playerStart, platforms[], enemies[], coins[], exit, background, gravity, jumpForce, tileSize. For 'breakout': paddleWidth, paddleSpeed, ballSpeed, brickRows, brickCols, brickColors[], background. For 'snake': gridSize, initialLength, speed, background, snakeColor, foodColor. For 'custom': canvasWidth, canvasHeight, description, entities[], rules[]."
    },
    "controls": "object (Key mappings: {up, down, left, right, action, action2, pause})",
    "winCondition": "string (Description of how the player wins)",
    "loseCondition": "string (Description of how the player loses)"
  }
}
`;

// Direct HTTP call helper to Groq API for extreme speed and fallback reliability
async function callGroqAPI(messages: any[], responseJson: boolean = false): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY environment variable is not configured.");
  }

  // List of high-performance Groq models to try in sequence (with automatic failover)
  const models = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "mixtral-8x7b-32768"];
  let lastError: any = null;

  for (const model of models) {
    try {
      console.log(`[Groq Cooperating] Trying model: ${model}`);
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.7,
          response_format: responseJson ? { type: "json_object" } : undefined
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Groq API returned status ${response.status}: ${errText}`);
      }

      const responseData: any = await response.json();
      const content = responseData.choices?.[0]?.message?.content;
      if (content) {
        console.log(`[Groq Cooperating] Successfully generated content using ${model}`);
        return content;
      }
      throw new Error("Empty response from Groq API.");
    } catch (err: any) {
      console.warn(`[Groq Cooperating] Warning: model ${model} failed:`, err.message || err);
      lastError = err;
    }
  }

  throw lastError || new Error("All Groq models failed.");
}

// Stage 1 of Cooperation: Groq acts as the Concept Artist / Creative Writer, enhancing the prompt in English & Arabic
async function enhancePromptWithGroq(prompt: string): Promise<string> {
  if (!process.env.GROQ_API_KEY) {
    console.log("[Cooperation Pipeline] GROQ_API_KEY is not configured. Bypassing prompt enhancement.");
    return prompt;
  }

  const messages = [
    {
      role: "system",
      content: `You are a world-class creative concept artist, spatial game designer, and writer. 
Your task is to take a simple 3D world prompt/description and expand it into a rich, detailed, bilingual design concept document in both English and Arabic. 
Analyze the requested biome and detail:
- The exact color scheme (rich hex codes for water, sand, grass, stone, snow, and rare custom blocks).
- Unique physical structures to add (trees, towering crystals, ruins, cyberpunk spires, clouds, giant mushrooms).
- Beautiful lighting, fog density, sky atmosphere, and dramatic sun position.
- Interactive gameplay rules, thematic custom blocks, and hostile/civilian AI behaviors.
If the prompt is in Arabic or requests Arabic, write the names and descriptions in both beautiful Arabic and English.
Return a structured narrative outlining these aspects, ensuring it is incredibly vivid and imaginative.`
    },
    {
      role: "user",
      content: `Please cooperate with Gemini to enhance this world prompt to its absolute maximum: "${prompt}"`
    }
  ];

  try {
    console.log(`[Cooperation Pipeline] Launching Groq (Stage 1) to enrich prompt: "${prompt}"`);
    const enhancedText = await callGroqAPI(messages, false);
    return enhancedText;
  } catch (error) {
    console.warn("[Cooperation Pipeline] Groq prompt enhancement failed, falling back to original prompt:", error);
    return prompt;
  }
}

// Full Fallback Generator: Groq compiles the 3D Voxel parameters directly if Gemini is unavailable or rate-limited
async function generateWorldJsonWithGroq(prompt: string, errorMsg: string): Promise<any> {
  console.log("[Cooperation Pipeline] Gemini failed/unavailable. Groq is taking over to compile the 3D world parameters directly!");
  const messages = [
    {
      role: "system",
      content: `You are a senior game engine architect specializing in procedural world generation, voxels, and immersive lighting.
You output strict and precise parameters matching the prompt instructions exactly.
You MUST output a valid JSON object matching this schema SPECIFICATION:
${WORLD_SCHEMA_INSTRUCTIONS}

Output ONLY the raw JSON object. Do NOT wrap it in any explanation, text, or markdown code blocks.`
    },
    {
      role: "user",
      content: `Generate the complete, structurally flawless 3D world JSON parameters based on this creative description: "${prompt}".
Verify that colors are beautiful, heights are proportional, and all required keys are populated.`
    }
  ];

  const resultText = await callGroqAPI(messages, true);
  // Strip any accidental markdown formatting if present
  let cleanJson = resultText.trim();
  if (cleanJson.startsWith("```json")) {
    cleanJson = cleanJson.substring(7);
  }
  if (cleanJson.startsWith("```")) {
    cleanJson = cleanJson.substring(3);
  }
  if (cleanJson.endsWith("```")) {
    cleanJson = cleanJson.substring(0, cleanJson.length - 3);
  }
  return JSON.parse(cleanJson.trim());
}

// Full Fallback Modifier: Groq edits the world configuration directly if Gemini fails
async function editWorldJsonWithGroq(prompt: string, currentWorld: any): Promise<any> {
  console.log("[Cooperation Pipeline] Gemini failed/unavailable. Groq is taking over to modify the 3D world configuration directly!");
  const messages = [
    {
      role: "system",
      content: `You are a senior game engine architect specializing in procedural world generation, voxels, and immersive lighting.
Your task is to modify the current 3D world JSON configuration based on the user's instructions.
Keep properties that are not modified by the instructions intact or slightly adjusted to fit the new theme.
You MUST output a valid JSON object matching the schema perfectly:
${WORLD_SCHEMA_INSTRUCTIONS}

Output ONLY the raw JSON object. Do NOT wrap it in any explanation, text, or markdown code blocks.`
    },
    {
      role: "user",
      content: `Current 3D World Configuration:
${JSON.stringify(currentWorld, null, 2)}

User's Modification Instruction:
"${prompt}"

Please compile the complete updated JSON world parameters.`
    }
  ];

  const resultText = await callGroqAPI(messages, true);
  let cleanJson = resultText.trim();
  if (cleanJson.startsWith("```json")) {
    cleanJson = cleanJson.substring(7);
  }
  if (cleanJson.startsWith("```")) {
    cleanJson = cleanJson.substring(3);
  }
  if (cleanJson.endsWith("```")) {
    cleanJson = cleanJson.substring(0, cleanJson.length - 3);
  }
  return JSON.parse(cleanJson.trim());
}

// REST API endpoints for worlds database
app.get("/api/worlds", (req, res) => {
  try {
    const data = fs.readFileSync(WORLDS_FILE, "utf-8");
    const worlds = JSON.parse(data);
    res.json(worlds);
  } catch (error) {
    res.status(500).json({ error: "Failed to read saved worlds database" });
  }
});

app.post("/api/worlds", (req, res) => {
  try {
    const newWorld = req.body;
    if (!newWorld.name || !newWorld.terrain) {
      return res.status(400).json({ error: "Invalid world configuration payload" });
    }

    const data = fs.readFileSync(WORLDS_FILE, "utf-8");
    const worlds = JSON.parse(data);

    // Ensure ID and timestamp
    newWorld.id = newWorld.id || "world-" + Math.random().toString(36).substr(2, 9);
    newWorld.createdAt = newWorld.createdAt || new Date().toISOString();
    newWorld.likes = newWorld.likes || 0;
    newWorld.isPublic = newWorld.isPublic !== undefined ? newWorld.isPublic : true;

    // Check if updating or creating
    const index = worlds.findIndex((w: any) => w.id === newWorld.id);
    if (index >= 0) {
      worlds[index] = { ...worlds[index], ...newWorld };
    } else {
      worlds.unshift(newWorld);
    }

    fs.writeFileSync(WORLDS_FILE, JSON.stringify(worlds, null, 2));
    res.json(newWorld);
  } catch (error) {
    res.status(500).json({ error: "Failed to write to worlds database" });
  }
});

app.delete("/api/worlds/:id", (req, res) => {
  try {
    const { id } = req.params;
    const data = fs.readFileSync(WORLDS_FILE, "utf-8");
    let worlds = JSON.parse(data);
    worlds = worlds.filter((w: any) => w.id !== id);
    fs.writeFileSync(WORLDS_FILE, JSON.stringify(worlds, null, 2));
    res.json({ success: true, message: `World ${id} deleted successfully.` });
  } catch (error) {
    res.status(500).json({ error: "Failed to delete world" });
  }
});

app.post("/api/worlds/:id/like", (req, res) => {
  try {
    const { id } = req.params;
    const data = fs.readFileSync(WORLDS_FILE, "utf-8");
    const worlds = JSON.parse(data);
    const world = worlds.find((w: any) => w.id === id);
    if (world) {
      world.likes = (world.likes || 0) + 1;
      fs.writeFileSync(WORLDS_FILE, JSON.stringify(worlds, null, 2));
      res.json({ success: true, likes: world.likes });
    } else {
      res.status(404).json({ error: "World not found" });
    }
  } catch (error) {
    res.status(500).json({ error: "Failed to like world" });
  }
});

// Main endpoint to generate a procedural world from text
app.post("/api/generate-world", async (req, res) => {
  const { prompt, image } = req.body;
  if (!prompt || typeof prompt !== "string") {
    return res.status(400).json({ error: "Prompt is required and must be a string." });
  }

  // Stage 1: Groq enhances the concept (Concept Artist Role)
  const enhancedPrompt = await enhancePromptWithGroq(prompt);

  try {
    console.log("[Cooperation Pipeline] Attempting Gemini (Stage 2: 3D Voxel Compiler) with enhanced concept");
    const ai = getGeminiClient();

    const parts: any[] = [];
    if (image && image.data && image.mimeType) {
      parts.push({
        inlineData: {
          mimeType: image.mimeType,
          data: image.data
        }
      });
    }

    parts.push({
      text: `You are the ULTIMATE game generator. Based on the user's request, you must produce a complete game configuration.

RULES:
1. If the user describes a 3D world/landscape/voxel environment → generate a full 3D world with terrain, biomes, structures, atmosphere, entities
2. If the user describes a 2D game, arcade game, simple game, or any game that is not 3D → set game2d.enabled=true and populate game2d.gameConfig with the full parameters for that game
3. If the user describes BOTH (e.g. "a 3D landscape with a 2D platformer inside") → generate BOTH
4. You can generate LITERALLY ANY game type: platformer, shooter, puzzle, racing, sports, fighting, rhythm, card game, board game, text adventure, anything
5. The game2d.gameConfig object must have a "type" field identifying the genre, plus ALL parameters needed to make that game playable

Always output bilingual (Arabic + English) name and description when the prompt is in Arabic.

Prompt: "${prompt}"
Enhanced Design Concept Blueprint (Cooperative Input): "${enhancedPrompt}"`
    });

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: { parts },
      config: {
        systemInstruction: `You are the ULTIMATE universal game generator engine. You can create ANY game the user asks for - 3D or 2D, any genre, any complexity level.

CAPABILITIES:
- 3D worlds: Voxel/terrain landscapes with biomes, structures, lighting, entities, game modes (battle royale, racing, soccer, exploration, survival, platformer)
- 2D games: Literally ANY 2D game type ever invented. You have COMPLETE FREEDOM to define game parameters for any genre.
- You understand English, Arabic, French, and any other language natively. Always output bilingual name/description when the prompt is Arabic.

2D GAME GENERATION (CRITICAL):
When the user asks for a 2D game, a classic arcade game, a simple game, ANY game that is not inherently 3D:
1. Set game2d.enabled = true
2. Populate game2d.title with the game name (bilingual if Arabic)
3. Populate game2d.description with a short description
4. Populate game2d.gameConfig with a "type" field matching the game genre, plus ALL parameters needed for that exact game
5. Set game2d.controls with appropriate key mappings
6. Set game2d.winCondition and game2d.loseCondition

SUPPORTED 2D GAME TYPES (expand freely beyond this list):
- "platformer": {playerStart, platforms[], enemies[], coins[], exit, background, gravity, jumpForce, tileSize}
- "topdown_shooter": {playerStart, walls[], enemies[], background, tileSize}
- "puzzle_maze": {grid[][], playerStart, exit, collectibles[], background, tileSize}
- "breakout": {paddleWidth, paddleSpeed, ballSpeed, brickRows, brickCols, brickColors[], background}
- "pong": {paddleHeight, paddleSpeed, ballSpeed, aiDifficulty, background, ballColor, paddleColor, winningScore}
- "snake": {gridSize, initialLength, speed, background, snakeColor, foodColor}
- "flappy_bird": {gravity, jumpForce, pipeGap, pipeWidth, pipeSpeed, background, birdColor, pipeColor}
- "space_shooter": {playerSpeed, bulletSpeed, enemySpeed, spawnRate, background, playerColor, enemyColor, bulletColor}
- "dino_runner": {speed, gravity, jumpForce, obstacles[], background}
- "pacman": {grid[][], ghostSpeed, pelletCount, background}
- "tetris": {gridWidth, gridHeight, speed, background}
- "survival_waves": {waveCount, enemiesPerWave, playerSpeed, bulletSpeed, background}
- "boss_fight": {bossHP, bossSpeed, attackPattern, arena, background}
- "pinball", "arkanoid", "runner", "shmup", "capture_flag", "platform_shooter"
- "custom": {canvasWidth, canvasHeight, description, entities[], rules[]} - for anything not covered above

PHYSICS: Always include smooth movement physics parameters in your game design. Use acceleration, friction, coyote time, jump buffers where appropriate.

You output strict and precise JSON matching the schema exactly. You have expert, native-level comprehension of user instructions in ANY language.`,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING, description: "A creative, immersive name for this 3D landscape (2-4 words)." },
            description: { type: Type.STRING, description: "A beautiful, evocative description of what the player sees (1-2 sentences)." },
            seed: { type: Type.INTEGER, description: "A unique random integer seed between 1 and 999999." },
            terrain: {
              type: Type.OBJECT,
              properties: {
                amplitude: { type: Type.NUMBER, description: "Terrain height multiplier. Range 4.0 to 18.0. High values mean tall jagged peaks, low means flat plains." },
                frequency: { type: Type.NUMBER, description: "Noise frequency factor. Range 0.03 to 0.15. Low means massive broad hills, high means compact bumpy structures." },
                octaves: { type: Type.INTEGER, description: "Detail complexity. Range 1 to 4." },
                baseHeight: { type: Type.NUMBER, description: "Base altitude offset. Range 2.0 to 10.0." },
                type: { type: Type.STRING, description: "Style of landscape. Must be one of: 'islands', 'canyon', 'mountains', 'flat', 'waves', 'cliffs', 'cyberpunk', 'volcanic', 'tundra'." }
              },
              required: ["amplitude", "frequency", "octaves", "baseHeight", "type"]
            },
            biomes: {
              type: Type.OBJECT,
              properties: {
                waterColor: { type: Type.STRING, description: "Hex color for liquid blocks, e.g., '#0a40d0'." },
                waterHeight: { type: Type.NUMBER, description: "Liquid block height. Range 3.0 to 6.0." },
                sandColor: { type: Type.STRING, description: "Hex color for shoreline, e.g., '#efdfbc'." },
                sandHeight: { type: Type.NUMBER, description: "Shoreline limit. Range 4.0 to 7.0." },
                grassColor: { type: Type.STRING, description: "Hex color for standard ground level, e.g., '#308552'." },
                stoneColor: { type: Type.STRING, description: "Hex color for mountain elevations, e.g., '#5e6875'." },
                stoneHeight: { type: Type.NUMBER, description: "Height where stone layers show. Range 9.0 to 13.0." },
                snowColor: { type: Type.STRING, description: "Hex color for high peaks, e.g., '#ffffff'." },
                snowHeight: { type: Type.NUMBER, description: "Height where snow coverage triggers. Range 12.0 to 16.0." },
                customBlockType: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING, description: "A highly thematic block type name (e.g. 'Magma Core', 'Neon Quartz', 'Emerald Obelisk', 'Glowing Crystal')." },
                    color: { type: Type.STRING, description: "A brilliant hex color." },
                    emissive: { type: Type.BOOLEAN, description: "Does this block emit glowing light?" },
                    transparent: { type: Type.BOOLEAN, description: "Is this block glass-like and transparent?" },
                    heightRange: { type: Type.ARRAY, items: { type: Type.NUMBER }, description: "Array [min, max] where these rare blocks scatter. E.g. [3.0, 9.0]" }
                  },
                  required: ["name", "color", "emissive", "transparent", "heightRange"]
                }
              },
              required: ["waterColor", "waterHeight", "sandColor", "sandHeight", "grassColor", "stoneColor", "stoneHeight", "snowColor", "snowHeight", "customBlockType"]
            },
            structures: {
              type: Type.ARRAY,
              description: "A list of 1-3 micro-structures to scatter across the environment.",
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING, description: "Must be one of: 'tree', 'ruin', 'crystal', 'tower', 'cloud', 'shroom', 'neon-pillar'." },
                  color: { type: Type.STRING, description: "Primary hex color." },
                  secondaryColor: { type: Type.STRING, description: "Secondary hex accent color." },
                  density: { type: Type.NUMBER, description: "Spawning probability. Range 0.005 to 0.08." },
                  heightRange: { type: Type.ARRAY, items: { type: Type.NUMBER }, description: "Valid spawn height boundaries, e.g., [6.0, 13.0]." }
                },
                required: ["type", "color", "secondaryColor", "density", "heightRange"]
              }
            },
            atmosphere: {
              type: Type.OBJECT,
              properties: {
                skyColor: { type: Type.STRING, description: "Atmosphere background hex color." },
                ambientLight: { type: Type.STRING, description: "Soft overall sky light reflection hex color." },
                ambientIntensity: { type: Type.NUMBER, description: "Value from 0.3 to 1.2." },
                directionalLight: { type: Type.STRING, description: "Sun/moon source light hex color." },
                directionalIntensity: { type: Type.NUMBER, description: "Value from 0.6 to 2.2." },
                lightPosition: { type: Type.ARRAY, items: { type: Type.NUMBER }, description: "Light vector [X, Y, Z] e.g., [40, 80, 20]." },
                fogColor: { type: Type.STRING, description: "Fog match color (usually near sky color)." },
                fogDensity: { type: Type.NUMBER, description: "Fog scale. Range 0.005 to 0.035." }
              },
              required: ["skyColor", "ambientLight", "ambientIntensity", "directionalLight", "directionalIntensity", "lightPosition", "fogColor", "fogDensity"]
            },
            gameMode: { type: Type.STRING, description: "Objective fit. Must be one of: 'Creative Exploration', 'Platformer', 'Treasure Hunt', 'Survival Escape', 'Ambient Zen', 'Battle Royale', 'Soccer Sports', 'Racing Speed'." },
            entities: {
              type: Type.ARRAY,
              description: "A list of interactive entities or AI bots to scatter or place inside the game.",
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING, description: "Type of entity. Must be one of: 'enemy_bot', 'civilian', 'ball', 'speed_booster', 'checkpoint', 'coin'." },
                  behavior: { type: Type.STRING, description: "AI behavior. Must be one of: 'seek_and_destroy', 'patrol', 'chase_ball', 'stationary', 'bounce_physics'." },
                  health: { type: Type.INTEGER, description: "Default starting HP, e.g. 100." },
                  speed: { type: Type.NUMBER, description: "Voxel movement speed factor. Range 3.0 to 12.0." },
                  weaponSkin: { type: Type.STRING, description: "Name of themed skin/projectile, e.g. 'voxel_rifle', 'magma_blaster', 'none'." },
                  spawnPoints: { type: Type.STRING, description: "Where these are distributed, e.g. 'random_distribution', 'high_peaks', 'perimeter'." }
                },
                required: ["type", "behavior", "health", "speed"]
              }
            },
            game2d: {
              type: Type.OBJECT,
              description: "Optional 2D game configuration. Set enabled=true to generate a playable 2D game alongside the 3D world.",
              properties: {
                enabled: { type: Type.BOOLEAN, description: "Set to true to enable a 2D game overlay." },
                canvasWidth: { type: Type.INTEGER, description: "Width of the 2D game canvas, e.g. 800." },
                canvasHeight: { type: Type.INTEGER, description: "Height of the 2D game canvas, e.g. 450." },
                title: { type: Type.STRING, description: "Title of the 2D game." },
                description: { type: Type.STRING, description: "Short description of the 2D game." },
                gameConfig: {
                  type: Type.OBJECT,
                  description: "The actual 2D game configuration. Must include a 'type' field (e.g. platformer, breakout, pong, snake, flappy_bird, space_shooter, topdown_shooter) and appropriate game-specific parameters.",
                  properties: {
                    type: { type: Type.STRING, description: "Game type: platformer, topdown_shooter, puzzle_maze, breakout, pong, snake, flappy_bird, space_shooter" }
                  },
                  required: ["type"]
                },
                controls: {
                  type: Type.OBJECT,
                  description: "Key mappings for the 2D game.",
                  properties: {
                    up: { type: Type.STRING },
                    down: { type: Type.STRING },
                    left: { type: Type.STRING },
                    right: { type: Type.STRING },
                    action: { type: Type.STRING },
                    action2: { type: Type.STRING },
                    pause: { type: Type.STRING }
                  }
                },
                winCondition: { type: Type.STRING, description: "How the player wins." },
                loseCondition: { type: Type.STRING, description: "How the player loses." }
              },
              required: ["enabled", "title", "gameConfig"]
            },
            specialMechanics: {
              type: Type.ARRAY,
              description: "List of special abilities or rules triggered by active keys. E.g. 'instant_voxel_wall' (Gloo Wall), 'boost_drift', 'double_jump', 'laser_shoot'.",
              items: { type: Type.STRING }
            }
          },
          required: ["name", "description", "seed", "terrain", "biomes", "structures", "atmosphere", "gameMode", "entities", "specialMechanics"]
        }
      }
    });

    const parsedData = JSON.parse(response.text.trim());
    res.json(parsedData);
  } catch (error: any) {
    console.error("Gemini world generation failed:", error);
    
    // Fallback to Groq if configured
    if (process.env.GROQ_API_KEY) {
      try {
        console.log("[Cooperation Pipeline] Activating Groq fallback for 3D world parameters compilation...");
        const fallbackData = await generateWorldJsonWithGroq(enhancedPrompt || prompt, error.message || String(error));
        console.log("[Cooperation Pipeline] Groq successfully generated world parameters!");
        return res.json(fallbackData);
      } catch (groqError: any) {
        console.error("[Cooperation Pipeline] Groq fallback failed as well:", groqError);
        return res.status(500).json({
          error: "Both Gemini and Groq AI engines failed to generate the world.",
          details: `Gemini error: ${error.message}. Groq error: ${groqError.message}`
        });
      }
    }

    res.status(500).json({
      error: "Gemini was unable to translate the prompt into valid architectural parameters.",
      details: error.message || String(error)
    });
  }
});

// Endpoint to edit/modify an existing world from chat instructions
app.post("/api/edit-world", async (req, res) => {
  const { prompt, currentWorld, image } = req.body;
  if (!prompt || typeof prompt !== "string") {
    return res.status(400).json({ error: "Prompt is required and must be a string." });
  }
  if (!currentWorld) {
    return res.status(400).json({ error: "Current world configuration is required." });
  }

  // Stage 1: Groq enhances the modification request (Concept Artist Role)
  const enhancedPrompt = await enhancePromptWithGroq(`We are modifying an existing voxel world. The current world is described as: "${currentWorld.description}". The user's requested edit is: "${prompt}". Explain precisely how the layout, colors, lighting, structures, gameMode, or mechanics should be modified and redesigned to fulfill this request.`);

  try {
    console.log("[Cooperation Pipeline] Attempting Gemini (Stage 2: 3D Voxel Compiler) with enhanced modification request");
    const ai = getGeminiClient();

    const parts: any[] = [];
    if (image && image.data && image.mimeType) {
      parts.push({
        inlineData: {
          mimeType: image.mimeType,
          data: image.data
        }
      });
    }

    parts.push({
      text: `You are the ULTIMATE game generator. Your task is to modify the existing game configuration based on the user's instructions.
Keep properties not modified by the instructions intact or slightly adjusted to fit the new theme.
If the user asks to turn this into a 2D game, set game2d.enabled=true and populate game2d.gameConfig appropriately.
If the user asks to change the game type, freely modify game2d.gameConfig to match the new genre with ALL required parameters.

If the prompt is in Arabic or requested by an Arabic user, understand it perfectly and write the name and description in both Arabic and English (e.g., name: 'Sands of Gold | رمال الذهب', description: 'A breathtaking desert... | صحراء تحبس الأنفاس...').

Current Configuration:
${JSON.stringify(currentWorld, null, 2)}

User's Modification Instruction:
"${prompt}"

Enhanced Edit Blueprint (Cooperative Input): "${enhancedPrompt}"

Output the complete updated JSON configuration matching the response schema perfectly.`
    });

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: { parts },
      config: {
        systemInstruction: `You are the ULTIMATE universal game generator engine. You can create ANY game the user asks for - 3D or 2D, any genre, any complexity level.

CAPABILITIES:
- 3D worlds: Voxel/terrain landscapes with biomes, structures, lighting, entities, game modes (battle royale, racing, soccer, exploration, survival, platformer)
- 2D games: Literally ANY 2D game type ever invented. You have COMPLETE FREEDOM to define game parameters for any genre.
- You understand English, Arabic, French, and any other language natively. Always output bilingual name/description when the prompt is Arabic.

2D GAME GENERATION (CRITICAL):
When the user asks for a 2D game, a classic arcade game, a simple game, ANY game that is not inherently 3D:
1. Set game2d.enabled = true
2. Populate game2d.title with the game name (bilingual if Arabic)
3. Populate game2d.description with a short description
4. Populate game2d.gameConfig with a "type" field matching the game genre, plus ALL parameters needed for that exact game
5. Set game2d.controls with appropriate key mappings
6. Set game2d.winCondition and game2d.loseCondition

SUPPORTED 2D GAME TYPES (expand freely beyond this list):
- "platformer": {playerStart, platforms[], enemies[], coins[], exit, background, gravity, jumpForce, tileSize}
- "topdown_shooter": {playerStart, walls[], enemies[], background, tileSize}
- "puzzle_maze": {grid[][], playerStart, exit, collectibles[], background, tileSize}
- "breakout": {paddleWidth, paddleSpeed, ballSpeed, brickRows, brickCols, brickColors[], background}
- "pong": {paddleHeight, paddleSpeed, ballSpeed, aiDifficulty, background, ballColor, paddleColor, winningScore}
- "snake": {gridSize, initialLength, speed, background, snakeColor, foodColor}
- "flappy_bird": {gravity, jumpForce, pipeGap, pipeWidth, pipeSpeed, background, birdColor, pipeColor}
- "space_shooter": {playerSpeed, bulletSpeed, enemySpeed, spawnRate, background, playerColor, enemyColor, bulletColor}
- "dino_runner": {speed, gravity, jumpForce, obstacles[], background}
- "pacman": {grid[][], ghostSpeed, pelletCount, background}
- "tetris": {gridWidth, gridHeight, speed, background}
- "survival_waves": {waveCount, enemiesPerWave, playerSpeed, bulletSpeed, background}
- "boss_fight": {bossHP, bossSpeed, attackPattern, arena, background}
- "pinball", "arkanoid", "runner", "shmup", "capture_flag", "platform_shooter"
- "custom": {canvasWidth, canvasHeight, description, entities[], rules[]} - for anything not covered above

PHYSICS: Always include smooth movement physics parameters in your game design. Use acceleration, friction, coyote time, jump buffers where appropriate.

You output strict and precise JSON matching the schema exactly. You have expert, native-level comprehension of user instructions in ANY language.`,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING, description: "A creative, immersive name for this 3D landscape (2-4 words)." },
            description: { type: Type.STRING, description: "A beautiful, evocative description of what the player sees (1-2 sentences)." },
            seed: { type: Type.INTEGER, description: "A unique random integer seed between 1 and 999999." },
            terrain: {
              type: Type.OBJECT,
              properties: {
                amplitude: { type: Type.NUMBER, description: "Terrain height multiplier. Range 4.0 to 18.0." },
                frequency: { type: Type.NUMBER, description: "Noise frequency factor. Range 0.03 to 0.15." },
                octaves: { type: Type.INTEGER, description: "Detail complexity. Range 1 to 4." },
                baseHeight: { type: Type.NUMBER, description: "Base altitude offset. Range 2.0 to 10.0." },
                type: { type: Type.STRING, description: "Style of landscape. Must be one of: 'islands', 'canyon', 'mountains', 'flat', 'waves', 'cliffs', 'cyberpunk', 'volcanic', 'tundra'." }
              },
              required: ["amplitude", "frequency", "octaves", "baseHeight", "type"]
            },
            biomes: {
              type: Type.OBJECT,
              properties: {
                waterColor: { type: Type.STRING, description: "Hex color for liquid blocks, e.g., '#0a40d0'." },
                waterHeight: { type: Type.NUMBER, description: "Liquid block height. Range 3.0 to 6.0." },
                sandColor: { type: Type.STRING, description: "Hex color for shoreline, e.g., '#efdfbc'." },
                sandHeight: { type: Type.NUMBER, description: "Shoreline limit. Range 4.0 to 7.0." },
                grassColor: { type: Type.STRING, description: "Hex color for standard ground level, e.g., '#308552'." },
                stoneColor: { type: Type.STRING, description: "Hex color for mountain elevations, e.g., '#5e6875'." },
                stoneHeight: { type: Type.NUMBER, description: "Height where stone layers show. Range 9.0 to 13.0." },
                snowColor: { type: Type.STRING, description: "Hex color for high peaks, e.g., '#ffffff'." },
                snowHeight: { type: Type.NUMBER, description: "Height where snow coverage triggers. Range 12.0 to 16.0." },
                customBlockType: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING, description: "A highly thematic block type name (e.g. 'Magma Core', 'Neon Quartz', 'Emerald Obelisk', 'Glowing Crystal')." },
                    color: { type: Type.STRING, description: "A brilliant hex color." },
                    emissive: { type: Type.BOOLEAN, description: "Does this block emit glowing light?" },
                    transparent: { type: Type.BOOLEAN, description: "Is this block glass-like and transparent?" },
                    heightRange: { type: Type.ARRAY, items: { type: Type.NUMBER }, description: "Array [min, max] where these rare blocks scatter." }
                  },
                  required: ["name", "color", "emissive", "transparent", "heightRange"]
                }
              },
              required: ["waterColor", "waterHeight", "sandColor", "sandHeight", "grassColor", "stoneColor", "stoneHeight", "snowColor", "snowHeight", "customBlockType"]
            },
            structures: {
              type: Type.ARRAY,
              description: "A list of 1-3 micro-structures to scatter across the environment.",
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING, description: "Must be one of: 'tree', 'ruin', 'crystal', 'tower', 'cloud', 'shroom', 'neon-pillar'." },
                  color: { type: Type.STRING, description: "Primary hex color." },
                  secondaryColor: { type: Type.STRING, description: "Secondary hex accent color." },
                  density: { type: Type.NUMBER, description: "Spawning probability. Range 0.005 to 0.08." },
                  heightRange: { type: Type.ARRAY, items: { type: Type.NUMBER }, description: "Valid spawn height boundaries." }
                },
                required: ["type", "color", "secondaryColor", "density", "heightRange"]
              }
            },
            atmosphere: {
              type: Type.OBJECT,
              properties: {
                skyColor: { type: Type.STRING, description: "Atmosphere background hex color." },
                ambientLight: { type: Type.STRING, description: "Soft overall sky light reflection hex color." },
                ambientIntensity: { type: Type.NUMBER, description: "Value from 0.3 to 1.2." },
                directionalLight: { type: Type.STRING, description: "Sun/moon source light hex color." },
                directionalIntensity: { type: Type.NUMBER, description: "Value from 0.6 to 2.2." },
                lightPosition: { type: Type.ARRAY, items: { type: Type.NUMBER }, description: "Light vector [X, Y, Z] e.g., [40, 80, 20]." },
                fogColor: { type: Type.STRING, description: "Fog match color (usually near sky color)." },
                fogDensity: { type: Type.NUMBER, description: "Fog scale. Range 0.005 to 0.035." }
              },
              required: ["skyColor", "ambientLight", "ambientIntensity", "directionalLight", "directionalIntensity", "lightPosition", "fogColor", "fogDensity"]
            },
            gameMode: { type: Type.STRING, description: "Objective fit. Must be one of: 'Creative Exploration', 'Platformer', 'Treasure Hunt', 'Survival Escape', 'Ambient Zen', 'Battle Royale', 'Soccer Sports', 'Racing Speed'." },
            entities: {
              type: Type.ARRAY,
              description: "A list of interactive entities or AI bots to scatter or place inside the game.",
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING, description: "Type of entity. Must be one of: 'enemy_bot', 'civilian', 'ball', 'speed_booster', 'checkpoint', 'coin'." },
                  behavior: { type: Type.STRING, description: "AI behavior. Must be one of: 'seek_and_destroy', 'patrol', 'chase_ball', 'stationary', 'bounce_physics'." },
                  health: { type: Type.INTEGER, description: "Default starting HP, e.g. 100." },
                  speed: { type: Type.NUMBER, description: "Voxel movement speed factor. Range 3.0 to 12.0." },
                  weaponSkin: { type: Type.STRING, description: "Name of themed skin/projectile, e.g. 'voxel_rifle', 'magma_blaster', 'none'." },
                  spawnPoints: { type: Type.STRING, description: "Where these are distributed, e.g. 'random_distribution', 'high_peaks', 'perimeter'." }
                },
                required: ["type", "behavior", "health", "speed"]
              }
            },
            game2d: {
              type: Type.OBJECT,
              description: "Optional 2D game configuration. Set enabled=true to generate a playable 2D game alongside the 3D world.",
              properties: {
                enabled: { type: Type.BOOLEAN, description: "Set to true to enable a 2D game overlay." },
                canvasWidth: { type: Type.INTEGER, description: "Width of the 2D game canvas, e.g. 800." },
                canvasHeight: { type: Type.INTEGER, description: "Height of the 2D game canvas, e.g. 450." },
                title: { type: Type.STRING, description: "Title of the 2D game." },
                description: { type: Type.STRING, description: "Short description of the 2D game." },
                gameConfig: {
                  type: Type.OBJECT,
                  description: "The actual 2D game configuration. Must include a 'type' field (e.g. platformer, breakout, pong, snake, flappy_bird, space_shooter, topdown_shooter) and appropriate game-specific parameters.",
                  properties: {
                    type: { type: Type.STRING, description: "Game type: platformer, topdown_shooter, puzzle_maze, breakout, pong, snake, flappy_bird, space_shooter" }
                  },
                  required: ["type"]
                },
                controls: {
                  type: Type.OBJECT,
                  description: "Key mappings for the 2D game.",
                  properties: {
                    up: { type: Type.STRING },
                    down: { type: Type.STRING },
                    left: { type: Type.STRING },
                    right: { type: Type.STRING },
                    action: { type: Type.STRING },
                    action2: { type: Type.STRING },
                    pause: { type: Type.STRING }
                  }
                },
                winCondition: { type: Type.STRING, description: "How the player wins." },
                loseCondition: { type: Type.STRING, description: "How the player loses." }
              },
              required: ["enabled", "title", "gameConfig"]
            },
            specialMechanics: {
              type: Type.ARRAY,
              description: "List of special abilities or rules triggered by active keys. E.g. 'instant_voxel_wall' (Gloo Wall), 'boost_drift', 'double_jump', 'laser_shoot'.",
              items: { type: Type.STRING }
            }
          },
          required: ["name", "description", "seed", "terrain", "biomes", "structures", "atmosphere", "gameMode", "entities", "specialMechanics"]
        }
      }
    });

    const parsedData = JSON.parse(response.text.trim());
    res.json(parsedData);
  } catch (error: any) {
    console.error("Gemini world modification failed:", error);
    
    // Fallback to Groq if configured
    if (process.env.GROQ_API_KEY) {
      try {
        console.log("[Cooperation Pipeline] Activating Groq fallback for 3D world modification parameters compilation...");
        const fallbackData = await editWorldJsonWithGroq(enhancedPrompt || prompt, currentWorld);
        console.log("[Cooperation Pipeline] Groq successfully modified and generated world parameters!");
        return res.json(fallbackData);
      } catch (groqError: any) {
        console.error("[Cooperation Pipeline] Groq fallback modification failed as well:", groqError);
        return res.status(500).json({
          error: "Both Gemini and Groq AI engines failed to modify the world.",
          details: `Gemini error: ${error.message}. Groq error: ${groqError.message}`
        });
      }
    }

    res.status(500).json({
      error: "Gemini was unable to edit the world based on your instructions.",
      details: error.message || String(error)
    });
  }
});

// Vite middleware and production asset delivery
const distPath = path.join(ROOT_DIR, "dist");
app.use(express.static(distPath));
app.get("*", (req, res) => {
  res.sendFile(path.join(distPath, "index.html"));
});

// Only listen when not in a serverless environment (Vercel or Netlify)
if (!process.env.VERCEL && !process.env.NETLIFY) {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[VoxelCraft AI Server] running at http://0.0.0.0:${PORT}`);
  });
}

export default app;
