import * as THREE from 'three';
import { ASSIGNABLE_TOEIC_PARTS } from '../services/vocabConstants';
import { prefersReducedMotion } from './webglUtils';

/**
 * Interactive Three.js 3D TOEIC Knowledge Stage + Cute 3D Study Mascot ("Momo")
 * Features:
 * - Procedural glossy clay-bot mascot with blinking expressive eyes that track the cursor,
 *   floating hands, glowing gem antenna, and lively 3D animations (celebrate jump/spin,
 *   encourage tilt, friendly wave on click).
 * - 7 PBR crystal pillars representing TOEIC Part 1 - Part 7 scaled live to word counts;
 *   clicking or hovering a crystal selects/previews that Part.
 * - Expanding 3D sparkle burst ring on celebrations.
 */
export class VocabHeroScene {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.theme = options.theme || 'light';
    this.activePart = options.activePart || 'part1';
    this.partCounts = options.partCounts || {};
    this.onSelectPart = options.onSelectPart || (() => {});
    this.onHoverPart = options.onHoverPart || (() => {});
    this.onMascotClick = options.onMascotClick || (() => {});

    this.isReducedMotion = prefersReducedMotion();
    this.isPaused = false;
    this.animationFrameId = null;
    this.hoveredTarget = null;
    this.pointer = new THREE.Vector2(99, 99);
    this.mouseParallax = { x: 0, y: 0, targetX: 0, targetY: 0 };
    this.globalMouse = { x: 0, y: 0 };
    this.raycaster = new THREE.Raycaster();
    this.disposables = [];

    // Mascot reaction state
    this.reaction = { type: null, startTime: 0, duration: 0 };
    this.nextBlinkTime = 2.4;
    this.blinkProgress = 0;

