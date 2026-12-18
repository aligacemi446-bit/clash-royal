
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

// ================================================
// ROYAL ARENA - TOP DOWN 3D EDITION
// ================================================

const canvas = document.getElementById('battlefield');
const loading = document.getElementById('loading');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});

renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x182b38);
scene.fog = new THREE.Fog(0x182b38, 38, 75);

// TOP DOWN ORTHOGRAPHIC CAMERA
const camera = new THREE.OrthographicCamera(
  -8.5, 8.5, 13.5, -13.5, 0.1, 100
);

camera.position.set(0, 40, 0);
camera.up.set(0, 0, -1);
camera.lookAt(0, 0, 0);

// ================================================
// LIGHTING
// ================================================

scene.add(
  new THREE.HemisphereLight(0xd8edff, 0x526148, 2.2)
);

const sun = new THREE.DirectionalLight(0xffe7c1, 3.1);
sun.position.set(-9, 25, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -18;
sun.shadow.camera.right = 18;
sun.shadow.camera.top = 30;
sun.shadow.camera.bottom = -30;
sun.shadow.bias = -0.001;
scene.add(sun);

const fillLight = new THREE.DirectionalLight(0x8bbcff, 0.8);
fillLight.position.set(8, 15, -12);
scene.add(fillLight);

// ================================================
// MATERIALS
// ================================================

const mat = (color, roughness = 0.8, metalness = 0) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness
  });

const M = {
  grass: mat(0x517e48),
  grassLight: mat(0x679153),
  grassDark: mat(0x385c37),
  redGround: mat(0x78504b),
  blueGround: mat(0x345e83),
  stone: mat(0x8d9299),
  stoneDark: mat(0x3b4654),
  gold: mat(0xe5b94e, 0.35, 0.45),
  goldDark: mat(0x95702f, 0.5, 0.3),
  wood: mat(0x80522e),
  woodLight: mat(0xb27b45),
  water: mat(0x348fb9, 0.25, 0.25),
  blue: mat(0x277fd4),
  blueLight: mat(0x75c6ff),
  red: mat(0xc9414b),
  redLight: mat(0xff9691),
  white: mat(0xf4e9d3),
  black: mat(0x20252d),
  green: mat(0x45c879),
  purple: mat(0x9848c9)
};

// ================================================
// GAME STATE
// ================================================

let gameRunning = false;
let gameOver = false;

let timeLeft = 180;
let playerElixir = 5;
let enemyElixir = 5;

let selectedCard = null;
let elapsed = 0;
let aiTimer = 0;
let aiDelay = 4.5;

let blueTowersDestroyed = 0;
let redTowersDestroyed = 0;

const units = [];
const towers = [];
const projectiles = [];
const effects = [];

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const clock = new THREE.Clock();

const ui = {
  timer: document.getElementById('timer'),
  fill: document.getElementById('elixirFill'),
  elixir: document.getElementById('elixirText'),
  bottom: document.getElementById('elixirBottom'),
  blueScore: document.getElementById('blueScore'),
  redScore: document.getElementById('redScore'),
  status: document.getElementById('status'),
  message: document.getElementById('message'),
  hint: document.getElementById('hint'),
  selected: document.getElementById('selectedInfo'),
  result: document.getElementById('resultScreen')
};

// ================================================
// GEOMETRY HELPERS
// ================================================

function box(parent, x, y, z, sx, sy, sz, material) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(sx, sy, sz),
    material
  );

  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function cylinder(
  parent, x, y, z, rt, rb, height, material, segments = 12
) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rt, rb, height, segments),
    material
  );

  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function sphere(parent, x, y, z, radius, material) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 12, 10),
    material
  );

  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// ================================================
// WORLD GENERATION
// ================================================

