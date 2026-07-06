export interface CustomBlockConfig {
  name: string;
  color: string;
  emissive: boolean;
  transparent: boolean;
  heightRange: [number, number];
}

export interface TerrainConfig {
  amplitude: number;
  frequency: number;
  octaves: number;
  baseHeight: number;
  type: string;
}

export interface BiomesConfig {
  waterColor: string;
  waterHeight: number;
  sandColor: string;
  sandHeight: number;
  grassColor: string;
  stoneColor: string;
  stoneHeight: number;
  snowColor: string;
  snowHeight: number;
  customBlockType?: CustomBlockConfig;
}

export interface StructureConfig {
  type: string;
  color: string;
  secondaryColor: string;
  density: number;
  heightRange: [number, number];
}

export interface AtmosphereConfig {
  skyColor: string;
  ambientLight: string;
  ambientIntensity: number;
  directionalLight: string;
  directionalIntensity: number;
  lightPosition: [number, number, number];
  fogColor: string;
  fogDensity: number;
}

export interface EntityConfig {
  type: string;
  behavior: string;
  health: number;
  speed: number;
  weaponSkin?: string;
  spawnPoints?: string;
}

// === 2D GAME ENGINE TYPES ===

export type GameType2D =
  | "platformer"
  | "topdown_shooter"
  | "puzzle_maze"
  | "breakout"
  | "pong"
  | "snake"
  | "flappy_bird"
  | "space_shooter"
  | "dino_runner"
  | "pacman"
  | "tetris"
  | "arkanoid"
  | "runner"
  | "shmup"
  | "pinball"
  | "platform_shooter"
  | "capture_flag"
  | "survival_waves"
  | "boss_fight"
  | "custom";

export interface GameEntity2D {
  id: string;
  type: "player" | "enemy" | "platform" | "coin" | "obstacle" | "bullet" | "powerup" | "exit" | "wall" | "brick" | "ball" | "paddle" | "food" | "pipe" | "goal";
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  speed?: number;
  health?: number;
  behavior?: "patrol" | "chase" | "stationary" | "random" | "follow_path";
  path?: { x: number; y: number }[];
  properties?: Record<string, any>;
}

export interface PlatformerLevel {
  playerStart: { x: number; y: number };
  platforms: GameEntity2D[];
  enemies: GameEntity2D[];
  coins: GameEntity2D[];
  exit: { x: number; y: number };
  background: string;
  gravity: number;
  jumpForce: number;
  tileSize: number;
}

export interface TopdownLevel {
  playerStart: { x: number; y: number };
  walls: GameEntity2D[];
  enemies: GameEntity2D[];
  bullets: GameEntity2D[];
  powerups: GameEntity2D[];
  background: string;
  tileSize: number;
}

export interface PuzzleMazeLevel {
  grid: string[][];
  playerStart: { x: number; y: number };
  exit: { x: number; y: number };
  collectibles: { x: number; y: number }[];
  background: string;
  tileSize: number;
}

export interface BreakoutConfig {
  paddleWidth: number;
  paddleSpeed: number;
  ballSpeed: number;
  brickRows: number;
  brickCols: number;
  brickColors: string[];
  background: string;
}

export interface PongConfig {
  paddleHeight: number;
  paddleSpeed: number;
  ballSpeed: number;
  aiDifficulty: "easy" | "medium" | "hard";
  background: string;
  ballColor: string;
  paddleColor: string;
  winningScore: number;
}

export interface SnakeConfig {
  gridSize: number;
  initialLength: number;
  speed: number;
  background: string;
  snakeColor: string;
  foodColor: string;
}

export interface FlappyBirdConfig {
  gravity: number;
  jumpForce: number;
  pipeGap: number;
  pipeWidth: number;
  pipeSpeed: number;
  background: string;
  birdColor: string;
  pipeColor: string;
}

export interface SpaceShooterConfig {
  playerSpeed: number;
  bulletSpeed: number;
  enemySpeed: number;
  spawnRate: number;
  background: string;
  playerColor: string;
  enemyColor: string;
  bulletColor: string;
}

export type AnyGameConfig =
  | { type: "platformer"; level: PlatformerLevel }
  | { type: "topdown_shooter"; level: TopdownLevel }
  | { type: "puzzle_maze"; level: PuzzleMazeLevel }
  | { type: "breakout"; config: BreakoutConfig }
  | { type: "pong"; config: PongConfig }
  | { type: "snake"; config: SnakeConfig }
  | { type: "flappy_bird"; config: FlappyBirdConfig }
  | { type: "space_shooter"; config: SpaceShooterConfig }
  | { type: "dino_runner"; speed: number; gravity: number; jumpForce: number; obstacles: string[]; background: string }
  | { type: "pacman"; grid: string[][]; ghostSpeed: number; pelletCount: number; background: string }
  | { type: "tetris"; gridWidth: number; gridHeight: number; speed: number; background: string }
  | { type: "survival_waves"; waveCount: number; enemiesPerWave: number; playerSpeed: number; bulletSpeed: number; background: string }
  | { type: "boss_fight"; bossHP: number; bossSpeed: number; attackPattern: string; arena: string; background: string }
  | { type: "custom"; canvasWidth: number; canvasHeight: number; description: string; entities: GameEntity2D[]; rules: string[] };

export interface Game2DConfig {
  enabled: boolean;
  canvasWidth: number;
  canvasHeight: number;
  title: string;
  description: string;
  gameConfig: AnyGameConfig;
  controls: {
    up?: string;
    down?: string;
    left?: string;
    right?: string;
    action?: string;
    action2?: string;
    pause?: string;
  };
  winCondition: string;
  loseCondition: string;
  maxScore?: number;
  timeLimit?: number;
}

export interface WorldConfig {
  name: string;
  description: string;
  seed: number;
  terrain: TerrainConfig;
  biomes: BiomesConfig;
  structures: StructureConfig[];
  atmosphere: AtmosphereConfig;
  gameMode: string;
  entities?: EntityConfig[];
  specialMechanics?: string[];
  game2d?: Game2DConfig;
}

export interface SavedWorld extends WorldConfig {
  id: string;
  prompt: string;
  createdAt: string;
  isPublic: boolean;
  likes: number;
}
