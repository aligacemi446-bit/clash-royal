
const container = document.getElementById("arena");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8298a9);
scene.fog = new THREE.Fog(0x8298a9, 35, 90);

const camera = new THREE.PerspectiveCamera(
    48,
    container.clientWidth / container.clientHeight,
    0.1,
    150
);

camera.position.set(0, 29, 37);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
}
resize();
window.addEventListener("resize", resize);

scene.add(new THREE.HemisphereLight(0xffffff, 0x526044, 2));

const sunlight = new THREE.DirectionalLight(0xffffff, 2);
sunlight.position.set(-15, 30, 20);
sunlight.castShadow = true;
scene.add(sunlight);

const materials = {
    grass: new THREE.MeshStandardMaterial({ color: 0x548c4b }),
    darkGrass: new THREE.MeshStandardMaterial({ color: 0x37683b }),
    river: new THREE.MeshStandardMaterial({ color: 0x267eb0 }),
    bridge: new THREE.MeshStandardMaterial({ color: 0x94734d }),
    blue: new THREE.MeshStandardMaterial({ color: 0x287bdb }),
    red: new THREE.MeshStandardMaterial({ color: 0xd74435 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x777e88 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xe8bd51 }),
    white: new THREE.MeshStandardMaterial({ color: 0xffffff }),
    black: new THREE.MeshStandardMaterial({ color: 0x252b35 })
};

function box(w, h, d, x, y, z, material, parent = scene) {
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        material
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
}

// Arena floor
box(30, 1, 42, 0, -0.6, 0, materials.grass);

// Grass details
for (let i = 0; i < 30; i++) {
    box(
        1.5, 0.05, 1.5,
        Math.random() * 28 - 14,
        -0.05,
        Math.random() * 40 - 20,
        materials.darkGrass
    );
}

// River
box(30, 0.25, 3, 0, 0.05, 0, materials.river);

// Bridges
box(5, 0.35, 4, -8, 0.3, 0, materials.bridge);
box(5, 0.35, 4, 8, 0.3, 0, materials.bridge);

// Arena borders
box(30, 1, 0.6, 0, 0, -21, materials.stone);
box(30, 1, 0.6, 0, 0, 21, materials.stone);

// Towers
const towers = [];

function createTower(x, z, team, king = false) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const color = team === "blue" ? materials.blue : materials.red;

    const base = new THREE.Mesh(
        new THREE.BoxGeometry(king ? 4 : 3, king ? 4 : 3, king ? 4 : 3),
        color
    );
    base.position.y = king ? 2 : 1.5;
    base.castShadow = true;
    group.add(base);

    const roof = new THREE.Mesh(
        new THREE.ConeGeometry(king ? 2.7 : 2, 2, 4),
        materials.gold
    );
    roof.position.y = king ? 5 : 4;
    roof.rotation.y = Math.PI / 4;
    group.add(roof);

    const hp = king ? 1800 : 1200;

    const tower = {
        group,
        team,
        hp,
        maxHp: hp,
        x,
        z,
        range: 11,
        damage: king ? 35 : 25,
        cooldown: 0,
        king,
        destroyed: false
    };

    scene.add(group);
    towers.push(tower);
    return tower;
}

createTower(-10, -15, "red");
createTower(10, -15, "red");
createTower(0, -19, "red", true);

createTower(-10, 15, "blue");
createTower(10, 15, "blue");
createTower(0, 19, "blue", true);

const units = [];
const effects = [];

const unitTypes = {
    Knight: { cost: 3, hp: 260, damage: 45, speed: 2.5, range: 1.5, color: 0x397ed8 },
    Archer: { cost: 3, hp: 130, damage: 30, speed: 2.2, range: 7, color: 0x45b98b },
    Giant: { cost: 5, hp: 750, damage: 85, speed: 1.2, range: 1.7, color: 0x9b744d },
    Wizard: { cost: 4, hp: 180, damage: 65, speed: 1.8, range: 6, color: 0x9252d4 },
    Goblin: { cost: 2, hp: 90, damage: 25, speed: 4, range: 1.2, color: 0x55a64d },
    Dragon: { cost: 5, hp: 400, damage: 70, speed: 2, range: 6, color: 0xd65b36 },
    Skeleton: { cost: 2, hp: 80, damage: 22, speed: 3, range: 1.2, color: 0xd9d5c6 }
};

let elixir = 5;
let selectedCard = null;
let gameOver = false;
let soundEnabled = true;
let audioContext = null;
let remainingTime = 180;
let lastTime = performance.now();
let aiTimer = 3;

