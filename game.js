
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

// ============================================
// ROYAL ARENA - MAIN GAME ENGINE
// ============================================

const canvas = document.getElementById('battlefield');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x91b4c9);
scene.fog = new THREE.Fog(0x91b4c9, 35, 65);

const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 100);
camera.position.set(0, 24, 29);
camera.lookAt(0, 0, 0);

// ============================================
// LIGHTING
// ============================================

const ambient = new THREE.HemisphereLight(0xffffff, 0x53604c, 2);
scene.add(ambient);

const sunlight = new THREE.DirectionalLight(0xffe4b5, 3);
sunlight.position.set(-8, 20, 12);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(2048, 2048);
sunlight.shadow.camera.left = -20;
sunlight.shadow.camera.right = 20;
sunlight.shadow.camera.top = 25;
sunlight.shadow.camera.bottom = -25;
scene.add(sunlight);

// ============================================
// MATERIALS
// ============================================

const mat = (color, roughness = 0.8, metalness = 0) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness
  });

const materials = {
  grass: mat(0x537e45),
  grassDark: mat(0x3e6338),
  stone: mat(0x7b8290),
  stoneDark: mat(0x404b5b),
  blue: mat(0x267ed1),
  blueLight: mat(0x66b9ff),
  red: mat(0xc83f45),
  redLight: mat(0xff8580),
  gold: mat(0xe6b64f, 0.4, 0.4),
  wood: mat(0x78502d),
  water: mat(0x318db7, 0.25, 0.3),
  white: mat(0xf4e9d1),
  black: mat(0x20252d),
  green: mat(0x42c76b)
};

// ============================================
// GAME STATE
// ============================================

let gameRunning = true;
let gameOver = false;
let timeLeft = 180;
let playerElixir = 5;
let enemyElixir = 5;
let selectedCard = null;
let lastAI = 0;
let aiDelay = 5;
let elapsed = 0;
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
  selected: document.getElementById('selectedInfo'),
  result: document.getElementById('resultScreen')
};

// ============================================
// WORLD BUILDING
// ============================================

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

function cylinder(parent, x, y, z, radiusTop, radiusBottom, height, material, segments = 12) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(
      radiusTop,
      radiusBottom,
      height,
      segments
    ),
    material
  );

  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function createWorld() {
  // Main island
  box(scene, 0, -0.55, 0, 17, 1, 27, materials.grass);

  // Border
  for (let x of [-8.7, 8.7]) {
    box(scene, x, -0.15, 0, 0.5, 1.1, 28, materials.stoneDark);
  }

  for (let z of [-13.7, 13.7]) {
    box(scene, 0, -0.15, z, 18, 1.1, 0.5, materials.stoneDark);
  }

  // Decorative grass patches
  for (let i = 0; i < 70; i++) {
    const x = (Math.random() - 0.5) * 15;
    const z = (Math.random() - 0.5) * 25;

    if (Math.abs(z) < 1.5) continue;

    const patch = new THREE.Mesh(
      new THREE.BoxGeometry(
        0.2 + Math.random() * 0.5,
        0.04,
        0.2 + Math.random() * 0.5
      ),
      materials.grassDark
    );

    patch.position.set(x, 0.02, z);
    scene.add(patch);
  }

  // River
  box(scene, 0, 0.02, 0, 17, 0.12, 2.2, materials.water);

  // River banks
  for (let z of [-1.25, 1.25]) {
    box(scene, 0, 0.08, z, 17, 0.12, 0.25, materials.stone);
  }

  // Bridges
  for (let x of [-4.7, 4.7]) {
    box(scene, x, 0.18, 0, 2.3, 0.35, 2.8, materials.wood);

    for (let side of [-1, 1]) {
      box(
        scene,
        x + side * 1.1,
        0.42,
        0,
        0.16,
        0.6,
        2.8,
        materials.gold
      );
    }

    for (let z of [-0.8, 0.8]) {
      box(scene, x, 0.38, z, 2.2, 0.1, 0.12, materials.gold);
    }
  }

  // Decorative trees
  for (let i = 0; i < 20; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (8.2 + Math.random() * 1.5);
    const z = (Math.random() - 0.5) * 24;

    cylinder(
      scene, x, 0.6, z, 0.15, 0.22, 1.2, materials.wood, 7
    );

    const crown = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.65, 1),
      mat(0x285c35)
    );

    crown.position.set(x, 1.55, z);
    crown.castShadow = true;
    scene.add(crown);
  }

  // Stone decorations
  for (let i = 0; i < 12; i++) {
    const x = (Math.random() - 0.5) * 13;
    const z = (Math.random() - 0.5) * 23;

    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.25 + Math.random() * 0.2),
      materials.stone
    );

    rock.position.set(x, 0.2, z);
    rock.castShadow = true;
    scene.add(rock);
  }
}