function createWorld() {
  // Main battlefield platform
  box(scene, 0, -0.55, 0, 17, 1, 27, M.grass);

  // Arena team territories
  box(scene, 0, 0.015, -6.45, 16.5, 0.035, 12.5, M.redGround);
  box(scene, 0, 0.015, 6.45, 16.5, 0.035, 12.5, M.blueGround);

  // Outer stone borders
  for (const x of [-8.7, 8.7]) {
    box(scene, x, -0.1, 0, 0.45, 1, 28, M.stoneDark);
    box(scene, x, 0.48, 0, 0.12, 0.08, 28, M.gold);
  }

  for (const z of [-13.7, 13.7]) {
    box(scene, 0, -0.1, z, 18, 1, 0.45, M.stoneDark);
  }

  // Decorative grass details
  for (let i = 0; i < 90; i++) {
    const x = (Math.random() - 0.5) * 15.5;
    const z = (Math.random() - 0.5) * 25;

    if (Math.abs(z) < 1.7) continue;

    const patch = new THREE.Mesh(
      new THREE.BoxGeometry(
        0.15 + Math.random() * 0.35,
        0.025,
        0.15 + Math.random() * 0.35
      ),
      Math.random() > 0.5 ? M.grassLight : M.grassDark
    );

    patch.position.set(x, 0.045, z);
    scene.add(patch);
  }

  // Central river
  box(scene, 0, 0.025, 0, 17, 0.12, 2.15, M.water);

  // River banks
  for (const z of [-1.18, 1.18]) {
    box(scene, 0, 0.06, z, 17, 0.16, 0.22, M.stone);
  }

  // River decorations
  for (let i = 0; i < 12; i++) {
    const x = -7 + i * 1.25;

    const ripple = box(
      scene, x, 0.1, 0, 0.5, 0.025, 0.035, M.blueLight
    );

    ripple.material = new THREE.MeshBasicMaterial({
      color: 0x9deaff,
      transparent: true,
      opacity: 0.35
    });
  }

  // Bridges
  for (const x of [-4.7, 4.7]) {
    box(scene, x, 0.19, 0, 2.3, 0.3, 2.8, M.wood);
    box(scene, x, 0.36, 0, 2.15, 0.08, 2.6, M.woodLight);

    for (const side of [-1, 1]) {
      box(
        scene,
        x + side * 1.1,
        0.45,
        0,
        0.14,
        0.6,
        2.8,
        M.gold
      );
    }

    for (let z = -1; z <= 1; z += 0.5) {
      box(scene, x, 0.43, z, 2.1, 0.045, 0.06, M.goldDark);
    }
  }

  // Center emblem
  const emblem = new THREE.Mesh(
    new THREE.CircleGeometry(0.9, 32),
    M.gold
  );

  emblem.rotation.x = -Math.PI / 2;
  emblem.position.set(0, 0.105, 0);
  scene.add(emblem);

  const emblemInner = new THREE.Mesh(
    new THREE.CircleGeometry(0.68, 32),
    M.water
  );

  emblemInner.rotation.x = -Math.PI / 2;
  emblemInner.position.set(0, 0.115, 0);
  scene.add(emblemInner);

  // Decorative trees around battlefield
  for (let i = 0; i < 22; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (8.5 + Math.random() * 1.2);
    const z = (Math.random() - 0.5) * 25;

    cylinder(scene, x, 0.55, z, 0.12, 0.2, 1.1, M.wood, 7);

    const crown = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.65, 1),
      M.grassDark
    );

    crown.position.set(x, 1.45, z);
    crown.castShadow = true;
    scene.add(crown);
  }

  // Small decorative rocks
  for (let i = 0; i < 16; i++) {
    const x = (Math.random() - 0.5) * 14;
    const z = (Math.random() - 0.5) * 24;

    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.22 + Math.random() * 0.18),
      M.stone
    );

    rock.position.set(x, 0.15, z);
    rock.castShadow = true;
    scene.add(rock);
  }
}

// ================================================
// HEALTH BARS
// ================================================

function createHealthBar(parent, y, width) {
  const group = new THREE.Group();
  group.position.y = y;
  parent.add(group);

  box(group, 0, 0, 0, width, 0.17, 0.12, M.black);

  const fill = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.04, 0.11, 0.14),
    M.green
  );

  fill.position.set(0, 0, 0.09);
  group.add(fill);

  return { fill, width: width - 0.04 };
}