function playSound(frequency = 440, duration = 0.12, type = "sine") {
    if (!soundEnabled) return;

    try {
        if (!audioContext) {
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }

        if (audioContext.state === "suspended") audioContext.resume();

        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();

        oscillator.type = type;
        oscillator.frequency.value = frequency;

        gain.gain.setValueAtTime(0.12, audioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(
            0.001,
            audioContext.currentTime + duration
        );

        oscillator.connect(gain);
        gain.connect(audioContext.destination);

        oscillator.start();
        oscillator.stop(audioContext.currentTime + duration);
    } catch (e) {
        console.log("Audio unavailable");
    }
}

function createUnit(name, team, x, z) {
    const stats = unitTypes[name];
    const group = new THREE.Group();

    const bodyMaterial = new THREE.MeshStandardMaterial({
        color: team === "blue" ? stats.color : 0xd64b3d
    });

    const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.65, 1.25, 8),
        bodyMaterial
    );
    body.position.y = 0.85;
    body.castShadow = true;
    group.add(body);

    const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 12, 12),
        materials.gold
    );
    head.position.y = 1.65;
    group.add(head);

    const unit = {
        name,
        team,
        group,
        hp: stats.hp,
        maxHp: stats.hp,
        damage: stats.damage,
        speed: stats.speed,
        range: stats.range,
        cooldown: 0,
        x,
        z,
        dead: false
    };

    group.position.set(x, 0, z);
    scene.add(group);
    units.push(unit);
}

function spawnUnit(name, team) {
    createUnit(
        name,
        team,
        (Math.random() - 0.5) * 12,
        team === "blue" ? 12 : -12
    );

    playSound(550, 0.15, "triangle");
}

function showEffect(x, z, color) {
    const material = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.8
    });

    const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 12, 12),
        material
    );

    mesh.position.set(x, 1, z);
    scene.add(mesh);
    effects.push({ mesh, life: 0.35 });
}

function fireball(team) {
    const enemyTeam = team === "blue" ? "red" : "blue";
    const targetZ = team === "blue" ? -12 : 12;

    for (const unit of units) {
        if (unit.team === enemyTeam && Math.abs(unit.z - targetZ) < 7) {
            unit.hp -= 130;
            showEffect(unit.x, unit.z, 0xff7722);
        }
    }

    for (const tower of towers) {
        if (tower.team === enemyTeam && Math.abs(tower.z - targetZ) < 6) {
            tower.hp -= 100;
            if (tower.hp <= 0) destroyTower(tower);
        }
    }

    playSound(110, 0.4, "sawtooth");
}

function destroyTower(tower) {
    if (tower.destroyed) return;

    tower.destroyed = true;
    tower.group.visible = false;
    playSound(80, 0.6, "triangle");
    checkWinner();
}

function distance(a, b) {
    return Math.hypot(a.x - b.x, a.z - b.z);
}

function checkWinner() {
    const blueKing = towers.find(t => t.team === "blue" && t.king);
    const redKing = towers.find(t => t.team === "red" && t.king);

    if (blueKing.destroyed || blueKing.hp <= 0) {
        endGame("DEFEAT!");
    } else if (redKing.destroyed || redKing.hp <= 0) {
        endGame("VICTORY!");
    }
}

function endGame(title) {
    if (gameOver) return;

    gameOver = true;
    document.getElementById("messageTitle").textContent = title;
    document.getElementById("message").style.display = "flex";

    playSound(title === "VICTORY!" ? 800 : 150, 0.8);
}