// ============================================
// TOWER SYSTEM
// ============================================

function createHealthBar(parent, y, width) {
  const holder = new THREE.Group();
  holder.position.y = y;
  parent.add(holder);

  const background = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.16, 0.12),
    materials.black
  );

  holder.add(background);

  const fill = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.04, 0.11, 0.14),
    materials.green
  );

  fill.position.z = 0.09;
  fill.position.y = 0.01;
  holder.add(fill);

  return {
    fill,
    width: width - 0.04
  };
}

function updateHealthBar(bar, health, maxHealth) {
  const percent = Math.max(0, health / maxHealth);

  bar.fill.scale.x = percent;
  bar.fill.position.x = -(bar.width * (1 - percent)) / 2;

  if (percent > 0.55) {
    bar.fill.material = materials.green;
  } else if (percent > 0.25) {
    bar.fill.material = materials.gold;
  } else {
    bar.fill.material = materials.red;
  }
}

function createTower(team, x, z, type) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  scene.add(group);

  const isBlue = team === 0;
  const color = isBlue ? materials.blue : materials.red;
  const light = isBlue ? materials.blueLight : materials.redLight;

  const isKing = type === 'king';

  const width = isKing ? 2.3 : 1.8;
  const height = isKing ? 3.5 : 2.8;

  // Foundation
  box(group, 0, 0.3, 0, width + 0.5, 0.6, width + 0.5, materials.stoneDark);

  // Main tower
  box(group, 0, height / 2 + 0.5, 0, width, height, width, materials.stone);

  // Colored roof
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(width * 0.9, 1.4, 4),
    color
  );

  roof.position.y = height + 1.2;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  group.add(roof);

  // Roof decoration
  cylinder(
    group,
    0,
    height + 2,
    0,
    0.09,
    0.09,
    0.9,
    materials.gold
  );

  // Windows
  for (let side of [-1, 1]) {
    box(
      group,
      side * width * 0.28,
      1.7,
      width / 2 + 0.025,
      0.28,
      0.7,
      0.08,
      light
    );
  }

  // Tower emblem
  cylinder(
    group,
    0,
    height * 0.65,
    width / 2 + 0.08,
    0.25,
    0.25,
    0.12,
    materials.gold,
    6
  );

  // King flag
  if (isKing) {
    box(group, 0, height + 2.5, 0, 0.07, 1.2, 0.07, materials.gold);

    box(
      group,
      0.3,
      height + 2.8,
      0,
      0.7,
      0.35,
      0.08,
      color
    );
  }

  const maxHealth = isKing ? 3000 : 1800;

  const bar = createHealthBar(
    group,
    height + 3.2,
    isKing ? 2.6 : 2.1
  );

  const tower = {
    group,
    team,
    type,
    x,
    z,
    health: maxHealth,
    maxHealth,
    range: isKing ? 8.5 : 7.5,
    damage: isKing ? 85 : 65,
    attackSpeed: 1.1,
    cooldown: 0,
    alive: true,
    bar
  };

  towers.push(tower);
  return tower;
}

function createTowers() {
  // Red kingdom
  createTower(1, -5, -8, 'side');
  createTower(1, 5, -8, 'side');
  createTower(1, 0, -11, 'king');

  // Blue kingdom
  createTower(0, -5, 8, 'side');
  createTower(0, 5, 8, 'side');
  createTower(0, 0, 11, 'king');
}

