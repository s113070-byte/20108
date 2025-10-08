// --- DOM Elements ---
const introScene = document.getElementById('intro-scene');
const introContentBox = document.getElementById('intro-content-box');
const introImage = document.getElementById('intro-image');
const introText = document.getElementById('intro-text');
const gameContainer = document.getElementById('game-container');
const uiContainer = document.getElementById('ui-container');
const countdownBox = document.getElementById('countdown-box');
const gameHud = document.getElementById('game-hud');
const timerElement = document.getElementById('timer');
const endBox = document.getElementById('end-box');
const endTitle = document.getElementById('end-title');
const endSubtitle = document.getElementById('end-subtitle');

// --- Game States ---
const GAME_STATE = { INTRO: 'INTRO', COUNTDOWN: 'COUNTDOWN', PLAYING: 'PLAYING', GAMEOVER: 'GAMEOVER' };
let currentState = GAME_STATE.INTRO;

// --- Scene Setup ---
let scene, camera, renderer;
let playerCar, aiCar1, aiCar2;
const cars = [];
const donuts = [];
const spectators = [];
const clock = new THREE.Clock();
let isGameInitialized = false;

// --- Game Parameters ---
const WAYPOINTS = [
    new THREE.Vector3(0, 0, 10),
    new THREE.Vector3(0, 0, -150),
    new THREE.Vector3(30, 0, -200),
    new THREE.Vector3(80, 0, -200),
    new THREE.Vector3(110, 0, -150),
    new THREE.Vector3(110, 0, 10),
    new THREE.Vector3(80, 0, 50),
    new THREE.Vector3(30, 0, 50),
    new THREE.Vector3(0, 0, 10) // Loop back
];
let megaDonut;

const DONUT_COUNT = 50;
const BOOST_DURATION = 2;
const BOOST_FACTOR = 1.8;

// --- Player Controls ---
const keysPressed = {};

// --- Intro Content ---
const introSlides = [
    { image: '😺', text: "我的天啊！傳說中的『無敵貓咪甜甜圈』就在彩虹賽道的終點！" },
    { image: '🍩', text: "只要吃了它，就能獲得源源不絕的活力！我一定要得到它！" },
    { image: '😼⚔️😼', text: "可是...討厭的對手也想搶走它！我們得開著貓咪汽車，搶先一步！" },
    { image: '🔼◀️▶️🔽', text: "使用 [↑] 加速, [←][→] 轉向, [↓] 煞車。準備好了嗎？" },
    { image: '🏁', text: "按下空白鍵，開始比賽！" }
];
let introSlideIndex = 0;

// --- Main Functions ---
function main() {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    startIntro();
}

function initGame() {
    isGameInitialized = true;

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0xFFE4E1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    gameContainer.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);

    const hemisphereLight = new THREE.HemisphereLight(0xffffbb, 0x080820, 1);
    scene.add(hemisphereLight);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1);
    dirLight.position.set(100, 100, 50);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 4096;
    dirLight.shadow.mapSize.height = 4096;
    dirLight.shadow.camera.top = 200;
    dirLight.shadow.camera.bottom = -200;
    dirLight.shadow.camera.left = -200;
    dirLight.shadow.camera.right = 200;
    dirLight.shadow.camera.near = 0.1;
    dirLight.shadow.camera.far = 500;
    scene.add(dirLight);

    createTrack();
    createCars();
    placeDonuts();

    window.addEventListener('resize', onWindowResize);

    startCountdown();
    animate();
}

function animate() {
    if (!isGameInitialized) return;
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    const elapsedTime = clock.getElapsedTime();

    updatePlayerCar(delta);
    updateAiCar(aiCar1, delta);
    updateAiCar(aiCar2, delta);

    if (currentState === GAME_STATE.PLAYING) {
        timerElement.textContent = `時間: ${elapsedTime.toFixed(2)}`;
        checkCollisions();
        checkCarCollisions();
        checkWinCondition();
    }

    spectators.forEach(cat => {
        cat.position.y = cat.userData.baseY + Math.sin(elapsedTime * 5 + cat.userData.randomOffset) * 0.25;
        cat.rotation.y = Math.sin(elapsedTime * 2 + cat.userData.randomOffset) * 0.5;
    });

    donuts.forEach(d => { d.rotation.z += delta * 2; });

    if (!playerCar.userData.isOffTrack) {
        const angle = playerCar.rotation.y;
        const offset = new THREE.Vector3(Math.sin(angle) * 18, 10, Math.cos(angle) * 18);
        const cameraPosition = playerCar.position.clone().add(offset);
        camera.position.lerp(cameraPosition, 0.15);
        camera.lookAt(playerCar.position);
    }

    renderer.render(scene, camera);
}

