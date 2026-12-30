import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import './style.css';

const WORLD_SIZE = 1200;
const PLAYER_CASTLE_POSITION = new THREE.Vector2(-24, 0);
const ENEMY_CASTLE_POSITION = new THREE.Vector2(24, 0);
const SAVE_KEY = 'throne-war-save-v2';
const CHARACTER_HEIGHT = 3.2;
const CHARACTER_ASSETS = {
  knight: './models/characters/Knight.glb',
  barbarian: './models/characters/Barbarian.glb'
};
const CASTLE_ASSETS = [
  'wall.glb',
  'wall-doorway.glb',
  'tower-square-base.glb',
  'tower-square-mid.glb',
  'tower-square-top-roof-high.glb',
  'tower-square-mid-open.glb',
  'tower-square-top-roof.glb',
  'gate.glb',
  'door.glb'
];
const weapons = [
  { id: 'sword', name: 'Qirollik qilichi', price: 0, damage: 25, range: 9, cooldown: 420 },
  { id: 'axe', name: 'Urush boltasi', price: 80, damage: 40, range: 8, cooldown: 620 },
  { id: 'spear', name: 'Uzun nayza', price: 120, damage: 20, range: 14, cooldown: 370 }
];
const characters = [
  { id: 'hero', name: 'Ritsar', model: 'knight', price: 0, maxHealth: 100, speed: 12 },
  { id: 'scout', name: 'Tezkor soqchi', model: 'knight', price: 100, maxHealth: 85, speed: 15 },
  { id: 'guardian', name: 'Barbar', model: 'barbarian', price: 150, maxHealth: 140, speed: 9.5 }
];

function readSave() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
    return {
      coins: Number.isFinite(saved.coins) ? Math.max(0, saved.coins) : 0,
      unlockedWeapons: Array.isArray(saved.unlockedWeapons) ? saved.unlockedWeapons : ['sword'],
      equippedWeapon: typeof saved.equippedWeapon === 'string' ? saved.equippedWeapon : 'sword',
      unlockedCharacters: Array.isArray(saved.unlockedCharacters) ? saved.unlockedCharacters : ['hero'],
      equippedCharacter: typeof saved.equippedCharacter === 'string' ? saved.equippedCharacter : 'hero'
    };
  } catch {
    return {
      coins: 0,
      unlockedWeapons: ['sword'],
      equippedWeapon: 'sword',
      unlockedCharacters: ['hero'],
      equippedCharacter: 'hero'
    };
  }
}

const save = readSave();
let coins = save.coins;
let equippedWeapon = weapons.find((weapon) => weapon.id === save.equippedWeapon) || weapons[0];
let equippedCharacter = characters.find((character) => character.id === save.equippedCharacter) || characters[0];
let maxHealth = equippedCharacter.maxHealth;
let shopOpen = false;
let gameStarted = false;
let gameTime = 0;

const gltfLoader = new GLTFLoader();
const [knightAsset, barbarianAsset, castleModels] = await Promise.all([
  gltfLoader.loadAsync(CHARACTER_ASSETS.knight),
  gltfLoader.loadAsync(CHARACTER_ASSETS.barbarian),
  Promise.all(CASTLE_ASSETS.map(async (filename) => [
    filename,
    await gltfLoader.loadAsync(`./models/castle/${filename}`)
  ])).then((entries) => Object.fromEntries(entries))
]);

const ui = {
  joystick: document.querySelector('#joystick'),
  stick: document.querySelector('#joystick-stick'),
  attack: document.querySelector('#attack'),
  portraitGate: document.querySelector('#portrait-gate'),
  startScreen: document.querySelector('#start-screen'),
  startButton: document.querySelector('#start-button'),
  workshopButton: document.querySelector('#workshop-button'),
  shopOverlay: document.querySelector('#shop-overlay'),
  shopClose: document.querySelector('#shop-close'),
  shopCoins: document.querySelector('#shop-coins'),
  shopItems: document.querySelector('#shop-items'),
  startMessage: document.querySelector('#start-message')
};
const status = document.querySelector('#status');

const move = new THREE.Vector2();
let joystickPointer = null;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x88b8de);
scene.fog = new THREE.FogExp2(0x9ab6c8, 0.0042);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 700);
camera.position.set(18, 24, 28);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
document.querySelector('#game').appendChild(renderer.domElement);

const hemisphere = new THREE.HemisphereLight(0xd9efff, 0x4a553c, 2.1);
scene.add(hemisphere);

const sunlight = new THREE.DirectionalLight(0xfff1d2, 3.2);
sunlight.position.set(-90, 130, 45);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(2048, 2048);
sunlight.shadow.camera.left = -90;
sunlight.shadow.camera.right = 90;
sunlight.shadow.camera.top = 90;
sunlight.shadow.camera.bottom = -90;
sunlight.shadow.camera.near = 1;
sunlight.shadow.camera.far = 280;
scene.add(sunlight);