// ============================================
// TROOP DATA
// ============================================

const troopData = {
  knight: {
    name: 'Knight',
    emoji: '⚔️',
    cost: 3,
    hp: 650,
    damage: 90,
    speed: 1.55,
    range: 1.3,
    attackSpeed: 1.0,
    radius: 0.45,
    color: 0x5598df,
    shape: 'knight'
  },

  archer: {
    name: 'Archer',
    emoji: '🏹',
    cost: 3,
    hp: 300,
    damage: 65,
    speed: 1.35,
    range: 5.2,
    attackSpeed: 1.25,
    radius: 0.35,
    color: 0x46ad70,
    shape: 'archer',
    ranged: true
  },

  giant: {
    name: 'Giant',
    emoji: '🗿',
    cost: 5,
    hp: 1600,
    damage: 160,
    speed: 0.85,
    range: 1.5,
    attackSpeed: 1.6,
    radius: 0.7,
    color: 0xc58b4d,
    shape: 'giant',
    buildingsOnly: true
  },

  goblin: {
    name: 'Goblin',
    emoji: '👺',
    cost: 2,
    hp: 190,
    damage: 55,
    speed: 2.5,
    range: 1.0,
    attackSpeed: 0.75,
    radius: 0.3,
    color: 0x55ba67,
    shape: 'goblin'
  },

  wizard: {
    name: 'Wizard',
    emoji: '🔥',
    cost: 4,
    hp: 420,
    damage: 115,
    speed: 1.1,
    range: 4.5,
    attackSpeed: 1.4,
    radius: 0.42,
    color: 0xa36be2,
    shape: 'wizard',
    ranged: true,
    splash: true
  },

  dragon: {
    name: 'Dragon',
    emoji: '🐉',
    cost: 5,
    hp: 750,
    damage: 135,
    speed: 1.4,
    range: 4.0,
    attackSpeed: 1.35,
    radius: 0.6,
    color: 0x3cae92,
    shape: 'dragon',
    ranged: true,
    splash: true
  },

  skeleton: {
    name: 'Skeleton',
    emoji: '💀',
    cost: 1,
    hp: 110,
    damage: 38,
    speed: 2.0,
    range: 0.9,
    attackSpeed: 0.7,
    radius: 0.25,
    color: 0xd9d4bf,
    shape: 'skeleton'
  },

  prince: {
    name: 'Prince',
    emoji: '🐴',
    cost: 4,
    hp: 900,
    damage: 180,
    speed: 1.9,
    range: 1.3,
    attackSpeed: 1.1,
    radius: 0.5,
    color: 0xd6a447,
    shape: 'prince'
  }
};

const cardOrder = [
  'knight',
  'archer',
  'giant',
  'goblin',
  'wizard',
  'dragon',
  'skeleton',
  'prince'
];

// ============================================
// TROOP MODELS
// ============================================

