alert("JS FILE LOADED");
// --- Global Variables ---
let scene, camera, renderer, world;
let playerMesh, playerBody;
let gameState = 'menu'; // 'menu', 'playing', 'paused', 'gameover', 'win'
let score = 0;
let distance = 0;
let lastCheckpoint;
let coins = [];
let obstacles = [];

// Input state
const keys = { w: false, a: false, s: false, d: false, ArrowUp: false, ArrowDown: false, ArrowLeft: false, ArrowRight: false };

// --- UI Manager ---
const UIManager = {
    menus: ['start-menu', 'pause-menu', 'game-over-menu', 'win-menu'],
    showMenu: function(id) {
        this.hideAllMenus();
        const el = document.getElementById(id);
        if (el) el.style.display = 'flex';
    },
    hideMenu: function(id) {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    },
    hideAllMenus: function() {
        this.menus.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.style.display = 'none';
        });
    }
};

// --- Initialization ---
// Initialize the game only after the DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    initUI();
    initGame();
    requestAnimationFrame(gameLoop);
});

// Safely attach event listeners
function bindButton(id, callback) {
    const btn = document.getElementById(id);
    if (btn) {
        btn.addEventListener('click', (e) => {
            console.log(`[Button Clicked]: ${id}`);
            callback(e);
        });
    }
}

function initUI() {
    // Menu Buttons
    bindButton('start-btn', startGame);
    bindButton('resume-btn', resumeGame);
    bindButton('restart-btn', restartGame);
    bindButton('restart-btn-go', restartGame);
    bindButton('respawn-btn', respawnPlayer);
    bindButton('play-again-btn', restartGame);

    // Keyboard Listeners
    window.addEventListener('keydown', (e) => {
        if (keys.hasOwnProperty(e.key)) keys[e.key] = true;
        // Pause trigger
        if (e.key === 'Escape' && gameState === 'playing') pauseGame();
    });

    window.addEventListener('keyup', (e) => {
        if (keys.hasOwnProperty(e.key)) keys[e.key] = false;
    });

    // Mobile Touch Listeners
    const bindTouch = (id, mappedKey) => {
        const btn = document.getElementById(id);
        if (btn) {
            btn.addEventListener('touchstart', (e) => { e.preventDefault(); keys[mappedKey] = true; }, { passive: false });
            btn.addEventListener('touchend', (e) => { e.preventDefault(); keys[mappedKey] = false; }, { passive: false });
        }
    };
    
    bindTouch('btn-up', 'w');
    bindTouch('btn-down', 's');
    bindTouch('btn-left', 'a');
    bindTouch('btn-right', 'd');
}

// --- Game State Functions ---
function startGame() {
    gameState = 'playing';
    UIManager.hideAllMenus();
}

function pauseGame() {
    gameState = 'paused';
    UIManager.showMenu('pause-menu');
}

function resumeGame() {
    gameState = 'playing';
    UIManager.hideAllMenus();
}

function respawnPlayer() {
    playerBody.position.copy(lastCheckpoint);
    playerBody.velocity.set(0, 0, 0);
    playerBody.angularVelocity.set(0, 0, 0);
    gameState = 'playing';
    UIManager.hideAllMenus();
}

function restartGame() {
    score = 0;
    updateHUD();
    lastCheckpoint.set(0, 5, 0); // Reset checkpoint
    coins.forEach(c => c.mesh.visible = true); // Reset coins
    respawnPlayer();
}

function gameOver() {
    if (gameState === 'gameover') return;
    gameState = 'gameover';
    UIManager.showMenu('game-over-menu');
}

function winGame() {
    if (gameState === 'win') return;
    gameState = 'win';
    document.getElementById('final-score').innerText = `Final Score: ${score}`;
    UIManager.showMenu('win-menu');
}

// --- 3D and Physics Setup ---
function initGame() {
    // 1. Scene Setup
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87CEEB);
    scene.fog = new THREE.Fog(0x87CEEB, 20, 100);

    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    document.body.appendChild(renderer.domElement);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);
    
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(-20, 40, 20);
    dirLight.castShadow = true;
    dirLight.shadow.camera.left = -50;
    dirLight.shadow.camera.right = 50;
    dirLight.shadow.camera.top = 50;
    dirLight.shadow.camera.bottom = -50;
    scene.add(dirLight);

    // 2. Physics World Setup
    world = new CANNON.World();
    world.gravity.set(0, -15, 0); // Stronger gravity for snappy rolling

    const physicsMaterial = new CANNON.Material('standard');
    const contactMaterial = new CANNON.ContactMaterial(physicsMaterial, physicsMaterial, {
        friction: 0.1,
        restitution: 0.1
    });
    world.addContactMaterial(contactMaterial);

    // 3. Create Player (Sphere)
    const radius = 1;
    lastCheckpoint = new CANNON.Vec3(0, 5, 0);
    
    playerBody = new CANNON.Body({
        mass: 5,
        shape: new CANNON.Sphere(radius),
        position: new CANNON.Vec3(0, 5, 0),
        material: physicsMaterial
    });
    world.addBody(playerBody);

    const sphereGeo = new THREE.SphereGeometry(radius, 32, 32);
    const sphereMat = new THREE.MeshStandardMaterial({ color: 0xff3333, roughness: 0.4 });
    playerMesh = new THREE.Mesh(sphereGeo, sphereMat);
    playerMesh.castShadow = true;
    scene.add(playerMesh);

    // 4. Build Level
    buildLevel(physicsMaterial);

    // Window Resize Handler
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });
}