function terrainHeight(x, z) {
  const ridges =
    Math.sin(x * 0.018) * 3.2 +
    Math.cos(z * 0.014) * 2.7 +
    Math.sin((x + z) * 0.028) * 1.5 +
    Math.cos((x - z) * 0.047) * 0.8;

  const mountainNorth = Math.max(0, 1 - Math.hypot(x - 330, z + 290) / 360);
  const mountainWest = Math.max(0, 1 - Math.hypot(x + 365, z - 40) / 320);
  const mountainEast = Math.max(0, 1 - Math.hypot(x - 240, z - 340) / 270);
  const hills = mountainNorth ** 3 * 55 + mountainWest ** 3 * 46 + mountainEast ** 3 * 48;

  const valley = Math.exp(-(x * x + z * z) / 18000) * 2.5;
  return ridges + hills - valley;
}

const terrainGeometry = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 180, 180);
terrainGeometry.rotateX(-Math.PI / 2);
const terrainPositions = terrainGeometry.attributes.position;
for (let i = 0; i < terrainPositions.count; i += 1) {
  const x = terrainPositions.getX(i);
  const z = terrainPositions.getZ(i);
  terrainPositions.setY(i, terrainHeight(x, z));
}
terrainGeometry.computeVertexNormals();

const terrain = new THREE.Mesh(
  terrainGeometry,
  new THREE.MeshStandardMaterial({
    color: 0x66864a,
    roughness: 0.96,
    metalness: 0
  })
);
terrain.receiveShadow = true;
scene.add(terrain);

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

const random = seededRandom(92841);
const trunkGeometry = new THREE.CylinderGeometry(0.22, 0.38, 2.8, 7);
const crownGeometry = new THREE.ConeGeometry(1.8, 5.2, 8);
const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x4d351f, roughness: 1 });
const crownMaterial = new THREE.MeshStandardMaterial({ color: 0x31592f, roughness: 0.9 });
const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, 850);
const crowns = new THREE.InstancedMesh(crownGeometry, crownMaterial, 850);
trunks.castShadow = true;
crowns.castShadow = true;
trunks.receiveShadow = true;
crowns.receiveShadow = true;

const transform = new THREE.Object3D();
let treeIndex = 0;
for (let i = 0; i < 1500 && treeIndex < 850; i += 1) {
  const x = (random() - 0.5) * 1080;
  const z = (random() - 0.5) * 1080;
  if (Math.hypot(x, z) < 58) continue;
  if (terrainHeight(x, z) > 42) continue;

  const scale = 0.75 + random() * 1.05;
  const y = terrainHeight(x, z);
  transform.position.set(x, y + 1.4 * scale, z);
  transform.rotation.y = random() * Math.PI * 2;
  transform.scale.set(scale, scale, scale);
  transform.updateMatrix();
  trunks.setMatrixAt(treeIndex, transform.matrix);

  transform.position.set(x, y + 4.6 * scale, z);
  transform.updateMatrix();
  crowns.setMatrixAt(treeIndex, transform.matrix);
  treeIndex += 1;
}
trunks.count = treeIndex;
crowns.count = treeIndex;
scene.add(trunks, crowns);

const actors = [];
const enemies = [];
const allies = [];
const archers = [];
const arrows = [];
const castleColliders = [];
const workshopRaycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
let wave = 1;
let health = maxHealth;
let lastDamageTime = -Infinity;
let wavePending = false;
let attackCooldownUntil = 0;
let playerRespawnAt = Infinity;
const wallHeight = 3.14;

const characterTemplates = {
  knight: knightAsset.scene,
  barbarian: barbarianAsset.scene
};
const characterClips = {
  knight: knightAsset.animations,
  barbarian: barbarianAsset.animations
};

function prepareStaticModel(model) {
  model.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
  });
  return model;
}

function addMeleeWeapon(model, kind = 'sword') {
  const hand = model.getObjectByName('hand.r') || model.getObjectByName('handslot.r');
  if (!hand) return;

  const weapon = new THREE.Group();
  const bladeColor = kind === 'axe' ? 0xbcc4cd : 0xe7edf2;
  const blade = new THREE.Mesh(
    kind === 'axe'
      ? new THREE.BoxGeometry(0.13, 0.43, 0.07)
      : new THREE.BoxGeometry(kind === 'spear' ? 0.1 : 0.075, kind === 'spear' ? 1.15 : 0.62, 0.045),
    new THREE.MeshStandardMaterial({ color: bladeColor, metalness: 0.78, roughness: 0.28 })
  );
  blade.position.y = kind === 'spear' ? 0.62 : 0.37;
  blade.castShadow = true;
  weapon.add(blade);

  const guard = new THREE.Mesh(
    new THREE.BoxGeometry(kind === 'axe' ? 0.36 : 0.28, 0.07, 0.09),
    new THREE.MeshStandardMaterial({ color: 0xc28b35, metalness: 0.58, roughness: 0.36 })
  );
  guard.position.y = 0.06;
  weapon.add(guard);

  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.045, 0.26, 6),
    new THREE.MeshStandardMaterial({ color: 0x513722, roughness: 0.85 })
  );
  grip.position.y = -0.1;
  weapon.add(grip);
  hand.add(weapon);
}