function updateHealthBar(bar, hp, maxHp) {
  const ratio = THREE.MathUtils.clamp(hp / maxHp, 0, 1);

  bar.fill.scale.x = ratio;
  bar.fill.position.x = -bar.width * (1 - ratio) / 2;

  bar.fill.material =
    ratio > 0.55 ? M.green :
    ratio > 0.25 ? M.gold :
    M.red;
}

// ================================================
// TOWER SYSTEM
// ================================================

function createTower(team, x, z, type) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  scene.add(group);

  const blue = team === 0;
  const color = blue ? M.blue : M.red;
  const light = blue ? M.blueLight : M.redLight;

  const king = type === 'king';
  const width = king ? 2.3 : 1.8;
  const height = king ? 3.5 : 2.8;

  // Stone base
  box(group, 0, 0.3, 0, width + 0.5, 0.6, width + 0.5, M.stoneDark);

  // Tower body
  box(group, 0, height / 2 + 0.5, 0, width, height, width, M.stone);

  // Colored roof
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(width * 0.88, 1.35, 4),
    color
  );

  roof.position.y = height + 1.2;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  group.add(roof);

  // Golden roof details
  cylinder(
    group, 0, height + 2, 0,
    0.09, 0.09, 0.85, M.gold
  );

  // Front windows
  for (const side of [-1, 1]) {
    box(
      group,
      side * width * 0.27,
      1.7,
      width / 2 + 0.03,
      0.25,
      0.65,
      0.08,
      light
    );
  }

  // Emblem
  cylinder(
    group, 0, height * 0.63, width / 2 + 0.08,
    0.23, 0.23, 0.12, M.gold, 6
  );

  if (king) {
    box(group, 0, height + 2.5, 0, 0.07, 1.1, 0.07, M.gold);
    box(group, 0.3, height + 2.8, 0, 0.7, 0.35, 0.08, color);
  }

  const maxHp = king ? 3000 : 1800;
  const bar = createHealthBar(
    group, height + 3.15, king ? 2.6 : 2.1
  );

  const tower = {
    group,
    team,
    type,
    x,
    z,
    hp: maxHp,
    maxHp,
    range: king ? 8.5 : 7.5,
    damage: king ? 85 : 65,
    attackSpeed: 1.1,
    cooldown: 1,
    alive: true,
    bar
  };

  towers.push(tower);
  return tower;
}

function createTowers() {
  createTower(1, -5, -8, 'side');
  createTower(1, 5, -8, 'side');
  createTower(1, 0, -11, 'king');

  createTower(0, -5, 8, 'side');
  createTower(0, 5, 8, 'side');
  createTower(0, 0, 11, 'king');
}

// ================================================
// TROOP DATA
// ================================================

const troopData = {
  knight: {
    name: 'Knight', emoji: '⚔️', cost: 3,
    hp: 650, damage: 90, speed: 1.55,
    range: 1.3, attackSpeed: 1,
    radius: 0.45, color: 0x5598df
  },
  archer: {
    name: 'Archer', emoji: '🏹', cost: 3,
    hp: 300, damage: 65, speed: 1.35,
    range: 5.2, attackSpeed: 1.25,
    radius: 0.35, color: 0x46ad70, ranged: true
  },
  giant: {
    name: 'Giant', emoji: '🗿', cost: 5,
    hp: 1600, damage: 160, speed: 0.85,
    range: 1.5, attackSpeed: 1.6,
    radius: 0.7, color: 0xc58b4d, buildingsOnly: true
  },
  goblin: {
    name: 'Goblin', emoji: '👺', cost: 2,
    hp: 190, damage: 55, speed: 2.5,
    range: 1, attackSpeed: 0.75,
    radius: 0.3, color: 0x55ba67
  },
  wizard: {
    name: 'Wizard', emoji: '🔥', cost: 4,
    hp: 420, damage: 115, speed: 1.1,
    range: 4.5, attackSpeed: 1.4,
    radius: 0.42, color: 0xa36be2,
    ranged: true, splash: true
  },
  dragon: {
    name: 'Dragon', emoji: '🐉', cost: 5,
    hp: 750, damage: 135, speed: 1.4,
    range: 4, attackSpeed: 1.35,
    radius: 0.6, color: 0x3cae92,
    ranged: true, splash: true
  },
  skeleton: {
    name: 'Skeleton', emoji: '💀', cost: 1,
    hp: 110, damage: 38, speed: 2,
    range: 0.9, attackSpeed: 0.7,
    radius: 0.25, color: 0xd9d4bf
  },
  prince: {
    name: 'Prince', emoji: '🐴', cost: 4,
    hp: 900, damage: 180, speed: 1.9,
    range: 1.3, attackSpeed: 1.1,
    radius: 0.5, color: 0xd6a447
  }
};