function createTroopModel(type, team) {
  const data = troopData[type];
  const group = new THREE.Group();

  const teamColor = team === 0
    ? materials.blue
    : materials.red;

  const skin = mat(data.color);
  const dark = materials.stoneDark;

  // Body
  const bodyHeight = type === 'giant' ? 1.35 : 0.85;
  const bodyWidth = type === 'giant' ? 0.85 : 0.52;

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(bodyWidth, bodyHeight, 0.45),
    skin
  );

  body.position.y = bodyHeight / 2 + 0.25;
  body.castShadow = true;
  group.add(body);

  // Team armor
  const armor = new THREE.Mesh(
    new THREE.BoxGeometry(bodyWidth + 0.05, 0.23, 0.49),
    teamColor
  );

  armor.position.y = bodyHeight * 0.7;
  armor.castShadow = true;
  group.add(armor);

  // Head
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(type === 'giant' ? 0.35 : 0.26, 12, 10),
    materials.white
  );

  head.position.y = bodyHeight + 0.7;
  head.castShadow = true;
  group.add(head);

  // Helmet
  if (['knight', 'prince'].includes(type)) {
    const helmet = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.45, 5),
      materials.gold
    );

    helmet.position.y = bodyHeight + 1.0;
    helmet.castShadow = true;
    group.add(helmet);
  }

  // Hat
  if (type === 'wizard') {
    const hat = new THREE.Mesh(
      new THREE.ConeGeometry(0.38, 0.8, 6),
      mat(0x5839a1)
    );

    hat.position.y = bodyHeight + 1.0;
    group.add(hat);
  }

  // Weapon
  const weapon = box(
    group,
    0.38,
    0.85,
    0,
    0.12,
    0.85,
    0.12,
    type === 'archer' ? materials.wood : materials.gold
  );

  if (type === 'archer') {
    cylinder(
      group,
      0.4,
      1.15,
      0,
      0.025,
      0.025,
      0.65,
      materials.gold
    );
  }

  // Dragon wings
  if (type === 'dragon') {
    const wingMaterial = mat(0x24846e);

    for (let side of [-1, 1]) {
      const wing = new THREE.Mesh(
        new THREE.ConeGeometry(0.6, 1.2, 3),
        wingMaterial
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
  for (let side of [-1, 1]) {
    cylinder(
      group,
      side * 0.15,
      0.25,
      0,
      0.09,
      0.09,
      0.45,
      dark,
      7
    );
  }

  // Goblin ears
  if (type === 'goblin') {
    for (let side of [-1, 1]) {
      const ear = new THREE.Mesh(
        new THREE.ConeGeometry(0.13, 0.4, 5),
        skin
      );

      ear.position.set(side * 0.32, bodyHeight + 0.75, 0);
      ear.rotation.z = side * -0.8;
      group.add(ear);
    }
  }

  // Shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(data.radius * 1.2, 12),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.2,
      depthWrite: false
    })
  );

  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  return group;
}

// ============================================
// SPAWN TROOPS
// ============================================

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
    lane: x < 0 ? -5 : 5,
    movePhase: Math.random() * 10
  };

  units.push(unit);

  // Spawn flash
  createEffect(x, 0.6, z, 0x9eeaff, 0.45);

  return unit;
}

// ============================================
// VISUAL EFFECTS
// ============================================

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

function createProjectile(from, target, damage, team, splash) {
  const color = team === 0 ? 0x5bc5ff : 0xff6262;

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 8, 8),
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

// ============================================
// TARGET SELECTION
// ============================================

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

function distanceToTarget(unit, target) {
  return Math.hypot(
    target.x - unit.x,
    target.z - unit.z
  );
}

// ============================================
// DAMAGE SYSTEM
// ============================================