function addBow(model) {
  const hand = model.getObjectByName('hand.l') || model.getObjectByName('handslot.l');
  if (!hand) return;

  const bow = new THREE.Group();
  const arc = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.46, 0),
    new THREE.Vector3(0.26, -0.28, 0),
    new THREE.Vector3(0.35, 0, 0),
    new THREE.Vector3(0.26, 0.28, 0),
    new THREE.Vector3(0, 0.46, 0)
  ]);
  const wood = new THREE.Mesh(
    new THREE.TubeGeometry(arc, 20, 0.035, 5, false),
    new THREE.MeshStandardMaterial({ color: 0x794b28, roughness: 0.72 })
  );
  bow.add(wood);

  const string = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -0.46, 0),
      new THREE.Vector3(-0.02, 0, 0),
      new THREE.Vector3(0, 0.46, 0)
    ]),
    new THREE.LineBasicMaterial({ color: 0xe4d6b8 })
  );
  bow.add(string);
  hand.add(bow);
}

function playActorAnimation(actor, state, force = false) {
  if (actor.userData.dead && state !== 'death') return;
  if (!force && actor.userData.actionState === state) return;

  const names = {
    idle: ['Idle'],
    walk: ['Walking_A', 'Walking_B', 'Walking_C'],
    run: ['Running_A', 'Running_B'],
    attack: ['1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Chop'],
    shoot: ['2H_Ranged_Shoot', '1H_Ranged_Shoot', '2H_Ranged_Shooting'],
    death: ['Death_A', 'Death_B']
  };
  const clip = names[state]
    ?.map((name) => actor.userData.clips.find((candidate) => candidate.name === name))
    .find(Boolean);
  if (!clip) {
    if (state !== 'idle') playActorAnimation(actor, 'idle', true);
    return;
  }

  const previous = actor.userData.currentAction;
  const action = actor.userData.mixer.clipAction(clip);
  const oneShot = ['attack', 'shoot', 'death'].includes(state);
  action.reset();
  action.enabled = true;
  action.setLoop(oneShot ? THREE.LoopOnce : THREE.LoopRepeat, oneShot ? 1 : Infinity);
  action.clampWhenFinished = state === 'death';
  action.fadeIn(0.16);
  action.play();
  if (previous && previous !== action) previous.fadeOut(0.16);
  actor.userData.currentAction = action;
  actor.userData.actionState = state;
}

function makeActor(templateKey, role, equipment = 'sword') {
  const model = cloneSkeleton(characterTemplates[templateKey]);
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const originalHeight = Math.max(0.1, bounds.max.y - bounds.min.y);
  const scale = CHARACTER_HEIGHT / originalHeight;
  model.scale.setScalar(scale);
  model.position.y = -bounds.min.y * scale;
  model.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
  });

  const actor = new THREE.Group();
  actor.name = role;
  actor.add(model);
  actor.userData.model = model;
  actor.userData.role = role;
  actor.userData.clips = characterClips[templateKey];
  actor.userData.mixer = new THREE.AnimationMixer(model);
  actor.userData.actionState = '';
  actor.userData.moving = false;
  actor.userData.dead = false;
  actor.userData.health = role === 'enemy' ? 50 : role === 'guard' ? 90 : role === 'archer' ? 70 : maxHealth;
  actor.userData.maxHealth = actor.userData.health;
  actor.userData.damage = role === 'enemy' ? 8 : role === 'guard' ? 16 : 25;
  actor.userData.speed = role === 'enemy' ? 4.5 : role === 'guard' ? 6.5 : 7.5;
  actor.userData.attackRange = role === 'enemy' ? 2.2 : 2.6;
  actor.userData.attackCooldown = 900;
  actor.userData.lastAttack = 0;
  actor.userData.height = CHARACTER_HEIGHT;
  actor.userData.removeAt = Infinity;
  actor.userData.mixer.addEventListener('finished', (event) => {
    if (event.action !== actor.userData.currentAction || actor.userData.dead) return;
    if (actor.userData.actionState === 'attack' || actor.userData.actionState === 'shoot') {
      playActorAnimation(actor, actor.userData.moving ? 'walk' : 'idle', true);
    }
  });

  if (equipment === 'bow') addBow(model);
  else if (equipment !== 'none') addMeleeWeapon(model, equipment);

  actors.push(actor);
  playActorAnimation(actor, 'idle', true);
  return actor;
}

function setActorOnGround(actor, x, z, heightOffset = 0) {
  actor.position.set(x, terrainHeight(x, z) + heightOffset, z);
}

function canMoveTo(actor, x, z) {
  const radius = actor.userData.role === 'player' ? 0.65 : 0.55;
  for (const collider of castleColliders) {
    const nearestX = THREE.MathUtils.clamp(x, collider.minX, collider.maxX);
    const nearestZ = THREE.MathUtils.clamp(z, collider.minZ, collider.maxZ);
    if ((x - nearestX) ** 2 + (z - nearestZ) ** 2 < radius ** 2) return false;
  }
  return true;
}