const cardOrder = [
  'knight', 'archer', 'giant', 'goblin',
  'wizard', 'dragon', 'skeleton', 'prince'
];

// ================================================
// TROOP MODELS
// ================================================

function createTroopModel(type, team) {
  const data = troopData[type];
  const group = new THREE.Group();

  const teamMat = team === 0 ? M.blue : M.red;
  const skin = mat(data.color);
  const dark = M.stoneDark;

  const giant = type === 'giant';
  const bodyHeight = giant ? 1.35 : 0.85;
  const bodyWidth = giant ? 0.85 : 0.52;

  // Body
  box(
    group, 0, bodyHeight / 2 + 0.25, 0,
    bodyWidth, bodyHeight, 0.45, skin
  );

  // Armor
  box(
    group, 0, bodyHeight * 0.7, 0,
    bodyWidth + 0.05, 0.23, 0.49, teamMat
  );

  // Head
  sphere(
    group, 0, bodyHeight + 0.7, 0,
    giant ? 0.35 : 0.26, M.white
  );

  // Helmet
  if (type === 'knight' || type === 'prince') {
    const helmet = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.45, 5),
      M.gold
    );

    helmet.position.y = bodyHeight + 1;
    group.add(helmet);
  }

  // Wizard hat
  if (type === 'wizard') {
    const hat = new THREE.Mesh(
      new THREE.ConeGeometry(0.38, 0.8, 6),
      mat(0x5839a1)
    );

    hat.position.y = bodyHeight + 1;
    group.add(hat);
  }

  // Weapon
  box(
    group, 0.38, 0.85, 0,
    0.12, 0.85, 0.12,
    type === 'archer' ? M.wood : M.gold
  );

  // Archer bow
  if (type === 'archer') {
    cylinder(
      group, 0.4, 1.15, 0,
      0.025, 0.025, 0.65, M.gold
    );
  }

  // Goblin ears
  if (type === 'goblin') {
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(
        new THREE.ConeGeometry(0.13, 0.4, 5),
        skin
      );

      ear.position.set(
        side * 0.32, bodyHeight + 0.75, 0
      );

      ear.rotation.z = side * -0.8;
      group.add(ear);
    }
  }

  // Dragon wings
  if (type === 'dragon') {
    const wingMat = mat(0x24846e);

    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(
        new THREE.ConeGeometry(0.6, 1.2, 3),
        wingMat
      );

      wing.position.set(side * 0.6, 1.15, 0);
      wing.rotation.z = side * -0.8;
      wing.rotation.x = Math.PI / 2;
      group.add(wing);
    }

    const tail = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.8, 5),
      skin
    );

    tail.position.set(0, 0.65, -0.65);
    tail.rotation.x = Math.PI / 2;
    group.add(tail);
  }

  // Legs
  for (const side of [-1, 1]) {
    cylinder(
      group,
      side * 0.15, 0.25, 0,
      0.09, 0.09, 0.45, dark, 7
    );
  }

  // Ground shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(data.radius * 1.2, 12),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.22,
      depthWrite: false
    })
  );

  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  return group;
}

// ================================================
// EFFECTS
// ================================================

function createEffect(x, y, z, color, size = 0.5) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(size, 8, 8),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.8
    })
  );

  mesh.position.set(x, y, z);
  scene.add(mesh);

  effects.push({
    mesh,
    life: 0.45,
    maxLife: 0.45
  });
}