function updateUnits(dt) {
    for (const unit of units) {
        if (unit.dead) continue;

        unit.cooldown -= dt;

        let target = null;
        let nearest = Infinity;

        // Find nearby enemy units first
        for (const other of units) {
            if (other.dead || other.team === unit.team) continue;

            const d = distance(unit, other);

            if (d < nearest) {
                nearest = d;
                target = other;
            }
        }

        // Otherwise target enemy towers
        if (!target || nearest > unit.range + 2) {
            nearest = Infinity;
            target = null;

            for (const tower of towers) {
                if (tower.destroyed || tower.team === unit.team) continue;

                const d = distance(unit, tower);

                if (d < nearest) {
                    nearest = d;
                    target = tower;
                }
            }
        }

        if (!target) continue;

        if (nearest <= unit.range) {
            if (unit.cooldown <= 0) {
                target.hp -= unit.damage;
                unit.cooldown = 1;
                showEffect(target.x, target.z, 0xffcc66);
                playSound(250, 0.07);

                if (target.group && target.hp <= 0) {
                    target.dead = true;
                    scene.remove(target.group);
                }

                if (target.king !== undefined && target.hp <= 0) {
                    destroyTower(target);
                }
            }
        } else {
            const dx = target.x - unit.x;
            const dz = target.z - unit.z;
            const len = Math.hypot(dx, dz) || 1;

            unit.x += (dx / len) * unit.speed * dt;
            unit.z += (dz / len) * unit.speed * dt;

            unit.group.position.x = unit.x;
            unit.group.position.z = unit.z;

            unit.group.rotation.y = Math.atan2(dx, dz);
        }
    }

    for (const tower of towers) {
        if (tower.destroyed) continue;

        tower.cooldown -= dt;

        let target = null;
        let nearest = tower.range;

        for (const unit of units) {
            if (unit.dead || unit.team === tower.team) continue;

            const d = distance(tower, unit);

            if (d < nearest) {
                nearest = d;
                target = unit;
            }
        }

        if (target && tower.cooldown <= 0) {
            target.hp -= tower.damage;
            tower.cooldown = 1.1;
            showEffect(target.x, target.z, 0xff5555);

            if (target.hp <= 0) {
                target.dead = true;
                scene.remove(target.group);
            }
        }
    }

    for (let i = units.length - 1; i >= 0; i--) {
        if (units[i].dead) units.splice(i, 1);
    }
}

function updateEffects(dt) {
    for (let i = effects.length - 1; i >= 0; i--) {
        const effect = effects[i];
        effect.life -= dt;
        effect.mesh.scale.multiplyScalar(1.08);
        effect.mesh.material.opacity = Math.max(0, effect.life * 2);

        if (effect.life <= 0) {
            scene.remove(effect.mesh);
            effects.splice(i, 1);
        }
    }
}

function updateHUD() {
    document.getElementById("elixirValue").textContent = Math.floor(elixir);
    document.getElementById("elixirFill").style.width = (elixir / 10 * 100) + "%";

    document.querySelectorAll(".card").forEach(card => {
        const name = card.dataset.card;
        const cost = name === "Fireball" ? 4 : unitTypes[name].cost;
        card.disabled = elixir < cost || gameOver;
    });
}

document.querySelectorAll(".card").forEach(card => {
    card.addEventListener("click", () => {
        if (gameOver) return;

        selectedCard = card.dataset.card;

        document.querySelectorAll(".card").forEach(c => {
            c.classList.remove("selected");
        });

        card.classList.add("selected");
        playSound(600, 0.08);
    });
});

renderer.domElement.addEventListener("pointerdown", () => {
    if (!selectedCard || gameOver) return;

    const cost = selectedCard === "Fireball" ? 4 : unitTypes[selectedCard].cost;

    if (elixir < cost) return;

    elixir -= cost;

    if (selectedCard === "Fireball") {
        fireball("blue");
    } else {
        spawnUnit(selectedCard, "blue");
    }

    document.querySelectorAll(".card").forEach(c => {
        c.classList.remove("selected");
    });

    selectedCard = null;
    updateHUD();
});

document.getElementById("soundButton").addEventListener("click", () => {
    soundEnabled = !soundEnabled;

    document.getElementById("soundButton").textContent =
        soundEnabled ? "🔊 SOUND ON" : "🔇 SOUND OFF";

    if (soundEnabled) playSound(500, 0.1);
});

document.getElementById("restartButton").addEventListener("click", () => {
    location.reload();
});

// Main game loop
function animate(now) {
    requestAnimationFrame(animate);

    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    if (!gameOver) {
        elixir = Math.min(10, elixir + dt * 0.45);

        remainingTime -= dt;

        if (remainingTime <= 0) {
            endGame("TIME UP!");
        }

        aiTimer -= dt;

        if (aiTimer <= 0) {
            const choices = ["Knight", "Archer", "Goblin", "Giant", "Wizard"];
            const choice = choices[Math.floor(Math.random() * choices.length)];

            spawnUnit(choice, "red");
            aiTimer = 3 + Math.random() * 3;
        }

        updateUnits(dt);
        updateEffects(dt);
        updateHUD();

        const minutes = Math.floor(Math.max(0, remainingTime) / 60);
        const seconds = Math.floor(Math.max(0, remainingTime) % 60);

        document.getElementById("timer").textContent =
            String(minutes).padStart(2, "0") + ":" +
            String(seconds).padStart(2, "0");

        checkWinner();
    }

    renderer.render(scene, camera);
}

updateHUD();
requestAnimationFrame(animate);