function moveActor(actor, direction, speed, delta) {
  let moved = false;
  const nextX = actor.position.x + direction.x * speed * delta;
  if (canMoveTo(actor, nextX, actor.position.z)) {
    actor.position.x = nextX;
    moved = true;
  }
  const nextZ = actor.position.z + direction.z * speed * delta;
  if (canMoveTo(actor, actor.position.x, nextZ)) {
    actor.position.z = nextZ;
    moved = true;
  }
  actor.position.y = THREE.MathUtils.lerp(actor.position.y, terrainHeight(actor.position.x, actor.position.z), 0.22);
  actor.userData.moving = moved;
  if (!['attack', 'shoot'].includes(actor.userData.actionState)) {
    playActorAnimation(actor, moved ? 'walk' : 'idle');
  }
  if (moved) actor.rotation.y = Math.atan2(direction.x, direction.z);
  return moved;
}

function addCastlePiece(castle, filename, x, z, y, scale, rotationY = 0, solid = false) {
  const asset = castleModels[filename];
  const piece = prepareStaticModel(asset.scene.clone(true));
  piece.position.set(x, y, z);
  piece.scale.copy(scale);
  piece.rotation.y = rotationY;
  castle.add(piece);
  if (solid) {
    piece.updateWorldMatrix(true, true);
    const bounds = new THREE.Box3().setFromObject(piece);
    castleColliders.push({
      minX: bounds.min.x,
      maxX: bounds.max.x,
      minZ: bounds.min.z,
      maxZ: bounds.max.z
    });
  }
  return piece;
}

function buildCastle(center, enemyCastle = false) {
  const baseHeight = terrainHeight(center.x, center.y);
  const castle = new THREE.Group();
  castle.position.set(center.x, baseHeight, center.y);
  castle.name = enemyCastle ? 'Enemy Castle' : 'Player Castle';
  scene.add(castle);

  const wallScale = new THREE.Vector3(4, 2.4, 1.4);
  const wallOffsets = [-8, -4, 0, 4, 8];
  for (const zSide of [-10, 10]) {
    for (const xOffset of wallOffsets) {
      const localX = xOffset;
      const localZ = zSide;
      const y = terrainHeight(center.x + localX, center.y + localZ) - baseHeight;
      addCastlePiece(castle, 'wall.glb', localX, localZ, y, wallScale, 0, true);
    }
  }

  const gateSide = enemyCastle ? -1 : 1;
  for (const xSide of [-10, 10]) {
    const sideHasGate = xSide === gateSide * 10;
    for (const zOffset of sideHasGate ? [-8, -4, 4, 8] : wallOffsets) {
      const y = terrainHeight(center.x + xSide, center.y + zOffset) - baseHeight;
      addCastlePiece(castle, 'wall.glb', xSide, zOffset, y, wallScale, Math.PI / 2, true);
    }

    if (sideHasGate) {
      const doorwayY = terrainHeight(center.x + xSide, center.y) - baseHeight;
      addCastlePiece(
        castle,
        'wall-doorway.glb',
        xSide,
        0,
        doorwayY,
        wallScale,
        gateSide * Math.PI / 2,
        false
      );
      addCastlePiece(
        castle,
        'gate.glb',
        xSide - gateSide * 0.7,
        0,
        doorwayY,
        new THREE.Vector3(3.2, 2.4, 1),
        -gateSide * Math.PI / 2,
        false
      );
      addCastlePiece(
        castle,
        'door.glb',
        xSide - gateSide * 0.9,
        0,
        doorwayY,
        new THREE.Vector3(2.2, 2.4, 1.5),
        -gateSide * Math.PI / 2,
        false
      );
    }
  }

  for (const xSide of [-10, 10]) {
    for (const zSide of [-10, 10]) {
      const y = terrainHeight(center.x + xSide, center.y + zSide) - baseHeight;
      addCastlePiece(castle, 'tower-square-base.glb', xSide, zSide, y, new THREE.Vector3(3, 3, 3), 0, true);
      addCastlePiece(castle, 'tower-square-mid.glb', xSide, zSide, y + 3.03, new THREE.Vector3(3, 3, 3));
      addCastlePiece(castle, 'tower-square-top-roof-high.glb', xSide, zSide, y + 6.06, new THREE.Vector3(3, 3, 3));
    }
  }

  let workshop = null;
  if (!enemyCastle) {
    workshop = new THREE.Group();
    workshop.name = 'Castle Workshop';
    const workshopX = -4;
    const workshopZ = 3;
    const workshopBaseY = terrainHeight(center.x + workshopX, center.y + workshopZ) - baseHeight;
    workshop.position.set(workshopX, workshopBaseY, workshopZ);
    castle.add(workshop);

    addCastlePiece(workshop, 'tower-square-base.glb', 0, 0, 0, new THREE.Vector3(2.4, 2.1, 2.4));
    addCastlePiece(workshop, 'tower-square-mid-open.glb', 0, 0, 2.12, new THREE.Vector3(2.4, 2.1, 2.4));
    addCastlePiece(workshop, 'tower-square-top-roof.glb', 0, 0, 4.24, new THREE.Vector3(2.4, 2.1, 2.4));

    const forge = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.8, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x6a4830, roughness: 0.9 })
    );
    forge.position.set(1.7, 0.4, 0.2);
    forge.castShadow = true;
    workshop.add(forge);

    workshop.updateWorldMatrix(true, true);
    const bounds = new THREE.Box3().setFromObject(workshop);
    castleColliders.push({
      minX: bounds.min.x,
      maxX: bounds.max.x,
      minZ: bounds.min.z,
      maxZ: bounds.max.z
    });
  }

  castle.updateMatrixWorld(true);
  return { root: castle, workshop };
}

