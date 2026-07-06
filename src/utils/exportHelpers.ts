import { WorldConfig } from "../types";

export const generateHTMLBundle = (world: WorldConfig): string => {
  return `<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>VoxelCraft AI - ${world.name}</title>
    <style>
        body { margin: 0; padding: 0; overflow: hidden; background-color: ${world.atmosphere.skyColor}; font-family: system-ui, sans-serif; }
        #canvas-container { width: 100vw; height: 100vh; }
        #hud {
            position: absolute; top: 20px; left: 20px;
            color: #fff; background: rgba(10, 10, 20, 0.85);
            padding: 20px; border-radius: 16px;
            border: 1px solid rgba(255,255,255,0.1);
            backdrop-filter: blur(8px);
            pointer-events: none;
            max-width: 320px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.5);
        }
        h3 { margin: 0 0 5px 0; font-size: 18px; color: #00f3ff; font-weight: 800; letter-spacing: -0.025em; }
        p { margin: 0; font-size: 13px; opacity: 0.8; line-height: 1.4; }
        .badge {
            display: inline-block;
            background: rgba(0, 243, 255, 0.15);
            color: #00f3ff;
            padding: 2px 8px;
            border-radius: 6px;
            font-size: 10px;
            font-weight: bold;
            margin-top: 8px;
        }
    </style>
    <!-- Three.js & OrbitControls from CDN -->
    <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>
</head>
<body>
    <div id="hud">
        <h3>${world.name}</h3>
        <p>${world.description}</p>
        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          <span class="badge">Seed: #${world.seed}</span>
          <span class="badge">Style: ${world.terrain.type}</span>
          <span class="badge">Mode: ${world.gameMode}</span>
        </div>
    </div>
    <div id="canvas-container"></div>

    <script>
        class SeededRandom {
            constructor(seed) { this.seed = seed; }
            next() {
                const x = Math.sin(this.seed++) * 10000;
                return x - Math.floor(x);
            }
        }

        class SeededNoise2D {
            constructor(seed) {
                const rand = new SeededRandom(seed);
                this.permutation = [];
                for (let i = 0; i < 256; i++) {
                    this.permutation.push(Math.floor(rand.next() * 256));
                }
                this.permutation = [...this.permutation, ...this.permutation];
            }
            fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
            lerp(t, a, b) { return a + t * (b - a); }
            noise(x, y) {
                const X = Math.floor(x) & 255;
                const Y = Math.floor(y) & 255;
                const xf = x - Math.floor(x);
                const yf = y - Math.floor(y);
                const u = this.fade(xf);
                const v = this.fade(yf);
                const aa = this.permutation[this.permutation[X] + Y];
                const ab = this.permutation[this.permutation[X] + Y + 1];
                const ba = this.permutation[this.permutation[X + 1] + Y];
                const bb = this.permutation[this.permutation[X + 1] + Y + 1];
                const valA = this.lerp(v, aa, ab) / 255;
                const valB = this.lerp(v, ba, bb) / 255;
                return this.lerp(u, valA, valB);
            }
            fbm(x, y, octaves = 3) {
                let value = 0, amplitude = 1.0, frequency = 1.0, maxValue = 0;
                for (let i = 0; i < octaves; i++) {
                    value += this.noise(x * frequency, y * frequency) * amplitude;
                    maxValue += amplitude;
                    amplitude *= 0.5;
                    frequency *= 2.0;
                }
                return value / maxValue;
            }
        }

        const worldConfig = ${JSON.stringify(world, null, 2)};

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(worldConfig.atmosphere.skyColor);
        scene.fog = new THREE.FogExp2(worldConfig.atmosphere.fogColor, worldConfig.atmosphere.fogDensity);

        const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
        camera.position.set(24, 18, 24);

        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.shadowMap.enabled = true;
        document.getElementById('canvas-container').appendChild(renderer.domElement);

        const controls = new THREE.OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.target.set(12, 4, 12);

        const ambient = new THREE.AmbientLight(worldConfig.atmosphere.ambientLight, worldConfig.atmosphere.ambientIntensity);
        scene.add(ambient);

        const sun = new THREE.DirectionalLight(worldConfig.atmosphere.directionalLight, worldConfig.atmosphere.directionalIntensity);
        sun.position.set(worldConfig.atmosphere.lightPosition[0], worldConfig.atmosphere.lightPosition[1], worldConfig.atmosphere.lightPosition[2]);
        sun.castShadow = true;
        scene.add(sun);

        const width = 24, height = 16, depth = 24;
        const noise = new SeededNoise2D(worldConfig.seed);
        const rand = new SeededRandom(worldConfig.seed);

        const terrain = worldConfig.terrain;
        const biomes = worldConfig.biomes;

        const blockGeo = new THREE.BoxGeometry(0.98, 0.98, 0.98);
        const colorGroups = {};

        for (let x = 0; x < width; x++) {
            for (let z = 0; z < depth; z++) {
                let nx = x * terrain.frequency;
                let nz = z * terrain.frequency;
                let rNoise = noise.fbm(nx, nz, terrain.octaves);

                if (terrain.type === 'islands') {
                    const dx = (x - width/2) / (width/2);
                    const dz = (z - depth/2) / (depth/2);
                    const dist = Math.sqrt(dx*dx + dz*dz);
                    rNoise *= Math.max(0, 1 - dist * 1.3);
                } else if (terrain.type === 'canyon') {
                    rNoise = Math.pow(Math.abs(rNoise - 0.5) * 2, 1.5);
                }

                const surfH = Math.min(height - 1, Math.max(1, Math.floor(rNoise * terrain.amplitude + terrain.baseHeight)));

                for (let y = 0; y < height; y++) {
                    let color = null;
                    if (y <= surfH) {
                        color = biomes.grassColor;
                        if (y <= biomes.sandHeight) color = biomes.sandColor;
                        else if (y >= biomes.snowHeight) color = biomes.snowColor;
                        else if (y >= biomes.stoneHeight) color = biomes.stoneColor;

                        if (biomes.customBlockType && y >= biomes.customBlockType.heightRange[0] && y <= biomes.customBlockType.heightRange[1]) {
                            if (rand.next() < 0.08) color = biomes.customBlockType.color;
                        }
                    } else if (y <= biomes.waterHeight) {
                        color = biomes.waterColor;
                    }

                    if (color) {
                        if (!colorGroups[color]) colorGroups[color] = [];
                        colorGroups[color].push({x, y, z});
                    }
                }
            }
        }

        Object.keys(colorGroups).forEach(color => {
            const positions = colorGroups[color];
            const mat = new THREE.MeshStandardMaterial({
                color: new THREE.Color(color),
                roughness: 0.8,
                metalness: 0.1,
                transparent: color === biomes.waterColor,
                opacity: color === biomes.waterColor ? 0.8 : 1.0
            });
            const mesh = new THREE.InstancedMesh(blockGeo, mat, positions.length);
            mesh.castShadow = color !== biomes.waterColor;
            mesh.receiveShadow = true;

            const dummy = new THREE.Object3D();
            positions.forEach((p, i) => {
                dummy.position.set(p.x + 0.5, p.y + 0.5, p.z + 0.5);
                dummy.updateMatrix();
                mesh.setMatrixAt(i, dummy.matrix);
            });
            scene.add(mesh);
        });

        function animate() {
            requestAnimationFrame(animate);
            controls.update();
            renderer.render(scene, camera);
        }
        animate();

        window.addEventListener('resize', () => {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
        });
    </script>
</body>
</html>`;
};

export const downloadFileHelper = (content: string, filename: string, contentType: string) => {
  const blob = new Blob([content], { type: contentType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};
