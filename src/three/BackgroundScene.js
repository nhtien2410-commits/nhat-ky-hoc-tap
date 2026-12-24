import * as THREE from 'three';
import {
  createGlowParticleTexture,
  THEME_PALETTES,
  prefersReducedMotion,
} from './webglUtils';

/**
 * Upgraded Energetic PBR 3D Ambient Background Scene
 * Renders peripheral glossy 3D rings, capsules, gems, and luminous bokeh particles
 * with dynamic studio lighting that smoothly shifts hue across Diary, Vocab, and Tasks tabs.
 */
export class BackgroundScene {
  constructor(canvas, theme = 'light', activeTab = 'diary') {
    this.canvas = canvas;
    this.currentTheme = theme;
    this.currentTab = activeTab;
    this.isReducedMotion = prefersReducedMotion();
    this.isPaused = false;
    this.animationFrameId = null;
    this.lastFrameTime = 0;

    this.mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
    this.isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.geometries = [];

    this.init();
  }

  init() {
    this.scene = new THREE.Scene();

    const aspect = window.innerWidth / window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(48, aspect, 0.1, 100);
    this.camera.position.set(0, 0, 15.5);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'default',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    // Soft studio lights for crisp 3D depth on floating shapes
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x0f172a, 1.1);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    this.keyLight.position.set(8, 10, 10);
    this.scene.add(this.keyLight);

    this.accentLight = new THREE.PointLight(0x14b8a6, 2.2, 40);
    this.accentLight.position.set(-10, 5, 6);
    this.scene.add(this.accentLight);

    this.createFloatingShapes();
    this.createFloatingParticles();
    this.applyTabAndThemePalette();