const playerCastleData = buildCastle(PLAYER_CASTLE_POSITION);
const enemyCastleData = buildCastle(ENEMY_CASTLE_POSITION, true);
const playerCastle = playerCastleData.root;
const workshopRoot = playerCastleData.workshop;
const enemyCastle = enemyCastleData.root;

let player = makeActor(equippedCharacter.model, 'player', equippedWeapon.id);
setActorOnGround(player, PLAYER_CASTLE_POSITION.x + 6, PLAYER_CASTLE_POSITION.y);
player.rotation.y = Math.PI / 2;
scene.add(player);

function replacePlayerActor() {
  const previous = player;
  const position = previous.position.clone();
  const rotation = previous.rotation.clone();
  const wasDead = previous.userData.dead;
  const actorIndex = actors.indexOf(previous);
  if (actorIndex >= 0) actors.splice(actorIndex, 1);
  scene.remove(previous);

  player = makeActor(equippedCharacter.model, 'player', equippedWeapon.id);
  player.position.copy(position);
  player.rotation.copy(rotation);
  player.userData.health = health;
  scene.add(player);
  if (wasDead) {
    player.userData.dead = true;
    playActorAnimation(player, 'death', true);
  }
}

for (let index = 0; index < 2; index += 1) {
  const guard = makeActor('knight', 'guard', 'sword');
  guard.userData.homeX = PLAYER_CASTLE_POSITION.x + 3;
  guard.userData.homeZ = PLAYER_CASTLE_POSITION.y + (index === 0 ? -4 : 4);
  setActorOnGround(guard, guard.userData.homeX, guard.userData.homeZ);
  scene.add(guard);
  allies.push(guard);
}

for (let index = 0; index < 3; index += 1) {
  const archer = makeActor('knight', 'archer', 'bow');
  archer.userData.homeX = PLAYER_CASTLE_POSITION.x + (index - 1) * 5;
  archer.userData.homeZ = PLAYER_CASTLE_POSITION.y - 10;
  archer.userData.phase = index * 1.8;
  archer.userData.nextShot = 0;
  setActorOnGround(archer, archer.userData.homeX, archer.userData.homeZ, wallHeight);
  scene.add(archer);
  archers.push(archer);
}

function spawnWave() {
  if (shopOpen) {
    setTimeout(spawnWave, 500);
    return;
  }
  wavePending = false;
  enemies.length = 0;
  const count = 3 + wave * 2;
  for (let i = 0; i < count; i += 1) {
    const z = THREE.MathUtils.clamp((i - (count - 1) / 2) * 1.6, -3.2, 3.2);
    const x = ENEMY_CASTLE_POSITION.x - 4 + Math.random() * 1.5;
    const enemy = makeActor('barbarian', 'enemy', 'axe');
    setActorOnGround(enemy, x, z);
    enemy.rotation.y = -Math.PI / 2;
    scene.add(enemy);
    enemies.push(enemy);
  }
  updateStatus();
}

function updateStatus(extra = '') {
  status.textContent = `To‘lqin ${wave} | ❤️ ${Math.max(0, health)} | 🪙 ${coins} | Dushman ${enemies.filter((enemy) => !enemy.userData.defeated).length}${extra}`;
}

function persistProgress() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      coins,
      unlockedWeapons: save.unlockedWeapons,
      equippedWeapon: equippedWeapon.id,
      unlockedCharacters: save.unlockedCharacters,
      equippedCharacter: equippedCharacter.id
    }));
  } catch {
    status.textContent = 'Saqlash imkoni yo‘q | Brauzer xotirasini tekshiring';
  }
}

function renderShop() {
  ui.shopCoins.textContent = `🪙 Tangalar: ${coins}`;
  ui.shopItems.replaceChildren();

  const entries = [
    ...weapons.map((item) => ({ ...item, category: 'weapon' })),
    ...characters.map((item) => ({ ...item, category: 'character' }))
  ];

  for (const item of entries) {
    const unlockedList = item.category === 'weapon' ? save.unlockedWeapons : save.unlockedCharacters;
    const equipped = item.category === 'weapon'
      ? equippedWeapon.id === item.id
      : equippedCharacter.id === item.id;
    const unlocked = unlockedList.includes(item.id);

    const card = document.createElement('article');
    card.className = 'shop-item';
    const details = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = item.name;
    const description = document.createElement('p');
    description.textContent = item.category === 'weapon'
      ? `Zarba ${item.damage} · Masofa ${item.range}m`
      : `HP ${item.maxHealth} · Tezlik ${item.speed}`;
    details.append(title, description);

    const button = document.createElement('button');
    if (equipped) {
      button.textContent = 'Tanlangan';
      button.disabled = true;
    } else if (unlocked) {
      button.textContent = 'Tanlash';
      button.addEventListener('click', () => equipShopItem(item));
    } else {
      button.textContent = `🪙 ${item.price}`;
      button.disabled = coins < item.price;
      button.addEventListener('click', () => buyShopItem(item));
    }

    card.append(details, button);
    ui.shopItems.append(card);
  }
}