function updateEffects(delta) {
  for (let i = effects.length - 1; i >= 0; i--) {
    const effect = effects[i];

    effect.life -= delta;

    const progress = 1 - effect.life / effect.maxLife;

    effect.mesh.scale.setScalar(1 + progress * 1.4);
    effect.mesh.material.opacity =
      Math.max(0, effect.life / effect.maxLife);

    if (effect.life <= 0) {
      scene.remove(effect.mesh);
      effect.mesh.geometry.dispose();
      effect.mesh.material.dispose();
      effects.splice(i, 1);
    }
  }
}

// ================================================
// TROOP SPAWNING
// ================================================

function spawnTroop(type, team, x, z) {
  const data = troopData[type];
  const model = createTroopModel(type, team);

  model.position.set(x, 0, z);

  if (team === 1) {
    model.rotation.y = Math.PI;
  }

  scene.add(model);

  const unit = {
    type,
    team,
    model,
    x,
    z,
    hp: data.hp,
    maxHp: data.hp,
    damage: data.damage,
    speed: data.speed,
    range: data.range,
    attackSpeed: data.attackSpeed,
    cooldown: Math.random() * 0.4,
    radius: data.radius,
    alive: true,
    ranged: data.ranged || false,
    splash: data.splash || false,
    buildingsOnly: data.buildingsOnly || false,
    lane: x < 0 ? -4.7 : 4.7,
    movePhase: Math.random() * 10
  };

  units.push(unit);

  createEffect(x, 0.6, z, team === 0 ? 0x65bdff : 0xff7777, 0.45);

  return unit;
}

// ================================================
// TARGET SYSTEM
// ================================================

function findTarget(unit) {
  let best = null;
  let bestDistance = Infinity;

  if (!unit.buildingsOnly) {
    for (const enemy of units) {
      if (!enemy.alive || enemy.team === unit.team) continue;

      const d = Math.hypot(
        enemy.x - unit.x,
        enemy.z - unit.z
      );

      if (d < bestDistance) {
        bestDistance = d;
        best = enemy;
      }
    }
  }

  if (best && bestDistance < 5.5) {
    return best;
  }

  best = null;
  bestDistance = Infinity;

  for (const tower of towers) {
    if (!tower.alive || tower.team === unit.team) continue;

    const d = Math.hypot(
      tower.x - unit.x,
      tower.z - unit.z
    );

    if (d < bestDistance) {
      bestDistance = d;
      best = tower;
    }
  }

  return best;
}

// ================================================
// DAMAGE
// ================================================

function damageTarget(target, amount) {
  if (!target || !target.alive) return;

  target.hp -= amount;

  if (target.bar) {
    updateHealthBar(target.bar, target.hp, target.maxHp);
  }

  if (target.hp > 0) return;

  target.hp = 0;
  target.alive = false;

  if (target.model) {
    createEffect(
      target.x, 1.2, target.z,
      target.team === 0 ? 0x349aff : 0xff4545,
      1
    );
  }

  if (target.group) {
    createEffect(
      target.x, 2, target.z,
      target.team === 0 ? 0x349aff : 0xff4545,
      1.4
    );

    target.group.visible = false;

    if (target.type === 'side') {
      if (target.team === 0) blueTowersDestroyed++;
      else redTowersDestroyed++;

      updateScores();
    }

    if (target.type === 'king') {
      endGame(target.team === 1);
    }
  }
}

function updateScores() {
  ui.blueScore.textContent =
    (3 - blueTowersDestroyed) + ' TOWERS';

  ui.redScore.textContent =
    (3 - redTowersDestroyed) + ' TOWERS';
}

// ================================================
// PROJECTILES
// ================================================

function createProjectile(from, target, damage, team, splash) {
  const color = team === 0 ? 0x64caff : 0xff6b6b;

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 8),
    new THREE.MeshBasicMaterial({ color })
  );

  mesh.position.set(from.x, 1.2, from.z);
  scene.add(mesh);

  projectiles.push({
    mesh,
    target,
    damage,
    team,
    splash,
    speed: 12
  });
}