    this.bindEvents();
    this.startTime = performance.now();
    this.animate();
  }

  createFloatingShapes() {
    this.shapesGroup = new THREE.Group();
    this.shapes = [];

    const count = window.innerWidth < 768 ? 5 : 9;
    this.geometries = [
      new THREE.TorusGeometry(0.95, 0.28, 16, 36),
      new THREE.IcosahedronGeometry(0.92, 0),
      new THREE.CapsuleGeometry(0.45, 0.72, 10, 18),
      new THREE.OctahedronGeometry(0.95, 0),
    ];

    for (let i = 0; i < count; i += 1) {
      const geom = this.geometries[i % this.geometries.length];
      const isWire = i % 3 === 2;

      const mat = new THREE.MeshStandardMaterial({
        color: 0x14b8a6,
        emissive: 0x14b8a6,
        emissiveIntensity: 0.18,
        roughness: 0.26,
        metalness: 0.16,
        transparent: true,
        opacity: isWire ? 0.32 : 0.42,
        wireframe: isWire,
      });

      const mesh = new THREE.Mesh(geom, mat);

      // Keep peripheral along left/right margins so central content cards stay clean
      const side = i % 2 === 0 ? 1 : -1;
      const posX = side * (9.2 + ((i * 1.9) % 5.2));
      const posY = ((i % 5) - 2) * 3.6;
      const posZ = -2.2 + (i % 3) * 1.4;

      mesh.position.set(posX, posY, posZ);
      mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );

      this.shapes.push({
        mesh,
        isWire,
        rotSpeedX: (Math.random() - 0.5) * 0.008,
        rotSpeedY: (Math.random() - 0.5) * 0.01,
        floatSpeed: 0.35 + Math.random() * 0.35,
        floatOffset: Math.random() * Math.PI * 2,
        initialY: mesh.position.y,
      });

      this.shapesGroup.add(mesh);
    }

    this.scene.add(this.shapesGroup);
  }

  createFloatingParticles() {
    const textureCanvas = createGlowParticleTexture();
    this.particleTexture = new THREE.CanvasTexture(textureCanvas);

    const particleCount = window.innerWidth < 768 ? 24 : 48;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);

    const palette = [
      new THREE.Color(0x14b8a6),
      new THREE.Color(0x38bdf8),
      new THREE.Color(0x8b5cf6),
      new THREE.Color(0xf59e0b),
    ];

    for (let i = 0; i < particleCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 34;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 24;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 10;

      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.particleMaterial = new THREE.PointsMaterial({
      size: 2.3,
      map: this.particleTexture,
      transparent: true,
      opacity: this.currentTheme === 'dark' ? 0.72 : 0.4,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.particles = new THREE.Points(geometry, this.particleMaterial);
    this.scene.add(this.particles);
  }

  setTheme(theme) {
    this.currentTheme = theme;
    this.applyTabAndThemePalette();
  }

  setActiveTab(tab) {
    this.currentTab = tab;
    this.applyTabAndThemePalette();
  }

  applyTabAndThemePalette() {
    const basePalette = THEME_PALETTES[this.currentTheme] || THEME_PALETTES.light;
    const isDark = this.currentTheme === 'dark';

    const tabPalettes = {
      diary: isDark
        ? [0x10b981, 0x0ea5e9, 0xf59e0b, 0x8b5cf6]
        : [0x10b981, 0x38bdf8, 0xfbbf24, 0xa78bfa],
      vocab: isDark
        ? [0x14b8a6, 0x06b6d4, 0x8b5cf6, 0xf59e0b]
        : [0x0d9488, 0x38bdf8, 0x8b5cf6, 0xfbbf24],
      tasks: isDark
        ? [0x3b82f6, 0x10b981, 0x8b5cf6, 0xf43f5e]
        : [0x60a5fa, 0x34d399, 0xa78bfa, 0xfb7185],
    };

    const crystalColors = tabPalettes[this.currentTab] || basePalette.crystals;

    if (this.accentLight) {
      this.accentLight.color.setHex(crystalColors[0]);
      this.accentLight.intensity = isDark ? 2.4 : 1.4;
    }

    if (this.particleMaterial) {
      this.particleMaterial.opacity = isDark ? 0.76 : 0.34;
    }

    if (this.shapes) {
      this.shapes.forEach((item, idx) => {
        const mat = item.mesh.material;
        const colorHex = crystalColors[idx % crystalColors.length];
        mat.color.setHex(colorHex);
        mat.emissive.setHex(colorHex);
        mat.emissiveIntensity = isDark ? 0.28 : 0.1;
        mat.opacity = isDark
          ? item.isWire
            ? 0.34
            : 0.46
          : item.isWire
            ? 0.18
            : 0.24;
      });
    }
  }

  bindEvents() {
    this.onMouseMove = (e) => {
      if (this.isReducedMotion) return;
      const x = (e.clientX / window.innerWidth) * 2 - 1;
      const y = -(e.clientY / window.innerHeight) * 2 + 1;
      this.mouse.targetX = x * 0.7;
      this.mouse.targetY = y * 0.45;
    };

    this.onResize = () => {
      if (!this.renderer || !this.camera) return;
      const width = window.innerWidth;
      const height = window.innerHeight;
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    };

    this.onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        this.pause();
      } else {
        this.resume();
      }
    };

    window.addEventListener('mousemove', this.onMouseMove, { passive: true });
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  pause() {
    this.isPaused = true;
  }

  resume() {
    if (this.isPaused) {
      this.isPaused = false;
      this.startTime = performance.now() - (this.lastElapsed || 0) * 1000;
      this.animate();
    }
  }

  animate = () => {
    if (this.isPaused) return;
    this.animationFrameId = requestAnimationFrame(this.animate);

    // ~40 FPS cap for smooth yet battery-friendly ambient 3D
    const now = performance.now();
    if (now - this.lastFrameTime < 24) return;
    this.lastFrameTime = now;

    const elapsedTime = (now - this.startTime) * 0.001;
    this.lastElapsed = elapsedTime;

    if (!this.isReducedMotion) {
      if (this.isTouchDevice) {
        const driftX = Math.sin(elapsedTime * 0.25) * 0.5;
        const driftY = Math.cos(elapsedTime * 0.18) * 0.3;
        this.camera.position.x += (driftX - this.camera.position.x) * 0.025;
        this.camera.position.y += (driftY - this.camera.position.y) * 0.025;
      } else {
        this.mouse.x += (this.mouse.targetX - this.mouse.x) * 0.035;
        this.mouse.y += (this.mouse.targetY - this.mouse.y) * 0.035;
        this.camera.position.x = this.mouse.x;
        this.camera.position.y = this.mouse.y;
      }
      this.camera.lookAt(0, 0, 0);
    }

    if (this.shapes) {
      this.shapes.forEach((item) => {
        if (!this.isReducedMotion) {
          item.mesh.rotation.x += item.rotSpeedX;
          item.mesh.rotation.y += item.rotSpeedY;
          item.mesh.position.y =
            item.initialY + Math.sin(elapsedTime * item.floatSpeed + item.floatOffset) * 0.42;
        }
      });
    }

    if (this.particles && !this.isReducedMotion) {
      this.particles.rotation.y = elapsedTime * 0.02;
    }

    this.renderer.render(this.scene, this.camera);
  };

  destroy() {
    this.pause();
    if (this.animationFrameId) cancelAnimationFrame(this.animationFrameId);

    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    if (this.shapes) {
      this.shapes.forEach((item) => {
        item.mesh.material.dispose();
      });
    }
    this.geometries.forEach((g) => g.dispose());
    this.geometries = [];

    if (this.particles) {
      this.particles.geometry.dispose();
      this.particles.material.dispose();
    }
    if (this.particleTexture) this.particleTexture.dispose();
    if (this.renderer) this.renderer.dispose();
  }
}