function equipShopItem(item) {
  let replacePlayer = false;
  if (item.category === 'weapon') {
    equippedWeapon = weapons.find((weapon) => weapon.id === item.id);
    replacePlayer = true;
  } else {
    equippedCharacter = characters.find((character) => character.id === item.id);
    maxHealth = equippedCharacter.maxHealth;
    health = maxHealth;
    replacePlayer = true;
  }
  if (replacePlayer) replacePlayerActor();
  persistProgress();
  updateStatus();
  renderShop();
}

function buyShopItem(item) {
  const unlockedList = item.category === 'weapon' ? save.unlockedWeapons : save.unlockedCharacters;
  if (unlockedList.includes(item.id) || coins < item.price) return;
  coins -= item.price;
  unlockedList.push(item.id);
  persistProgress();
  equipShopItem(item);
}

function openWorkshop() {
  shopOpen = true;
  move.set(0, 0);
  ui.stick.style.transform = 'translate(-50%, -50%)';
  renderShop();
  ui.shopOverlay.hidden = false;
}

function closeWorkshop() {
  shopOpen = false;
  ui.shopOverlay.hidden = true;
}

function defeatEnemy(enemy) {
  if (!enemy.parent || enemy.userData.defeated) return;
  enemy.userData.defeated = true;
  enemy.userData.dead = true;
  enemy.userData.removeAt = gameTime + 1500;
  playActorAnimation(enemy, 'death', true);
  coins += 10;
  persistProgress();
  updateStatus();

  if (!wavePending && enemies.every((item) => item.userData.defeated)) {
    wavePending = true;
    wave += 1;
    health = Math.min(maxHealth, health + 20);
    updateStatus(' | Yangi to‘lqin!');
    setTimeout(spawnWave, 1500);
  }
}

function fireArrow(archer, enemy, now) {
  const direction = enemy.position.clone().sub(archer.position);
  direction.normalize();

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 1.4, 6),
    new THREE.MeshStandardMaterial({ color: 0xb7824c, roughness: 0.7 })
  );
  const arrowHead = new THREE.Mesh(
    new THREE.ConeGeometry(0.15, 0.34, 6),
    new THREE.MeshStandardMaterial({ color: 0xd5d9dc, metalness: 0.65, roughness: 0.35 })
  );
  arrowHead.position.y = 0.82;
  const arrow = new THREE.Group();
  arrow.add(shaft, arrowHead);
  arrow.position.copy(archer.position);
  arrow.position.y += 0.25;
  arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
  arrow.userData.velocity = direction.multiplyScalar(40);
  arrow.userData.target = enemy;
  arrow.userData.expires = now + 2400;
  scene.add(arrow);
  arrows.push(arrow);
}

function updateArchers(now) {
  for (const [index, archer] of archers.entries()) {
    const patrol = Math.sin(now / 1300 + archer.userData.phase) * 1.8;
    const x = archer.userData.homeX + patrol;
    setActorOnGround(archer, x, archer.userData.homeZ, wallHeight);
    archer.userData.moving = Math.abs(Math.cos(now / 1300 + archer.userData.phase)) > 0.15;
    if (archer.userData.actionState !== 'shoot') {
      playActorAnimation(archer, archer.userData.moving ? 'walk' : 'idle');
    }

    if (now < archer.userData.nextShot) continue;
    let target = null;
    let nearestDistance = 18;
    for (const enemy of enemies) {
      if (!enemy.parent) continue;
      const distance = Math.hypot(enemy.position.x - x, enemy.position.z - archer.userData.homeZ);
      if (distance < nearestDistance) {
        target = enemy;
        nearestDistance = distance;
      }
    }

    if (target) {
      archer.userData.nextShot = now + 1450 + index * 120;
      archer.rotation.y = Math.atan2(target.position.x - archer.position.x, target.position.z - archer.position.z);
      playActorAnimation(archer, 'shoot', true);
      fireArrow(archer, target, now);
    }
  }
}

function updateArrows(delta, now) {
  for (let index = arrows.length - 1; index >= 0; index -= 1) {
    const arrow = arrows[index];
    arrow.position.addScaledVector(arrow.userData.velocity, delta);
    const target = arrow.userData.target;
    if (!target.parent || target.userData.defeated || now >= arrow.userData.expires ||
        arrow.position.distanceTo(target.position) < 1.8) {
      if (target.parent && !target.userData.defeated && now < arrow.userData.expires) {
        target.userData.health -= 15;
        if (target.userData.health <= 0) defeatEnemy(target);
      }
      scene.remove(arrow);
      arrow.traverse((object) => {
        object.geometry?.dispose();
        if (object.material) object.material.dispose();
      });
      arrows.splice(index, 1);
    }
  }
}

function updateOrientation() {
  const landscape = window.innerWidth >= window.innerHeight;
  ui.portraitGate.hidden = landscape;
  return landscape;
}

