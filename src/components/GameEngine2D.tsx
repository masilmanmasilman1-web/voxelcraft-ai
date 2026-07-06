import React, { useEffect, useRef, useState, useCallback } from "react";
import { AnyGameConfig, GameEntity2D, PlatformerLevel, TopdownLevel, PuzzleMazeLevel, BreakoutConfig, PongConfig, SnakeConfig, FlappyBirdConfig, SpaceShooterConfig } from "../types";

interface GameEngine2DProps {
  gameConfig: AnyGameConfig;
  canvasWidth: number;
  canvasHeight: number;
  onScoreChange?: (score: number) => void;
  onGameOver?: (won: boolean) => void;
}

export default function GameEngine2D({ gameConfig, canvasWidth, canvasHeight, onScoreChange, onGameOver }: GameEngine2DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<number>(0);
  const keysRef = useRef<Set<string>>(new Set());
  const scoreRef = useRef(0);
  const gameOverRef = useRef(false);
  const gameWonRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const keys = keysRef.current;
    let score = 0;
    let gameOver = false;
    let gameWon = false;
    let lastTime = performance.now();

    const handleKeyDown = (e: KeyboardEvent) => { keys.add(e.key.toLowerCase()); e.preventDefault(); };
    const handleKeyUp = (e: KeyboardEvent) => { keys.delete(e.key.toLowerCase()); };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    const type = gameConfig.type;

    // === PLATFORMER ===
    if (type === "platformer" && "level" in gameConfig) {
      const lvl = gameConfig.level as PlatformerLevel;
      const tile = lvl.tileSize || 32;
      let px = lvl.playerStart.x;
      let py = lvl.playerStart.y;
      let pvx = 0, pvy = 0;
      let onGround = false;
      let coins: { x: number; y: number; collected: boolean }[] = lvl.coins.map(c => ({ x: c.x, y: c.y, collected: false }));
      let enemies: { x: number; y: number; w: number; h: number; dir: number }[] = lvl.enemies.map(e => ({ x: e.x, y: e.y, w: e.width || tile, h: e.height || tile, dir: 1 }));

      const loop = (dt: number) => {
        ctx.clearRect(0, 0, canvasWidth, canvasHeight);
        ctx.fillStyle = lvl.background;
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);

        const accel = 600, friction = 800, maxSpeed = 300, jumpForce = lvl.jumpForce || -450, gravity = lvl.gravity || 1200;

        if (keys.has("a") || keys.has("arrowleft")) pvx -= accel * dt;
        else if (keys.has("d") || keys.has("arrowright")) pvx += accel * dt;
        else {
          if (pvx > 0) pvx = Math.max(0, pvx - friction * dt);
          else pvx = Math.min(0, pvx + friction * dt);
        }
        pvx = Math.max(-maxSpeed, Math.min(maxSpeed, pvx));

        if ((keys.has("w") || keys.has("arrowup") || keys.has(" ")) && onGround) {
          pvy = jumpForce;
          onGround = false;
        }

        pvy += gravity * dt;
        px += pvx * dt;
        py += pvy * dt;

        onGround = false;
        const platforms = [...lvl.platforms, ...lvl.enemies];
        for (const p of platforms) {
          const rx = p.x, ry = p.y, rw = p.width || tile, rh = p.height || tile;
          if (px + tile > rx && px < rx + rw && py + tile > ry && py < ry + rh) {
            const overlapBottom = (py + tile) - ry;
            const overlapTop = (ry + rh) - py;
            const overlapLeft = (px + tile) - rx;
            const overlapRight = (rx + rw) - px;
            const minOverlap = Math.min(overlapBottom, overlapTop, overlapLeft, overlapRight);
            if (minOverlap === overlapBottom && pvy >= 0) { py = ry - tile; pvy = 0; onGround = true; }
            else if (minOverlap === overlapTop && pvy <= 0) { py = ry + rh; pvy = 0; }
            else if (minOverlap === overlapLeft) { px = rx - tile; }
            else if (minOverlap === overlapRight) { px = rx + rw; }
          }
        }

        if (py > canvasHeight) { gameOver = true; }

        // Draw platforms
        for (const p of lvl.platforms) {
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x, p.y, p.width || tile, p.height || tile);
          ctx.strokeStyle = "rgba(255,255,255,0.1)";
          ctx.strokeRect(p.x, p.y, p.width || tile, p.height || tile);
        }

        // Draw enemies
        for (const e of enemies) {
          e.x += e.dir * 60 * dt;
          if (e.x < 0 || e.x + e.w > canvasWidth) e.dir *= -1;
          ctx.fillStyle = "#ef4444";
          ctx.fillRect(e.x, e.y, e.w, e.h);
          if (px + tile > e.x && px < e.x + e.w && py + tile > e.y && py < e.y + e.h) gameOver = true;
        }

        // Draw coins
        for (const c of coins) {
          if (!c.collected) {
            ctx.fillStyle = "#fbbf24";
            ctx.beginPath();
            ctx.arc(c.x + tile / 2, c.y + tile / 2, tile / 3, 0, Math.PI * 2);
            ctx.fill();
            if (px + tile > c.x && px < c.x + tile && py + tile > c.y && py < c.y + tile) {
              c.collected = true;
              score += 10;
              scoreRef.current = score;
              onScoreChange?.(score);
            }
          }
        }

        // Draw exit
        ctx.fillStyle = "#22c55e";
        ctx.fillRect(lvl.exit.x, lvl.exit.y, tile, tile);
        if (px + tile > lvl.exit.x && px < lvl.exit.x + tile && py + tile > lvl.exit.y && py < lvl.exit.y + tile) {
          if (coins.every(c => c.collected)) { gameWon = true; gameOver = true; }
        }

        // Draw player
        ctx.fillStyle = "#3b82f6";
        ctx.fillRect(px, py, tile, tile);

        if (gameOver) {
          onGameOver?.(gameWon);
          gameOverRef.current = true;
          gameWonRef.current = gameWon;
          return;
        }
        animRef.current = requestAnimationFrame((t) => loop((t - lastTime) / 1000));
        lastTime = performance.now();
      };
      animRef.current = requestAnimationFrame((t) => { lastTime = t; loop(0.016); });
    }

    // === TOP-DOWN SHOOTER ===
    else if (type === "topdown_shooter" && "level" in gameConfig) {
      const lvl = gameConfig.level as TopdownLevel;
      const tile = lvl.tileSize || 32;
      let px = lvl.playerStart.x, py = lvl.playerStart.y;
      let bullets: { x: number; y: number; vx: number; vy: number }[] = [];
      let enemies: { x: number; y: number; hp: number }[] = lvl.enemies.map(e => ({ x: e.x, y: e.y, hp: e.health || 1 }));

      const loop = (dt: number) => {
        ctx.clearRect(0, 0, canvasWidth, canvasHeight);
        ctx.fillStyle = lvl.background;
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);

        const speed = 200;
        let dx = 0, dy = 0;
        if (keys.has("w") || keys.has("arrowup")) dy = -1;
        if (keys.has("s") || keys.has("arrowdown")) dy = 1;
        if (keys.has("a") || keys.has("arrowleft")) dx = -1;
        if (keys.has("d") || keys.has("arrowright")) dx = 1;
        if (dx && dy) { dx *= 0.707; dy *= 0.707; }
        px += dx * speed * dt;
        py += dy * speed * dt;
        px = Math.max(tile / 2, Math.min(canvasWidth - tile / 2, px));
        py = Math.max(tile / 2, Math.min(canvasHeight - tile / 2, py));

        if (keys.has(" ") || keys.has("f")) {
          keys.delete(" "); keys.delete("f");
          bullets.push({ x: px, y: py, vx: dx || 1, vy: dy || 0 });
        }

        for (const b of bullets) {
          b.x += b.vx * 400 * dt;
          b.y += b.vy * 400 * dt;
        }
        bullets = bullets.filter(b => b.x > 0 && b.x < canvasWidth && b.y > 0 && b.y < canvasHeight);

        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          for (let j = enemies.length - 1; j >= 0; j--) {
            const e = enemies[j];
            if (Math.abs(b.x - e.x) < tile && Math.abs(b.y - e.y) < tile) {
              e.hp--;
              bullets.splice(i, 1);
              if (e.hp <= 0) { enemies.splice(j, 1); score += 100; scoreRef.current = score; onScoreChange?.(score); }
              break;
            }
          }
        }

        for (const e of enemies) {
          const edx = px - e.x, edy = py - e.y;
          const dist = Math.sqrt(edx * edx + edy * edy);
          if (dist > 0) { e.x += (edx / dist) * 80 * dt; e.y += (edy / dist) * 80 * dt; }
          ctx.fillStyle = "#ef4444";
          ctx.fillRect(e.x - tile / 2, e.y - tile / 2, tile, tile);
          if (Math.abs(e.x - px) < tile / 2 && Math.abs(e.y - py) < tile / 2) { gameOver = true; }
        }

        for (const b of bullets) { ctx.fillStyle = "#fbbf24"; ctx.fillRect(b.x - 3, b.y - 3, 6, 6); }
        ctx.fillStyle = "#3b82f6";
        ctx.fillRect(px - tile / 2, py - tile / 2, tile, tile);

        if (enemies.length === 0) { gameWon = true; gameOver = true; }
        if (gameOver) { onGameOver?.(gameWon); gameOverRef.current = true; gameWonRef.current = gameWon; return; }
        animRef.current = requestAnimationFrame((t) => loop((t - lastTime) / 1000));
        lastTime = performance.now();
      };
      animRef.current = requestAnimationFrame((t) => { lastTime = t; loop(0.016); });
    }

    // === BREAKOUT ===
    else if (type === "breakout" && "config" in gameConfig) {
      const cfg = gameConfig.config as BreakoutConfig;
      const pw = cfg.paddleWidth || 100, ph = 14;
      let px2 = canvasWidth / 2 - pw / 2;
      let bx = canvasWidth / 2, by = canvasHeight - 40, bvx = 250, bvy = -250;
      const br = cfg.brickRows || 5, bc = cfg.brickCols || 8;
      const bw = canvasWidth / bc, bh = 24;
      const bricks: boolean[][] = Array.from({ length: br }, () => Array(bc).fill(true));

      const loop = (dt: number) => {
        ctx.clearRect(0, 0, canvasWidth, canvasHeight);
        ctx.fillStyle = cfg.background;
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);

        const speed = cfg.paddleSpeed || 500;
        if (keys.has("a") || keys.has("arrowleft")) px2 -= speed * dt;
        if (keys.has("d") || keys.has("arrowright")) px2 += speed * dt;
        px2 = Math.max(0, Math.min(canvasWidth - pw, px2));

        bx += bvx * dt;
        by += bvy * dt;

        if (bx < 0 || bx > canvasWidth) bvx *= -1;
        if (by < 0) bvy *= -1;
        if (by > canvasHeight) { gameOver = true; }

        if (by + 10 > canvasHeight - ph - 6 && bx > px2 && bx < px2 + pw) {
          bvy = -Math.abs(bvy);
          bvx += (bx - (px2 + pw / 2)) * 2;
          by = canvasHeight - ph - 10;
        }

        for (let r = 0; r < br; r++) {
          for (let c = 0; c < bc; c++) {
            if (bricks[r][c]) {
              const cx = c * bw, cy = r * bh + 40;
              ctx.fillStyle = cfg.brickColors[r % cfg.brickColors.length] || "#a78bfa";
              ctx.fillRect(cx + 1, cy + 1, bw - 2, bh - 2);
              if (bx > cx && bx < cx + bw && by > cy && by < cy + bh) {
                bricks[r][c] = false;
                bvy *= -1;
                score += 10;
                scoreRef.current = score;
                onScoreChange?.(score);
              }
            }
          }
        }

        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(px2, canvasHeight - ph - 2, pw, ph);
        ctx.fillStyle = "#fb923c";
        ctx.beginPath();
        ctx.arc(bx, by, 8, 0, Math.PI * 2);
        ctx.fill();

        if (bricks.every(row => row.every(b => !b))) { gameWon = true; gameOver = true; }
        if (gameOver) { onGameOver?.(gameWon); gameOverRef.current = true; gameWonRef.current = gameWon; return; }
        animRef.current = requestAnimationFrame((t) => loop((t - lastTime) / 1000));
        lastTime = performance.now();
      };
      animRef.current = requestAnimationFrame((t) => { lastTime = t; loop(0.016); });
    }

    // === PONG ===
    else if (type === "pong" && "config" in gameConfig) {
      const cfg = gameConfig.config as PongConfig;
      const ph = cfg.paddleHeight || 100, pw = 12;
      let p1y = canvasHeight / 2 - ph / 2, p2y = canvasHeight / 2 - ph / 2;
      let bx2 = canvasWidth / 2, by2 = canvasHeight / 2, bvx2 = cfg.ballSpeed || 300, bvy2 = (cfg.ballSpeed || 300) * 0.3;
      let p1score = 0, p2score = 0;
      const winningScore = cfg.winningScore || 5;

      const loop = (dt: number) => {
        ctx.clearRect(0, 0, canvasWidth, canvasHeight);
        ctx.fillStyle = cfg.background;
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);

        const speed = cfg.paddleSpeed || 400;
        if (keys.has("w") || keys.has("arrowup")) p1y -= speed * dt;
        if (keys.has("s") || keys.has("arrowdown")) p1y += speed * dt;
        p1y = Math.max(0, Math.min(canvasHeight - ph, p1y));

        const aiSpeed = cfg.aiDifficulty === "hard" ? speed * 0.8 : cfg.aiDifficulty === "medium" ? speed * 0.55 : speed * 0.35;
        const targetY = by2 - ph / 2 + Math.sin(performance.now() * 0.003) * 40;
        if (p2y + ph / 2 < targetY) p2y += aiSpeed * dt;
        else p2y -= aiSpeed * dt;
        p2y = Math.max(0, Math.min(canvasHeight - ph, p2y));

        bx2 += bvx2 * dt;
        by2 += bvy2 * dt;
        if (by2 < 0 || by2 > canvasHeight) bvy2 *= -1;

        if (bx2 - 8 < pw && by2 > p1y && by2 < p1y + ph) { bvx2 = Math.abs(bvx2); bx2 = pw + 8; bvx2 *= 1.05; }
        if (bx2 + 8 > canvasWidth - pw && by2 > p2y && by2 < p2y + ph) { bvx2 = -Math.abs(bvx2); bx2 = canvasWidth - pw - 8; bvx2 *= 1.05; }

        if (bx2 < 0) { p2score++; bx2 = canvasWidth / 2; by2 = canvasHeight / 2; bvx2 = (cfg.ballSpeed || 300) * (Math.random() > 0.5 ? 1 : -1); bvy2 = (cfg.ballSpeed || 300) * 0.3; }
        if (bx2 > canvasWidth) { p1score++; bx2 = canvasWidth / 2; by2 = canvasHeight / 2; bvx2 = (cfg.ballSpeed || 300) * (Math.random() > 0.5 ? 1 : -1); bvy2 = (cfg.ballSpeed || 300) * 0.3; }

        if (p1score >= winningScore || p2score >= winningScore) { gameWon = p1score >= winningScore; gameOver = true; }

        ctx.fillStyle = cfg.paddleColor || "#f8fafc";
        ctx.fillRect(0, p1y, pw, ph);
        ctx.fillRect(canvasWidth - pw, p2y, pw, ph);
        ctx.fillStyle = cfg.ballColor || "#f8fafc";
        ctx.beginPath();
        ctx.arc(bx2, by2, 8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(255,255,255,0.3)";
        ctx.font = "16px monospace";
        ctx.textAlign = "center";
        ctx.fillText(`${p1score}  |  ${p2score}`, canvasWidth / 2, 30);

        if (gameOver) { onGameOver?.(gameWon); gameOverRef.current = true; gameWonRef.current = gameWon; return; }
        animRef.current = requestAnimationFrame((t) => loop((t - lastTime) / 1000));
        lastTime = performance.now();
      };
      animRef.current = requestAnimationFrame((t) => { lastTime = t; loop(0.016); });
    }

    // === SNAKE ===
    else if (type === "snake" && "config" in gameConfig) {
      const cfg = gameConfig.config as SnakeConfig;
      const gs = cfg.gridSize || 20;
      const cols = Math.floor(canvasWidth / gs);
      const rows = Math.floor(canvasHeight / gs);
      let snake: { x: number; y: number }[] = Array.from({ length: cfg.initialLength || 3 }, (_, i) => ({ x: Math.floor(cols / 2) - i, y: Math.floor(rows / 2) }));
      let dir = { x: 1, y: 0 };
      let nextDir = { x: 1, y: 0 };
      let food = { x: Math.floor(Math.random() * cols), y: Math.floor(Math.random() * rows) };
      let speed = cfg.speed || 8;
      let timer = 0;

      const loop = (dt: number) => {
        timer += dt;
        if (timer < 1 / speed) { animRef.current = requestAnimationFrame((t) => loop((t - lastTime) / 1000)); lastTime = performance.now(); return; }
        timer = 0;

        dir = { ...nextDir };
        if (keys.has("w") || keys.has("arrowup")) { if (dir.y === 0) nextDir = { x: 0, y: -1 }; }
        if (keys.has("s") || keys.has("arrowdown")) { if (dir.y === 0) nextDir = { x: 0, y: 1 }; }
        if (keys.has("a") || keys.has("arrowleft")) { if (dir.x === 0) nextDir = { x: -1, y: 0 }; }
        if (keys.has("d") || keys.has("arrowright")) { if (dir.x === 0) nextDir = { x: 1, y: 0 }; }

        const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
        if (head.x < 0 || head.x >= cols || head.y < 0 || head.y >= rows || snake.some(s => s.x === head.x && s.y === head.y)) { gameOver = true; }
        else {
          snake.unshift(head);
          if (head.x === food.x && head.y === food.y) {
            score += 10;
            scoreRef.current = score;
            onScoreChange?.(score);
            food = { x: Math.floor(Math.random() * cols), y: Math.floor(Math.random() * rows) };
            while (snake.some(s => s.x === food.x && s.y === food.y)) {
              food = { x: Math.floor(Math.random() * cols), y: Math.floor(Math.random() * rows) };
            }
          } else { snake.pop(); }
        }

        ctx.fillStyle = cfg.background;
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);
        ctx.fillStyle = cfg.foodColor || "#ef4444";
        ctx.fillRect(food.x * gs, food.y * gs, gs, gs);
        for (const s of snake) {
          ctx.fillStyle = s === snake[0] ? (cfg.snakeColor || "#22c55e") : (cfg.snakeColor || "#16a34a");
          ctx.fillRect(s.x * gs, s.y * gs, gs - 1, gs - 1);
        }

        if (gameOver) { onGameOver?.(false); gameOverRef.current = true; return; }
        animRef.current = requestAnimationFrame((t) => loop((t - lastTime) / 1000));
        lastTime = performance.now();
      };
      animRef.current = requestAnimationFrame((t) => { lastTime = t; loop(0.016); });
    }

    // === FLAPPY BIRD ===
    else if (type === "flappy_bird" && "config" in gameConfig) {
      const cfg = gameConfig.config as FlappyBirdConfig;
      let birdY = canvasHeight / 2, birdVY = 0;
      let pipes: { x: number; gapY: number; scored: boolean }[] = [];
      let pipeTimer = 0;
      const gravity = cfg.gravity || 800;
      const jumpForce = cfg.jumpForce || -350;
      const pipeGap = cfg.pipeGap || 150;
      const pipeW = cfg.pipeWidth || 60;
      const pipeS = cfg.pipeSpeed || 200;

      const loop = (dt: number) => {
        ctx.clearRect(0, 0, canvasWidth, canvasHeight);
        ctx.fillStyle = cfg.background;
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);

        if (keys.has(" ") || keys.has("w") || keys.has("arrowup")) { birdVY = jumpForce; keys.delete(" "); keys.delete("w"); keys.delete("arrowup"); }
        birdVY += gravity * dt;
        birdY += birdVY * dt;
        if (birdY < 0 || birdY > canvasHeight) { gameOver = true; }

        pipeTimer += dt;
        if (pipeTimer > 1.5) {
          pipeTimer = 0;
          const gapY = 80 + Math.random() * (canvasHeight - pipeGap - 160);
          pipes.push({ x: canvasWidth, gapY, scored: false });
        }

        for (const p of pipes) {
          p.x -= pipeS * dt;
          ctx.fillStyle = cfg.pipeColor || "#22c55e";
          ctx.fillRect(p.x, 0, pipeW, p.gapY);
          ctx.fillRect(p.x, p.gapY + pipeGap, pipeW, canvasHeight - p.gapY - pipeGap);
          if (p.x + pipeW > canvasWidth / 2 - 15 && p.x < canvasWidth / 2 + 15 && (birdY < p.gapY || birdY > p.gapY + pipeGap)) { gameOver = true; }
          if (!p.scored && p.x + pipeW < canvasWidth / 2) { p.scored = true; score++; scoreRef.current = score; onScoreChange?.(score); }
        }
        pipes = pipes.filter(p => p.x + pipeW > 0);

        ctx.fillStyle = cfg.birdColor || "#fbbf24";
        ctx.beginPath();
        ctx.arc(canvasWidth / 2, birdY, 15, 0, Math.PI * 2);
        ctx.fill();

        if (gameOver) { onGameOver?.(false); gameOverRef.current = true; return; }
        animRef.current = requestAnimationFrame((t) => loop((t - lastTime) / 1000));
        lastTime = performance.now();
      };
      animRef.current = requestAnimationFrame((t) => { lastTime = t; loop(0.016); });
    }

    // === SPACE SHOOTER ===
    else if (type === "space_shooter" && "config" in gameConfig) {
      const cfg = gameConfig.config as SpaceShooterConfig;
      let px3 = canvasWidth / 2, py3 = canvasHeight - 50;
      let bullets2: { x: number; y: number }[] = [];
      let enemies2: { x: number; y: number }[] = [];
      let spawnTimer = 0;

      const loop = (dt: number) => {
        ctx.clearRect(0, 0, canvasWidth, canvasHeight);
        ctx.fillStyle = cfg.background;
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);

        const speed = cfg.playerSpeed || 300;
        if (keys.has("a") || keys.has("arrowleft")) px3 -= speed * dt;
        if (keys.has("d") || keys.has("arrowright")) px3 += speed * dt;
        if (keys.has("w") || keys.has("arrowup")) py3 -= speed * dt;
        if (keys.has("s") || keys.has("arrowdown")) py3 += speed * dt;
        px3 = Math.max(20, Math.min(canvasWidth - 20, px3));
        py3 = Math.max(20, Math.min(canvasHeight - 20, py3));

        if (keys.has(" ") || keys.has("f")) {
          if (!(keys as any)._spaceCooldown) {
            (keys as any)._spaceCooldown = true;
            bullets2.push({ x: px3, y: py3 });
            setTimeout(() => { (keys as any)._spaceCooldown = false; }, 200);
          }
        }

        for (const b of bullets2) b.y -= (cfg.bulletSpeed || 600) * dt;
        bullets2 = bullets2.filter(b => b.y > 0);

        spawnTimer += dt;
        if (spawnTimer > (1 / (cfg.spawnRate || 1.5))) {
          spawnTimer = 0;
          enemies2.push({ x: 20 + Math.random() * (canvasWidth - 40), y: -20 });
        }

        for (const e of enemies2) e.y += (cfg.enemySpeed || 150) * dt;
        enemies2 = enemies2.filter(e => e.y < canvasHeight + 20);

        for (let i = bullets2.length - 1; i >= 0; i--) {
          const b = bullets2[i];
          for (let j = enemies2.length - 1; j >= 0; j--) {
            const e = enemies2[j];
            if (Math.abs(b.x - e.x) < 20 && Math.abs(b.y - e.y) < 20) {
              bullets2.splice(i, 1);
              enemies2.splice(j, 1);
              score += 10;
              scoreRef.current = score;
              onScoreChange?.(score);
              break;
            }
          }
        }

        for (const e of enemies2) {
          ctx.fillStyle = cfg.enemyColor || "#ef4444";
          ctx.beginPath();
          ctx.moveTo(e.x, e.y + 15);
          ctx.lineTo(e.x - 12, e.y - 10);
          ctx.lineTo(e.x + 12, e.y - 10);
          ctx.fill();
          if (Math.abs(e.x - px3) < 20 && Math.abs(e.y - py3) < 20) { gameOver = true; }
        }

        for (const b of bullets2) { ctx.fillStyle = cfg.bulletColor || "#fbbf24"; ctx.fillRect(b.x - 3, b.y - 8, 6, 16); }
        ctx.fillStyle = cfg.playerColor || "#3b82f6";
        ctx.beginPath();
        ctx.moveTo(px3, py3 - 18);
        ctx.lineTo(px3 - 14, py3 + 12);
        ctx.lineTo(px3 + 14, py3 + 12);
        ctx.fill();

        if (gameOver) { onGameOver?.(false); gameOverRef.current = true; return; }
        animRef.current = requestAnimationFrame((t) => loop((t - lastTime) / 1000));
        lastTime = performance.now();
      };
      animRef.current = requestAnimationFrame((t) => { lastTime = t; loop(0.016); });
    }

    // === FALLBACK for other types ===
    else {
      ctx.fillStyle = "#1a1a2e";
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
      ctx.fillStyle = "#a78bfa";
      ctx.font = "18px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`Game: ${type}`, canvasWidth / 2, canvasHeight / 2 - 10);
      ctx.font = "12px monospace";
      ctx.fillStyle = "#64748b";
      ctx.fillText("AI-generated game content loading...", canvasWidth / 2, canvasHeight / 2 + 20);
    }

    return () => {
      cancelAnimationFrame(animRef.current);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [gameConfig, canvasWidth, canvasHeight, onScoreChange, onGameOver]);

  return (
    <canvas
      ref={canvasRef}
      width={canvasWidth}
      height={canvasHeight}
      className="w-full h-full rounded-lg"
      style={{ imageRendering: "pixelated" }}
    />
  );
}