function updateProjectiles(delta) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];

    if (!p.target.alive) {
      scene.remove(p.mesh);
      projectiles.splice(i, 1);
      continue;
    }

    const destination = new THREE.Vector3(
      p.target.x, 0.9, p.target.z
    );

    const direction = destination.clone().sub(p.mesh.position);
    const distance = direction.length();

    if (distance < 0.45) {
      if (p.splash) {
        for (const unit of units) {
          if (
            unit.alive &&
            unit.team !== p.team &&
            Math.hypot(
              unit.x - p.target.x,
              unit.z - p.target.z
            ) < 2
          ) {
            damageTarget(unit, p.damage * 0.65);
          }
        }
      }

      damageTarget(p.target, p.damage);

      createEffect(
        destination.x, destination.y, destination.z,
        p.team === 0 ? 0x65caff : 0xff7777,
        0.3
      );

      scene.remove(p.mesh);
      projectiles.splice(i, 1);
      continue;
    }

    direction.normalize();
    p.mesh.position.addScaledVector(direction, p.speed * delta);
  }
}

// ================================================
// COMBAT
// ================================================

function attackUnit(unit, target) {
  if (unit.cooldown > 0) return;

  unit.cooldown = unit.attackSpeed;

  if (unit.ranged) {
    createProjectile(
      unit, target, unit.damage, unit.team, unit.splash
    );
  } else {
    damageTarget(target, unit.damage);

    createEffect(
      target.x, 0.8, target.z,
      unit.team === 0 ? 0x75caff : 0xff7b7b,
      0.25
    );
  }
}

function updateUnits(delta) {
  for (const unit of units) {
    if (!unit.alive) continue;

    unit.cooldown -= delta;
    unit.movePhase += delta * 8;

    const target = findTarget(unit);

    if (!target || !target.alive) continue;

    const dx = target.x - unit.x;
    const dz = target.z - unit.z;
    const distance = Math.hypot(dx, dz);

    if (distance > 0.001) {
      unit.model.rotation.y = Math.atan2(dx, dz);
    }

    const targetRadius = target.group ? 0.9 : target.radius;
    const attackDistance = unit.range + targetRadius;

    if (distance <= attackDistance) {
      attackUnit(unit, target);
      continue;
    }

    let moveX = dx / distance;
    let moveZ = dz / distance;

    // Use bridges to cross the central river
    if (Math.abs(unit.z) < 3.8 && Math.abs(unit.z) > 1.0) {
      const laneDistance = Math.abs(unit.lane - unit.x);

      if (laneDistance > 0.65) {
        moveX = (unit.lane - unit.x) / laneDistance;
        moveZ = 0;
      }
    }

    unit.x += moveX * unit.speed * delta;
    unit.z += moveZ * unit.speed * delta;

    unit.x = THREE.MathUtils.clamp(unit.x, -7.3, 7.3);
    unit.z = THREE.MathUtils.clamp(unit.z, -13, 13);

    unit.model.position.set(
      unit.x,
      Math.abs(Math.sin(unit.movePhase)) * 0.06,
      unit.z
    );
  }

  for (let i = units.length - 1; i >= 0; i--) {
    if (!units[i].alive) {
      scene.remove(units[i].model);
      units.splice(i, 1);
    }
  }
}

// ================================================
// TOWER ATTACKS
// ================================================

function updateTowers(delta) {
  for (const tower of towers) {
    if (!tower.alive) continue;

    tower.cooldown -= delta;

    if (tower.cooldown > 0) continue;

    let target = null;
    let nearest = Infinity;

    for (const unit of units) {
      if (!unit.alive || unit.team === tower.team) continue;

      const distance = Math.hypot(
        tower.x - unit.x,
        tower.z - unit.z
      );

      if (distance < tower.range && distance < nearest) {
        nearest = distance;
        target = unit;
      }
    }

    if (target) {
      tower.cooldown = tower.attackSpeed;

      createProjectile(
        tower, target, tower.damage, tower.team, false
      );
    }
  }
}

// ================================================
// PLAYER DECK
// ================================================