ui.startButton.addEventListener('click', async () => {
  ui.startButton.disabled = true;
  try {
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    }
    if (screen.orientation?.lock) {
      try {
        await screen.orientation.lock('landscape');
      } catch {
        // Some mobile browsers only permit orientation changes through device settings.
      }
    }
    gameStarted = true;
    ui.startScreen.hidden = true;
    updateStatus();
  } catch {
    ui.startMessage.textContent = 'To‘liq ekran ruxsati berilmadi. Brauzer sozlamasidan ruxsat bering.';
    ui.startButton.disabled = false;
  }
  updateOrientation();
});

window.addEventListener('resize', updateOrientation);
window.addEventListener('orientationchange', () => {
  updateOrientation();
  move.set(0, 0);
  ui.stick.style.transform = 'translate(-50%, -50%)';
});
updateOrientation();

ui.workshopButton.addEventListener('click', openWorkshop);
ui.shopClose.addEventListener('click', closeWorkshop);
ui.shopOverlay.addEventListener('pointerdown', (event) => {
  if (event.target === ui.shopOverlay) closeWorkshop();
});

renderer.domElement.addEventListener('pointerdown', (event) => {
  if (!gameStarted || shopOpen || !updateOrientation()) return;
  const bounds = renderer.domElement.getBoundingClientRect();
  pointerNdc.set(
    ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
    -((event.clientY - bounds.top) / bounds.height) * 2 + 1
  );
  workshopRaycaster.setFromCamera(pointerNdc, camera);
  if (workshopRaycaster.intersectObject(workshopRoot, true).length > 0) openWorkshop();
});

const keys = new Set();
window.addEventListener('keydown', (event) => {
  keys.add(event.code);
  if (event.code === 'Space') attack();
});
window.addEventListener('keyup', (event) => keys.delete(event.code));

function setJoystick(event) {
  const rect = ui.joystick.getBoundingClientRect();
  const dx = event.clientX - (rect.left + rect.width / 2);
  const dy = event.clientY - (rect.top + rect.height / 2);
  const radius = rect.width * 0.34;
  const length = Math.hypot(dx, dy);
  const scale = length > radius ? radius / length : 1;
  const x = dx * scale;
  const y = dy * scale;
  ui.stick.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
  move.set(x / radius, y / radius);
}

function resetJoystick() {
  joystickPointer = null;
  ui.stick.style.transform = 'translate(-50%, -50%)';
  move.set(0, 0);
}

ui.joystick.addEventListener('pointerdown', (event) => {
  joystickPointer = event.pointerId;
  ui.joystick.setPointerCapture(event.pointerId);
  setJoystick(event);
});
ui.joystick.addEventListener('pointermove', (event) => {
  if (event.pointerId === joystickPointer) setJoystick(event);
});
ui.joystick.addEventListener('pointerup', (event) => {
  if (event.pointerId === joystickPointer) resetJoystick();
});
ui.joystick.addEventListener('pointercancel', resetJoystick);

let playerFacing = new THREE.Vector3(0, 0, 1);
function attack() {
  if (!gameStarted || shopOpen || player.userData.dead || !updateOrientation() || gameTime < attackCooldownUntil) return;
  attackCooldownUntil = gameTime + equippedWeapon.cooldown;
  playActorAnimation(player, 'attack', true);

  for (const enemy of [...enemies]) {
    if (!enemy.parent || enemy.userData.defeated) continue;
    const offset = enemy.position.clone().sub(player.position);
    const distance = offset.length();
    if (distance <= equippedWeapon.range && offset.normalize().dot(playerFacing) > 0.15) {
      enemy.userData.health -= equippedWeapon.damage;
      if (enemy.userData.health <= 0) defeatEnemy(enemy);
    }
  }
  const slash = new THREE.Mesh(
    new THREE.TorusGeometry(equippedWeapon.range * 0.55, 0.16, 6, 32, Math.PI * 0.9),
    new THREE.MeshBasicMaterial({ color: 0xe8f5ff, transparent: true, opacity: 0.9 })
  );
  slash.position.copy(player.position);
  slash.position.y = terrainHeight(player.position.x, player.position.z) + 1.2;
  slash.rotation.x = Math.PI / 2;
  slash.rotation.z = Math.atan2(playerFacing.z, playerFacing.x) - Math.PI / 2;
  scene.add(slash);
  setTimeout(() => {
    scene.remove(slash);
    slash.geometry.dispose();
    slash.material.dispose();
  }, 180);
  updateStatus();
}
ui.attack.addEventListener('pointerdown', (event) => {
  event.preventEvent?.();
  event.preventDefault();
  attack();
});

