import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { WorldConfig, StructureConfig } from "../types";
import { SeededNoise2D, SeededRandom } from "../utils/noise";
import { Play, Eye, MousePointer, Paintbrush, Trash2, Plus, Sun, Moon, Compass, Move, Info, Gamepad2, Trophy, Swords, Shield, Coins, Sparkles, Target, RotateCcw, Zap } from "lucide-react";

interface VoxelCanvasProps {
  world: WorldConfig;
  renderingMode: "voxels" | "lowpoly";
  cameraMode: "orbit" | "fps";
  activeTool: "view" | "add" | "delete" | "paint";
  activeColor: string;
  timeOfDay: number; // 0 - 24
  onGridModified?: (stats: { totalBlocks: number; customCount: number }) => void;
  onBlockHovered?: (info: string | null) => void;
}

export default function VoxelCanvas({
  world,
  renderingMode,
  cameraMode,
  activeTool,
  activeColor,
  timeOfDay,
  onGridModified,
  onBlockHovered,
}: VoxelCanvasProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [fpsPosition, setFpsPosition] = useState({ x: 12, z: 12 });
  const [fpsRotation, setFpsRotation] = useState(0); // in radians
  const [hoveredBlockCoords, setHoveredBlockCoords] = useState<{ x: number; y: number; z: number } | null>(null);

  // Active Interactive Gameplay States
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playerHP, setPlayerHP] = useState<number>(100);
  const [playerScore, setScore] = useState<number>(0);
  const [glooWallsCount, setGlooWallsCount] = useState<number>(5);
  const [remainingBots, setRemainingBots] = useState<number>(0);
  const [speedVal, setSpeedVal] = useState<number>(0);
  const [driftScore, setDriftScore] = useState<number>(0);
  const [matchTime, setMatchTime] = useState<number>(90);
  const [gameResult, setGameResult] = useState<"won" | "lost" | null>(null);
  const [muzzleFlash, setMuzzleFlash] = useState<boolean>(false);

  // References to keep 60 FPS update loops lag-free
  const isPlayingRef = useRef<boolean>(false);
  const playerHPRef = useRef<number>(100);
  const playerScoreRef = useRef<number>(0);
  const glooWallsRef = useRef<number>(5);
  const matchTimeRef = useRef<number>(90);
  const activeRaceSpeedRef = useRef<number>(0);
  const driftScoreRef = useRef<number>(0);
  const fpsPositionRef = useRef({ x: 12, z: 12 });
  const playerYRef = useRef<number>(0);
  const fpsRotationRef = useRef<number>(0);
  const fpsPitchRef = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);
  const lastMousePosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const ballMeshRef = useRef<THREE.Group | null>(null);
  const ballVelocityRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
  const carMeshRef = useRef<THREE.Group | null>(null);
  const playerMeshRef = useRef<THREE.Group | null>(null);
  const carVelocityRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
  const carHeadingRef = useRef<number>(0);
  const coinsRef = useRef<THREE.Mesh[]>([]);
  const checkPointsRef = useRef<THREE.Mesh[]>([]);
  const activeCheckPointIdxRef = useRef<number>(0);
  const botsRef = useRef<any[]>([]);
  const stormMeshRef = useRef<THREE.Mesh | null>(null);
  const stormRadiusRef = useRef<number>(20);
  const projectilesRef = useRef<{ mesh: THREE.Mesh; velocity: THREE.Vector3; owner: string; lifetime: number }[]>([]);
  const glooWallsMeshListRef = useRef<THREE.Mesh[]>([]);
  const gameResultRef = useRef<"won" | "lost" | null>(null);
  const particlesRef = useRef<Array<{ mesh: THREE.Mesh; velocity: THREE.Vector3; lifetime: number; maxLifetime: number }>>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastSoundTimeRef = useRef<{ [key: string]: number }>({});

  // Physics state (acceleration, variable jump, coyote time, jump buffer, air control)
  const verticalVelocityRef = useRef<number>(0);
  const isGroundedRef = useRef<boolean>(true);
  const velocityXRef = useRef<number>(0);
  const velocityZRef = useRef<number>(0);
  const coyoteTimerRef = useRef<number>(0);
  const jumpBufferTimerRef = useRef<number>(0);
  const jumpHeldRef = useRef<boolean>(false);
  const jumpPressedRef = useRef<boolean>(false);
  const wasOnGroundRef = useRef<boolean>(true);

  // Grid dimensions
  const GRID_WIDTH = 24;
  const GRID_DEPTH = 24;
  const GRID_HEIGHT = 16;

  // We maintain a 3D grid state locally so edits persist during the session
  const gridRef = useRef<(string | null)[][][]>([]);
  // Store structure-marked cells to avoid drawing blocks over structures or vice versa
  const structureRef = useRef<boolean[][][]>([]);

  // Key state ref to feed the animate loop
  const keysPressed = useRef<{ [key: string]: boolean }>({});

  // Generate the default procedural grid based on the current world seed and terrain params
  const rebuildGridFromConfig = () => {
    const width = GRID_WIDTH;
    const height = GRID_HEIGHT;
    const depth = GRID_DEPTH;

    // Initialize 3D matrices
    const localGrid: (string | null)[][][] = [];
    const localStructures: boolean[][][] = [];
    for (let x = 0; x < width; x++) {
      localGrid[x] = [];
      localStructures[x] = [];
      for (let y = 0; y < height; y++) {
        localGrid[x][y] = [];
        localStructures[x][y] = [];
        for (let z = 0; z < depth; z++) {
          localGrid[x][y][z] = null;
          localStructures[x][y][z] = false;
        }
      }
    }

    const noise = new SeededNoise2D(world.seed);
    const rand = new SeededRandom(world.seed);

    const { amplitude, frequency, octaves, baseHeight, type: terrainType } = world.terrain;
    const { waterHeight, sandColor, sandHeight, grassColor, stoneColor, stoneHeight, snowColor, snowHeight, customBlockType } = world.biomes;

    // 1. Generate core terrain heightmap
    const heightmap: number[] = [];
    for (let x = 0; x < width; x++) {
      for (let z = 0; z < depth; z++) {
        // Normalize coordinates
        const nx = x * frequency;
        const nz = z * frequency;

        let rawNoise = noise.fbm(nx, nz, octaves);

        // Apply biome-specific shape filters
        if (terrainType === "islands") {
          // Circular gradient taper
          const dx = (x - width / 2) / (width / 2);
          const dz = (z - depth / 2) / (depth / 2);
          const dist = Math.sqrt(dx * dx + dz * dz);
          const factor = Math.max(0, 1 - dist * 1.3);
          rawNoise = rawNoise * factor;
        } else if (terrainType === "canyon") {
          // Flatten peaks, steep valleys
          rawNoise = Math.pow(Math.abs(rawNoise - 0.5) * 2, 1.5);
        } else if (terrainType === "mountains") {
          // Sharp ridges
          rawNoise = Math.pow(rawNoise, 1.8);
        } else if (terrainType === "cliffs") {
          // Terraced steps
          rawNoise = Math.floor(rawNoise * 5) / 5;
        } else if (terrainType === "waves") {
          // Add rhythmic undulations
          rawNoise = (rawNoise + Math.sin(x * 0.4) * 0.15 + Math.cos(z * 0.4) * 0.15 + 0.3) / 1.3;
        } else if (terrainType === "volcanic") {
          // Ridge craters
          const centerDist = Math.sqrt(Math.pow(x - 12, 2) + Math.pow(z - 12, 2));
          if (centerDist < 6) {
            rawNoise = Math.max(0.1, rawNoise * (centerDist / 6.0));
          }
        }

        const calculatedHeight = Math.min(
          height - 1,
          Math.max(1, Math.floor(rawNoise * amplitude + baseHeight))
        );
        heightmap[x * depth + z] = calculatedHeight;
      }
    }

    // 2. Fill block matrices
    for (let x = 0; x < width; x++) {
      for (let z = 0; z < depth; z++) {
        const surfaceH = heightmap[x * depth + z];

        for (let y = 0; y < height; y++) {
          if (y <= surfaceH) {
            // Determine material color based on elevation
            let color = grassColor;

            if (y <= sandHeight) {
              color = sandColor;
            } else if (y >= snowHeight) {
              color = snowColor;
            } else if (y >= stoneHeight) {
              color = stoneColor;
            }

            // Scatter rare custom thematic blocks
            if (customBlockType) {
              const [minH, maxH] = customBlockType.heightRange;
              if (y >= minH && y <= maxH && rand.next() < 0.08) {
                color = customBlockType.color;
              }
            }

            localGrid[x][y][z] = color;
          } else {
            // Keep liquid level blocks filled if voxels
            if (y <= waterHeight && renderingMode === "voxels") {
              localGrid[x][y][z] = world.biomes.waterColor;
            }
          }
        }
      }
    }

    // 3. Populate micro-structures
    if (world.structures && world.structures.length > 0) {
      world.structures.forEach((struct: StructureConfig) => {
        // Spawn structures based on density chance
        for (let x = 2; x < width - 2; x++) {
          for (let z = 2; z < depth - 2; z++) {
            const surfaceH = heightmap[x * depth + z];
            const [minH, maxH] = struct.heightRange;

            // Check if height bounds fit and probability meets density
            if (surfaceH >= minH && surfaceH <= maxH && rand.next() < struct.density) {
              // Ensure we are placing on solid ground (not water)
              const groundBlock = localGrid[x][surfaceH][z];
              if (groundBlock && groundBlock !== world.biomes.waterColor) {
                // Build structure parts upward
                if (struct.type === "tree" || struct.type === "shroom") {
                  const trunkH = Math.floor(rand.next() * 3) + 2;
                  // Trunk
                  for (let ty = 1; ty <= trunkH; ty++) {
                    const py = surfaceH + ty;
                    if (py < height) {
                      localGrid[x][py][z] = struct.color; // Wood
                      localStructures[x][py][z] = true;
                    }
                  }
                  // Foliage canopy
                  const leafH = surfaceH + trunkH;
                  for (let dx = -1; dx <= 1; dx++) {
                    for (let dz = -1; dz <= 1; dz++) {
                      for (let dy = 0; dy <= 1; dy++) {
                        const lx = x + dx;
                        const lz = z + dz;
                        const ly = leafH + dy;
                        if (
                          lx >= 0 &&
                          lx < width &&
                          lz >= 0 &&
                          lz < depth &&
                          ly < height
                        ) {
                          // Round canopy corners
                          if (Math.abs(dx) + Math.abs(dz) + dy < 3) {
                            localGrid[lx][ly][lz] = struct.secondaryColor;
                            localStructures[lx][ly][lz] = true;
                          }
                        }
                      }
                    }
                  }
                } else if (struct.type === "neon-pillar" || struct.type === "tower") {
                  const pillarH = Math.floor(rand.next() * 4) + 4;
                  for (let ty = 1; ty <= pillarH; ty++) {
                    const py = surfaceH + ty;
                    if (py < height) {
                      localGrid[x][py][z] = ty % 2 === 0 ? struct.color : struct.secondaryColor;
                      localStructures[x][py][z] = true;
                    }
                  }
                } else if (struct.type === "crystal") {
                  const crystalH = Math.floor(rand.next() * 2) + 1;
                  // Render angular crystalline spikes
                  for (let ty = 1; ty <= crystalH; ty++) {
                    const py = surfaceH + ty;
                    if (py < height) {
                      localGrid[x][py][z] = struct.color;
                      localStructures[x][py][z] = true;
                      // Outer flakes
                      if (x + 1 < width) localGrid[x + 1][py][z] = struct.secondaryColor;
                      if (z + 1 < depth) localGrid[x][py][z + 1] = struct.secondaryColor;
                    }
                  }
                } else if (struct.type === "ruin") {
                  // Small stone arches or monolithic pillars
                  const ruinH = Math.floor(rand.next() * 3) + 2;
                  for (let ty = 1; ty <= ruinH; ty++) {
                    if (surfaceH + ty < height) {
                      localGrid[x - 1][surfaceH + ty][z] = struct.color;
                      localGrid[x + 1][surfaceH + ty][z] = struct.color;
                      localStructures[x - 1][surfaceH + ty][z] = true;
                      localStructures[x + 1][surfaceH + ty][z] = true;
                    }
                  }
                  // Capstone bridge
                  if (surfaceH + ruinH < height) {
                    localGrid[x - 1][surfaceH + ruinH][z] = struct.color;
                    localGrid[x][surfaceH + ruinH][z] = struct.secondaryColor;
                    localGrid[x + 1][surfaceH + ruinH][z] = struct.color;
                    localStructures[x][surfaceH + ruinH][z] = true;
                  }
                } else if (struct.type === "cloud") {
                  // High flying vapor blobs
                  const cloudY = height - 2 - Math.floor(rand.next() * 2);
                  for (let cx = -2; cx <= 2; cx++) {
                    for (let cz = -2; cz <= 2; cz++) {
                      if (Math.abs(cx) + Math.abs(cz) < 3 && rand.next() < 0.8) {
                        const px = x + cx;
                        const pz = z + cz;
                        if (px >= 0 && px < width && pz >= 0 && pz < depth) {
                          localGrid[px][cloudY][pz] = struct.color;
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      });
    }

    gridRef.current = localGrid;
    structureRef.current = localStructures;

    // Trigger callback
    triggerGridModifiedCallback();
  };

  const triggerGridModifiedCallback = () => {
    if (!onGridModified || !gridRef.current.length) return;
    let total = 0;
    let custom = 0;
    const customName = world.biomes.customBlockType?.color;

    for (let x = 0; x < GRID_WIDTH; x++) {
      for (let y = 0; y < GRID_HEIGHT; y++) {
        for (let z = 0; z < GRID_DEPTH; z++) {
          const color = gridRef.current[x][y][z];
          if (color) {
            total++;
            if (color === customName) {
              custom++;
            }
          }
        }
      }
    }
    onGridModified({ totalBlocks: total, customCount: custom });
  };

  // 3D Mesh Factories for entities
  const createVoxelBotMesh = (accentColor: string) => {
    const group = new THREE.Group();
    // Head
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.55, 0.55),
      new THREE.MeshStandardMaterial({ color: "#dfc0a0", roughness: 0.6 })
    );
    head.position.y = 1.05;
    group.add(head);

    // Helmet or Hair
    const hair = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.25, 0.58),
      new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.4 })
    );
    hair.position.y = 1.25;
    group.add(hair);

    // Glowing Visor
    const eyeMat = new THREE.MeshBasicMaterial({ color: "#ff007f" });
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.1), eyeMat);
    visor.position.set(0, 1.1, 0.25);
    group.add(visor);

    // Body Torso
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.8, 0.45),
      new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.7 })
    );
    torso.position.y = 0.45;
    group.add(torso);

    // Front Chest Shield plate
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.5, 0.1),
      new THREE.MeshStandardMaterial({ color: accentColor, metalness: 0.5, roughness: 0.3 })
    );
    plate.position.set(0, 0.5, 0.23);
    group.add(plate);

    // Weapon Gun model
    const gun = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.15, 0.55),
      new THREE.MeshStandardMaterial({ color: "#090d16", roughness: 0.8 })
    );
    gun.position.set(0.42, 0.45, 0.25);
    group.add(gun);

    const gunMuzzle = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.18, 0.08),
      new THREE.MeshBasicMaterial({ color: accentColor })
    );
    gunMuzzle.position.set(0.42, 0.45, 0.52);
    group.add(gunMuzzle);

    // Mini Legs
    const legGeo = new THREE.BoxGeometry(0.2, 0.3, 0.2);
    const legMat = new THREE.MeshStandardMaterial({ color: "#0f172a" });
    const legL = new THREE.Mesh(legGeo, legMat);
    legL.position.set(-0.18, 0.15, 0);
    const legR = legL.clone();
    legR.position.x = 0.18;
    group.add(legL, legR);

    group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    return group;
  };

  const createVoxelCarMesh = (carColor: string, wheelColor: string) => {
    const group = new THREE.Group();
    // Chassis Frame base
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.35, 2.0),
      new THREE.MeshStandardMaterial({ color: carColor, roughness: 0.5 })
    );
    base.position.y = 0.3;
    group.add(base);

    // Cabin
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.45, 1.0),
      new THREE.MeshStandardMaterial({ color: "#0a0a0c", roughness: 0.2 })
    );
    cabin.position.set(0, 0.65, -0.1);
    group.add(cabin);

    // Cyan Windshield glaze
    const glaze = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.3, 0.04),
      new THREE.MeshBasicMaterial({ color: "#00f0ff" })
    );
    glaze.position.set(0, 0.65, 0.42);
    glaze.rotation.x = -Math.PI / 6;
    group.add(glaze);

    // Wheels (4 cylinders)
    const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.25, 12);
    const wheelMat = new THREE.MeshStandardMaterial({ color: wheelColor, roughness: 0.9 });

    const frontL = new THREE.Mesh(wheelGeo, wheelMat);
    frontL.rotation.z = Math.PI / 2;
    frontL.position.set(0.65, 0.25, 0.6);

    const frontR = frontL.clone();
    frontR.position.x = -0.65;

    const backL = frontL.clone();
    backL.position.z = -0.6;

    const backR = frontR.clone();
    backR.position.z = -0.6;

    group.add(frontL, frontR, backL, backR);

    // Thruster exhaust trail light
    const thruster = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.1, 0.1),
      new THREE.MeshBasicMaterial({ color: "#ff007f" })
    );
    thruster.position.set(0, 0.25, -1.02);
    group.add(thruster);

    // Spoiler wings
    const supportL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.4, 0.08), new THREE.MeshStandardMaterial({ color: wheelColor }));
    supportL.position.set(-0.4, 0.6, -0.9);
    const supportR = supportL.clone();
    supportR.position.x = 0.4;
    group.add(supportL, supportR);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, 0.35), new THREE.MeshStandardMaterial({ color: carColor }));
    wing.position.set(0, 0.8, -0.9);
    group.add(wing);

    group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    return group;
  };

  const createGoalpostMesh = (netColor: string) => {
    const group = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.4 });
    
    // Left pole
    const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.0, 8), frameMat);
    lp.position.set(-2.0, 1.0, 0);
    
    // Right pole
    const rp = lp.clone();
    rp.position.x = 2.0;

    // Crossbar
    const cb = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.0, 8), frameMat);
    cb.rotation.z = Math.PI / 2;
    cb.position.set(0, 2.0, 0);

    group.add(lp, rp, cb);

    // Goal mesh backing
    const netGeo = new THREE.BoxGeometry(4.0, 2.0, 1.2);
    const netMat = new THREE.MeshBasicMaterial({
      color: netColor,
      wireframe: true,
      transparent: true,
      opacity: 0.45
    });
    const net = new THREE.Mesh(netGeo, netMat);
    net.position.set(0, 1.0, -0.6);
    group.add(net);

    return group;
  };

  // Synchronize dynamic gameplay variables from the WebGL render loop thread to the React state tree safely
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setPlayerHP(playerHPRef.current);
      setScore(playerScoreRef.current);
      setGlooWallsCount(glooWallsRef.current);
      setMatchTime(Math.max(0, Math.floor(matchTimeRef.current)));
      setSpeedVal(Math.round(activeRaceSpeedRef.current * 10));
      setDriftScore(driftScoreRef.current);
      setGameResult(gameResultRef.current);
      
      const modeLower = world.gameMode.toLowerCase();
      if (modeLower.includes("soccer") || modeLower.includes("sport")) {
        // Tracker is score based
        setRemainingBots(3 - playerScoreRef.current);
      } else if (modeLower.includes("race") || modeLower.includes("speed")) {
        setRemainingBots(5 - activeCheckPointIdxRef.current);
      } else if (modeLower.includes("platform") || modeLower.includes("treasure") || modeLower.includes("exploration")) {
        const remainingCoins = coinsRef.current.filter(c => c.visible).length;
        setRemainingBots(remainingCoins);
      } else {
        const aliveBotsCount = botsRef.current.filter(b => b.health > 0).length;
        setRemainingBots(aliveBotsCount);
      }
    }, 120);

    return () => clearInterval(interval);
  }, [isPlaying, world]);

  // Synchronize coordinate refs for first person walking
  useEffect(() => {
    fpsPositionRef.current = fpsPosition;
    fpsRotationRef.current = fpsRotation;
  }, [fpsPosition, fpsRotation]);

  // Re-run on seed / configuration changes
  useEffect(() => {
    rebuildGridFromConfig();
  }, [world, renderingMode]);

  // Three.js Render Core
  useEffect(() => {
    if (!mountRef.current) return;

    // 1. Scene setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(world.atmosphere.skyColor);

    // Dynamic Fog
    scene.fog = new THREE.FogExp2(
      world.atmosphere.fogColor,
      world.atmosphere.fogDensity
    );

    // Web Audio Synthesizer Core
    const getAudioContext = (): AudioContext | null => {
      if (typeof window === "undefined") return null;
      if (!audioCtxRef.current) {
        const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtxClass) {
          audioCtxRef.current = new AudioCtxClass();
        }
      }
      if (audioCtxRef.current && audioCtxRef.current.state === "suspended") {
        audioCtxRef.current.resume();
      }
      return audioCtxRef.current;
    };

    const playShootSound = () => {
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      const isBattle = world.gameMode.toLowerCase().includes("battle") || world.gameMode.toLowerCase().includes("survival") || world.gameMode.toLowerCase().includes("shooter");
      if (isBattle) {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(380, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(70, ctx.currentTime + 0.14);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.16);
        osc.start();
        osc.stop(ctx.currentTime + 0.18);
      } else {
        osc.type = "sine";
        osc.frequency.setValueAtTime(800, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
        osc.start();
        osc.stop(ctx.currentTime + 0.14);
      }
    };

    const playKickSound = () => {
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "triangle";
      osc.frequency.setValueAtTime(140, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.2);
      gain.gain.setValueAtTime(0.35, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.22);
      osc.start();
      osc.stop(ctx.currentTime + 0.24);
    };

    const playDriftScreech = () => {
      const now = performance.now();
      if (now - (lastSoundTimeRef.current["drift"] || 0) < 180) return;
      lastSoundTimeRef.current["drift"] = now;
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "triangle";
      osc.frequency.setValueAtTime(950, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(1100, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.04, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 0.12);
      osc.start();
      osc.stop(ctx.currentTime + 0.13);
    };

    const playEngineRevSound = (speedRatio: number) => {
      const now = performance.now();
      if (now - (lastSoundTimeRef.current["engine"] || 0) < 140) return;
      lastSoundTimeRef.current["engine"] = now;
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "sawtooth";
      const baseFreq = 60 + speedRatio * 80;
      osc.frequency.setValueAtTime(baseFreq, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(baseFreq * 1.2, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
      osc.start();
      osc.stop(ctx.currentTime + 0.13);
    };

    const playLavaPopSound = () => {
      const now = performance.now();
      if (now - (lastSoundTimeRef.current["lava"] || 0) < 250) return;
      lastSoundTimeRef.current["lava"] = now;
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "sine";
      osc.frequency.setValueAtTime(160, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(300, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.04, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
      osc.start();
      osc.stop(ctx.currentTime + 0.11);
    };

    const playGlooWallSpawnSound = () => {
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "sine";
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(680, ctx.currentTime + 0.25);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.28);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    };

    const playCoinSound = () => {
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.type = "sine";
      osc2.type = "sine";
      osc1.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc1.frequency.setValueAtTime(659.25, ctx.currentTime + 0.08);
      osc2.frequency.setValueAtTime(783.99, ctx.currentTime);
      osc2.frequency.setValueAtTime(1046.50, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.22);
      osc1.start();
      osc2.start();
      osc1.stop(ctx.currentTime + 0.24);
      osc2.stop(ctx.currentTime + 0.24);
    };

    const spawnCustomParticles = (position: THREE.Vector3, color: string, count = 12, speed = 4.0, isCube = true) => {
      for (let i = 0; i < count; i++) {
        const geo = isCube 
          ? new THREE.BoxGeometry(0.18, 0.18, 0.18)
          : new THREE.SphereGeometry(0.12, 5, 5);
        const mat = new THREE.MeshStandardMaterial({
          color: color,
          emissive: color,
          emissiveIntensity: 0.8,
          roughness: 0.2,
          metalness: 0.1
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(position);
        const angle = Math.random() * Math.PI * 2;
        const pitch = (Math.random() - 0.2) * Math.PI * 0.5;
        const vSpeed = (0.3 + Math.random() * 0.7) * speed;
        const velocity = new THREE.Vector3(
          Math.cos(angle) * Math.cos(pitch) * vSpeed,
          Math.sin(pitch) * vSpeed + 2.0,
          Math.sin(angle) * Math.cos(pitch) * vSpeed
        );
        scene.add(mesh);
        particlesRef.current.push({
          mesh,
          velocity,
          lifetime: 0.6 + Math.random() * 0.7,
          maxLifetime: 1.3
        });
      }
    };

    // Helper to get ground material type under coordinates
    const getTerrainTypeAt = (x: number, z: number): string => {
      const grid = gridRef.current;
      if (!grid || !grid.length) return "default";
      const blockX = Math.max(0, Math.min(GRID_WIDTH - 1, Math.floor(x)));
      const blockZ = Math.max(0, Math.min(GRID_DEPTH - 1, Math.floor(z)));
      for (let y = GRID_HEIGHT - 1; y >= 0; y--) {
        const color = grid[blockX][y][blockZ];
        if (color) {
          if (color === world.biomes.waterColor) return "water";
          if (color === world.biomes.sandColor) return "sand";
          if (color === world.biomes.grassColor) return "grass";
          if (color === world.biomes.stoneColor) return "stone";
          if (color === world.biomes.snowColor) return "snow";
          return "default";
        }
      }
      return "water";
    };

    // Track if we have already initialized gameplay meshes to avoid double-initializing
    let gameplayInitialized = false;

    const clearGameplayMeshes = () => {
      if (playerMeshRef.current) {
        scene.remove(playerMeshRef.current);
        playerMeshRef.current = null;
      }
      if (ballMeshRef.current) {
        scene.remove(ballMeshRef.current);
        ballMeshRef.current = null;
      }
      if (carMeshRef.current) {
        scene.remove(carMeshRef.current);
        carMeshRef.current = null;
      }
      coinsRef.current.forEach((coin) => scene.remove(coin));
      coinsRef.current = [];
      checkPointsRef.current.forEach((cp) => scene.remove(cp));
      checkPointsRef.current = [];
      botsRef.current.forEach((bot) => scene.remove(bot.mesh));
      botsRef.current = [];
      if (stormMeshRef.current) {
        scene.remove(stormMeshRef.current);
        stormMeshRef.current = null;
      }
      projectilesRef.current.forEach((p) => scene.remove(p.mesh));
      projectilesRef.current = [];
      glooWallsMeshListRef.current.forEach((g) => scene.remove(g));
      glooWallsMeshListRef.current = [];
    };

    const initGameplay = () => {
      clearGameplayMeshes();

      playerHPRef.current = 100;
      playerScoreRef.current = 0;
      glooWallsRef.current = 5;
      matchTimeRef.current = 90;
      activeRaceSpeedRef.current = 0;
      driftScoreRef.current = 0;
      activeCheckPointIdxRef.current = 0;
      gameResultRef.current = null;
      stormRadiusRef.current = 20;

      // Sync initial stats to React
      setPlayerHP(100);
      setScore(0);
      setGlooWallsCount(5);
      setMatchTime(90);
      setGameResult(null);

      // Reset camera rotation & pitch on gameplay start to prevent erratic initial angles
      fpsRotationRef.current = 0;
      fpsPitchRef.current = 0;

      const modeLower = world.gameMode.toLowerCase();

      if (modeLower.includes("race") || modeLower.includes("speed")) {
        fpsPositionRef.current = { x: 4, z: 4 };
        carHeadingRef.current = 0;
      } else if (modeLower.includes("soccer") || modeLower.includes("sport") || modeLower.includes("football")) {
        fpsPositionRef.current = { x: 12, z: 12 };
      } else {
        fpsPositionRef.current = { x: 12, z: 12 };
      }

      playerYRef.current = getSurfaceHeightAt(fpsPositionRef.current.x, fpsPositionRef.current.z);

      // Initialize Player 3D Avatar Mesh if not a racing game
      if (!(modeLower.includes("race") || modeLower.includes("speed"))) {
        const playerMesh = createVoxelBotMesh("#3b82f6"); // custom neon blue helmet for user player
        const py = getSurfaceHeightAt(fpsPositionRef.current.x, fpsPositionRef.current.z);
        playerMesh.position.set(fpsPositionRef.current.x, py, fpsPositionRef.current.z);
        playerMesh.visible = (cameraMode === "orbit");
        scene.add(playerMesh);
        playerMeshRef.current = playerMesh;
      }

      if (modeLower.includes("battle") || modeLower.includes("royale") || modeLower.includes("shooter") || modeLower.includes("survival")) {
        const botList: any[] = [];
        for (let i = 0; i < 8; i++) {
          const rx = 4 + Math.random() * 16;
          const rz = 4 + Math.random() * 16;
          const ry = getSurfaceHeightAt(rx, rz);

          const botColor = world.biomes.customBlockType?.color || "#f43f5e";
          const botGroup = createVoxelBotMesh(botColor);
          botGroup.position.set(rx, ry, rz);
          scene.add(botGroup);

          botList.push({
            mesh: botGroup,
            health: 100,
            maxHealth: 100,
            speed: 2.2 + Math.random() * 1.5,
            behavior: "seek_and_destroy",
            type: "enemy_bot",
            shootCooldown: 1.0 + Math.random() * 2.0
          });
        }
        botsRef.current = botList;

        const stormGeo = new THREE.CylinderGeometry(20, 20, 40, 24, 1, true);
        const stormMat = new THREE.MeshBasicMaterial({
          color: "#a855f7",
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide,
          wireframe: true
        });
        const storm = new THREE.Mesh(stormGeo, stormMat);
        storm.position.set(12, 10, 12);
        scene.add(storm);
        stormMeshRef.current = storm;

      } else if (modeLower.includes("soccer") || modeLower.includes("sport") || modeLower.includes("football")) {
        const ballGroup = new THREE.Group();
        const ballGeo = new THREE.SphereGeometry(0.4, 12, 12);
        const ballMat = new THREE.MeshStandardMaterial({
          color: "#ffffff",
          roughness: 0.1,
          metalness: 0.1
        });
        const ballMesh = new THREE.Mesh(ballGeo, ballMat);
        ballGroup.add(ballMesh);

        const wire = new THREE.Mesh(
          new THREE.SphereGeometry(0.41, 6, 6),
          new THREE.MeshBasicMaterial({ color: "#000000", wireframe: true, transparent: true, opacity: 0.7 })
        );
        ballGroup.add(wire);
        
        const initY = getSurfaceHeightAt(12, 12);
        ballGroup.position.set(12, initY + 1.5, 12);
        scene.add(ballGroup);
        ballMeshRef.current = ballGroup;
        ballVelocityRef.current.set(0, 0, 0);

        const teamAGoal = createGoalpostMesh("#3b82f6");
        teamAGoal.position.set(12, getSurfaceHeightAt(12, 1.5), 1.5);
        scene.add(teamAGoal);

        const teamBGoal = createGoalpostMesh("#ef4444");
        teamBGoal.position.set(12, getSurfaceHeightAt(12, 22.5), 22.5);
        teamBGoal.rotation.y = Math.PI;
        scene.add(teamBGoal);

        const botList: any[] = [];
        for (let i = 0; i < 3; i++) {
          const bx = 6 + i * 6;
          const bz = 4 + Math.random() * 4;
          const by = getSurfaceHeightAt(bx, bz);
          const opponent = createVoxelBotMesh("#ef4444");
          opponent.position.set(bx, by, bz);
          scene.add(opponent);
          botList.push({
            mesh: opponent,
            health: 100,
            speed: 3.5,
            behavior: "chase_ball",
            type: "opponent_bot"
          });
        }
        botsRef.current = botList;

      } else if (modeLower.includes("race") || modeLower.includes("speed")) {
        const car = createVoxelCarMesh("#10b981", "#0f172a");
        const initY = getSurfaceHeightAt(4, 4);
        car.position.set(4, initY, 4);
        scene.add(car);
        carMeshRef.current = car;
        carHeadingRef.current = 0;
        carVelocityRef.current.set(0, 0, 0);

        const points = [
          { x: 4, z: 12 },
          { x: 12, z: 20 },
          { x: 20, z: 16 },
          { x: 18, z: 6 },
          { x: 8, z: 4 }
        ];
        const ringList: THREE.Mesh[] = [];
        points.forEach((pt, idx) => {
          const ry = getSurfaceHeightAt(pt.x, pt.z) + 1.8;
          const ringGeo = new THREE.TorusGeometry(1.4, 0.12, 8, 16);
          const ringMat = new THREE.MeshStandardMaterial({
            color: idx === 0 ? "#10b981" : "#f59e0b",
            emissive: idx === 0 ? "#10b981" : "#f59e0b",
            emissiveIntensity: 1.2
          });
          const ring = new THREE.Mesh(ringGeo, ringMat);
          ring.position.set(pt.x, ry, pt.z);
          scene.add(ring);
          ringList.push(ring);
        });
        checkPointsRef.current = ringList;
        activeCheckPointIdxRef.current = 0;

      } else {
        const coinList: THREE.Mesh[] = [];
        for (let i = 0; i < 12; i++) {
          const cx = 3 + Math.random() * 18;
          const cz = 3 + Math.random() * 18;
          const cy = getSurfaceHeightAt(cx, cz) + 1.1;

          const coinGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.06, 8);
          const coinMat = new THREE.MeshStandardMaterial({
            color: "#fbbf24",
            emissive: "#fbbf24",
            emissiveIntensity: 0.6,
            metalness: 0.9,
            roughness: 0.1
          });
          const coin = new THREE.Mesh(coinGeo, coinMat);
          coin.rotation.x = Math.PI / 2;
          coin.position.set(cx, cy, cz);
          scene.add(coin);
          coinList.push(coin);
        }
        coinsRef.current = coinList;
      }
    };

    const updateGameplay = (delta: number) => {
      if (gameResultRef.current !== null) return;

      matchTimeRef.current -= delta;
      if (matchTimeRef.current <= 0) {
        if (world.gameMode.toLowerCase().includes("soccer") && playerScoreRef.current >= 3) {
          gameResultRef.current = "won";
        } else if (world.gameMode.toLowerCase().includes("platform") && coinsRef.current.filter(c => c.visible).length === 0) {
          gameResultRef.current = "won";
        } else {
          gameResultRef.current = "lost";
        }
        return;
      }

      const modeLower = world.gameMode.toLowerCase();

      // Lava eruption periodic particle trigger
      if (modeLower.includes("volcan") || world.terrain.type === "volcanic" || world.biomes.waterColor.toLowerCase().includes("ff") || world.biomes.waterColor.toLowerCase().includes("d35400")) {
        if (Math.random() < 0.08) {
          const rx = 2 + Math.random() * (GRID_WIDTH - 4);
          const rz = 2 + Math.random() * (GRID_DEPTH - 4);
          const ry = world.biomes.waterHeight;
          const lavaPos = new THREE.Vector3(rx, ry, rz);
          spawnCustomParticles(lavaPos, "#ff4500", 3, 3.5, false); // lava sphere ember particles
          playLavaPopSound();
        }
      }

      // Projectiles bullet movement
      const nextProjectiles: any[] = [];
      projectilesRef.current.forEach((proj) => {
        proj.lifetime -= delta;
        if (proj.lifetime > 0) {
          proj.mesh.position.addScaledVector(proj.velocity, delta);
          proj.mesh.rotation.x += 4 * delta;

          if (proj.owner === "bot") {
            const playerPos = new THREE.Vector3(fpsPositionRef.current.x, getSurfaceHeightAt(fpsPositionRef.current.x, fpsPositionRef.current.z), fpsPositionRef.current.z);
            if (proj.mesh.position.distanceTo(playerPos) < 1.0) {
              playerHPRef.current = Math.max(0, playerHPRef.current - 12);
              scene.remove(proj.mesh);
              // Spawn impact blood/spark particles
              spawnCustomParticles(playerPos, "#f43f5e", 8, 3.5, true);
              if (playerHPRef.current <= 0) {
                gameResultRef.current = "lost";
              }
              return;
            }
          } else {
            let hit = false;
            botsRef.current.forEach((bot) => {
              if (bot.health <= 0) return;
              if (proj.mesh.position.distanceTo(bot.mesh.position) < 1.1) {
                bot.health -= 34;
                hit = true;
                scene.remove(proj.mesh);

                // Spawn custom block-exploding debris particles
                spawnCustomParticles(bot.mesh.position, bot.color || "#ef4444", 12, 5.0, true);

                // Intelligent Gloo Wall deployment by Bot
                if (bot.health > 0 && (!bot.glooCooldown || bot.glooCooldown <= 0)) {
                  bot.glooCooldown = 5.0; // seconds cooldown
                  const playerPos = new THREE.Vector3(fpsPositionRef.current.x, getSurfaceHeightAt(fpsPositionRef.current.x, fpsPositionRef.current.z), fpsPositionRef.current.z);
                  const toPlayer = new THREE.Vector3().subVectors(playerPos, bot.mesh.position).normalize();
                  
                  const wx = bot.mesh.position.x + toPlayer.x * 1.5;
                  const wz = bot.mesh.position.z + toPlayer.z * 1.5;
                  const wy = getSurfaceHeightAt(wx, wz);

                  const wallGeo = new THREE.BoxGeometry(0.85, 1.8, 0.85);
                  const wallMat = new THREE.MeshPhysicalMaterial({
                    color: "#ec4899", // pink/magenta defensive walls for bots
                    transmission: 0.8,
                    transparent: true,
                    opacity: 0.9,
                    emissive: "#db2777",
                    emissiveIntensity: 0.8
                  });
                  const wallBlock = new THREE.Mesh(wallGeo, wallMat);
                  wallBlock.position.set(wx, wy + 0.9, wz);
                  scene.add(wallBlock);
                  glooWallsMeshListRef.current.push(wallBlock);

                  // Spawn ice-wall shards particles
                  spawnCustomParticles(wallBlock.position, "#ec4899", 5, 2.5);
                  playGlooWallSpawnSound();
                }

                const flashMat = new THREE.MeshBasicMaterial({ color: "#22d3ee" });
                const flash = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 6), flashMat);
                flash.position.copy(bot.mesh.position);
                scene.add(flash);
                setTimeout(() => scene.remove(flash), 150);

                if (bot.health <= 0) {
                  bot.mesh.scale.set(0, 0, 0);
                  playerScoreRef.current += 100;
                  
                  const remaining = botsRef.current.filter(b => b.health > 0).length;
                  if (remaining === 0) {
                    gameResultRef.current = "won";
                  }
                }
              }
            });
            if (hit) return;
          }

          let hitGloo = false;
          glooWallsMeshListRef.current.forEach((gloo) => {
            if (proj.mesh.position.distanceTo(gloo.position) < 1.4) {
              hitGloo = true;
              scene.remove(proj.mesh);
              // Spawn icy shards impact particles
              spawnCustomParticles(proj.mesh.position, "#38bdf8", 6, 3.0, true);
            }
          });
          if (hitGloo) return;

          nextProjectiles.push(proj);
        } else {
          scene.remove(proj.mesh);
        }
      });
      projectilesRef.current = nextProjectiles;

      // Soccer Ball kinetics
      if (ballMeshRef.current) {
        const ball = ballMeshRef.current;
        const vel = ballVelocityRef.current;

        vel.y -= 9.8 * delta;
        vel.x *= 0.985;
        vel.z *= 0.985;

        ball.position.addScaledVector(vel, delta);

        const floorY = getSurfaceHeightAt(ball.position.x, ball.position.z);
        if (ball.position.y - 0.4 <= floorY) {
          ball.position.y = floorY + 0.4;
          vel.y = -vel.y * 0.65;
          if (Math.abs(vel.y) < 0.5) vel.y = 0;
        }

        if (ball.position.x < 1 || ball.position.x > GRID_WIDTH - 1) {
          vel.x = -vel.x * 0.8;
          ball.position.x = THREE.MathUtils.clamp(ball.position.x, 1, GRID_WIDTH - 1);
        }
        if (ball.position.z < 1 || ball.position.z > GRID_DEPTH - 1) {
          vel.z = -vel.z * 0.8;
          ball.position.z = THREE.MathUtils.clamp(ball.position.z, 1, GRID_DEPTH - 1);
        }

        if (ball.position.z <= 2.2 && ball.position.x >= 10 && ball.position.x <= 14) {
          playerScoreRef.current += 1;
          ball.position.set(12, getSurfaceHeightAt(12, 12) + 2, 12);
          vel.set(0, 4, 0);
          playCoinSound(); // trigger score chime
          if (playerScoreRef.current >= 3) {
            gameResultRef.current = "won";
          }
        }
        if (ball.position.z >= 21.8 && ball.position.x >= 10 && ball.position.x <= 14) {
          playerScoreRef.current = Math.max(0, playerScoreRef.current - 1);
          ball.position.set(12, getSurfaceHeightAt(12, 12) + 2, 12);
          vel.set(0, 4, 0);
          playKickSound();
        }

        ball.rotation.x += vel.z * delta * 2;
        ball.rotation.z -= vel.x * delta * 2;
      }

      // Bots movement and decision matrices
      botsRef.current.forEach((bot) => {
        if (bot.health <= 0) return;
        const botMesh = bot.mesh;
        const botPos = botMesh.position;

        // Decrement Gloo Wall cooldown for bot
        if (bot.glooCooldown && bot.glooCooldown > 0) {
          bot.glooCooldown -= delta;
        }

        if (bot.behavior === "chase_ball" && ballMeshRef.current) {
          const ballPos = ballMeshRef.current.position;
          const dir = new THREE.Vector3().subVectors(ballPos, botPos);
          dir.y = 0;
          if (dir.length() > 0.4) {
            dir.normalize();
            botPos.addScaledVector(dir, bot.speed * delta);
            botPos.y = getSurfaceHeightAt(botPos.x, botPos.z);
            botMesh.lookAt(ballPos.x, botPos.y, ballPos.z);
          }

          if (botPos.distanceTo(ballPos) < 0.9) {
            const kickDir = new THREE.Vector3(0, 0.4, 1.0).normalize();
            ballVelocityRef.current.copy(kickDir).multiplyScalar(7.5);
            playKickSound();
            spawnCustomParticles(ballPos, "#ef4444", 6, 3.0, false);
          }
        } else if (bot.behavior === "seek_and_destroy") {
          const playerPos = new THREE.Vector3(fpsPositionRef.current.x, getSurfaceHeightAt(fpsPositionRef.current.x, fpsPositionRef.current.z), fpsPositionRef.current.z);
          const dist = botPos.distanceTo(playerPos);
          
          botMesh.lookAt(playerPos.x, botPos.y, playerPos.z);

          if (dist > 4.5) {
            const dir = new THREE.Vector3().subVectors(playerPos, botPos).normalize();
            botPos.addScaledVector(dir, bot.speed * delta);
            botPos.y = getSurfaceHeightAt(botPos.x, botPos.z);
          }

          bot.shootCooldown -= delta;
          if (bot.shootCooldown <= 0 && dist < 14) {
            bot.shootCooldown = 1.8 + Math.random() * 2.2;

            // Bot shoot sound
            playShootSound();

            const bGeo = new THREE.SphereGeometry(0.1, 6, 6);
            const bMat = new THREE.MeshBasicMaterial({ color: "#f43f5e" });
            const bullet = new THREE.Mesh(bGeo, bMat);
            bullet.position.copy(botPos).add(new THREE.Vector3(0, 0.5, 0));
            scene.add(bullet);

            // muzzle particles for bot
            spawnCustomParticles(bullet.position, "#f43f5e", 3, 2.0);

            const bulletVel = new THREE.Vector3().subVectors(playerPos, botPos).normalize().multiplyScalar(9);
            projectilesRef.current.push({
              mesh: bullet,
              velocity: bulletVel,
              owner: "bot",
              lifetime: 2.5
            });
          }
        }
      });

      // Platformer Coins Collection
      if (modeLower.includes("platform") || modeLower.includes("treasure") || modeLower.includes("exploration")) {
        coinsRef.current.forEach((coin) => {
          if (!coin.visible) return;
          coin.rotation.z += 2.5 * delta;

          const playerPos = new THREE.Vector3(fpsPositionRef.current.x, getSurfaceHeightAt(fpsPositionRef.current.x, fpsPositionRef.current.z), fpsPositionRef.current.z);
          if (coin.position.distanceTo(playerPos) < 1.0) {
            coin.visible = false;
            scene.remove(coin);
            playerScoreRef.current += 10;
            
            const sparkMat = new THREE.MeshBasicMaterial({ color: "#f59e0b" });
            const spark = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), sparkMat);
            spark.position.copy(coin.position);
            scene.add(spark);
            setTimeout(() => scene.remove(spark), 100);

            // Chime & golden sparkly particles on collection
            playCoinSound();
            spawnCustomParticles(coin.position, "#f59e0b", 10, 4.0);

            const alive = coinsRef.current.filter((c) => c.visible).length;
            if (alive === 0) {
              gameResultRef.current = "won";
            }
          }
        });
      }

      // Battle Royale toxic boundary storm shrink
      if (stormMeshRef.current) {
        stormRadiusRef.current = Math.max(1.5, stormRadiusRef.current - 0.22 * delta);
        stormMeshRef.current.scale.set(stormRadiusRef.current / 20, 1, stormRadiusRef.current / 20);
        stormMeshRef.current.rotation.y += 0.2 * delta;

        const px = fpsPositionRef.current.x;
        const pz = fpsPositionRef.current.z;
        const distToCenter = Math.sqrt(Math.pow(px - 12, 2) + Math.pow(pz - 12, 2));
        if (distToCenter > stormRadiusRef.current) {
          playerHPRef.current = Math.max(0, playerHPRef.current - 14 * delta);
          if (playerHPRef.current <= 0) {
            gameResultRef.current = "lost";
          }
        }
      }
    };

    const firePlayerWeapon = () => {
      if (gameResultRef.current !== null) return;
      setMuzzleFlash(true);
      setTimeout(() => setMuzzleFlash(false), 80);

      // Play synthesized gunshot sound
      playShootSound();

      const bulletGeo = new THREE.SphereGeometry(0.12, 6, 6);
      const bulletMat = new THREE.MeshBasicMaterial({ color: "#22d3ee" });
      const bullet = new THREE.Mesh(bulletGeo, bulletMat);
      
      const px = fpsPositionRef.current.x;
      const pz = fpsPositionRef.current.z;
      const py = getSurfaceHeightAt(px, pz) + 1.2;
      const rot = fpsRotationRef.current;

      bullet.position.set(px + Math.sin(rot) * 0.5, py, pz + Math.cos(rot) * 0.5);
      scene.add(bullet);

      // Small muzzle flash particle sparkle
      spawnCustomParticles(bullet.position, "#22d3ee", 4, 2.0);

      const bulletVel = new THREE.Vector3(Math.sin(rot), 0.1, Math.cos(rot)).normalize().multiplyScalar(14);
      projectilesRef.current.push({
        mesh: bullet,
        velocity: bulletVel,
        owner: "player",
        lifetime: 3.0
      });
    };

    const buildInstantGlooWall = () => {
      if (glooWallsRef.current <= 0 || gameResultRef.current !== null) return;
      glooWallsRef.current -= 1;
      setGlooWallsCount(glooWallsRef.current);

      // Play synthesized wall spawn chime
      playGlooWallSpawnSound();

      const px = fpsPositionRef.current.x;
      const pz = fpsPositionRef.current.z;
      const rot = fpsRotationRef.current;

      const angles = [-0.3, 0, 0.3];
      angles.forEach((offsetAngle) => {
        const wx = px + Math.sin(rot + offsetAngle) * 2.0;
        const wz = pz + Math.cos(rot + offsetAngle) * 2.0;
        const wy = getSurfaceHeightAt(wx, wz);

        const wallGeo = new THREE.BoxGeometry(0.85, 1.8, 0.85);
        const wallMat = new THREE.MeshPhysicalMaterial({
          color: "#38bdf8",
          transmission: 0.8,
          transparent: true,
          opacity: 0.9,
          emissive: "#0284c7",
          emissiveIntensity: 0.8
        });
        const wallBlock = new THREE.Mesh(wallGeo, wallMat);
        wallBlock.position.set(wx, wy + 0.9, wz);
        scene.add(wallBlock);
        glooWallsMeshListRef.current.push(wallBlock);

        // Spawn ice-block shards particles
        spawnCustomParticles(wallBlock.position, "#38bdf8", 5, 3.0);
      });
    };

    // 2. Camera setup
    const camera = new THREE.PerspectiveCamera(
      60,
      mountRef.current.clientWidth / mountRef.current.clientHeight,
      0.1,
      1000
    );

    // Set initial position based on mode
    if (cameraMode === "orbit") {
      camera.position.set(24, 18, 24);
    } else {
      // First person view position
      const surfaceH = getSurfaceHeightAt(fpsPositionRef.current.x, fpsPositionRef.current.z);
      camera.position.set(fpsPositionRef.current.x, surfaceH + 1.8, fpsPositionRef.current.z);
      const rot = fpsRotationRef.current;
      const pitch = fpsPitchRef.current;
      camera.lookAt(
        fpsPositionRef.current.x + Math.sin(rot) * Math.cos(pitch),
        surfaceH + 1.8 + Math.sin(pitch),
        fpsPositionRef.current.z + Math.cos(rot) * Math.cos(pitch)
      );
    }

    // 3. Renderer setup
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Clear previous canvasses
    mountRef.current.innerHTML = "";
    mountRef.current.appendChild(renderer.domElement);

    // 4. Orbit Controls (only in Orbit mode)
    let controls: OrbitControls | null = null;
    if (cameraMode === "orbit") {
      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.05;
      controls.maxPolarAngle = Math.PI / 2 - 0.05; // Prevent camera going underground
      controls.minDistance = 5;
      controls.maxDistance = 100;
      controls.target.set(GRID_WIDTH / 2, GRID_HEIGHT / 4, GRID_DEPTH / 2);
      controls.update();
    }

    // 5. Lighting Setup (influenced by day-night cycles)
    const isNight = timeOfDay < 5 || timeOfDay > 19;
    const cycleFactor = Math.sin((timeOfDay / 24) * Math.PI); // Peak at 12 (midday)

    const ambientLight = new THREE.AmbientLight(
      isNight ? "#08081a" : world.atmosphere.ambientLight,
      world.atmosphere.ambientIntensity * (0.3 + 0.7 * cycleFactor)
    );
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(
      isNight ? "#5588ff" : world.atmosphere.directionalLight,
      isNight ? 0.3 : world.atmosphere.directionalIntensity * (0.2 + 0.8 * cycleFactor)
    );
    // Position directional sun/moon vector
    const angle = (timeOfDay / 24) * Math.PI * 2;
    const lx = Math.cos(angle) * 35 + GRID_WIDTH / 2;
    const ly = Math.sin(angle) * 30 + GRID_HEIGHT;
    const lz = GRID_DEPTH / 2;
    dirLight.position.set(lx, ly, lz);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 150;
    const d = 30;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);

    // Add a subtle secondary light source (moon or twilight glow)
    const fillLight = new THREE.PointLight(
      isNight ? "#ff00bb" : "#ffeedd",
      isNight ? 0.8 : 0.3,
      30
    );
    fillLight.position.set(GRID_WIDTH / 2, GRID_HEIGHT, GRID_DEPTH / 2);
    scene.add(fillLight);

    // Keep track of mesh and objects in scene for interactions
    const interactiveObjects: THREE.Object3D[] = [];

    // Helper to generate procedural blocks/terrain mesh
    const renderSceneGeometry = () => {
      const grid = gridRef.current;
      if (!grid || !grid.length) return;

      if (renderingMode === "voxels") {
        // Group blocks by color to use InstancedMesh for hyper-fast performance!
        const colorGroups: { [color: string]: { x: number; y: number; z: number }[] } = {};

        for (let x = 0; x < GRID_WIDTH; x++) {
          for (let y = 0; y < GRID_HEIGHT; y++) {
            for (let z = 0; z < GRID_DEPTH; z++) {
              const color = grid[x][y][z];
              if (color) {
                if (!colorGroups[color]) {
                  colorGroups[color] = [];
                }
                colorGroups[color].push({ x, y, z });
              }
            }
          }
        }

        // Shared Geometry
        const blockGeo = new THREE.BoxGeometry(0.98, 0.98, 0.98);

        // Instantiate meshes
        Object.keys(colorGroups).forEach((color) => {
          const positions = colorGroups[color];
          const count = positions.length;

          // Material styling
          const isCustomBlock = color === world.biomes.customBlockType?.color;
          const isWater = color === world.biomes.waterColor;
          const isEmissive = isCustomBlock && world.biomes.customBlockType?.emissive;

          let blockMat: THREE.Material;
          if (isWater) {
            blockMat = new THREE.MeshPhysicalMaterial({
              color: new THREE.Color(color),
              roughness: 0.1,
              metalness: 0.1,
              transmission: 0.6,
              transparent: true,
              opacity: 0.8,
            });
          } else {
            blockMat = new THREE.MeshStandardMaterial({
              color: new THREE.Color(color),
              roughness: 0.8,
              metalness: 0.1,
              emissive: isEmissive ? new THREE.Color(color) : new THREE.Color(0, 0, 0),
              emissiveIntensity: isEmissive ? (isNight ? 1.8 : 0.8) : 0,
            });
          }

          const instancedMesh = new THREE.InstancedMesh(blockGeo, blockMat, count);
          instancedMesh.castShadow = !isWater;
          instancedMesh.receiveShadow = true;

          const dummy = new THREE.Object3D();
          positions.forEach((pos, idx) => {
            dummy.position.set(pos.x + 0.5, pos.y + 0.5, pos.z + 0.5);
            dummy.updateMatrix();
            instancedMesh.setMatrixAt(idx, dummy.matrix);
          });

          instancedMesh.instanceMatrix.needsUpdate = true;
          scene.add(instancedMesh);
          interactiveObjects.push(instancedMesh);
        });

      } else {
        // Low Poly Triangular Heightmap Mode
        // We render a continuous grid where the vertices are pulled by the noise
        const lowPolyGeo = new THREE.BufferGeometry();
        const vertices: number[] = [];
        const colors: number[] = [];
        const indices: number[] = [];

        const tempColor = new THREE.Color();

        // 1. Generate low-poly vertices
        for (let x = 0; x <= GRID_WIDTH; x++) {
          for (let z = 0; z <= GRID_DEPTH; z++) {
            // Sample height
            const sampleX = Math.min(x, GRID_WIDTH - 1);
            const sampleZ = Math.min(z, GRID_DEPTH - 1);
            let y = 0;
            // Scan for surface
            for (let h = GRID_HEIGHT - 1; h >= 0; h--) {
              if (grid[sampleX][h][sampleZ] && grid[sampleX][h][sampleZ] !== world.biomes.waterColor) {
                y = h + 1;
                break;
              }
            }

            // Vertex position
            vertices.push(x, y, z);

            // Determine Vertex Color based on altitude
            let colorStr = world.biomes.grassColor;
            if (y <= world.biomes.sandHeight + 0.5) {
              colorStr = world.biomes.sandColor;
            } else if (y >= world.biomes.snowHeight - 0.5) {
              colorStr = world.biomes.snowColor;
            } else if (y >= world.biomes.stoneHeight - 0.5) {
              colorStr = world.biomes.stoneColor;
            }

            tempColor.set(colorStr);
            colors.push(tempColor.r, tempColor.g, tempColor.b);
          }
        }

        // 2. Build index buffer (two triangles per quad cell)
        const rowLen = GRID_DEPTH + 1;
        for (let x = 0; x < GRID_WIDTH; x++) {
          for (let z = 0; z < GRID_DEPTH; z++) {
            const a = x * rowLen + z;
            const b = x * rowLen + (z + 1);
            const c = (x + 1) * rowLen + z;
            const d = (x + 1) * rowLen + (z + 1);

            // Triangle 1
            indices.push(a, b, c);
            // Triangle 2
            indices.push(b, d, c);
          }
        }

        lowPolyGeo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
        lowPolyGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
        lowPolyGeo.setIndex(indices);
        lowPolyGeo.computeVertexNormals();

        const terrainMat = new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.9,
          flatShading: true,
          metalness: 0.1,
        });

        const terrainMesh = new THREE.Mesh(lowPolyGeo, terrainMat);
        terrainMesh.castShadow = true;
        terrainMesh.receiveShadow = true;
        scene.add(terrainMesh);
        interactiveObjects.push(terrainMesh);

        // Render sleek flat transparent water plane
        const waterGeo = new THREE.PlaneGeometry(GRID_WIDTH, GRID_DEPTH);
        const waterMat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(world.biomes.waterColor),
          roughness: 0.1,
          metalness: 0.1,
          transmission: 0.6,
          transparent: true,
          opacity: 0.75,
          side: THREE.DoubleSide,
        });
        const waterMesh = new THREE.Mesh(waterGeo, waterMat);
        waterMesh.rotation.x = -Math.PI / 2;
        waterMesh.position.set(GRID_WIDTH / 2, world.biomes.waterHeight, GRID_DEPTH / 2);
        scene.add(waterMesh);
      }

      // Add simple wireframe cage outlining the voxel boundary
      const boundaryGeo = new THREE.BoxGeometry(GRID_WIDTH, GRID_HEIGHT, GRID_DEPTH);
      const edges = new THREE.EdgesGeometry(boundaryGeo);
      const boundaryLine = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: isNight ? "#3b0764" : "#cbd5e1", opacity: 0.3, transparent: true })
      );
      boundaryLine.position.set(GRID_WIDTH / 2, GRID_HEIGHT / 2, GRID_DEPTH / 2);
      scene.add(boundaryLine);
    };

    renderSceneGeometry();

    // 6. Highlight selection box for Edit Mode
    const selectionGeo = new THREE.BoxGeometry(1.02, 1.02, 1.02);
    const selectionMat = new THREE.MeshBasicMaterial({
      color: activeTool === "delete" ? "#ff4444" : "#3b82f6",
      wireframe: true,
      transparent: true,
      opacity: 0.8,
    });
    const selectionBox = new THREE.Mesh(selectionGeo, selectionMat);
    selectionBox.visible = false;
    scene.add(selectionBox);

    // 7. Click & Interaction Listeners (Raycaster)
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const handlePointerMove = (event: MouseEvent) => {
      if (cameraMode === "fps") {
        selectionBox.visible = false;
        if (isDraggingRef.current) {
          const deltaX = event.clientX - lastMousePosRef.current.x;
          const deltaY = event.clientY - lastMousePosRef.current.y;
          lastMousePosRef.current = { x: event.clientX, y: event.clientY };

          const sensitivity = 0.0035;
          fpsRotationRef.current += deltaX * sensitivity;
          fpsPitchRef.current = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, fpsPitchRef.current - deltaY * sensitivity));
        }
        return;
      }

      if (activeTool === "view") {
        selectionBox.visible = false;
        return;
      }

      // Calculate mouse coordinates in normalized device space [-1, 1]
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);

      if (renderingMode === "voxels") {
        const intersects = raycaster.intersectObjects(interactiveObjects);
        if (intersects.length > 0) {
          const intersect = intersects[0];
          const instancedMesh = intersect.object as THREE.InstancedMesh;

          // Find specific instance ID
          const instanceId = intersect.instanceId;
          if (instanceId !== undefined) {
            // Get position matrix
            const matrix = new THREE.Matrix4();
            instancedMesh.getMatrixAt(instanceId, matrix);
            const pos = new THREE.Vector3();
            pos.setFromMatrixPosition(matrix);

            // Highlight box position
            const blockX = Math.floor(pos.x);
            const blockY = Math.floor(pos.y);
            const blockZ = Math.floor(pos.z);

            if (activeTool === "add") {
              // Add block to adjacent face
              const normal = intersect.face?.normal;
              if (normal) {
                const targetX = blockX + Math.round(normal.x);
                const targetY = blockY + Math.round(normal.y);
                const targetZ = blockZ + Math.round(normal.z);

                if (
                  targetX >= 0 &&
                  targetX < GRID_WIDTH &&
                  targetY >= 0 &&
                  targetY < GRID_HEIGHT &&
                  targetZ >= 0 &&
                  targetZ < GRID_DEPTH
                ) {
                  selectionBox.position.set(targetX + 0.5, targetY + 0.5, targetZ + 0.5);
                  selectionBox.visible = true;
                  setHoveredBlockCoords({ x: targetX, y: targetY, z: targetZ });
                  if (onBlockHovered) {
                    onBlockHovered(`Add block at X:${targetX} Y:${targetY} Z:${targetZ}`);
                  }
                }
              }
            } else {
              // Delete or Paint tool
              selectionBox.position.set(blockX + 0.5, blockY + 0.5, blockZ + 0.5);
              selectionBox.visible = true;
              setHoveredBlockCoords({ x: blockX, y: blockY, z: blockZ });
              if (onBlockHovered) {
                onBlockHovered(
                  `${activeTool === "delete" ? "Delete" : "Paint"} block at X:${blockX} Y:${blockY} Z:${blockZ}`
                );
              }
            }
          }
        } else {
          selectionBox.visible = false;
          if (onBlockHovered) onBlockHovered(null);
        }
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (cameraMode === "fps") {
        isDraggingRef.current = true;
        lastMousePosRef.current = { x: event.clientX, y: event.clientY };
        return;
      }

      if (activeTool === "view") return;

      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(interactiveObjects);

      if (intersects.length > 0 && renderingMode === "voxels") {
        const intersect = intersects[0];
        const instancedMesh = intersect.object as THREE.InstancedMesh;
        const instanceId = intersect.instanceId;

        if (instanceId !== undefined) {
          const matrix = new THREE.Matrix4();
          instancedMesh.getMatrixAt(instanceId, matrix);
          const pos = new THREE.Vector3();
          pos.setFromMatrixPosition(matrix);

          const blockX = Math.floor(pos.x);
          const blockY = Math.floor(pos.y);
          const blockZ = Math.floor(pos.z);

          if (activeTool === "delete") {
            // Remove block from Local Grid
            gridRef.current[blockX][blockY][blockZ] = null;
            rebuildAndRedraw();
          } else if (activeTool === "paint") {
            // Apply current color selection
            gridRef.current[blockX][blockY][blockZ] = activeColor;
            rebuildAndRedraw();
          } else if (activeTool === "add") {
            const normal = intersect.face?.normal;
            if (normal) {
              const targetX = blockX + Math.round(normal.x);
              const targetY = blockY + Math.round(normal.y);
              const targetZ = blockZ + Math.round(normal.z);

              if (
                targetX >= 0 &&
                targetX < GRID_WIDTH &&
                targetY >= 0 &&
                targetY < GRID_HEIGHT &&
                targetZ >= 0 &&
                targetZ < GRID_DEPTH
              ) {
                gridRef.current[targetX][targetY][targetZ] = activeColor;
                rebuildAndRedraw();
              }
            }
          }
        }
      }
    };

    // Fast scene update when modifying blocks
    const rebuildAndRedraw = () => {
      // Clear current meshes
      while (interactiveObjects.length > 0) {
        const obj = interactiveObjects.pop();
        if (obj) scene.remove(obj);
      }
      renderSceneGeometry();
      triggerGridModifiedCallback();
    };

    renderer.domElement.addEventListener("mousemove", handlePointerMove);
    renderer.domElement.addEventListener("mousedown", handlePointerDown);

    // 8. Animation & Movement Loop (First Person walking and Orbit damping)
    let animationId: number;
    let lastTime = performance.now();

    const animate = () => {
      animationId = requestAnimationFrame(animate);

      const time = performance.now();
      const delta = Math.min(0.05, (time - lastTime) / 1000); // clamp lag spikes
      lastTime = time;

      // Sync refs
      isPlayingRef.current = isPlaying;

      if (isPlaying) {
        if (!gameplayInitialized) {
          gameplayInitialized = true;
          initGameplay();
        }

        // Run general gameplay loop
        updateGameplay(delta);

        const modeLower = world.gameMode.toLowerCase();

        if (modeLower.includes("race") || modeLower.includes("speed")) {
          // --- RACING CAR CONTROLLER MATRIX ---
          if (carMeshRef.current) {
            const car = carMeshRef.current;
            
            // Get terrain at current car position
            const terrain = getTerrainTypeAt(car.position.x, car.position.z);
            let grip = 4.5;       // lateral alignment force (tire grip)
            let maxSpeed = 12.0;
            let accelRate = 18.0;
            let drag = 0.8;       // rolling resistance drag

            switch (terrain) {
              case "water":
                grip = 0.5; maxSpeed = 4.0; accelRate = 6.0; drag = 2.5; break;
              case "snow":
                grip = 0.8; maxSpeed = 10.0; accelRate = 10.0; drag = 0.6; break;
              case "sand":
                grip = 1.8; maxSpeed = 9.0; accelRate = 12.0; drag = 1.2; break;
              case "stone":
                grip = 3.5; maxSpeed = 11.5; accelRate = 16.0; drag = 0.9; break;
              case "grass":
              default:
                grip = 4.5; maxSpeed = 12.0; accelRate = 18.0; drag = 0.8; break;
            }

            // If drifting (Space pressed)
            let isDrifting = false;
            if (keysPressed.current[" "] && carVelocityRef.current.length() > 2.0) {
              isDrifting = true;
              grip = grip * 0.15; // Lose tire grip
              driftScoreRef.current += Math.round(carVelocityRef.current.length() * 0.8);
              
              // Play synthesized screech sound
              playDriftScreech();

              // Spawn drift particles depending on the terrain color
              const particleColor = terrain === "sand" ? "#fbbf24" : terrain === "snow" ? "#ffffff" : terrain === "water" ? "#38bdf8" : "#f3a4ff";
              spawnCustomParticles(car.position, particleColor, 3, 3.5);
            }

            // 1. Steering
            const turnRate = isDrifting ? 4.5 : 3.0; // tighter turning slide
            if (keysPressed.current["a"] || keysPressed.current["arrowleft"]) {
              carHeadingRef.current += turnRate * delta;
            }
            if (keysPressed.current["d"] || keysPressed.current["arrowright"]) {
              carHeadingRef.current -= turnRate * delta;
            }

            // 2. Resolve forward heading direction vector
            const headingDir = new THREE.Vector3(Math.sin(carHeadingRef.current), 0, Math.cos(carHeadingRef.current)).normalize();

            // 3. Apply engine force/brakes
            if (keysPressed.current["w"] || keysPressed.current["arrowup"]) {
              carVelocityRef.current.addScaledVector(headingDir, accelRate * delta);
              // Play rev engine sound based on speed ratio
              playEngineRevSound(carVelocityRef.current.length() / maxSpeed);
            } else if (keysPressed.current["s"] || keysPressed.current["arrowdown"]) {
              carVelocityRef.current.addScaledVector(headingDir, -accelRate * 1.2 * delta);
            }

            // Limit speed to maxSpeed
            const currentSpeed = carVelocityRef.current.length();
            if (currentSpeed > maxSpeed) {
              carVelocityRef.current.setLength(maxSpeed);
            }

            // Apply standard drag / friction
            carVelocityRef.current.multiplyScalar(1.0 - drag * delta);

            // 4. Resolve lateral slip / grip forces
            const forwardSpeed = carVelocityRef.current.dot(headingDir);
            const sideDir = new THREE.Vector3(-headingDir.z, 0, headingDir.x).normalize();
            const sideSpeed = carVelocityRef.current.dot(sideDir);

            // Dampen side-slip velocity based on tire grip
            const newSideSpeed = sideSpeed * Math.exp(-grip * delta);
            
            // Re-assemble velocity vector
            carVelocityRef.current.copy(headingDir).multiplyScalar(forwardSpeed).addScaledVector(sideDir, newSideSpeed);

            // Sync speed val state for speedometers
            activeRaceSpeedRef.current = carVelocityRef.current.length() * (forwardSpeed >= 0 ? 1 : -1);

            // Move vehicle mesh
            let newX = car.position.x + carVelocityRef.current.x * delta;
            let newZ = car.position.z + carVelocityRef.current.z * delta;

            newX = Math.max(0.6, Math.min(GRID_WIDTH - 0.6, newX));
            newZ = Math.max(0.6, Math.min(GRID_DEPTH - 0.6, newZ));

            const surfaceY = getSurfaceHeightAt(newX, newZ);
            car.position.set(newX, surfaceY + 0.1, newZ);
            car.rotation.y = carHeadingRef.current;

            // Checkpoint Ring Collection
            if (checkPointsRef.current.length > 0) {
              const activeIdx = activeCheckPointIdxRef.current;
              if (activeIdx < checkPointsRef.current.length) {
                const ring = checkPointsRef.current[activeIdx];
                if (car.position.distanceTo(ring.position) < 2.0) {
                  activeCheckPointIdxRef.current += 1;
                  playCoinSound();
                  spawnCustomParticles(ring.position, "#10b981", 12, 4.0);
                  ring.visible = false;

                  if (activeCheckPointIdxRef.current >= checkPointsRef.current.length) {
                    gameResultRef.current = "won";
                  } else {
                    const nextRing = checkPointsRef.current[activeCheckPointIdxRef.current];
                    if (nextRing && nextRing.material) {
                      (nextRing.material as THREE.MeshStandardMaterial).color.set("#10b981");
                      (nextRing.material as THREE.MeshStandardMaterial).emissive.set("#10b981");
                    }
                  }
                }
              }
            }

            // Lock camera behind car looking forward
            const camBackOffset = 4.2;
            const camHeightOffset = 2.2;
            const cx = newX - Math.sin(carHeadingRef.current) * camBackOffset;
            const cz = newZ - Math.cos(carHeadingRef.current) * camBackOffset;
            
            camera.position.set(cx, surfaceY + camHeightOffset, cz);
            camera.lookAt(newX, surfaceY + 0.6, newZ);

            // Keep coordinate state for indicators
            fpsPositionRef.current = { x: newX, z: newZ };
          }
        } else {
          // --- FPS / SOCCER / PLATFORMER JUMPING WALKER (Acceleration-based physics) ---
          const rotateSpeed = 2.5 * delta;
          let rot = fpsRotationRef.current;

          if (keysPressed.current["q"] || keysPressed.current["arrowleft"]) rot -= rotateSpeed;
          if (keysPressed.current["e"] || keysPressed.current["arrowright"]) rot += rotateSpeed;
          fpsRotationRef.current = rot;

          // Acceleration & friction constants
          const accel = 45.0;
          const friction = 35.0;
          const airAccel = 18.0;
          const airFriction = 5.0;
          const maxSpeed = 7.5;
          const airMaxSpeed = 7.0;

          // Compute input direction
          let inputX = 0, inputZ = 0;
          if (keysPressed.current["w"] || keysPressed.current["arrowup"]) { inputX += Math.sin(rot); inputZ += Math.cos(rot); }
          if (keysPressed.current["s"] || keysPressed.current["arrowdown"]) { inputX -= Math.sin(rot); inputZ -= Math.cos(rot); }
          if (keysPressed.current["a"]) { inputX -= Math.sin(rot + Math.PI / 2); inputZ -= Math.cos(rot + Math.PI / 2); }
          if (keysPressed.current["d"]) { inputX += Math.sin(rot + Math.PI / 2); inputZ += Math.cos(rot + Math.PI / 2); }
          const len = Math.sqrt(inputX * inputX + inputZ * inputZ);
          if (len > 0) { inputX /= len; inputZ /= len; }

          const grounded = isGroundedRef.current;
          const curAccel = grounded ? accel : airAccel;
          const curFriction = grounded ? friction : airFriction;
          const curMaxSpeed = grounded ? maxSpeed : airMaxSpeed;

          // Apply acceleration
          velocityXRef.current += inputX * curAccel * delta;
          velocityZRef.current += inputZ * curAccel * delta;

          // Apply friction (when no input) or deceleration
          if (len === 0) {
            const speed = Math.sqrt(velocityXRef.current ** 2 + velocityZRef.current ** 2);
            if (speed > 0) {
              const frictionAmount = curFriction * delta;
              const newSpeed = Math.max(0, speed - frictionAmount);
              const scale = newSpeed / speed;
              velocityXRef.current *= scale;
              velocityZRef.current *= scale;
            }
          }

          // Clamp to max speed
          const currentSpeed = Math.sqrt(velocityXRef.current ** 2 + velocityZRef.current ** 2);
          if (currentSpeed > curMaxSpeed) {
            const scale = curMaxSpeed / currentSpeed;
            velocityXRef.current *= scale;
            velocityZRef.current *= scale;
          }

          // Coyote time & jump buffer
          coyoteTimerRef.current = grounded ? 0.08 : Math.max(0, coyoteTimerRef.current - delta);
          jumpBufferTimerRef.current = Math.max(0, jumpBufferTimerRef.current - delta);

          const jumpDown = keysPressed.current[" "];
          if (jumpDown && !jumpHeldRef.current) {
            jumpPressedRef.current = true;
            jumpBufferTimerRef.current = 0.1;
          }
          jumpHeldRef.current = jumpDown;

          // Jump with coyote time and jump buffer
          let vertVel = verticalVelocityRef.current;
          const canJump = coyoteTimerRef.current > 0 && jumpBufferTimerRef.current > 0;
          if (canJump) {
            vertVel = 6.2;
            coyoteTimerRef.current = 0;
            jumpBufferTimerRef.current = 0;
            isGroundedRef.current = false;
          }

          // Variable jump height - holding jump extends upward velocity
          if (vertVel > 0 && keysPressed.current[" "] && vertVel > 1.0) {
            vertVel += 8.0 * delta;
          }

          // Gravity
          vertVel -= 15.0 * delta;
          verticalVelocityRef.current = vertVel;

          let newX = fpsPositionRef.current.x + velocityXRef.current * delta;
          let newZ = fpsPositionRef.current.z + velocityZRef.current * delta;

          newX = Math.max(0.5, Math.min(GRID_WIDTH - 0.5, newX));
          newZ = Math.max(0.5, Math.min(GRID_DEPTH - 0.5, newZ));

          fpsPositionRef.current = { x: newX, z: newZ };

          const baseGroundY = getSurfaceHeightAt(newX, newZ);
          let currentY = playerYRef.current + vertVel * delta;

          if (currentY <= baseGroundY) {
            currentY = baseGroundY;
            verticalVelocityRef.current = 0;
            isGroundedRef.current = true;
            jumpHeldRef.current = false;
          }
          playerYRef.current = currentY;

          if (playerMeshRef.current) {
            playerMeshRef.current.position.set(newX, currentY, newZ);
            playerMeshRef.current.rotation.y = rot;
            playerMeshRef.current.visible = (cameraMode === "orbit");
          }

          if (cameraMode === "orbit") {
            const camDist = 9.5;
            const camHeight = 6.5;
            const cx = newX - Math.sin(rot) * camDist;
            const cz = newZ - Math.cos(rot) * camDist;
            const camY = Math.max(currentY + camHeight, getSurfaceHeightAt(cx, cz) + 1.2);
            camera.position.set(cx, camY, cz);
            camera.lookAt(newX, currentY + 1.0, newZ);
          } else {
            camera.position.set(newX, currentY + 1.8, newZ);
            const pitch = fpsPitchRef.current;
            camera.lookAt(
              newX + Math.sin(rot) * Math.cos(pitch),
              currentY + 1.8 + Math.sin(pitch),
              newZ + Math.cos(rot) * Math.cos(pitch)
            );
          }

          // Build Gloo Wall with Key 'G'
          if (keysPressed.current["g"] && glooWallsRef.current > 0) {
            keysPressed.current["g"] = false;
            buildInstantGlooWall();
          }

          // Soccer Ball Interaction (Kick)
          if (ballMeshRef.current) {
            const ballPos = ballMeshRef.current.position;
            const pPos = new THREE.Vector3(newX, currentY, newZ);
            if (pPos.distanceTo(ballPos) < 1.1) {
              const push = new THREE.Vector3().subVectors(ballPos, pPos).normalize();
              push.y = 0.35;
              ballVelocityRef.current.copy(push).multiplyScalar(8.2);
              playKickSound();
              spawnCustomParticles(ballPos, "#10b981", 6, 3.0, false);
            }
          }
        }
      } else {
        // --- NON-PLAY EDITOR MODE ---
        if (gameplayInitialized) {
          gameplayInitialized = false;
          clearGameplayMeshes();
        }

        if (cameraMode === "fps") {
          const rotateSpeed = 2.5 * delta;
          let rot = fpsRotationRef.current;

          if (keysPressed.current["q"] || keysPressed.current["arrowleft"]) rot -= rotateSpeed;
          if (keysPressed.current["e"] || keysPressed.current["arrowright"]) rot += rotateSpeed;
          fpsRotationRef.current = rot;

          const editorAccel = 40.0;
          const editorFriction = 30.0;
          const editorMaxSpeed = 8.0;

          let inputX = 0, inputZ = 0;
          if (keysPressed.current["w"] || keysPressed.current["arrowup"]) { inputX += Math.sin(rot); inputZ += Math.cos(rot); }
          if (keysPressed.current["s"] || keysPressed.current["arrowdown"]) { inputX -= Math.sin(rot); inputZ -= Math.cos(rot); }
          if (keysPressed.current["a"]) { inputX -= Math.sin(rot + Math.PI / 2); inputZ -= Math.cos(rot + Math.PI / 2); }
          if (keysPressed.current["d"]) { inputX += Math.sin(rot + Math.PI / 2); inputZ += Math.cos(rot + Math.PI / 2); }
          const elen = Math.sqrt(inputX * inputX + inputZ * inputZ);
          if (elen > 0) { inputX /= elen; inputZ /= elen; }

          velocityXRef.current += inputX * editorAccel * delta;
          velocityZRef.current += inputZ * editorAccel * delta;

          if (elen === 0) {
            const spd = Math.sqrt(velocityXRef.current ** 2 + velocityZRef.current ** 2);
            if (spd > 0) {
              const ns = Math.max(0, spd - editorFriction * delta);
              const s = ns / spd;
              velocityXRef.current *= s;
              velocityZRef.current *= s;
            }
          }

          const espd = Math.sqrt(velocityXRef.current ** 2 + velocityZRef.current ** 2);
          if (espd > editorMaxSpeed) {
            const s = editorMaxSpeed / espd;
            velocityXRef.current *= s;
            velocityZRef.current *= s;
          }

          let newX = fpsPositionRef.current.x + velocityXRef.current * delta;
          let newZ = fpsPositionRef.current.z + velocityZRef.current * delta;

          newX = Math.max(0.5, Math.min(GRID_WIDTH - 0.5, newX));
          newZ = Math.max(0.5, Math.min(GRID_DEPTH - 0.5, newZ));

          fpsPositionRef.current = { x: newX, z: newZ };

          const surfaceY = getSurfaceHeightAt(newX, newZ);
          camera.position.set(newX, surfaceY + 1.8, newZ);

          const pitch = fpsPitchRef.current;
          camera.lookAt(
            newX + Math.sin(rot) * Math.cos(pitch),
            surfaceY + 1.8 + Math.sin(pitch),
            newZ + Math.cos(rot) * Math.cos(pitch)
          );
        }
      }

      if (controls && !isPlayingRef.current) {
        controls.update();
      }

      renderer.render(scene, camera);
    };

    animate();

    // Resize Observer
    const handleResize = () => {
      if (!mountRef.current) return;
      camera.aspect = mountRef.current.clientWidth / mountRef.current.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
    };
    window.addEventListener("resize", handleResize);

    // Cleanups
    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener("resize", handleResize);
      if (renderer.domElement) {
        renderer.domElement.removeEventListener("mousemove", handlePointerMove);
        renderer.domElement.removeEventListener("mousedown", handlePointerDown);
      }
      if (mountRef.current) mountRef.current.innerHTML = "";
    };
  }, [world, renderingMode, cameraMode, activeTool, activeColor, timeOfDay, isPlaying]);

  // Handle keyboard event captures for First-Person movement
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // If user is typing in an input or textarea, don't capture game movement keys
      if (
        document.activeElement &&
        (document.activeElement.tagName === "INPUT" ||
         document.activeElement.tagName === "TEXTAREA" ||
         document.activeElement.getAttribute("contenteditable") === "true")
      ) {
        return;
      }

      const k = e.key.toLowerCase();
      const code = e.code;

      // Mark the key and code as pressed
      keysPressed.current[k] = true;
      keysPressed.current[code] = true;

      // Map physical keyboard codes to virtual keys for layout-independent behavior
      if (code === "KeyW") keysPressed.current["w"] = true;
      if (code === "KeyS") keysPressed.current["s"] = true;
      if (code === "KeyA") keysPressed.current["a"] = true;
      if (code === "KeyD") keysPressed.current["d"] = true;
      if (code === "KeyQ") keysPressed.current["q"] = true;
      if (code === "KeyE") keysPressed.current["e"] = true;
      if (code === "KeyG") keysPressed.current["g"] = true;
      if (code === "Space") keysPressed.current[" "] = true;
      if (code === "ArrowUp") keysPressed.current["arrowup"] = true;
      if (code === "ArrowDown") keysPressed.current["arrowdown"] = true;
      if (code === "ArrowLeft") keysPressed.current["arrowleft"] = true;
      if (code === "ArrowRight") keysPressed.current["arrowright"] = true;

      // Prevent scrolling the page with arrows/space etc when inside the canvas frame
      if (
        ["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "w", "s", "a", "d"].includes(k) ||
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "KeyW", "KeyS", "KeyA", "KeyD"].includes(code)
      ) {
        e.preventDefault();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const code = e.code;

      keysPressed.current[k] = false;
      keysPressed.current[code] = false;

      // Map physical keyboard codes to virtual keys for release
      if (code === "KeyW") keysPressed.current["w"] = false;
      if (code === "KeyS") keysPressed.current["s"] = false;
      if (code === "KeyA") keysPressed.current["a"] = false;
      if (code === "KeyD") keysPressed.current["d"] = false;
      if (code === "KeyQ") keysPressed.current["q"] = false;
      if (code === "KeyE") keysPressed.current["e"] = false;
      if (code === "KeyG") keysPressed.current["g"] = false;
      if (code === "Space") keysPressed.current[" "] = false;
      if (code === "ArrowUp") keysPressed.current["arrowup"] = false;
      if (code === "ArrowDown") keysPressed.current["arrowdown"] = false;
      if (code === "ArrowLeft") keysPressed.current["arrowleft"] = false;
      if (code === "ArrowRight") keysPressed.current["arrowright"] = false;
    };

    const focusWindow = () => {
      window.focus();
    };

    const handleMouseUp = () => {
      isDraggingRef.current = false;
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("mouseup", handleMouseUp);
    // Automatically focus the window when the user interacts with the container
    if (mountRef.current) {
      mountRef.current.addEventListener("mousedown", focusWindow);
    }

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("mouseup", handleMouseUp);
      if (mountRef.current) {
        mountRef.current.removeEventListener("mousedown", focusWindow);
      }
    };
  }, []);

  // Calculate highest solid block height at a coordinate
  const getSurfaceHeightAt = (x: number, z: number): number => {
    const grid = gridRef.current;
    if (!grid || !grid.length) return 0;

    const blockX = Math.max(0, Math.min(GRID_WIDTH - 1, Math.floor(x)));
    const blockZ = Math.max(0, Math.min(GRID_DEPTH - 1, Math.floor(z)));

    for (let y = GRID_HEIGHT - 1; y >= 0; y--) {
      const color = grid[blockX][y][blockZ];
      // Ground surfaces (exclude air and transparent sky cloud layers)
      if (color && color !== world.biomes.waterColor) {
        return y + 1;
      }
    }
    // Default water height or base height
    return world.biomes.waterHeight;
  };

  return (
    <div className="relative w-full h-full rounded-2xl overflow-hidden bg-black flex flex-col">
      <div className="relative flex-1 min-h-0 w-full h-full">
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {muzzleFlash && (
          <div className="absolute inset-0 bg-cyan-400/8 pointer-events-none transition-opacity duration-75 mix-blend-screen z-10" />
        )}

        <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
          {!isPlaying ? (
            <button
              onClick={() => setIsPlaying(true)}
              className="group relative flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-[10px] font-bold uppercase tracking-wider shadow-lg hover:shadow-emerald-500/25 hover:scale-[1.03] active:scale-95 transition-all duration-200 cursor-pointer pointer-events-auto border border-emerald-400/20 overflow-hidden"
            >
              <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
              <Gamepad2 className="w-4 h-4 relative z-10" />
              <span className="relative z-10">Play Mode</span>
            </button>
          ) : (
            <button
              onClick={() => setIsPlaying(false)}
              className="group relative flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white rounded-xl text-[10px] font-bold uppercase tracking-wider shadow-lg hover:shadow-rose-500/25 hover:scale-[1.03] active:scale-95 transition-all duration-200 cursor-pointer pointer-events-auto border border-rose-400/20 overflow-hidden"
            >
              <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
              <RotateCcw className="w-4 h-4 relative z-10" />
              <span className="relative z-10">Exit Play</span>
            </button>
          )}
        </div>

        {isPlaying && !gameResult && (world.gameMode.toLowerCase().includes("battle") || world.gameMode.toLowerCase().includes("shooter")) && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
            <div className="relative">
              <div className="w-1 h-1 bg-cyan-400 rounded-full shadow-[0_0_6px_rgba(34,211,238,0.8)]" />
              <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-px h-[5px] bg-cyan-400/60" />
              <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 w-px h-[5px] bg-cyan-400/60" />
              <div className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-[5px] h-px bg-cyan-400/60" />
              <div className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-[5px] h-px bg-cyan-400/60" />
            </div>
          </div>
        )}

        {isPlaying && !gameResult && (
          <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-3 z-10 font-mono">
            <div className="flex justify-between items-start w-full gap-2">
              <div className="space-y-2 pointer-events-auto">
                <div className="backdrop-blur-xl bg-black/60 px-3 py-2 rounded-xl border border-white/10 shadow-xl flex items-center gap-2.5">
                  {world.gameMode.toLowerCase().includes("soccer") ? (
                    <>
                      <Trophy className="w-5 h-5 text-yellow-400" />
                      <div>
                        <p className="text-[9px] text-neutral-400 uppercase tracking-wider">Score</p>
                        <p className="text-sm font-black text-white"><span className="text-yellow-400">{playerScore}</span> / 3</p>
                      </div>
                    </>
                  ) : world.gameMode.toLowerCase().includes("race") ? (
                    <>
                      <Target className="w-5 h-5 text-emerald-400" />
                      <div>
                        <p className="text-[9px] text-neutral-400 uppercase tracking-wider">Checkpoints</p>
                        <p className="text-sm font-black text-white"><span className="text-emerald-400">{5 - remainingBots}</span> / 5</p>
                      </div>
                    </>
                  ) : world.gameMode.toLowerCase().includes("platform") ? (
                    <>
                      <Coins className="w-5 h-5 text-amber-400" />
                      <div>
                        <p className="text-[9px] text-neutral-400 uppercase tracking-wider">Coins</p>
                        <p className="text-sm font-black text-white"><span className="text-amber-400">{playerScore / 10}</span> / 12</p>
                      </div>
                    </>
                  ) : (
                    <>
                      <Swords className="w-5 h-5 text-rose-500" />
                      <div>
                        <p className="text-[9px] text-neutral-400 uppercase tracking-wider">Enemies</p>
                        <p className="text-sm font-black text-white"><span className="text-rose-500">{remainingBots}</span> left</p>
                      </div>
                    </>
                  )}
                </div>

                {world.gameMode.toLowerCase().includes("battle") && (
                  <div className="backdrop-blur-xl bg-violet-950/40 px-3 py-1.5 rounded-lg border border-violet-500/20 text-violet-300 text-[9px] flex items-center gap-2 shadow-xl">
                    <Shield className="w-3 h-3 text-violet-400" />
                    <span>Safe Zone Shrinking! Press G for Gloo Wall</span>
                  </div>
                )}
              </div>

              <div className="backdrop-blur-xl bg-black/60 px-4 py-1.5 rounded-xl border border-white/10 shadow-xl flex flex-col items-center pointer-events-auto">
                <span className="text-[8px] text-neutral-500 uppercase font-bold tracking-widest">Time</span>
                <span className={`text-lg font-black tracking-wider ${matchTime < 15 ? "text-red-500" : "text-white"}`}>
                  {Math.floor(matchTime / 60)}:{(matchTime % 60).toString().padStart(2, "0")}
                </span>
              </div>

              <div className="backdrop-blur-xl bg-black/60 px-3 py-2 rounded-xl border border-white/10 shadow-xl text-right pointer-events-auto">
                <p className="text-[9px] text-neutral-500 uppercase tracking-wider">Score</p>
                <p className="text-sm font-black text-white flex items-center gap-1.5 justify-end mt-0.5">
                  <Sparkles className="w-3.5 h-3.5 text-yellow-400" />
                  <span className="text-yellow-400">{playerScore}</span>
                </p>
              </div>
            </div>

            <div className="flex justify-between items-end w-full gap-2">
              <div className="backdrop-blur-xl bg-black/60 p-3 rounded-xl border border-white/10 shadow-xl pointer-events-auto space-y-2 max-w-[220px]">
                <div className="flex justify-between items-center text-[10px]">
                  <span className="font-bold text-neutral-300 tracking-wide">HEALTH</span>
                  <span className="font-bold text-white font-mono">{Math.round(playerHP)}%</span>
                </div>
                <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden border border-white/5">
                  <div
                    className={`h-full transition-all duration-150 rounded-full ${playerHP > 50 ? "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.4)]" : "bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.4)]"}`}
                    style={{ width: `${playerHP}%` }}
                  />
                </div>

                {world.gameMode.toLowerCase().includes("battle") && (
                  <div className="pt-1.5 flex items-center justify-between border-t border-white/5 mt-1">
                    <button
                      onClick={() => { keysPressed.current["g"] = true; }}
                      className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 bg-cyan-600/80 hover:bg-cyan-500 active:scale-95 text-white text-[9px] font-bold rounded-lg transition-all duration-200 cursor-pointer"
                    >
                      <Shield className="w-3 h-3 text-cyan-200" />
                      <span>Wall ({glooWallsCount})</span>
                    </button>
                  </div>
                )}
              </div>

              {world.gameMode.toLowerCase().includes("race") && (
                <div className="backdrop-blur-xl bg-black/60 p-3 rounded-xl border border-white/10 shadow-xl flex gap-4 pointer-events-auto text-center">
                  <div>
                    <p className="text-[8px] text-neutral-500 font-bold uppercase tracking-wider">Speed</p>
                    <p className="text-lg font-extrabold text-cyan-400 font-mono mt-0.5">{speedVal} <span className="text-[8px] text-neutral-500">km/h</span></p>
                    <div className="w-full bg-white/5 h-1 rounded-full mt-1 overflow-hidden" style={{ width: 64 }}>
                      <div className="h-full bg-cyan-400 transition-all duration-150" style={{ width: `${Math.min(100, (speedVal / 120) * 100)}%` }} />
                    </div>
                  </div>
                  <div className="border-l border-white/5" />
                  <div>
                    <p className="text-[8px] text-neutral-500 font-bold uppercase tracking-wider">Drift</p>
                    <p className="text-lg font-extrabold text-pink-500 font-mono mt-0.5">{driftScore} <span className="text-[8px] text-neutral-500">XP</span></p>
                  </div>
                </div>
              )}

              <div className="backdrop-blur-xl bg-black/60 p-2.5 rounded-xl border border-white/10 shadow-xl text-[8px] text-neutral-500 max-w-[180px] pointer-events-auto">
                <span className="text-white font-bold uppercase tracking-widest text-emerald-400 text-[7px]">Controls</span>
                <ul className="mt-1 space-y-0.5 font-mono">
                  <li><span className="text-white font-bold">W/A/S/D</span>: Move</li>
                  {world.gameMode.toLowerCase().includes("race") ? (
                    <li><span className="text-white font-bold">SPACE</span>: Drift</li>
                  ) : (
                    <li><span className="text-white font-bold">SPACE</span>: Jump</li>
                  )}
                  {world.gameMode.toLowerCase().includes("battle") && (
                    <li><span className="text-white font-bold">Click/G</span>: Shoot/Wall</li>
                  )}
                </ul>
              </div>
            </div>
          </div>
        )}

        {gameResult && (
          <div className="absolute inset-0 bg-black/80 backdrop-blur-xl z-30 flex flex-col items-center justify-center p-6 text-center pointer-events-auto">
            <div className={`w-20 h-20 rounded-full flex items-center justify-center text-4xl mb-4 ${gameResult === "won" ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30" : "bg-rose-500/10 text-rose-400 border border-rose-500/30"}`}>
              {gameResult === "won" ? "🏆" : "☠️"}
            </div>

            <h2 className="text-2xl font-display font-black uppercase tracking-widest text-white mt-2">
              {gameResult === "won" ? (
                <span className="text-gradient bg-gradient-to-r from-emerald-400 to-teal-400">VICTORY</span>
              ) : (
                <span className="text-gradient bg-gradient-to-r from-rose-500 to-red-500">ELIMINATED</span>
              )}
            </h2>

            <p className="text-xs text-neutral-500 mt-2 max-w-sm">
              {gameResult === "won"
                ? "Congratulations! You triumphed in this procedural match."
                : "You were defeated by the environment or enemy bots."}
            </p>

            <div className="bg-white/5 px-5 py-3 rounded-xl border border-white/10 mt-6 min-w-[200px]">
              <p className="text-[9px] text-neutral-500 uppercase tracking-wider">Score</p>
              <p className="text-xl font-extrabold text-yellow-400 mt-1 font-mono">{playerScore} pts</p>
              {world.gameMode.toLowerCase().includes("race") && (
                <p className="text-[9px] text-pink-400 mt-1">Drift: +{driftScore} XP</p>
              )}
            </div>

            <button
              onClick={() => { setIsPlaying(false); setTimeout(() => setIsPlaying(true), 150); }}
              className="mt-8 group relative flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-bold text-xs uppercase rounded-xl shadow-lg hover:shadow-violet-500/25 hover:scale-[1.03] active:scale-95 transition-all duration-200 cursor-pointer border border-violet-400/20 overflow-hidden"
            >
              <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
              <RotateCcw className="w-4 h-4 relative z-10" />
              <span className="relative z-10">Restart Match</span>
            </button>
          </div>
        )}

        <div className="absolute top-4 left-4 z-10 flex flex-col gap-2 pointer-events-none">
          <div className="backdrop-blur-xl bg-black/60 px-3 py-2 rounded-xl border border-white/10 pointer-events-auto shadow-xl">
            <h4 className="text-[10px] font-bold text-neutral-200 uppercase tracking-wider flex items-center gap-1.5 font-display">
              <Compass className="w-3 h-3 text-cyan-400" />
              Viewport
            </h4>
            <p className="text-[9px] text-neutral-500 mt-1 font-mono">
              Renderer: <span className="text-white font-semibold">{renderingMode === "voxels" ? "Voxel" : "Low-Poly"}</span>
            </p>
            <p className="text-[9px] text-neutral-500 font-mono">
              Seed: <span className="text-cyan-400 font-semibold">#{world.seed}</span>
            </p>
            <p className="text-[9px] text-neutral-500 font-mono">
              Time: <span className="text-yellow-400 font-semibold">{timeOfDay}:00</span>
            </p>
          </div>

          {!isPlaying && cameraMode === "fps" && (
            <div className="backdrop-blur-xl bg-black/60 px-3 py-2 rounded-xl border border-emerald-500/20 text-emerald-400 text-[9px] font-mono pointer-events-auto flex items-center gap-2 shadow-xl">
              <Move className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <div>
                <p className="font-bold uppercase text-[8px] text-emerald-300 tracking-wider">FPV Active</p>
                <p className="text-neutral-400 text-[8px] mt-0.5">WASD walk &middot; Q/E turn</p>
              </div>
            </div>
          )}
        </div>

        {!isPlaying && activeTool !== "view" && renderingMode === "voxels" && (
          <div className="absolute bottom-4 left-4 z-10 backdrop-blur-xl bg-black/60 px-3 py-2 rounded-xl border border-blue-500/20 text-neutral-400 text-[9px] pointer-events-auto flex items-center gap-2 shadow-xl">
            <Info className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <div className="leading-tight">
              <span className="font-semibold text-white uppercase text-[8px] text-blue-400 tracking-wider">Edit</span>
              <p className="text-[8px] mt-0.5 text-neutral-500">
                {activeTool === "add" && "Click a block face to add"}
                {activeTool === "delete" && "Click a block to remove"}
                {activeTool === "paint" && "Click a block to recolor"}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
