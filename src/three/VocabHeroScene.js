import * as THREE from 'three';
import { ASSIGNABLE_TOEIC_PARTS } from '../services/vocabConstants';
import { prefersReducedMotion } from './webglUtils';

/**
 * Interactive Three.js 3D TOEIC Knowledge Stage
 * Displays a central crystalline flashcard core surrounded by 7 PBR crystal pillars
 * representing TOEIC Part 1 - Part 7. Pillar height & glow react live to word counts;
 * clicking or hovering a crystal interactively previews/selects that Part.
 */
export class VocabHeroScene {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.theme = options.theme || 'light';
    this.activePart = options.activePart || 'part1';
    this.partCounts = options.partCounts || {};
    this.onSelectPart = options.onSelectPart || (() => {});
    this.onHoverPart = options.onHoverPart || (() => {});

    this.isReducedMotion = prefersReducedMotion();
    this.isPaused = false;
    this.animationFrameId = null;
    this.hoveredPart = null;
    this.pointer = new THREE.Vector2(99, 99);
    this.mouseParallax = { x: 0, y: 0, targetX: 0, targetY: 0 };
    this.raycaster = new THREE.Raycaster();
    this.disposables = [];

    this.init();
  }

  init() {
    const parent = this.canvas.parentElement;
    const width = Math.max(parent?.clientWidth || 360, 200);
    const height = Math.max(parent?.clientHeight || 200, 150);

    // 1. Scene
    this.scene = new THREE.Scene();

    // 2. Camera
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    this.camera.position.set(0, 2.35, 7.6);
    this.camera.lookAt(0, 0.25, 0);

    // 3. Renderer (ACESFilmic tone mapping + capped pixel ratio <= 2)
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    // 4. Lighting
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x0f766e, 1.0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    this.keyLight.position.set(5, 8, 6);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.PointLight(0x14b8a6, 2.2, 18);
    this.rimLight.position.set(-4, 3, -3);
    this.scene.add(this.rimLight);

    this.accentLight = new THREE.PointLight(0x38bdf8, 1.4, 16);
    this.accentLight.position.set(4, 1.5, 4);
    this.scene.add(this.accentLight);

    // 5. Stage Root Group
    this.stageGroup = new THREE.Group();
    this.scene.add(this.stageGroup);

    this.buildCentralBookCore();
    this.buildPartCrystals();
    this.buildAmbientHalo();

    this.applyThemeLighting();
    this.updateData({
      activePart: this.activePart,
      partCounts: this.partCounts,
    });

    this.bindEvents();
    this.startTime = performance.now();
    this.animate();
  }

  trackDisposable(resource) {
    this.disposables.push(resource);
    return resource;
  }

  buildCentralBookCore() {
    this.coreGroup = new THREE.Group();
    this.coreGroup.position.set(0, 0.95, -0.55);

    // Twin sleek floating 3D vocabulary flashcards (left & right angled glass tablets)
    const cardGeom = this.trackDisposable(new THREE.BoxGeometry(0.92, 1.18, 0.08));
    const cardMatMain = this.trackDisposable(
      new THREE.MeshPhysicalMaterial({
        color: 0x0d9488,
        roughness: 0.18,
        metalness: 0.15,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
        transparent: true,
        opacity: 0.9,
      })
    );
    const cardMatBack = this.trackDisposable(
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        roughness: 0.22,
        metalness: 0.18,
        clearcoat: 0.8,
        transparent: true,
        opacity: 0.72,
      })
    );

    this.frontCard = new THREE.Mesh(cardGeom, cardMatMain);
    this.frontCard.position.set(-0.24, 0, 0.16);
    this.frontCard.rotation.set(0.08, 0.28, 0.08);
    this.coreGroup.add(this.frontCard);

    this.backCard = new THREE.Mesh(cardGeom, cardMatBack);
    this.backCard.position.set(0.28, 0.08, -0.14);
    this.backCard.rotation.set(-0.06, -0.32, -0.1);
    this.coreGroup.add(this.backCard);

    // Floating luminous gem inside core
    const gemGeom = this.trackDisposable(new THREE.OctahedronGeometry(0.26, 0));
    const gemMat = this.trackDisposable(
      new THREE.MeshPhysicalMaterial({
        color: 0x34d399,
        emissive: 0x0d9488,
        emissiveIntensity: 0.55,
        roughness: 0.12,
        metalness: 0.2,
        clearcoat: 1.0,
      })
    );
    this.centerGem = new THREE.Mesh(gemGeom, gemMat);
    this.centerGem.position.set(0, 0.15, 0.35);
    this.coreGroup.add(this.centerGem);

    // Orbital glowing ring around core
    const ringGeom = this.trackDisposable(new THREE.TorusGeometry(1.08, 0.025, 16, 64));
    const ringMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: 0x2dd4bf,
        emissive: 0x0d9488,
        emissiveIntensity: 0.5,
        roughness: 0.25,
        metalness: 0.5,
        transparent: true,
        opacity: 0.75,
      })
    );
    this.coreRing = new THREE.Mesh(ringGeom, ringMat);
    this.coreRing.rotation.x = Math.PI * 0.42;
    this.coreGroup.add(this.coreRing);

    this.stageGroup.add(this.coreGroup);
  }

  buildPartCrystals() {
    this.pillars = [];
    this.interactiveMeshes = [];

    // Reused geometries for all 7 TOEIC Part pillars
    const pillarGeom = this.trackDisposable(new THREE.CylinderGeometry(0.23, 0.29, 1.0, 6));
    const capGeom = this.trackDisposable(new THREE.OctahedronGeometry(0.16, 0));
    const baseRingGeom = this.trackDisposable(new THREE.TorusGeometry(0.35, 0.03, 12, 32));
    const hitGeom = this.trackDisposable(new THREE.CylinderGeometry(0.42, 0.42, 2.2, 8));
    const hitMat = this.trackDisposable(
      new THREE.MeshBasicMaterial({ visible: false })
    );

    const total = ASSIGNABLE_TOEIC_PARTS.length;
    const arcRadiusX = 3.25;
    const arcRadiusZ = 1.45;

    ASSIGNABLE_TOEIC_PARTS.forEach((partMeta, idx) => {
      const t = total > 1 ? idx / (total - 1) : 0.5;
      // Spread smoothly across a gentle front-facing horseshoe arc (-72° to +72°)
      const angle = (t - 0.5) * Math.PI * 0.84;
      const x = Math.sin(angle) * arcRadiusX;
      const z = Math.cos(angle) * arcRadiusZ - 0.15;

      const group = new THREE.Group();
      group.position.set(x, -0.85, z);

      const pillarMat = this.trackDisposable(
        new THREE.MeshPhysicalMaterial({
          color: partMeta.hex,
          emissive: partMeta.hex,
          emissiveIntensity: 0.12,
          roughness: 0.22,
          metalness: 0.15,
          clearcoat: 0.85,
          clearcoatRoughness: 0.15,
          transparent: true,
          opacity: 0.92,
        })
      );

      const pillarMesh = new THREE.Mesh(pillarGeom, pillarMat);
      pillarMesh.position.y = 0.5;
      group.add(pillarMesh);

      const capMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: partMeta.hex,
          emissive: partMeta.hex,
          emissiveIntensity: 0.35,
          roughness: 0.18,
          metalness: 0.3,
        })
      );
      const capMesh = new THREE.Mesh(capGeom, capMat);
      capMesh.position.y = 1.2;
      group.add(capMesh);

      const baseRingMat = this.trackDisposable(
        new THREE.MeshBasicMaterial({
          color: partMeta.hex,
          transparent: true,
          opacity: 0.2,
        })
      );
      const baseRing = new THREE.Mesh(baseRingGeom, baseRingMat);
      baseRing.rotation.x = Math.PI / 2;
      baseRing.position.y = 0.03;
      group.add(baseRing);

      // Invisible generous hit cylinder for effortless pointer raycasting
      const hitMesh = new THREE.Mesh(hitGeom, hitMat);
      hitMesh.position.y = 1.0;
      hitMesh.userData.partValue = partMeta.value;
      group.add(hitMesh);
      this.interactiveMeshes.push(hitMesh);

      this.stageGroup.add(group);
      this.pillars.push({
        partValue: partMeta.value,
        hex: partMeta.hex,
        group,
        pillarMesh,
        pillarMat,
        capMesh,
        capMat,
        baseRing,
        baseRingMat,
        targetHeight: 0.45,
        currentHeight: 0.45,
        phaseOffset: idx * 0.7,
      });
    });
  }

  buildAmbientHalo() {
    // Sleek translucent curved base track beneath the 7 crystals
    const trackGeom = this.trackDisposable(new THREE.TorusGeometry(3.15, 0.015, 10, 80));
    this.trackMat = this.trackDisposable(
      new THREE.MeshBasicMaterial({
        color: 0x14b8a6,
        transparent: true,
        opacity: 0.22,
      })
    );
    const track = new THREE.Mesh(trackGeom, this.trackMat);
    track.rotation.x = Math.PI / 2;
    track.scale.set(1.04, 0.48, 1);
    track.position.set(0, -0.84, -0.15);
    this.stageGroup.add(track);

    // Small rising sparkle motes
    const moteCount = 26;
    const positions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 7.8;
      positions[i * 3 + 1] = -0.6 + Math.random() * 3.0;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 3.5;
    }
    const moteGeom = this.trackDisposable(new THREE.BufferGeometry());
    moteGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.moteMat = this.trackDisposable(
      new THREE.PointsMaterial({
        color: 0x2dd4bf,
        size: 0.085,
        transparent: true,
        opacity: 0.55,
      })
    );
    this.motes = new THREE.Points(moteGeom, this.moteMat);
    this.stageGroup.add(this.motes);
  }

  applyThemeLighting() {
    const isDark = this.theme === 'dark';
    if (this.hemiLight) {
      this.hemiLight.intensity = isDark ? 0.95 : 1.25;
      this.hemiLight.groundColor.setHex(isDark ? 0x0f172a : 0xccfbf1);
    }
    if (this.keyLight) {
      this.keyLight.intensity = isDark ? 1.55 : 1.35;
    }
    if (this.rimLight) {
      this.rimLight.intensity = isDark ? 2.6 : 1.5;
    }
    if (this.trackMat) {
      this.trackMat.opacity = isDark ? 0.28 : 0.2;
    }
    if (this.moteMat) {
      this.moteMat.opacity = isDark ? 0.65 : 0.4;
    }
  }

  setTheme(theme) {
    this.theme = theme;
    this.applyThemeLighting();
  }

  updateData({ activePart, partCounts }) {
    if (activePart !== undefined) {
      this.activePart = activePart;
    }
    if (partCounts) {
      this.partCounts = partCounts;
    }

    const counts = ASSIGNABLE_TOEIC_PARTS.map((p) => this.partCounts[p.value] || 0);
    const maxCount = Math.max(4, ...counts);

    for (const item of this.pillars) {
      const count = this.partCounts[item.partValue] || 0;
      const normalized = count === 0 ? 0.08 : 0.25 + (count / maxCount) * 0.75;
      item.targetHeight = 0.34 + normalized * 1.15;
    }

    // Highlight color on central gem matches active Part (or teal when "all")
    const activeMeta = ASSIGNABLE_TOEIC_PARTS.find((p) => p.value === this.activePart);
    if (this.centerGem && this.rimLight) {
      const targetHex = activeMeta ? activeMeta.hex : 0x10b981;
      this.centerGem.material.color.setHex(targetHex);
      this.centerGem.material.emissive.setHex(targetHex);
      this.rimLight.color.setHex(targetHex);
    }
  }

  bindEvents() {
    this.onPointerMove = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      this.pointer.set(nx, ny);
      this.mouseParallax.targetX = nx * 0.45;
      this.mouseParallax.targetY = ny * 0.22;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.interactiveMeshes, false);
      const nextHovered = hits.length > 0 ? hits[0].object.userData.partValue : null;

      if (nextHovered !== this.hoveredPart) {
        this.hoveredPart = nextHovered;
        this.canvas.style.cursor = nextHovered ? 'pointer' : 'grab';
        this.onHoverPart(nextHovered);
      }
    };

    this.onPointerLeave = () => {
      this.mouseParallax.targetX = 0;
      this.mouseParallax.targetY = 0;
      this.pointer.set(99, 99);
      if (this.hoveredPart !== null) {
        this.hoveredPart = null;
        this.canvas.style.cursor = 'default';
        this.onHoverPart(null);
      }
    };

    this.onClick = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      this.pointer.set(nx, ny);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.interactiveMeshes, false);
      if (hits.length > 0) {
        const partVal = hits[0].object.userData.partValue;
        if (partVal) this.onSelectPart(partVal);
      }
    };

    this.handleResize = () => {
      const parent = this.canvas.parentElement;
      if (!parent || !this.renderer || !this.camera) return;
      const width = Math.max(parent.clientWidth, 200);
      const height = Math.max(parent.clientHeight, 150);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height, false);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    };

    this.onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        this.isPaused = true;
      } else if (this.isPaused) {
        this.isPaused = false;
        this.animate();
      }
    };

    this.canvas.addEventListener('pointermove', this.onPointerMove, { passive: true });
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);
    this.canvas.addEventListener('click', this.onClick);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.canvas.parentElement);
    } else {
      window.addEventListener('resize', this.handleResize);
    }
  }

  animate = () => {
    if (this.isPaused) return;
    this.animationFrameId = requestAnimationFrame(this.animate);

    const elapsed = (performance.now() - this.startTime) * 0.001;
    const motionFactor = this.isReducedMotion ? 0 : 1;

    // Smooth pointer parallax on stage
    this.mouseParallax.x += (this.mouseParallax.targetX - this.mouseParallax.x) * 0.06;
    this.mouseParallax.y += (this.mouseParallax.targetY - this.mouseParallax.y) * 0.06;

    this.stageGroup.rotation.y =
      this.mouseParallax.x * 0.25 + Math.sin(elapsed * 0.35) * 0.04 * motionFactor;
    this.stageGroup.rotation.x = this.mouseParallax.y * 0.12;

    // Animate central flashcards & orbital ring
    if (this.coreGroup) {
      this.coreGroup.position.y = 0.95 + Math.sin(elapsed * 1.4) * 0.08 * motionFactor;
      this.centerGem.rotation.y = elapsed * 0.85 * motionFactor;
      this.centerGem.rotation.x = elapsed * 0.4 * motionFactor;
      this.coreRing.rotation.z = elapsed * 0.45 * motionFactor;
      this.frontCard.rotation.y = 0.28 + Math.sin(elapsed * 0.9) * 0.09 * motionFactor;
      this.backCard.rotation.y = -0.32 - Math.sin(elapsed * 0.9) * 0.09 * motionFactor;
    }

    // Animate 7 TOEIC Part crystals
    for (const item of this.pillars) {
      const isSelected = this.activePart === item.partValue;
      const isHovered = this.hoveredPart === item.partValue;
      const hasWords = (this.partCounts[item.partValue] || 0) > 0;

      const targetH = item.targetHeight + (isSelected ? 0.25 : 0) + (isHovered ? 0.14 : 0);
      item.currentHeight += (targetH - item.currentHeight) * 0.1;

      item.pillarMesh.scale.y = item.currentHeight;
      item.pillarMesh.position.y = item.currentHeight * 0.5;

      const targetScaleXZ = isSelected ? 1.24 : isHovered ? 1.15 : 1.0;
      item.pillarMesh.scale.x += (targetScaleXZ - item.pillarMesh.scale.x) * 0.12;
      item.pillarMesh.scale.z += (targetScaleXZ - item.pillarMesh.scale.z) * 0.12;

      const bob = Math.sin(elapsed * 2.1 + item.phaseOffset) * 0.055 * motionFactor;
      item.capMesh.position.y = item.currentHeight + 0.28 + bob + (isSelected ? 0.08 : 0);
      item.capMesh.rotation.y = elapsed * (isSelected ? 1.8 : 0.7) * motionFactor;

      const targetEmissive = isSelected ? 0.65 : isHovered ? 0.45 : hasWords ? 0.22 : 0.06;
      item.pillarMat.emissiveIntensity +=
        (targetEmissive - item.pillarMat.emissiveIntensity) * 0.12;
      item.pillarMat.opacity = isSelected ? 1.0 : hasWords ? 0.9 : 0.48;

      item.baseRingMat.opacity = isSelected ? 0.9 : isHovered ? 0.65 : hasWords ? 0.25 : 0.12;
      const ringScale = isSelected ? 1.28 + Math.sin(elapsed * 3.0) * 0.06 * motionFactor : 1.0;
      item.baseRing.scale.set(ringScale, ringScale, 1);
    }

    if (this.motes) {
      this.motes.rotation.y = elapsed * 0.08 * motionFactor;
    }

    this.renderer.render(this.scene, this.camera);
  };

  destroy() {
    this.isPaused = true;
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
    }

    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.canvas.removeEventListener('click', this.onClick);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    } else {
      window.removeEventListener('resize', this.handleResize);
    }

    for (const res of this.disposables) {
      if (res && typeof res.dispose === 'function') {
        res.dispose();
      }
    }
    this.disposables = [];

    if (this.renderer) {
      this.renderer.dispose();
    }
  }
}