spawnWave();

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.04);
  if (!gameStarted || shopOpen || !updateOrientation()) {
    renderer.render(scene, camera);
    return;
  }
  gameTime += delta * 1000;

  if (player.userData.dead && gameTime >= playerRespawnAt) {
    player.userData.dead = false;
    playerRespawnAt = Infinity;
    health = maxHealth;
    player.userData.health = health;
    const respawnX = PLAYER_CASTLE_POSITION.x + 6;
    setActorOnGround(player, respawnX, PLAYER_CASTLE_POSITION.y);
    player.rotation.set(0, Math.PI / 2, 0);
    playActorAnimation(player, 'idle', true);
    wave = 1;
    wavePending = false;
    for (const item of [...enemies]) {
      if (item.parent) scene.remove(item);
    }
    enemies.length = 0;
    spawnWave();
  }

  let x = move.x;
  let z = move.y;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1;

  const direction = new THREE.Vector3(x, 0, z);
  if (!player.userData.dead && direction.lengthSq() > 0.01) {
    direction.normalize();
    playerFacing.copy(direction);
    moveActor(player, direction, equippedCharacter.speed, delta);
    player.position.x = THREE.MathUtils.clamp(player.position.x, -WORLD_SIZE / 2 + 5, WORLD_SIZE / 2 - 5);
    player.position.z = THREE.MathUtils.clamp(player.position.z, -WORLD_SIZE / 2 + 5, WORLD_SIZE / 2 - 5);
  } else if (!player.userData.dead) {
    player.userData.moving = false;
    if (!['attack', 'shoot'].includes(player.userData.actionState)) playActorAnimation(player, 'idle');
  }

  const livingAllies = allies.filter((ally) => ally.parent && !ally.userData.dead);
  for (const enemy of enemies) {
    if (!enemy.parent || enemy.userData.defeated) continue;
    const now = gameTime;
    const targets = player.userData.dead ? livingAllies : [player, ...livingAllies];
    let target = null;
    let nearest = Infinity;
    for (const candidate of targets) {
      const distance = enemy.position.distanceTo(candidate.position);
      if (distance < nearest) {
        nearest = distance;
        target = candidate;
      }
    }
    if (!target) {
      enemy.userData.moving = false;
      playActorAnimation(enemy, 'idle');
      continue;
    }
    const offset = target.position.clone().sub(enemy.position);
    const distance = offset.length();
    if (distance > enemy.userData.attackRange) {
      offset.y = 0;
      offset.normalize();
      moveActor(enemy, offset, enemy.userData.speed, delta);
    } else if (now - enemy.userData.lastAttack > 850) {
      enemy.userData.lastAttack = now;
      enemy.userData.moving = false;
      enemy.rotation.y = Math.atan2(offset.x, offset.z);
      playActorAnimation(enemy, 'attack', true);
      if (target === player) {
        if (now - lastDamageTime <= 650) continue;
        lastDamageTime = now;
        health = Math.max(0, health - enemy.userData.damage);
        player.userData.health = health;
        updateStatus();
        if (health <= 0) {
          player.userData.dead = true;
          playerRespawnAt = gameTime + 1500;
          player.userData.moving = false;
          playActorAnimation(player, 'death', true);
        }
      } else {
        target.userData.health -= enemy.userData.damage;
        if (target.userData.health <= 0) {
          target.userData.dead = true;
          target.userData.removeAt = gameTime + 1500;
          playActorAnimation(target, 'death', true);
        }
      }
    }
  }

  for (const ally of livingAllies) {
    let target = null;
    let nearest = 14;
    for (const enemy of enemies) {
      if (!enemy.parent || enemy.userData.defeated) continue;
      const distance = ally.position.distanceTo(enemy.position);
      if (distance < nearest) {
        target = enemy;
        nearest = distance;
      }
    }

    if (target) {
      const offset = target.position.clone().sub(ally.position);
      if (nearest > ally.userData.attackRange) {
        offset.y = 0;
        offset.normalize();
        moveActor(ally, offset, ally.userData.speed, delta);
      } else if (gameTime - ally.userData.lastAttack > ally.userData.attackCooldown) {
        ally.userData.lastAttack = gameTime;
        ally.userData.moving = false;
        ally.rotation.y = Math.atan2(offset.x, offset.z);
        playActorAnimation(ally, 'attack', true);
        target.userData.health -= ally.userData.damage;
        if (target.userData.health <= 0) defeatEnemy(target);
      }
      continue;
    }

    const home = new THREE.Vector3(ally.userData.homeX, ally.position.y, ally.userData.homeZ);
    if (ally.position.distanceTo(player.position) > 8) {
      const offset = player.position.clone().sub(ally.position);
      offset.y = 0;
      offset.normalize();
      moveActor(ally, offset, ally.userData.speed, delta);
    } else if (ally.position.distanceTo(home) > 1.2) {
      const offset = home.sub(ally.position);
      offset.y = 0;
      offset.normalize();
      moveActor(ally, offset, ally.userData.speed * 0.75, delta);
    } else {
      ally.userData.moving = false;
      if (ally.userData.actionState !== 'attack') playActorAnimation(ally, 'idle');
    }
  }

  updateArchers(gameTime);
  updateArrows(delta, gameTime);
  for (let index = actors.length - 1; index >= 0; index -= 1) {
    const actor = actors[index];
    if (actor.userData.removeAt <= gameTime) {
      scene.remove(actor);
      actors.splice(index, 1);
      continue;
    }
    actor.userData.mixer.update(delta);
  }

  const cameraTarget = player.position.clone();
  const desiredCamera = cameraTarget.clone().add(new THREE.Vector3(18, 22, 26));
  camera.position.lerp(desiredCamera, 1 - Math.pow(0.002, delta));
  camera.lookAt(cameraTarget.clone().add(new THREE.Vector3(0, 2.2, 0)));
  sunlight.target.position.copy(player.position);
  scene.add(sunlight.target);

  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