const cardsContainer = document.getElementById('cards');

function buildCards() {
  cardsContainer.innerHTML = '';

  for (const type of cardOrder) {
    const data = troopData[type];
    const card = document.createElement('button');

    card.className = 'card';
    card.dataset.type = type;

    card.innerHTML = `
      <span class="cost">${data.cost}</span>
      <span class="emoji">${data.emoji}</span>
      <span class="name">${data.name}</span>
    `;

    card.addEventListener('click', () => {
      if (gameOver) return;

      if (playerElixir < data.cost) {
        ui.status.textContent = 'NOT ENOUGH ELIXIR!';
        return;
      }

      selectedCard = type;

      document.querySelectorAll('.card').forEach(c => {
        c.classList.toggle(
          'selected', c.dataset.type === type
        );
      });

      ui.selected.textContent =
        data.name.toUpperCase() + ' • COST ' + data.cost;

      ui.message.textContent = 'CHOOSE DEPLOYMENT LOCATION';
      ui.hint.textContent = 'CLICK YOUR BLUE TERRITORY';
      ui.status.textContent = 'CARD SELECTED';
    });

    cardsContainer.appendChild(card);
  }
}

function deployPlayerTroop(type, x, z) {
  const data = troopData[type];

  if (playerElixir < data.cost) return;

  playerElixir -= data.cost;

  spawnTroop(type, 0, x, z);

  selectedCard = null;

  document.querySelectorAll('.card').forEach(c => {
    c.classList.remove('selected');
  });

  ui.selected.textContent = 'SELECT A CARD';
  ui.message.textContent = 'TROOP DEPLOYED!';
  ui.hint.textContent = 'CHOOSE YOUR NEXT CARD';
  ui.status.textContent = data.name.toUpperCase() + ' DEPLOYED';

  setTimeout(() => {
    if (!gameOver) ui.message.textContent = '';
  }, 900);
}

// ================================================
// ARENA INPUT
// ================================================

function onArenaClick(event) {
  if (!selectedCard || gameOver) return;

  const rect = canvas.getBoundingClientRect();

  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);

  const ground = new THREE.Plane(
    new THREE.Vector3(0, 1, 0),
    0
  );

  const point = new THREE.Vector3();

  if (!raycaster.ray.intersectPlane(ground, point)) return;

  if (point.z < 1.2) {
    ui.status.textContent = 'DEPLOY ON BLUE TERRITORY!';
    return;
  }

  if (point.z > 12.7 || Math.abs(point.x) > 7.5) return;

  deployPlayerTroop(
    selectedCard,
    THREE.MathUtils.clamp(point.x, -7, 7),
    THREE.MathUtils.clamp(point.z, 2, 12)
  );
}

canvas.addEventListener('pointerdown', onArenaClick);

// ================================================
// AI OPPONENT
// ================================================

function runAI() {
  if (gameOver) return;

  const available = cardOrder.filter(
    type => troopData[type].cost <= enemyElixir
  );

  if (!available.length) return;

  const blueCount = units.filter(
    u => u.team === 0 && u.alive
  ).length;

  const redCount = units.filter(
    u => u.team === 1 && u.alive
  ).length;

  let chosen = available[
    Math.floor(Math.random() * available.length)
  ];

  if (blueCount > redCount + 1) {
    const preferred = ['wizard', 'giant', 'dragon', 'knight']
      .filter(type => troopData[type].cost <= enemyElixir);

    if (preferred.length) {
      chosen = preferred[
        Math.floor(Math.random() * preferred.length)
      ];
    }
  }

  const lane = Math.random() < 0.5 ? -4.7 : 4.7;
  const x = lane + (Math.random() - 0.5) * 1.2;
  const z = -Math.random() * 3 - 8;

  enemyElixir -= troopData[chosen].cost;

  spawnTroop(chosen, 1, x, z);

  ui.status.textContent = 'ENEMY TROOPS DEPLOYED';
}

// ================================================
// ELIXIR
// ================================================