// --- Game Object Creation ---
function createTrack() {
    const trackMaterial = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.8 });
    for (let i = 0; i < WAYPOINTS.length - 1; i++) {
        const start = WAYPOINTS[i];
        const end = WAYPOINTS[i+1];
        const distance = start.distanceTo(end);
        const angle = Math.atan2(end.x - start.x, end.z - start.z);
        const segmentGeo = new THREE.BoxGeometry(30, 1, distance);
        const segment = new THREE.Mesh(segmentGeo, trackMaterial);
        segment.rotation.y = angle;
        segment.position.copy(start).lerp(end, 0.5);
        segment.position.y = -0.5;
        segment.receiveShadow = true;
        scene.add(segment);
    }
    createGrandstand(new THREE.Vector3(-20, 2, -70), 200, 10, -1);
    createGrandstand(new THREE.Vector3(130, 2, -70), 200, 10, 1);
}

function createGrandstand(position, length, tiers, direction) {
    const standMaterial = new THREE.MeshStandardMaterial({ color: 0x8B4513 });
    for (let i = 0; i < tiers; i++) {
        const tierGeo = new THREE.BoxGeometry(10, 1, length);
        const tier = new THREE.Mesh(tierGeo, standMaterial);
        tier.position.set(position.x + (i * 1 * direction), position.y + i * 0.5, position.z);
        tier.receiveShadow = true;
        scene.add(tier);

        for (let j = 0; j < length / 5; j++) {
            const cat = createSpectatorCat();
            const baseY = tier.position.y + 1;
            cat.position.set(
                tier.position.x + (Math.random() - 0.5) * 9, 
                baseY,
                tier.position.z - length / 2 + j * 5 + Math.random() * 2
            );
            cat.userData.baseY = baseY;
            cat.userData.randomOffset = Math.random() * 10;
            scene.add(cat);
            spectators.push(cat);
        }
    }
}

function createSpectatorCat() {
    const head = new THREE.Group();
    const headGeo = new THREE.BoxGeometry(0.8, 0.6, 0.6);
    const colors = [0xAAAAAA, 0xFFD700, 0xFFA500, 0x663300];
    const headMat = new THREE.MeshStandardMaterial({ color: colors[Math.floor(Math.random() * colors.length)] });
    const headMesh = new THREE.Mesh(headGeo, headMat);
    const earGeo = new THREE.CylinderGeometry(0.05, 0.2, 0.4, 3);
    const earMat = new THREE.MeshStandardMaterial({ color: 0x333333 });
    const leftEar = new THREE.Mesh(earGeo, earMat);
    leftEar.position.set(-0.3, 0.4, 0);
    const rightEar = leftEar.clone();
    rightEar.position.x = 0.3;
    head.add(headMesh, leftEar, rightEar);
    return head;
}

function createCar(color) {
    const car = new THREE.Group();
    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 3.5), new THREE.MeshStandardMaterial({ color: color, roughness: 0.2, metalness: 0.1 }));
    mainBody.position.y = 0.5;
    mainBody.castShadow = true;
    car.add(mainBody);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 1.8), new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.1 }));
    cabin.position.set(0, 1.2, -0.2);
    cabin.castShadow = true;
    car.add(cabin);
    const catHead = createSpectatorCat();
    catHead.scale.set(1.2, 1.2, 1.2);
    catHead.position.set(0, 1.2, 0.2);
    car.add(catHead);
    const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.5, 16);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
    const wheelPositions = [{ x: -1.2, z: 1.2 }, { x: 1.2, z: 1.2 }, { x: -1.2, z: -1.2 }, { x: 1.2, z: -1.2 }];
    wheelPositions.forEach(pos => {
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(pos.x, 0.4, pos.z);
        car.add(wheel);
    });
    car.position.set(0, 0.5, 0);
    scene.add(car);
    car.userData = { speed: 0, baseSpeed: 38, turnSpeed: 2.2, acceleration: 25, friction: 0.98, boostEndTime: 0, currentWaypoint: 1, hasReachedHalfway: false, isOffTrack: false };
    return car;
}