function buildLevel(physMat) {
    // Platforms (building into the -Z direction)
    createPlatform(0, -1, -50, 10, 2, 120, 0x44aa44, physMat);   // Start stretch
    createPlatform(0, -1, -180, 10, 2, 100, 0x44aa44, physMat);  // Mid stretch
    createPlatform(0, -1, -290, 20, 2, 80, 0x44aa44, physMat);   // End stretch

    // Coins
    createCoin(0, 1, -20);
    createCoin(-3, 1, -50);
    createCoin(3, 1, -80);
    createCoin(0, 1, -150);
    createCoin(-3, 1, -200);
    createCoin(3, 1, -210);

    // Moving Obstacles (Blocks that slide left and right)
    createMovingObstacle(0, 1, -60, 6, 2, 2);
    createMovingObstacle(0, 1, -90, 6, 2, 2);
    createMovingObstacle(0, 1, -160, 8, 2, 2);
    createMovingObstacle(0, 1, -190, 8, 2, 2);

    // Visual Checkpoint Mark
    createCheckpointPlane(0, 0.1, -120);

    // Visual Finish Line
    createFinishPlane(0, 0.1, -300);
}

function createPlatform(x, y, z, w, h, d, color, mat) {
    const shape = new CANNON.Box(new CANNON.Vec3(w/2, h/2, d/2));
    const body = new CANNON.Body({ mass: 0, material: mat, shape: shape, position: new CANNON.Vec3(x, y, z) });
    world.addBody(body);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: color }));
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
}

function createCoin(x, y, z) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.2, 16), new THREE.MeshStandardMaterial({ color: 0xffdd00, metalness: 0.8, roughness: 0.2 }));
    mesh.position.set(x, y, z);
    mesh.rotation.x = Math.PI / 2;
    mesh.castShadow = true;
    scene.add(mesh);
    coins.push({ mesh, x, y, z });
}

function createMovingObstacle(x, y, z, w, h, d) {
    const shape = new CANNON.Box(new CANNON.Vec3(w/2, h/2, d/2));
    const body = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, shape: shape, position: new CANNON.Vec3(x, y, z) });
    world.addBody(body);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: 0x2222ff }));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    
    obstacles.push({ body, mesh, baseX: x, timeOffset: Math.random() * Math.PI * 2 });
}

function createCheckpointPlane(x, y, z) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(10, 4), new THREE.MeshBasicMaterial({ color: 0x00ff00, side: THREE.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.rotation.x = -Math.PI / 2;
    scene.add(mesh);
}

function createFinishPlane(x, y, z) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(20, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.rotation.x = -Math.PI / 2;
    scene.add(mesh);
}

function updateHUD() {
    const scoreEl = document.getElementById('score-val');
    const distEl = document.getElementById('dist-val');
    if (scoreEl) scoreEl.innerText = score;
    if (distEl) distEl.innerText = distance;
}

// --- Main Game Loop ---
const clock = new THREE.Clock();

function gameLoop() {
    requestAnimationFrame(gameLoop);
    const dt = clock.getDelta();

    if (gameState === 'playing') {
        // Step Physics Engine
        world.step(1/60, dt, 3);

        // Apply Player Controls (Force applied based on camera orientation into -Z)
        const force = 30;
        if (keys.w || keys.ArrowUp) playerBody.applyForce(new CANNON.Vec3(0, 0, -force), playerBody.position);
        if (keys.s || keys.ArrowDown) playerBody.applyForce(new CANNON.Vec3(0, 0, force), playerBody.position);
        if (keys.a || keys.ArrowLeft) playerBody.applyForce(new CANNON.Vec3(-force, 0, 0), playerBody.position);
        if (keys.d || keys.ArrowRight) playerBody.applyForce(new CANNON.Vec3(force, 0, 0), playerBody.position);

        // Sync visual mesh with physics body
        playerMesh.position.copy(playerBody.position);
        playerMesh.quaternion.copy(playerBody.quaternion);

        // Update Camera to follow player smoothly
        camera.position.x += (playerMesh.position.x - camera.position.x) * 0.1;
        camera.position.y += (playerMesh.position.y + 6 - camera.position.y) * 0.1;
        camera.position.z += (playerMesh.position.z + 12 - camera.position.z) * 0.1;
        camera.lookAt(playerMesh.position);

        // Animate Moving Obstacles
        const time = Date.now() * 0.002;
        obstacles.forEach(obs => {
            obs.body.position.x = obs.baseX + Math.sin(time + obs.timeOffset) * 5;
            obs.mesh.position.copy(obs.body.position);
            obs.mesh.quaternion.copy(obs.body.quaternion);
        });

        // Collect Coins (Simple distance check)
        coins.forEach(c => {
            if (c.mesh.visible) {
                c.mesh.rotation.z += dt * 3; // Spin animation
                const distToPlayer = playerMesh.position.distanceTo(new THREE.Vector3(c.x, c.y, c.z));
                if (distToPlayer < 1.8) {
                    c.mesh.visible = false;
                    score += 10;
                    updateHUD();
                }
            }
        });

        // Calculate and Update Distance Traveled
        const currentDist = Math.max(0, Math.floor(-playerMesh.position.z));
        if (currentDist > distance) {
            distance = currentDist;
            updateHUD();
        }

        // Checkpoint Logic (Pass -120 on Z)
        if (playerMesh.position.z < -120 && lastCheckpoint.z > -120) {
            console.log("[Event] Checkpoint Reached");
            lastCheckpoint.set(0, 5, -120);
        }

        // Win Condition
        if (playerMesh.position.z < -300) {
            winGame();
        }

        // Lose Condition (Falling off map)
        if (playerMesh.position.y < -10) {
            gameOver();
        }
    }

    // Render Scene
    renderer.render(scene, camera);
}