function damageTarget(target, amount) {
  if (!target || !target.alive) return;

  target.hp -= amount;

  if (target.bar) {
    updateHealthBar(
      target.bar,
      target.hp,
      target.maxHealth
    );
  }

  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;

    if (target.model) {
      createEffect(
        target.x,
        1.2,
        target.z,
        target.team === 0 ? 0x349aff : 0xff4545,
        1
      );
    }

    if (target.group) {
      createEffect(
        target.x,
        2,
        target.z,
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
}

function updateScores() {
  ui.blueScore.textContent =
    (3 - blueTowersDestroyed) + ' TOWERS';

  ui.redScore.textContent =
    (3 - redTowersDestroyed) + ' TOWERS';
}

// ============================================
// COMBAT SYSTEM
// ============================================

function attackUnit(unit, target) {
  if (unit.cooldown > 0) return;

  unit.cooldown = unit.attackSpeed;

  if (unit.ranged) {
    createProjectile(
      unit,
      target,
      unit.damage,
      unit.team,
      unit.splash
    );
  } else {
    damageTarget(target, unit.damage);

    createEffect(
      target.x,
      0.8,
      target.z,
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

    const attackDistance = unit.range +
      (target.group ? 0.9 : target.radius);

    if (distance <= attackDistance) {
      attackUnit(unit, target);
    } else {
      let moveX = dx / distance;
      let moveZ = dz / distance;

      // Walk toward a bridge when approaching the river
      if (
        Math.abs(unit.z) > 1.0 &&
        Math.abs(unit.z) < 3.8
      ) {
        const bridgeX = unit.lane;
        const laneDistance = Math.abs(bridgeX - unit.x);

        if (laneDistance > 0.8) {
          moveX = (bridgeX - unit.x) / laneDistance;
          moveZ = 0;
        }
      }

      unit.x += moveX * unit.speed * delta;
      unit.z += moveZ * unit.speed * delta;

      unit.x = THREE.MathUtils.clamp(unit.x, -7.3, 7.3);
      unit.z = THREE.MathUtils.clamp(unit.z, -13, 13);

      unit.model.position.set(
        unit.x,
        0.04 + Math.abs(Math.sin(unit.movePhase)) * 0.06,
        unit.z
      );
    }
  }

  // Remove dead troops
  for (let i = units.length - 1; i >= 0; i--) {
    if (!units[i].alive) {
      scene.remove(units[i].model);
      units.splice(i, 1);
    }
  }
}

// ============================================
// TOWER ATTACKS
// ============================================

function updateTowers(delta) {
  for (const tower of towers) {
    if (!tower.alive) continue;

    tower.cooldown -= delta;

    if (tower.cooldown > 0) continue;

    let target = null;
    let nearest = Infinity;

    for (const unit of units) {
      if (!unit.alive || unit.team === tower.team) continue;

      const d = Math.hypot(
        tower.x - unit.x,
        tower.z - unit.z
      );

      if (d < tower.range && d < nearest) {
        nearest = d;
        target = unit;
      }
    }

    if (target) {
      tower.cooldown = tower.attackSpeed;

      createProjectile(
        tower,
        target,
        tower.damage,
        tower.team,
        false
      );
    }
  }
}

// ============================================
// PROJECTILE UPDATE
// ============================================

function updateProjectiles(delta) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];

    if (!p.target.alive) {
      scene.remove(p.mesh);
      projectiles.splice(i, 1);
      continue;
    }

    const destination = new THREE.Vector3(
      p.target.x,
      0.9,
      p.target.z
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
        destination.x,
        destination.y,
        destination.z,
        p.team === 0 ? 0x5bc5ff : 0xff6262,
        0.3
      );

      scene.remove(p.mesh);
      projectiles.splice(i, 1);
      continue;
    }

    direction.normalize();
    p.mesh.position.addScaledVector(
      direction,
      p.speed * delta
    );
  }
}

// ============================================
// EFFECT UPDATE
// ============================================

function updateEffects(delta) {
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i];

    e.life -= delta;

    const scale = 1 + (1 - e.life / e.maxLife) * 1.4;

    e.mesh.scale.setScalar(scale);
    e.mesh.material.opacity =
      Math.max(0, e.life / e.maxLife);

    if (e.life <= 0) {
      scene.remove(e.mesh);
      e.mesh.geometry.dispose();
      e.mesh.material.dispose();
      effects.splice(i, 1);
    }
  }
}

// ============================================
// PLAYER CARDS
// ============================================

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
          'selected',
          c.dataset.type === type
        );
      });

      ui.selected.textContent =
        data.name.toUpperCase() +
        ' • COST: ' + data.cost +
        ' • CLICK YOUR SIDE TO DEPLOY';

      ui.message.textContent = 'CHOOSE YOUR DEPLOYMENT LOCATION';
      ui.hint.textContent =
        'Click on the blue side of the battlefield to deploy.';
      ui.status.textContent = 'CARD SELECTED';
    });

    cardsContainer.appendChild(card);
  }
}

function deployPlayerTroop(type, x, z) {
  const data = troopData[type];

  if (playerElixir < data.cost) {
    ui.status.textContent = 'NOT ENOUGH ELIXIR!';
    return;
  }

  playerElixir -= data.cost;

  spawnTroop(type, 0, x, z);

  selectedCard = null;

  document.querySelectorAll('.card').forEach(c => {
    c.classList.remove('selected');
  });

  ui.selected.textContent = 'SELECT A TROOP CARD';
  ui.message.textContent = 'TROOP DEPLOYED!';
  ui.status.textContent = data.name.toUpperCase() + ' DEPLOYED';

  setTimeout(() => {
    if (!gameOver) {
      ui.message.textContent = '';
    }
  }, 900);
}