function createCars() {
    playerCar = createCar(0xff69b4);
    playerCar.position.x = -5;
    playerCar.position.z = WAYPOINTS[0].z;
    playerCar.userData.baseSpeed = 39.5;
    cars.push(playerCar);
    aiCar1 = createCar(0x32cd32);
    aiCar1.position.x = 0;
    aiCar1.position.z = WAYPOINTS[0].z;
    aiCar1.userData.baseSpeed = 38.5;
    cars.push(aiCar1);
    aiCar2 = createCar(0x1E90FF);
    aiCar2.position.x = 5;
    aiCar2.position.z = WAYPOINTS[0].z;
    aiCar2.userData.baseSpeed = 38;
    cars.push(aiCar2);
    createMegaDonut();
}

function createMegaDonut() {
    const donutGeo = new THREE.TorusGeometry(10, 4, 32, 100);
    const donutMat = new THREE.MeshStandardMaterial({ color: 0xff00ff, emissive: 0x800080, roughness: 0.4 });
    megaDonut = new THREE.Mesh(donutGeo, donutMat);
    megaDonut.position.copy(WAYPOINTS[WAYPOINTS.length - 2]);
    megaDonut.position.y = 10;
    megaDonut.rotation.x = Math.PI / 2;
    scene.add(megaDonut);
}

function createDonut(position) {
    const donutGeo = new THREE.TorusGeometry(1, 0.4, 16, 100);
    const donutMat = new THREE.MeshStandardMaterial({ color: 0xffa500, emissive: 0x663300, roughness: 0.4 });
    const donut = new THREE.Mesh(donutGeo, donutMat);
    donut.rotation.x = Math.PI / 2;
    donut.position.copy(position);
    donut.castShadow = true;
    scene.add(donut);
    donuts.push(donut);
}

function placeDonuts() {
    for (let i = 0; i < WAYPOINTS.length - 1; i++) {
        const start = WAYPOINTS[i];
        const end = WAYPOINTS[i+1];
        const segmentDonuts = DONUT_COUNT / (WAYPOINTS.length - 1);
        for (let j = 0; j < segmentDonuts; j++) {
            const point = new THREE.Vector3().lerpVectors(start, end, Math.random());
            point.x += (Math.random() - 0.5) * 25;
            point.y = 1.2;
            createDonut(point);
        }
    }
}

// --- Game State & UI ---
function startIntro() {
    currentState = GAME_STATE.INTRO;
    introScene.style.display = 'flex';
    gameContainer.style.display = 'none';
    uiContainer.style.display = 'none';
    introImage.textContent = introSlides[0].image;
    introText.textContent = introSlides[0].text;
}

function handleIntroKeyPress() {
    introSlideIndex++;
    if (introSlideIndex < introSlides.length) {
        introImage.textContent = introSlides[introSlideIndex].image;
        introText.textContent = introSlides[introSlideIndex].text;
    } else {
        introScene.style.display = 'none';
        gameContainer.style.display = 'block';
        uiContainer.style.display = 'block';
        if (!isGameInitialized) {
            initGame();
        }
    }
}

function startCountdown() {
    currentState = GAME_STATE.COUNTDOWN;
    countdownBox.style.display = 'block';
    let count = 3;
    countdownBox.textContent = count;
    const interval = setInterval(() => {
        count--;
        if (count > 0) { countdownBox.textContent = count; }
        else {
            clearInterval(interval);
            countdownBox.textContent = 'GO!';
            setTimeout(() => {
                countdownBox.style.display = 'none';
                startGame();
            }, 500);
        }
    }, 1000);
}

function startGame() {
    currentState = GAME_STATE.PLAYING;
    gameHud.style.display = 'block';
    clock.start();
}