    this.init();
  }

  init() {
    const parent = this.canvas.parentElement;
    const width = Math.max(parent?.clientWidth || 380, 200);
    const height = Math.max(parent?.clientHeight || 220, 160);

    // 1. Scene
    this.scene = new THREE.Scene();

    // 2. Camera
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    this.camera.position.set(0, 2.35, 7.65);
    this.camera.lookAt(0, 0.32, 0);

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
    this.renderer.toneMappingExposure = 1.15;

    // 4. Studio Lighting (energetic teal + warm amber + vivid violet rim)
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x0f766e, 1.15);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffffff, 1.65);
    this.keyLight.position.set(5, 8, 6);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.PointLight(0x14b8a6, 2.6, 18);
    this.rimLight.position.set(-4.2, 3.2, -2.5);
    this.scene.add(this.rimLight);

    this.accentLight = new THREE.PointLight(0x8b5cf6, 2.0, 16);
    this.accentLight.position.set(4.2, 2.2, 3.5);
    this.scene.add(this.accentLight);

    // 5. Root Stage Group
    this.stageGroup = new THREE.Group();
    this.scene.add(this.stageGroup);

    this.interactiveMeshes = [];
    this.buildMascotAndCore();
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

  buildMascotAndCore() {
    this.mascotAnchor = new THREE.Group();
    this.mascotAnchor.position.set(0, 0.92, -0.32);

    // Mascot body group (rotates/jumps independently)
    this.mascotGroup = new THREE.Group();
    this.mascotAnchor.add(this.mascotGroup);

    // Main cute rounded body (clay-gloss teal/mint PBR sphere)
    const bodyGeom = this.trackDisposable(new THREE.SphereGeometry(0.62, 32, 32));
    this.mascotBodyMat = this.trackDisposable(
      new THREE.MeshPhysicalMaterial({
        color: 0x14b8a6,
        emissive: 0x0f766e,
        emissiveIntensity: 0.16,
        roughness: 0.22,
        metalness: 0.08,
        clearcoat: 0.95,
        clearcoatRoughness: 0.14,
      })
    );
    this.mascotBody = new THREE.Mesh(bodyGeom, this.mascotBodyMat);
    this.mascotBody.scale.set(1.06, 0.95, 0.94);
    this.mascotGroup.add(this.mascotBody);

    // Cute soft belly patch
    const bellyGeom = this.trackDisposable(new THREE.SphereGeometry(0.42, 24, 24));
    const bellyMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: 0xccfbf1,
        roughness: 0.35,
        metalness: 0.05,
      })
    );
    const belly = new THREE.Mesh(bellyGeom, bellyMat);
    belly.position.set(0, -0.14, 0.28);
    belly.scale.set(0.95, 0.78, 0.52);
    this.mascotGroup.add(belly);

    // Sleek dark glossy visor face plate
    const visorGeom = this.trackDisposable(new THREE.SphereGeometry(0.46, 28, 24));
    const visorMat = this.trackDisposable(
      new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        roughness: 0.1,
        metalness: 0.25,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      })
    );
    const visor = new THREE.Mesh(visorGeom, visorMat);
    visor.position.set(0, 0.1, 0.31);
    visor.scale.set(1.06, 0.68, 0.56);
    this.mascotGroup.add(visor);

    // Expressive glowing eyes + specular sparkles
    const eyeGeom = this.trackDisposable(new THREE.SphereGeometry(0.095, 16, 16));
    this.eyeMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: 0x5eead4,
        emissive: 0x2dd4bf,
        emissiveIntensity: 1.15,
        roughness: 0.15,
      })
    );
    const catchlightGeom = this.trackDisposable(new THREE.SphereGeometry(0.032, 10, 10));
    const catchlightMat = this.trackDisposable(
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );

    this.leftEyeGroup = new THREE.Group();
    this.leftEyeGroup.position.set(-0.18, 0.13, 0.54);
    const leftEye = new THREE.Mesh(eyeGeom, this.eyeMat);
    const leftCatch = new THREE.Mesh(catchlightGeom, catchlightMat);
    leftCatch.position.set(0.03, 0.035, 0.075);
    this.leftEyeGroup.add(leftEye, leftCatch);

    this.rightEyeGroup = new THREE.Group();
    this.rightEyeGroup.position.set(0.18, 0.13, 0.54);
    const rightEye = new THREE.Mesh(eyeGeom, this.eyeMat);
    const rightCatch = new THREE.Mesh(catchlightGeom, catchlightMat);
    rightCatch.position.set(0.03, 0.035, 0.075);
    this.rightEyeGroup.add(rightEye, rightCatch);

    this.mascotGroup.add(this.leftEyeGroup, this.rightEyeGroup);

    // Cute rosy cheeks
    const cheekGeom = this.trackDisposable(new THREE.SphereGeometry(0.062, 14, 14));
    const cheekMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: 0xfb7185,
        emissive: 0xf43f5e,
        emissiveIntensity: 0.45,
        roughness: 0.4,
      })
    );
    const leftCheek = new THREE.Mesh(cheekGeom, cheekMat);
    leftCheek.position.set(-0.33, 0.02, 0.46);
    leftCheek.scale.set(1.2, 0.72, 0.45);
    const rightCheek = new THREE.Mesh(cheekGeom, cheekMat);
    rightCheek.position.set(0.33, 0.02, 0.46);
    rightCheek.scale.set(1.2, 0.72, 0.45);
    this.mascotGroup.add(leftCheek, rightCheek);

    // Cute rounded ear-pods / headphones (youthful study vibe!)
    const earGeom = this.trackDisposable(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 20));
    const earMat = this.trackDisposable(
      new THREE.MeshPhysicalMaterial({
        color: 0x8b5cf6,
        emissive: 0x6d28d9,
        emissiveIntensity: 0.25,
        roughness: 0.22,
        clearcoat: 0.85,
      })
    );
    const leftEar = new THREE.Mesh(earGeom, earMat);
    leftEar.rotation.z = Math.PI / 2;
    leftEar.position.set(-0.66, 0.08, 0.02);
    const rightEar = new THREE.Mesh(earGeom, earMat);
    rightEar.rotation.z = Math.PI / 2;
    rightEar.position.set(0.66, 0.08, 0.02);
    this.mascotGroup.add(leftEar, rightEar);

    // Antenna stem + floating Part-colored knowledge gem crown
    const stemGeom = this.trackDisposable(new THREE.CylinderGeometry(0.025, 0.032, 0.28, 10));
    const stemMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5, roughness: 0.3 })
    );
    const stem = new THREE.Mesh(stemGeom, stemMat);
    stem.position.set(0, 0.68, 0);
    this.mascotGroup.add(stem);

    const gemGeom = this.trackDisposable(new THREE.OctahedronGeometry(0.17, 0));
    this.centerGemMat = this.trackDisposable(
      new THREE.MeshPhysicalMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.75,
        roughness: 0.12,
        metalness: 0.2,
        clearcoat: 1.0,
      })
    );
    this.centerGem = new THREE.Mesh(gemGeom, this.centerGemMat);
    this.centerGem.position.set(0, 0.94, 0);
    this.mascotGroup.add(this.centerGem);

    // Floating cute rounded hands (wave & cheer independently)
    const handGeom = this.trackDisposable(new THREE.SphereGeometry(0.15, 18, 18));
    this.leftHand = new THREE.Mesh(handGeom, this.mascotBodyMat);
    this.leftHand.position.set(-0.84, -0.15, 0.22);
    this.leftHand.scale.set(0.95, 1.1, 0.9);
    this.rightHand = new THREE.Mesh(handGeom, this.mascotBodyMat);
    this.rightHand.position.set(0.84, -0.15, 0.22);
    this.rightHand.scale.set(0.95, 1.1, 0.9);
    this.mascotGroup.add(this.leftHand, this.rightHand);

    // Twin sleek floating 3D vocabulary cards hovering slightly behind Momo
    const cardGeom = this.trackDisposable(new THREE.BoxGeometry(0.58, 0.74, 0.05));
    const cardMatLeft = this.trackDisposable(
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.2,
        roughness: 0.2,
        clearcoat: 0.85,
        transparent: true,
        opacity: 0.82,
      })
    );
    const cardMatRight = this.trackDisposable(
      new THREE.MeshPhysicalMaterial({
        color: 0xa78bfa,
        emissive: 0x7c3aed,
        emissiveIntensity: 0.22,
        roughness: 0.2,
        clearcoat: 0.85,
        transparent: true,
        opacity: 0.82,
      })
    );

    this.leftFloatCard = new THREE.Mesh(cardGeom, cardMatLeft);
    this.leftFloatCard.position.set(-1.38, 0.28, -0.65);
    this.leftFloatCard.rotation.set(0.1, 0.38, 0.14);
    this.mascotAnchor.add(this.leftFloatCard);

    this.rightFloatCard = new THREE.Mesh(cardGeom, cardMatRight);
    this.rightFloatCard.position.set(1.38, 0.34, -0.65);
    this.rightFloatCard.rotation.set(-0.08, -0.38, -0.14);
    this.mascotAnchor.add(this.rightFloatCard);

    // Orbital glowing ring beneath Momo
    const ringGeom = this.trackDisposable(new THREE.TorusGeometry(0.95, 0.028, 16, 64));
    this.coreRingMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: 0x2dd4bf,
        emissive: 0x14b8a6,
        emissiveIntensity: 0.65,
        roughness: 0.2,
        metalness: 0.45,
        transparent: true,
        opacity: 0.82,
      })
    );
    this.coreRing = new THREE.Mesh(ringGeom, this.coreRingMat);
    this.coreRing.rotation.x = Math.PI * 0.46;
    this.coreRing.position.y = -0.58;
    this.mascotAnchor.add(this.coreRing);

    // Expanding celebration shockwave ring
    const burstGeom = this.trackDisposable(new THREE.TorusGeometry(0.75, 0.04, 12, 48));
    this.burstRingMat = this.trackDisposable(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0,
      })
    );
    this.burstRing = new THREE.Mesh(burstGeom, this.burstRingMat);
    this.burstRing.rotation.x = Math.PI / 2;
    this.mascotAnchor.add(this.burstRing);

    // Generous invisible click sphere on Momo
    const mascotHitGeom = this.trackDisposable(new THREE.SphereGeometry(0.92, 12, 12));
    const mascotHitMat = this.trackDisposable(new THREE.MeshBasicMaterial({ visible: false }));
    const mascotHit = new THREE.Mesh(mascotHitGeom, mascotHitMat);
    mascotHit.userData.isMascot = true;
    this.mascotGroup.add(mascotHit);
    this.interactiveMeshes.push(mascotHit);

    this.stageGroup.add(this.mascotAnchor);
  }

  buildPartCrystals() {
    this.pillars = [];

    const pillarGeom = this.trackDisposable(new THREE.CylinderGeometry(0.22, 0.29, 1.0, 6));
    const capGeom = this.trackDisposable(new THREE.OctahedronGeometry(0.16, 0));
    const baseRingGeom = this.trackDisposable(new THREE.TorusGeometry(0.35, 0.032, 12, 32));
    const hitGeom = this.trackDisposable(new THREE.CylinderGeometry(0.42, 0.42, 2.2, 8));
    const hitMat = this.trackDisposable(new THREE.MeshBasicMaterial({ visible: false }));

    const total = ASSIGNABLE_TOEIC_PARTS.length;
    const arcRadiusX = 3.35;
    const arcRadiusZ = 1.55;

    ASSIGNABLE_TOEIC_PARTS.forEach((partMeta, idx) => {
      const t = total > 1 ? idx / (total - 1) : 0.5;
      const angle = (t - 0.5) * Math.PI * 0.88;
      const x = Math.sin(angle) * arcRadiusX;
      const z = Math.cos(angle) * arcRadiusZ - 0.1;

      const group = new THREE.Group();
      group.position.set(x, -0.9, z);

      const pillarMat = this.trackDisposable(
        new THREE.MeshPhysicalMaterial({
          color: partMeta.hex,
          emissive: partMeta.hex,
          emissiveIntensity: 0.15,
          roughness: 0.2,
          metalness: 0.14,
          clearcoat: 0.9,
          clearcoatRoughness: 0.14,
          transparent: true,
          opacity: 0.94,
        })
      );

      const pillarMesh = new THREE.Mesh(pillarGeom, pillarMat);
      pillarMesh.position.y = 0.5;
      group.add(pillarMesh);

      const capMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: partMeta.hex,
          emissive: partMeta.hex,
          emissiveIntensity: 0.42,
          roughness: 0.16,
          metalness: 0.28,
        })
      );
      const capMesh = new THREE.Mesh(capGeom, capMat);
      capMesh.position.y = 1.2;
      group.add(capMesh);

      const baseRingMat = this.trackDisposable(
        new THREE.MeshBasicMaterial({
          color: partMeta.hex,
          transparent: true,
          opacity: 0.22,
        })
      );
      const baseRing = new THREE.Mesh(baseRingGeom, baseRingMat);
      baseRing.rotation.x = Math.PI / 2;
      baseRing.position.y = 0.03;
      group.add(baseRing);

      const hitMesh = new THREE.Mesh(hitGeom, hitMat);
      hitMesh.position.y = 1.0;
      hitMesh.userData.partValue = partMeta.value;
      group.add(hitMesh);
      this.interactiveMeshes.push(hitMesh);

      this.stageGroup.add(group);
      this.pillars.push({
        partValue: partMeta.value,
        hex: partMeta.hex,
        angle,
        group,
        pillarMesh,
        pillarMat,
        capMesh,
        capMat,
        baseRing,
        baseRingMat,
        targetHeight: 0.45,
        currentHeight: 0.45,
        phaseOffset: idx * 0.72,
      });
    });
  }

  buildAmbientHalo() {
    const trackGeom = this.trackDisposable(new THREE.TorusGeometry(3.22, 0.018, 10, 80));
    this.trackMat = this.trackDisposable(
      new THREE.MeshBasicMaterial({
        color: 0x14b8a6,
        transparent: true,
        opacity: 0.25,
      })
    );
    const track = new THREE.Mesh(trackGeom, this.trackMat);
    track.rotation.x = Math.PI / 2;
    track.scale.set(1.04, 0.49, 1);
    track.position.set(0, -0.88, -0.1);
    this.stageGroup.add(track);

    const moteCount = 34;
    const positions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 8.2;
      positions[i * 3 + 1] = -0.7 + Math.random() * 3.4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 3.8;
    }
    const moteGeom = this.trackDisposable(new THREE.BufferGeometry());
    moteGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.moteMat = this.trackDisposable(
      new THREE.PointsMaterial({
        color: 0x38bdf8,
        size: 0.095,
        transparent: true,
        opacity: 0.65,
      })
    );
    this.motes = new THREE.Points(moteGeom, this.moteMat);
    this.stageGroup.add(this.motes);
  }

  applyThemeLighting() {
    const isDark = this.theme === 'dark';
    if (this.hemiLight) {
      this.hemiLight.intensity = isDark ? 1.05 : 1.35;
      this.hemiLight.groundColor.setHex(isDark ? 0x0f172a : 0xccfbf1);
    }
    if (this.keyLight) {
      this.keyLight.intensity = isDark ? 1.65 : 1.45;
    }
    if (this.rimLight) {
      this.rimLight.intensity = isDark ? 2.8 : 1.7;
    }
    if (this.trackMat) {
      this.trackMat.opacity = isDark ? 0.32 : 0.22;
    }
    if (this.moteMat) {
      this.moteMat.opacity = isDark ? 0.72 : 0.45;
    }
  }

  setTheme(theme) {
    this.theme = theme;
    this.applyThemeLighting();
  }

  triggerReaction(type = 'celebrate') {
    if (this.isReducedMotion) return;
    const now = (performance.now() - this.startTime) * 0.001;
    const durations = {
      celebrate: 1.15,
      encourage: 0.9,
      wave: 0.95,
      partSwitch: 0.65,
    };
    this.reaction = {
      type,
      startTime: now,
      duration: durations[type] || 0.9,
    };
    if (this.burstRingMat) {
      this.burstRingMat.color.setHex(
        type === 'encourage' ? 0xf59e0b : type === 'wave' ? 0x38bdf8 : 0x34d399
      );
    }
  }

  updateData({ activePart, partCounts }) {
    const partChanged = activePart !== undefined && activePart !== this.activePart;
    if (activePart !== undefined) this.activePart = activePart;
    if (partCounts) this.partCounts = partCounts;

    const counts = ASSIGNABLE_TOEIC_PARTS.map((p) => this.partCounts[p.value] || 0);
    const maxCount = Math.max(4, ...counts);

    for (const item of this.pillars) {
      const count = this.partCounts[item.partValue] || 0;
      const normalized = count === 0 ? 0.08 : 0.24 + (count / maxCount) * 0.76;
      item.targetHeight = 0.32 + normalized * 1.12;
    }

    const activeMeta = ASSIGNABLE_TOEIC_PARTS.find((p) => p.value === this.activePart);
    if (this.centerGemMat && this.rimLight) {
      const targetHex = activeMeta ? activeMeta.hex : 0x10b981;
      this.centerGemMat.color.setHex(targetHex);
      this.centerGemMat.emissive.setHex(targetHex);
      this.rimLight.color.setHex(targetHex);
    }

    if (partChanged) {
      this.triggerReaction('partSwitch');
    }
  }

  bindEvents() {
    this.onWindowMouseMove = (e) => {
      if (this.isReducedMotion) return;
      this.globalMouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.globalMouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };

    this.onPointerMove = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      this.pointer.set(nx, ny);
      this.mouseParallax.targetX = nx * 0.42;
      this.mouseParallax.targetY = ny * 0.22;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.interactiveMeshes, false);

      let nextTarget = null;
      if (hits.length > 0) {
        const data = hits[0].object.userData;
        nextTarget = data.isMascot ? '__mascot__' : data.partValue || null;
      }

      if (nextTarget !== this.hoveredTarget) {
        this.hoveredTarget = nextTarget;
        this.canvas.style.cursor = nextTarget ? 'pointer' : 'grab';
        this.onHoverPart(nextTarget === '__mascot__' ? null : nextTarget);
      }
    };

    this.onPointerLeave = () => {
      this.mouseParallax.targetX = 0;
      this.mouseParallax.targetY = 0;
      this.pointer.set(99, 99);
      if (this.hoveredTarget !== null) {
        this.hoveredTarget = null;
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
        const data = hits[0].object.userData;
        if (data.isMascot) {
          this.triggerReaction('wave');
          this.onMascotClick();
        } else if (data.partValue) {
          this.onSelectPart(data.partValue);
        }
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

    window.addEventListener('mousemove', this.onWindowMouseMove, { passive: true });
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

    // Smooth parallax on whole stage
    this.mouseParallax.x += (this.mouseParallax.targetX - this.mouseParallax.x) * 0.07;
    this.mouseParallax.y += (this.mouseParallax.targetY - this.mouseParallax.y) * 0.07;
    this.stageGroup.rotation.y =
      this.mouseParallax.x * 0.24 + Math.sin(elapsed * 0.4) * 0.035 * motionFactor;
    this.stageGroup.rotation.x = this.mouseParallax.y * 0.1;

    // Compute active reaction progress [0..1]
    let reactY = 0;
    let reactSpinY = 0;
    let reactTiltZ = 0;
    let handRaise = 0;
    let waveAngle = 0;

    if (this.reaction.type && motionFactor > 0) {
      const p = (elapsed - this.reaction.startTime) / this.reaction.duration;
      if (p >= 1) {
        this.reaction.type = null;
        if (this.burstRingMat) this.burstRingMat.opacity = 0;
      } else if (p >= 0) {
        if (this.reaction.type === 'celebrate') {
          reactY = Math.sin(p * Math.PI) * 0.62;
          reactSpinY = p * Math.PI * 2;
          handRaise = Math.sin(p * Math.PI) * 0.42;
          if (this.burstRing && this.burstRingMat) {
            const scale = 1 + p * 2.2;
            this.burstRing.scale.set(scale, scale, 1);
            this.burstRingMat.opacity = (1 - p) * 0.85;
          }
        } else if (this.reaction.type === 'wave') {
          reactY = Math.sin(p * Math.PI * 2) * 0.18;
          waveAngle = Math.sin(p * Math.PI * 6) * 0.32;
          handRaise = Math.sin(p * Math.PI) * 0.35;
          if (this.burstRing && this.burstRingMat) {
            const scale = 1 + p * 1.6;
            this.burstRing.scale.set(scale, scale, 1);
            this.burstRingMat.opacity = (1 - p) * 0.55;
          }
        } else if (this.reaction.type === 'encourage') {
          reactTiltZ = Math.sin(p * Math.PI * 3) * 0.22;
          reactY = Math.sin(p * Math.PI) * 0.12;
        } else if (this.reaction.type === 'partSwitch') {
          reactY = Math.sin(p * Math.PI) * 0.22;
          handRaise = Math.sin(p * Math.PI) * 0.15;
        }
      }
    }

    // Mascot idle breathing, cursor look-at, blinking & floating cards
    if (this.mascotGroup) {
      const idleBob = Math.sin(elapsed * 2.1) * 0.08 * motionFactor;
      this.mascotGroup.position.y = idleBob + reactY;

      const lookY = this.globalMouse.x * 0.45 * motionFactor;
      const lookX = -this.globalMouse.y * 0.22 * motionFactor;
      this.mascotGroup.rotation.y += (lookY + reactSpinY - this.mascotGroup.rotation.y) * 0.12;
      this.mascotGroup.rotation.x += (lookX - this.mascotGroup.rotation.x) * 0.1;
      this.mascotGroup.rotation.z += (reactTiltZ - this.mascotGroup.rotation.z) * 0.14;

      // Cute blinking eyes
      let eyeScaleY = 1;
      if (motionFactor > 0) {
        if (elapsed >= this.nextBlinkTime) {
          this.blinkProgress = (elapsed - this.nextBlinkTime) / 0.16;
          if (this.blinkProgress >= 1) {
            this.nextBlinkTime = elapsed + 2.8 + Math.random() * 2.4;
            this.blinkProgress = 0;
          } else {
            eyeScaleY = Math.max(0.12, Math.abs(Math.cos(this.blinkProgress * Math.PI)));
          }
        }
      }
      const mascotHovered = this.hoveredTarget === '__mascot__';
      const eyeScaleX = mascotHovered ? 1.18 : 1.0;
      this.leftEyeGroup.scale.set(eyeScaleX, eyeScaleY * eyeScaleX, 1);
      this.rightEyeGroup.scale.set(eyeScaleX, eyeScaleY * eyeScaleX, 1);

      // Hands bob + raise/wave
      this.leftHand.position.y = -0.14 + Math.sin(elapsed * 2.6) * 0.06 * motionFactor + handRaise;
      this.rightHand.position.y =
        -0.14 + Math.cos(elapsed * 2.6) * 0.06 * motionFactor + handRaise + Math.abs(waveAngle) * 0.25;
      this.rightHand.position.x = 0.84 + waveAngle * 0.22;

      // Crown gem & orbital ring
      this.centerGem.rotation.y = elapsed * 1.4 * motionFactor;
      this.centerGem.position.y = 0.94 + Math.sin(elapsed * 3.0) * 0.04 * motionFactor;
      this.coreRing.rotation.z = elapsed * 0.65 * motionFactor;

      // Side flashcards gently bob
      this.leftFloatCard.position.y = 0.28 + Math.sin(elapsed * 1.5 + 0.5) * 0.11 * motionFactor;
      this.rightFloatCard.position.y = 0.34 + Math.cos(elapsed * 1.5) * 0.11 * motionFactor;
    }

    // Animate 7 TOEIC Part crystal pillars
    for (const item of this.pillars) {
      const isSelected = this.activePart === item.partValue;
      const isHovered = this.hoveredTarget === item.partValue;
      const hasWords = (this.partCounts[item.partValue] || 0) > 0;

      const targetH = item.targetHeight + (isSelected ? 0.26 : 0) + (isHovered ? 0.16 : 0);
      item.currentHeight += (targetH - item.currentHeight) * 0.1;

      item.pillarMesh.scale.y = item.currentHeight;
      item.pillarMesh.position.y = item.currentHeight * 0.5;

      const targetScaleXZ = isSelected ? 1.25 : isHovered ? 1.16 : 1.0;
      item.pillarMesh.scale.x += (targetScaleXZ - item.pillarMesh.scale.x) * 0.12;
      item.pillarMesh.scale.z += (targetScaleXZ - item.pillarMesh.scale.z) * 0.12;

      const bob = Math.sin(elapsed * 2.2 + item.phaseOffset) * 0.055 * motionFactor;
      item.capMesh.position.y = item.currentHeight + 0.28 + bob + (isSelected ? 0.08 : 0);
      item.capMesh.rotation.y = elapsed * (isSelected ? 2.0 : 0.8) * motionFactor;

      const targetEmissive = isSelected ? 0.72 : isHovered ? 0.5 : hasWords ? 0.25 : 0.07;
      item.pillarMat.emissiveIntensity +=
        (targetEmissive - item.pillarMat.emissiveIntensity) * 0.12;
      item.pillarMat.opacity = isSelected ? 1.0 : hasWords ? 0.92 : 0.46;

      item.baseRingMat.opacity = isSelected ? 0.95 : isHovered ? 0.7 : hasWords ? 0.28 : 0.12;
      const ringScale = isSelected ? 1.3 + Math.sin(elapsed * 3.2) * 0.06 * motionFactor : 1.0;
      item.baseRing.scale.set(ringScale, ringScale, 1);
    }

    if (this.motes) {
      this.motes.rotation.y = elapsed * 0.1 * motionFactor;
    }

    this.renderer.render(this.scene, this.camera);
  };

  destroy() {
    this.isPaused = true;
    if (this.animationFrameId) cancelAnimationFrame(this.animationFrameId);

    window.removeEventListener('mousemove', this.onWindowMouseMove);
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
      if (res && typeof res.dispose === 'function') res.dispose();
    }
    this.disposables = [];

    if (this.renderer) this.renderer.dispose();
  }
}
