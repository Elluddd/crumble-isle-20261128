// Everything the eye gets: a teal-dusk sky dome with a low amber sun, the island drawn as one
// InstancedMesh per block kind, the rim's crack tell, a cloud sea far below, drifting motes and the
// block held in the corner of the frame. The renderer reads the world each frame but never changes it.
import * as THREE from 'three';
import { BY_KEY, SOLID_BLOCKS, createBlockAssets } from './blocks.js';
import { MOTES, PALETTE, TITLE_CAM, VIEW } from './config.js';

const CAPACITY = 3000;

/** A soft cloud texture made of overlapping radial blobs, drawn once at boot. */
function makeCloudTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 46; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 16 + rand() * 46;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, 'rgba(255, 248, 232, 0.5)');
    gradient.addColorStop(0.55, 'rgba(230, 244, 240, 0.22)');
    gradient.addColorStop(1, 'rgba(210, 236, 232, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  return texture;
}

/** A deterministic little generator for the distant islets, so the horizon never reshuffles. */
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(new THREE.Color(PALETTE.fog), 42, 210);

  const camera = new THREE.PerspectiveCamera(VIEW.fov, window.innerWidth / window.innerHeight, VIEW.near, VIEW.far);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  // ---- sky: a single dome shader, no image ----
  const skyUniforms = {
    topColor: { value: new THREE.Color(PALETTE.skyTop) },
    midColor: { value: new THREE.Color(PALETTE.skyMid) },
    horizonColor: { value: new THREE.Color(PALETTE.horizon) },
    sunColor: { value: new THREE.Color(PALETTE.sun) },
    voidColor: { value: new THREE.Color(PALETTE.void) },
    sunDir: { value: new THREE.Vector3(0.45, 0.12, -0.88).normalize() },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(440, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunColor;
        uniform vec3 voidColor;
        uniform vec3 sunDir;
        varying vec3 vDir;
        void main() {
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y, -1.0, 1.0);
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
          col = mix(col, topColor, smoothstep(0.22, 0.78, h));
          float sun = pow(max(dot(dir, sunDir), 0.0), 120.0);
          float halo = pow(max(dot(dir, sunDir), 0.0), 9.0);
          col += sunColor * (sun * 1.1 + halo * 0.16);
          float band = pow(1.0 - clamp(abs(h), 0.0, 1.0), 10.0);
          col = mix(col, horizonColor, band * 0.32);
          col = mix(col, voidColor, 1.0 - smoothstep(-0.5, 0.0, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  sky.frustumCulled = false;
  scene.add(sky);

  // A scatter of faint dusk stars, fixed to the dome.
  const starPositions = new Float32Array(520 * 3);
  const starRand = seeded(99);
  for (let i = 0; i < 520; i += 1) {
    const theta = starRand() * Math.PI * 2;
    const y = 0.15 + starRand() * 0.85;
    const r = Math.sqrt(1 - y * y);
    starPositions[i * 3] = Math.cos(theta) * r * 400;
    starPositions[i * 3 + 1] = y * 400;
    starPositions[i * 3 + 2] = Math.sin(theta) * r * 400;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(
    starGeometry,
    new THREE.PointsMaterial({ color: 0xd6fff4, size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0.32, depthWrite: false, fog: false }),
  );
  stars.frustumCulled = false;
  scene.add(stars);

  // ---- light: a warm low sun, a cool sky bounce, and a teal rim ----
  scene.add(new THREE.HemisphereLight(0xa8e4da, 0x15242b, 1.05));
  const sunLight = new THREE.DirectionalLight(0xffd9a6, 2.1);
  sunLight.position.set(17, 22, -9);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -18;
  sunLight.shadow.camera.right = 18;
  sunLight.shadow.camera.top = 18;
  sunLight.shadow.camera.bottom = -18;
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 80;
  sunLight.shadow.bias = -0.0006;
  sunLight.shadow.normalBias = 0.035;
  scene.add(sunLight);
  const rimLight = new THREE.DirectionalLight(0x62d6cc, 0.7);
  rimLight.position.set(-18, 7, 14);
  scene.add(rimLight);

  // ---- the cloud sea far below, two drifting sheets ----
  const cloudTexture = makeCloudTexture();
  const cloudMaterialA = new THREE.MeshBasicMaterial({ map: cloudTexture, color: 0xbfe6df, transparent: true, opacity: 0.5, depthWrite: false });
  const cloudMaterialB = new THREE.MeshBasicMaterial({ map: cloudTexture, color: 0x7bb4b1, transparent: true, opacity: 0.36, depthWrite: false });
  const cloudA = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), cloudMaterialA);
  cloudA.rotation.x = -Math.PI / 2;
  cloudA.position.y = -58;
  scene.add(cloudA);
  const cloudB = new THREE.Mesh(new THREE.PlaneGeometry(640, 640), cloudMaterialB);
  cloudB.rotation.x = -Math.PI / 2;
  cloudB.position.y = -82;
  scene.add(cloudB);

  // ---- distant debris islets: silhouettes that sell the height ----
  const debris = new THREE.Group();
  const debrisRand = seeded(4242);
  const debrisMats = [
    new THREE.MeshLambertMaterial({ color: 0x5f8278 }),
    new THREE.MeshLambertMaterial({ color: 0x6f9c74 }),
    new THREE.MeshLambertMaterial({ color: 0x40455a }),
  ];
  const debrisBox = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2 + debrisRand() * 0.6;
    const distance = 28 + debrisRand() * 34;
    const cluster = new THREE.Group();
    cluster.position.set(Math.cos(angle) * distance, -4 - debrisRand() * 26, Math.sin(angle) * distance);
    cluster.userData.baseY = cluster.position.y;
    const chunks = 3 + Math.floor(debrisRand() * 4);
    for (let c = 0; c < chunks; c += 1) {
      const size = 0.8 + debrisRand() * 2.6;
      const block = new THREE.Mesh(debrisBox, debrisMats[Math.floor(debrisRand() * debrisMats.length)]);
      block.scale.set(size, size * (0.6 + debrisRand() * 0.8), size);
      block.position.set((debrisRand() - 0.5) * 5, (debrisRand() - 0.5) * 3, (debrisRand() - 0.5) * 5);
      block.rotation.y = debrisRand() * Math.PI;
      cluster.add(block);
    }
    debris.add(cluster);
  }
  scene.add(debris);

  // ---- blocks: one instanced mesh per kind ----
  const assets = createBlockAssets();
  const meshes = {};
  const counts = {};
  for (const block of SOLID_BLOCKS) {
    const mesh = new THREE.InstancedMesh(assets.geometry, assets.materials[block.key], CAPACITY);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    const white = new THREE.Color(1, 1, 1);
    for (let i = 0; i < CAPACITY; i += 1) {
      mesh.setMatrixAt(i, new THREE.Matrix4());
      mesh.setColorAt(i, white);
    }
    scene.add(mesh);
    meshes[block.key] = mesh;
    counts[block.key] = 0;
  }

  // ---- what the eye is on: a thin amber cage around the aimed block ----
  const highlight = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.012, 1.012, 1.012)),
    new THREE.LineBasicMaterial({ color: 0xffe0b0, transparent: true, opacity: 0.9 }),
  );
  highlight.visible = false;
  scene.add(highlight);

  // ---- the block held in the corner ----
  const handMaterial = new THREE.MeshBasicMaterial({ map: null, transparent: true, opacity: 0.96 });
  const hand = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), handMaterial);
  hand.scale.setScalar(0.24);
  hand.position.set(0.4, -0.33, -0.66);
  hand.rotation.set(0.18, -0.5, 0.1);
  hand.visible = false;
  camera.add(hand);

  // ---- motes: dust caught in the dusk light ----
  const motePositions = new Float32Array(MOTES * 3);
  const moteRand = seeded(2718);
  for (let i = 0; i < MOTES; i += 1) {
    const angle = moteRand() * Math.PI * 2;
    const radius = 5 + moteRand() * 34;
    motePositions[i * 3] = Math.cos(angle) * radius;
    motePositions[i * 3 + 1] = -14 + moteRand() * 40;
    motePositions[i * 3 + 2] = Math.sin(angle) * radius;
  }
  const moteGeometry = new THREE.BufferGeometry();
  moteGeometry.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const motes = new THREE.Points(
    moteGeometry,
    new THREE.PointsMaterial({ color: 0xffcf96, size: 0.13, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  scene.add(motes);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const white = new THREE.Color(1, 1, 1);
  const crackTint = new THREE.Color(1, 0.45, 0.22);
  let lastRevision = -1;
  let lastWorld = null;
  let lastSelected = null;

  /** Rebuild the instance buffers from the grid. */
  function syncBlocks(world) {
    for (const block of SOLID_BLOCKS) counts[block.key] = 0;
    world.forEachSolid((x, y, z, id, key) => {
      const mesh = meshes[key];
      const n = counts[key];
      if (!mesh || n >= CAPACITY) return;
      const crack = world.crackAt(x, y, z);
      const hash = ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0;
      const shade = 0.92 + (hash % 1000) / 1000 * 0.14;
      let scale = 1;
      dummy.position.set(x + 0.5, y + 0.5, z + 0.5);
      dummy.rotation.set(0, 0, 0);

      if (crack) {
        const progress = Math.min(1, Math.max(0, 1 - crack.t / crack.total));
        const wobble = Math.sin(progress * 34 + hash % 7);
        scale = 1 - progress * 0.1 - (0.5 + 0.5 * wobble) * 0.03;
        dummy.position.x += wobble * progress * 0.05;
        dummy.position.z += Math.cos(progress * 29 + hash % 5) * progress * 0.05;
        dummy.rotation.y = wobble * progress * 0.06;
        tint.copy(crackTint).multiplyScalar(shade);
      } else {
        tint.copy(white).multiplyScalar(shade);
      }

      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      mesh.setColorAt(n, tint);
      counts[key] = n + 1;
    });

    for (const block of SOLID_BLOCKS) {
      const mesh = meshes[block.key];
      mesh.count = counts[block.key];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  return {
    camera,
    renderer,

    /**
     * Draw one frame. `frame` carries the world, the walker, the mode, the aimed block, the selected
     * hotbar key, the accumulated shake and the clock.
     */
    draw(frame) {
      const { world, player, mode, target, selectedKey, time, shake } = frame;
      const title = mode === 'title';

      if (title) {
        const angle = (time / TITLE_CAM.turn) * Math.PI * 2;
        const lift = Math.sin(time * 0.16) * 1.2;
        camera.position.set(Math.cos(angle) * TITLE_CAM.radius, TITLE_CAM.height + lift, Math.sin(angle) * TITLE_CAM.radius);
        camera.up.set(0, 1, 0);
        camera.lookAt(0, TITLE_CAM.lookHeight, 0);
      } else {
        const eye = player.eye();
        const bob = player.onGround && player.groundSpeed > 0.4 ? player.bob : player.bob * 0.15;
        camera.position.set(eye.x + Math.sin(bob) * 0.022, eye.y + Math.sin(bob * 2) * 0.035, eye.z);
        if (shake > 0.001) {
          camera.position.x += (Math.random() - 0.5) * shake * 0.12;
          camera.position.y += (Math.random() - 0.5) * shake * 0.1;
          camera.position.z += (Math.random() - 0.5) * shake * 0.12;
        }
        camera.rotation.set(player.pitch, player.yaw, shake > 0.001 ? (Math.random() - 0.5) * shake * 0.02 : 0);
      }

      sky.position.copy(camera.position);
      stars.position.copy(camera.position);
      stars.rotation.y = time * 0.004;

      const animating = world !== lastWorld || world.revision !== lastRevision || world.cracks.size > 0;
      if (animating) {
        syncBlocks(world);
        lastWorld = world;
        lastRevision = world.revision;
      }

      highlight.visible = !title && Boolean(target);
      if (target) {
        highlight.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
        const pulse = 1 + Math.sin(time * 5) * 0.012;
        highlight.scale.setScalar(pulse);
      }

      if (selectedKey) {
        const material = assets.materials[selectedKey];
        if (material && lastSelected !== selectedKey) {
          handMaterial.map = material.map;
          handMaterial.color.copy(material.color);
          handMaterial.needsUpdate = true;
          lastSelected = selectedKey;
        }
        hand.visible = !title;
        hand.position.y = -0.33 + Math.sin(player.bob) * 0.018;
        hand.rotation.z = 0.1 + Math.sin(player.bob * 0.5) * 0.05;
      } else {
        hand.visible = false;
      }

      motes.rotation.y = time * 0.012;
      cloudA.rotation.z = time * 0.003;
      cloudB.rotation.z = -time * 0.002;
      debris.children.forEach((cluster, index) => {
        cluster.position.y = cluster.userData.baseY + Math.sin(time * 0.35 + index * 1.7) * 0.6;
        cluster.rotation.y = Math.sin(time * 0.08 + index) * 0.16;
      });

      renderer.render(scene, camera);
    },
  };
}