function resetGame() {
    playerCar.position.set(-5, 0.5, WAYPOINTS[0].z);
    playerCar.rotation.set(0,0,0);
    aiCar1.position.set(0, 0.5, WAYPOINTS[0].z);
    aiCar1.rotation.set(0,0,0);
    aiCar2.position.set(5, 0.5, WAYPOINTS[0].z);
    aiCar2.rotation.set(0,0,0);

    cars.forEach(car => {
        car.userData.speed = 0;
        car.userData.boostEndTime = 0;
        car.userData.currentWaypoint = 1;
        car.userData.hasReachedHalfway = false;
        car.userData.isOffTrack = false;
        car.position.y = 0.5;
    });

    donuts.forEach(d => scene.remove(d));
    donuts.length = 0;
    placeDonuts();

    if (!scene.children.includes(megaDonut)) {
        scene.add(megaDonut);
    }

    endBox.style.display = 'none';
    startCountdown();
}

function showEndScreen(playerWon, customMessage = null) {
    if (currentState === GAME_STATE.GAMEOVER) return;
    currentState = GAME_STATE.GAMEOVER;
    clock.stop();

    gameHud.style.display = 'none';
    endBox.style.display = 'block';
    if (playerWon) {
        endTitle.textContent = 'YOU WIN!';
        endTitle.style.color = '#ffeb3b';
        endSubtitle.textContent = `恭喜你獲得了無敵貓咪甜甜圈！總花費時間: ${parseFloat(timerElement.textContent.split(': ')[1]).toFixed(2)} 秒`;
    } else {
        endTitle.textContent = 'TRY AGAIN!';
        endTitle.style.color = '#ff4444';
        endSubtitle.textContent = customMessage || '別灰心，再挑戰一次，搶走甜甜圈！';
    }
}

// --- Game Logic Helper ---
function isCarOnTrack(car) {
    const x = car.position.x;
    const z = car.position.z;
    // Straight part 1 (start/finish)
    if (x > -15 && x < 15 && z < 15 && z > -155) return true;
    // Straight part 2 (far side)
    if (x > 95 && x < 125 && z < 15 && z > -155) return true;
    // Corner part (bottom)
    if (z < -155 && z > -205 && x > -15 && x < 125) return true;
    // Corner part (top, around finish line)
    if (z > 5 && z < 55 && x > -15 && x < 125) return true;
    return false;
}

// --- Event Handlers & Game Logic ---
function onKeyDown(event) {
    const key = event.key.toLowerCase();
    keysPressed[key] = true;
    if (currentState === GAME_STATE.INTRO && key === ' ') handleIntroKeyPress();
    if (currentState === GAME_STATE.GAMEOVER && key === 'r') resetGame();
}

function onKeyUp(event) { keysPressed[event.key.toLowerCase()] = false; }