// ============================================
// PLAYER FIELD INPUT
// ============================================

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

  // Only blue side
  if (point.z < 1.2) {
    ui.status.textContent = 'DEPLOY ON YOUR BLUE SIDE!';
    return;
  }

  if (point.z > 12.7 || Math.abs(point.x) > 7.5) {
    return;
  }

  const x = THREE.MathUtils.clamp(point.x, -7, 7);
  const z = THREE.MathUtils.clamp(point.z, 2, 12);

  deployPlayerTroop(selectedCard, x, z);
}

canvas.addEventListener('pointerdown', onArenaClick);

// ============================================
// AI OPPONENT
// ============================================

function runAI() {
  if (gameOver) return;

  const available = cardOrder.filter(
    type => troopData[type].cost <= enemyElixir
  );

  if (!available.length) return;

  // AI chooses a troop according to the battlefield
  const blueCount = units.filter(
    u => u.team === 0 && u.alive
  ).length;

  const redCount = units.filter(
    u => u.team === 1 && u.alive
  ).length;

  let chosen;

  if (blueCount > redCount + 1) {
    chosen = Math.random() < 0.6 ? 'wizard' : 'giant';
  } else {
    chosen = available[
      Math.floor(Math.random() * available.length)
    ];
  }

  if (troopData[chosen].cost > enemyElixir) {
    chosen = available[
      Math.floor(Math.random() * available.length)
    ];
  }

  const lane = Math.random() < 0.5 ? -5 : 5;
  const x = lane + (Math.random() - 0.5) * 1.5;
  const z = -Math.random() * 3 - 8;

  enemyElixir -= troopData[chosen].cost;

  spawnTroop(chosen, 1, x, z);

  ui.status.textContent = 'ENEMY TROOPS DEPLOYED';
}

// ============================================
// RESOURCE SYSTEM
// ============================================

function updateElixir(delta) {
  playerElixir = Math.min(
    10,
    playerElixir + delta * 0.32
  );

  enemyElixir = Math.min(
    10,
    enemyElixir + delta * 0.32
  );

  const value = Math.floor(playerElixir);

  ui.fill.style.width = (playerElixir * 10) + '%';
  ui.elixir.textContent =
    value + ' / 10';

  ui.bottom.textContent =
    value + ' / 10';

  document.querySelectorAll('.card').forEach(card => {
    const cost = troopData[card.dataset.type].cost;

    card.classList.toggle(
      'unavailable',
      playerElixir < cost
    );
  });
}

// ============================================
// TIMER
// ============================================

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

    const blueHealth = blueKing?.hp ?? 0;
    const redHealth = redKing?.hp ?? 0;

    if (blueHealth > redHealth) {
      endGame(true);
    } else if (blueHealth < redHealth) {
      endGame(false);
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

  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;

  ui.timer.textContent =
    String(minutes).padStart(2, '0') +
    ':' +
    String(remaining).padStart(2, '0');
}

// ============================================
// GAME END
// ============================================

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

// ============================================
// RESIZE
// ============================================

function resize() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;

  if (!width || !height) return;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  renderer.setSize(width, height, false);
}

window.addEventListener('resize', resize);

// ============================================
// MAIN GAME LOOP
// ============================================

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.04);

  if (gameRunning && !gameOver) {
    elapsed += delta;

    updateElixir(delta);
    updateTimer(delta);

    lastAI += delta;

    if (lastAI >= aiDelay) {
      lastAI = 0;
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

// ============================================
// START GAME
// ============================================

function startGame() {
  createWorld();
  createTowers();
  buildCards();

  resize();

  ui.message.textContent = 'BATTLE BEGINS!';
  ui.status.textContent = 'DESTROY THE ENEMY KING TOWER!';

  document.getElementById('loading').style.display = 'none';

  setTimeout(() => {
    if (!gameOver) ui.message.textContent = '';
  }, 1800);

  animate();
}

try {
  startGame();
} catch (error) {
  console.error('ROYAL ARENA ERROR:', error);

  document.getElementById('loading').innerHTML =
    'GAME ERROR<br><small>Open the browser console to see the error.</small>';
}