function updateElixir(delta) {
  playerElixir = Math.min(10, playerElixir + delta * 0.32);
  enemyElixir = Math.min(10, enemyElixir + delta * 0.32);

  const value = Math.floor(playerElixir);

  ui.fill.style.width = (playerElixir * 10) + '%';
  ui.elixir.textContent = value + ' / 10';
  ui.bottom.textContent = value + ' / 10';

  document.querySelectorAll('.card').forEach(card => {
    const cost = troopData[card.dataset.type].cost;

    card.classList.toggle(
      'unavailable', playerElixir < cost
    );
  });
}

// ================================================
// TIMER
// ================================================

function updateTimer(delta) {
  timeLeft -= delta;

  if (timeLeft <= 0) {
    timeLeft = 0;

    const blueKing = towers.find(
      t => t.team === 0 && t.type === 'king'
    );

    const redKing = towers.find(
      t => t.team === 1 && t.type === 'king'
    );

    const blueHp = blueKing ? blueKing.hp : 0;
    const redHp = redKing ? redKing.hp : 0;

    if (blueHp !== redHp) {
      endGame(blueHp > redHp);
    } else {
      const blueTotal = towers
        .filter(t => t.team === 0)
        .reduce((sum, t) => sum + t.hp, 0);

      const redTotal = towers
        .filter(t => t.team === 1)
        .reduce((sum, t) => sum + t.hp, 0);

      endGame(blueTotal >= redTotal);
    }
  }

  const seconds = Math.ceil(timeLeft);

  ui.timer.textContent =
    String(Math.floor(seconds / 60)).padStart(2, '0') +
    ':' +
    String(seconds % 60).padStart(2, '0');
}

// ================================================
// GAME END
// ================================================

function endGame(playerWon) {
  if (gameOver) return;

  gameOver = true;
  gameRunning = false;

  document.getElementById('resultIcon').textContent =
    playerWon ? '🏆' : '💀';

  document.getElementById('resultTitle').textContent =
    playerWon ? 'VICTORY!' : 'DEFEAT!';

  document.getElementById('resultDescription').textContent =
    playerWon
      ? 'You have conquered the enemy kingdom!'
      : 'The enemy kingdom has won this battle.';

  ui.result.classList.remove('hidden');
}

document.getElementById('restart').addEventListener('click', () => {
  location.reload();
});

// ================================================
// RESPONSIVE CAMERA
// ================================================

function resize() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;

  if (!width || !height) return;

  const aspect = width / height;
  const viewWidth = 17;
  const viewHeight = viewWidth / aspect;

  camera.left = -viewWidth / 2;
  camera.right = viewWidth / 2;
  camera.top = viewHeight / 2;
  camera.bottom = -viewHeight / 2;

  camera.updateProjectionMatrix();

  renderer.setSize(width, height, false);
}

window.addEventListener('resize', resize);

// ================================================
// MAIN LOOP
// ================================================

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.04);

  if (gameRunning && !gameOver) {
    elapsed += delta;

    updateElixir(delta);
    updateTimer(delta);

    aiTimer += delta;

    if (aiTimer >= aiDelay) {
      aiTimer = 0;
      runAI();
      aiDelay = 4 + Math.random() * 3;
    }

    updateUnits(delta);
    updateTowers(delta);
    updateProjectiles(delta);
    updateEffects(delta);
  }

  renderer.render(scene, camera);
}

// ================================================
// INITIALIZE
// ================================================

function startGame() {
  createWorld();
  createTowers();
  buildCards();

  resize();

  ui.message.textContent = 'BATTLE BEGINS!';
  ui.status.textContent = 'DESTROY THE ENEMY KING TOWER!';
  ui.hint.textContent = 'SELECT A CARD TO DEPLOY';

  gameRunning = true;

  loading.style.display = 'none';

  setTimeout(() => {
    if (!gameOver) ui.message.textContent = '';
  }, 1800);

  animate();
}

try {
  startGame();
} catch (error) {
  console.error('ROYAL ARENA ERROR:', error);

  loading.innerHTML =
    '<div class="loading-logo">GAME ERROR</div>' +
    '<small>OPEN CONSOLE WITH F12</small>';
}