function onWindowResize() {
    if (!isGameInitialized) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function updatePlayerCar(delta) {
    const car = playerCar;
    const data = car.userData;

    if (data.isOffTrack) {
        car.position.y -= 20 * delta;
        return;
    }

    if (currentState !== GAME_STATE.PLAYING) return;

    let currentMaxSpeed = data.baseSpeed;
    if (clock.getElapsedTime() < data.boostEndTime) {
        currentMaxSpeed *= BOOST_FACTOR;
    }

    if (keysPressed['arrowup']) {
        data.speed += data.acceleration * delta;
    } else if (keysPressed['arrowdown']) {
        data.speed -= data.acceleration * delta * 2;
    } else {
        data.speed *= data.friction;
    }
    data.speed = Math.max(0, Math.min(data.speed, currentMaxSpeed));

    if (data.speed > 0.1) {
        const turnDirection = (keysPressed['arrowleft'] ? 1 : 0) - (keysPressed['arrowright'] ? 1 : 0);
        car.rotation.y += turnDirection * data.turnSpeed * delta;
    }

    car.position.z -= Math.cos(car.rotation.y) * data.speed * delta;
    car.position.x -= Math.sin(car.rotation.y) * data.speed * delta;

    const targetWaypoint = WAYPOINTS[data.currentWaypoint];
    if (car.position.distanceTo(targetWaypoint) < 25) {
        data.currentWaypoint = (data.currentWaypoint + 1) % (WAYPOINTS.length - 1);
        if (data.currentWaypoint === 4) {
            data.hasReachedHalfway = true;
        }
    }

    if (!isCarOnTrack(car)) {
        data.isOffTrack = true;
        showEndScreen(false, "你掉出賽道了！");
    }
}

function updateAiCar(car, delta) {
    const data = car.userData;

    if (data.isOffTrack) {
        car.position.y -= 20 * delta;
        return;
    }

    if (currentState !== GAME_STATE.PLAYING) return;

    const targetWaypoint = WAYPOINTS[data.currentWaypoint];
    const direction = targetWaypoint.clone().sub(car.position);

    if (direction.length() < 20) {
        data.currentWaypoint = (data.currentWaypoint + 1) % (WAYPOINTS.length - 1);
        if (data.currentWaypoint === 4) {
            data.hasReachedHalfway = true;
        }
    }

    const targetAngle = Math.atan2(-direction.x, -direction.z);
    let angleDifference = targetAngle - car.rotation.y;
    while (angleDifference < -Math.PI) angleDifference += 2 * Math.PI;
    while (angleDifference > Math.PI) angleDifference -= 2 * Math.PI;
    car.rotation.y += angleDifference * data.turnSpeed * delta * 1.5;

    let currentMaxSpeed = data.baseSpeed;
    if (clock.getElapsedTime() < data.boostEndTime) {
        currentMaxSpeed *= BOOST_FACTOR;
    }

    const playerWaypoint = playerCar.userData.currentWaypoint;
    const aiWaypoint = data.currentWaypoint;

    if (playerCar.userData.hasReachedHalfway && !data.hasReachedHalfway) {
        currentMaxSpeed *= 1.08; // Speed up if player is way ahead
    } else if (playerWaypoint > aiWaypoint + 2) {
         currentMaxSpeed *= 1.05;
    }
    if (data.hasReachedHalfway && !playerCar.userData.hasReachedHalfway) {
        currentMaxSpeed *= 0.92; // Slow down if AI is way ahead
    } else if (aiWaypoint > playerWaypoint + 2) {
         currentMaxSpeed *= 0.95;
    }

    data.speed = Math.min(currentMaxSpeed, data.speed + data.acceleration * delta);
    car.position.z -= Math.cos(car.rotation.y) * data.speed * delta;
    car.position.x -= Math.sin(car.rotation.y) * data.speed * delta;

    if (!isCarOnTrack(car)) {
        data.isOffTrack = true;
    }
}

function checkCollisions() {
    if (currentState !== GAME_STATE.PLAYING) return;
    cars.forEach(car => {
        if (car.userData.isOffTrack) return;
        for (let i = donuts.length - 1; i >= 0; i--) {
            const donut = donuts[i];
            if (car.position.distanceTo(donut.position) < 3.5) {
                car.userData.boostEndTime = clock.getElapsedTime() + BOOST_DURATION;
                scene.remove(donut);
                donuts.splice(i, 1);
                break;
            }
        }
    });
}

function checkCarCollisions() {
    if (currentState !== GAME_STATE.PLAYING) return;
    for (let i = 0; i < cars.length; i++) {
        for (let j = i + 1; j < cars.length; j++) {
            const carA = cars[i];
            const carB = cars[j];

            if (carA.userData.isOffTrack || carB.userData.isOffTrack) continue;

            const distance = carA.position.distanceTo(carB.position);
            const collisionThreshold = 2.5;

            if (distance < collisionThreshold) {
                const overlap = collisionThreshold - distance;
                const collisionNormal = carA.position.clone().sub(carB.position).normalize();

                carA.position.add(collisionNormal.clone().multiplyScalar(overlap / 2));
                carB.position.add(collisionNormal.clone().multiplyScalar(-overlap / 2));

                carA.userData.speed *= 0.9;
                carB.userData.speed *= 0.9;
            }
        }
    }
}

function checkWinCondition() {
    let winner = null;
    for (const car of cars) {
        if (!car.userData.isOffTrack && car.userData.hasReachedHalfway && car.position.distanceTo(megaDonut.position) < 12) {
            winner = car;
            break;
        }
    }

    if (winner) {
        showEndScreen(winner === playerCar);
    }
}

// --- Entry Point ---
main();