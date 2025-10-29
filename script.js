const canvas = document.getElementById('gameCanvas'); 
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height; // Define el Ancho (W) y Alto (H) del canvas
let last = 0; // Variable para almacenar el tiempo del último frame (usado para Delta Time)
let gameSpeed = 4; // Velocidad base de desplazamiento horizontal del juego

// --- Recursos de Imagen ---
let bgImg = new Image(); // Crea un nuevo objeto Imagen para el fondo
bgImg.src = 'assets/background1.png'; // Carga la imagen de fondo 


const kickFrames = {
  // Carga las tres imágenes de la animación de caminar y las guarda en un array
  walk: ['assets/kick_walk1.png','assets/kick_walk2.png','assets/kick_walk3.png'].map(src=>{let i=new Image(); i.src=src; return i;}),
  jump: new Image(), // Espacio para el sprite de salto
  duck: new Image() // Espacio para el sprite de agacharse
};
kickFrames.jump.src = 'assets/kick_jump.png'; 
kickFrames.duck.src = 'assets/kick_duck.png'; 

const logImg = new Image(); logImg.src='assets/log.png'; 
const rockImg = new Image(); rockImg.src='assets/crash.png';

// --- NUEVOS OBSTÁCULOS AÉREOS ---
const birdImg = new Image(); birdImg.src='assets/bird.png'; 
const bannerImg = new Image(); bannerImg.src='assets/banner.png';

// Obtiene los elementos de audio del HTML
const audioBgm = document.getElementById('audioBgm');
const audioJump = document.getElementById('audioJump');
const audioCrash = document.getElementById('audioCrash');

// --- Variables de Estado del Juego ---
let running = true; // Indica si el juego está en estado de "ejecución" (aunque gameOver es la principal)
let gameOver = false; // Bandera principal: true si Kick chocó
let score = 0; // Puntuación actual del jugador

// Posición X del fondo para crear el efecto de scroll
let bgX = 0;

// --- Objeto Kick Buttowski (Jugador) ---
const kick = {
  x: 100, y: 0, w: 120, h: 80, // Posición (x, y) y dimensiones (ancho w, alto h) - Estos definen la HITBOX normal.
  vy: 0, // Velocidad vertical (velocidad de caída/subida)
  gravity: 0.4, // Fuerza de gravedad que jala a Kick hacia abajo
  jumpPower: -15, // Fuerza inicial de impulso negativo (hacia arriba) al saltar
  onGround: true, // true si está tocando el suelo
  frame: 0, // Índice del frame actual de caminata
  frameTimer: 0, // Temporizador para cambiar frames de caminata
  ducking: false // true si Kick está agachado
};
kick.y = H - 120; // Establece la posición Y inicial de Kick (la línea de "suelo")

// --- Obstáculos ---
let obstacles = []; // Array que almacena todos los obstáculos activos
function spawnObstacle(){
  // Decide si el obstáculo es aéreo (35% de probabilidad) o terrestre (65%)
  const isAirObstacle = Math.random() < 0.35; 
  
  let type, img, h, yPos;
  let collisionW, collisionH, collisionXOffset, collisionYOffset; // Variables para ajustar la hitbox

  // Valores predeterminados (para que siempre haya algo en caso de que no carguen las imágenes)
  collisionW = 60;
  collisionH = 60;
  collisionXOffset = 0;
  collisionYOffset = 0;

  if (isAirObstacle) {
    // Obstáculos aéreos
    type = Math.random() < 0.5 ? 'bird' : 'banner';
    img = type === 'bird' ? birdImg : bannerImg;
    h = img.height || 60; // Altura por defecto

    // AJUSTES DE HITBOX Y POSICIÓN Y PARA OBSTÁCULOS AÉREOS
    if (type === 'bird') {
        // Altura calculada para forzar al jugador a agacharse
        yPos = H - 165; // <-- Altura ajustada
        collisionW = (img.width || 60) * 0.7; // El pájaro tiene mucho espacio transparente
        collisionH = h * 0.7;
        collisionXOffset = (img.width || 60) * 0.15; // Centrar el hitbox
        collisionYOffset = h * 0.15;
    } else { // banner
        // Altura calculada para forzar al jugador a agacharse
        yPos = H - 165; // <-- Altura ajustada
        collisionW = (img.width || 60) * 0.9; // El banner suele ser más sólido
        collisionH = h * 0.9;
        collisionXOffset = (img.width || 60) * 0.05;
        collisionYOffset = h * 0.05;
    }

  } else {
    // Obstáculos terrestres (Lógica existente)
    type = Math.random() < 0.5 ? 'log' : 'rock';
    img = type === 'log' ? logImg : rockImg; 
    h = img.height || (type === 'log' ? 100 : 80); 
    // Alineado al suelo
    yPos = H - (h + 40); 

    // AJUSTES DE HITBOX PARA OBSTÁCULOS TERRESTRES
    if (type === 'log') {
        collisionW = (img.width || 60) * 0.8; // Reducir el ancho para el tronco
        collisionH = h * 0.9;
        collisionXOffset = (img.width || 60) * 0.1;
        collisionYOffset = h * 0.05;
    } else { // rock
        collisionW = (img.width || 60) * 0.85; // Reducir el ancho/alto para la roca
        collisionH = h * 0.85;
        collisionXOffset = (img.width || 60) * 0.075;
        collisionYOffset = h * 0.075;
    }
  }
  
  // Añade el obstáculo fuera de la pantalla (W+20)
  obstacles.push({
    x: W + 20 + collisionXOffset, // Posición X del hitbox
    y: yPos + collisionYOffset,   // Posición Y del hitbox
    w: collisionW,                // Ancho del hitbox
    h: collisionH,                // Altura del hitbox
    img: img,                     // Imagen para dibujar
    drawX: W + 20,                // Posición X para dibujar la imagen (sin offset)
    drawY: yPos,                  // Posición Y para dibujar la imagen (sin offset)
    drawW: img.width || 60,       // Ancho para dibujar la imagen
    drawH: h,                     // Altura para dibujar la imagen
    passed: false, 
    isAir: isAirObstacle
  });
}

// --- Controles ---
const keys = {}; // Objeto para rastrear el estado de las teclas presionadas
document.addEventListener('keydown', e=>{
  if(e.code === 'Space' || e.code==='ArrowUp') { e.preventDefault(); jump(); } // Salta con Espacio o Flecha Arriba
  if(e.code === 'ArrowDown') { e.preventDefault(); duck(true); } // Empieza a agacharse con Flecha Abajo
  if(e.code === 'Enter' && gameOver) restart(); // Reinicia el juego si está en Game Over y se presiona Enter
  keys[e.code] = true; // Marca la tecla como presionada
});
document.addEventListener('keyup', e=>{
  if(e.code === 'ArrowDown') duck(false); // Deja de agacharse al soltar Flecha Abajo
  keys[e.code] = false; // Marca la tecla como liberada
});

function jump(){
  if(gameOver) return; // No salta si el juego terminó
  if(kick.onGround && !kick.ducking){ // Solo salta si está en el suelo y NO está agachado
    kick.vy = kick.jumpPower; // Aplica la fuerza de salto hacia arriba
    kick.onGround = false; // Ya no está en el suelo
    audioJump.currentTime = 0; // Reinicia el audio de salto
    audioJump.play(); // Reproduce el sonido de salto
  }
}
function duck(isDown){
  if(gameOver) return; // No se agacha si el juego terminó
  // Se agacha si se presiona la tecla Y está en el suelo
  kick.ducking = isDown && kick.onGround; 
  if(kick.ducking){
    kick.h = 55; // Reduce la altura de la hitbox (usado en el cálculo de playerRect en update)
  } else {
    kick.h = 80; // Restaura la altura original
  }
}

// --- Colisiones ---
function collides(a,b){
  // Detección de colisión AABB (Axis-Aligned Bounding Box):
  return a.x < b.x + b.w && 
         a.x + a.w > b.x && 
         a.y < b.y + b.h && 
         a.y + a.h > b.y; 
}

let spawnTimer = 0; // Temporizador que mide cuándo generar el próximo obstáculo

// --- Bucle Principal del Juego ---
function update(ts){
  if(!last) last = ts; // Inicializa 'last' en el primer frame
  const dt = ts - last; // Calcula Delta Time: el tiempo transcurrido desde el último frame
  last = ts; // Actualiza 'last' para el próximo frame
  if(!audioBgm.paused && audioBgm.currentTime>180) audioBgm.currentTime = 0; 

  if(!gameOver){ // Solo ejecuta la lógica del juego si NO ha terminado
    // Desplazamiento del fondo (scroll)
    bgX -= gameSpeed * (dt/16); // Mueve el fondo a una velocidad constante (ajustado por dt)
    if(bgX <= -bgImg.width/2) bgX += bgImg.width/2; // Reinicia la posición X del fondo para que el scroll sea continuo

    // Generación de obstáculos
    spawnTimer += dt; // Incrementa el temporizador de spawn
    if(spawnTimer > 1600 - Math.min(score*5,800)){ // Genera un obstáculo si el temporizador excede el umbral (el spawn se acelera con el score)
      spawnObstacle();
      spawnTimer = 0; // Reinicia el temporizador
    }
    // Actualización de obstáculos
    for(let ob of obstacles){
      const dx = gameSpeed * (dt/16);
      ob.x -= dx; // Mueve la HITBOX
      ob.drawX -= dx; // Mueve la IMAGEN

      if(!ob.passed && ob.x + ob.w < kick.x){ score += 1; ob.passed=true; document.getElementById('scoreVal').innerText = score; } // Incrementa score si el obstáculo ha pasado a Kick
    }
    obstacles = obstacles.filter(o=> o.x + o.w > -50); // Elimina obstáculos que ya están fuera de la pantalla (por optimización)

    // Física de Kick (salto y gravedad)
    kick.vy += kick.gravity * (dt/16); // Aplica gravedad (aumenta la velocidad vertical)
    kick.y += kick.vy * (dt/16); // Mueve a Kick verticalmente
    if(kick.y >= H - 120){ // Verifica si Kick ha tocado o pasado la línea del suelo
      kick.y = H - 120; kick.vy = 0; kick.onGround = true; // Lo fija al suelo y resetea la velocidad vertical
    }

    // Animación de caminata
    kick.frameTimer += dt; // Incrementa el temporizador de frame
    if(kick.frameTimer > 120){ // Cambia de frame cada 120ms
      kick.frame = (kick.frame+1) % kickFrames.walk.length; // Cicla entre los frames 0, 1, 2
      kick.frameTimer = 0; // Reinicia el temporizador de frame
    }

    // Aumenta la velocidad lentamente con la puntuación
    gameSpeed = 4 + Math.floor(score/10);

    // Verificación de colisiones
    let playerRect; // Rectángulo de colisión del jugador
    if (kick.ducking) {
        // HITBOX AJUSTADO PARA AGARCHARSE: Desplaza el rectángulo de colisión hacia abajo y reduce la altura
        const duckCollisionOffset = 25; // Esta debe coincidir con el desplazamiento visual del sprite
        playerRect = {x: kick.x, y: kick.y + duckCollisionOffset, w: kick.w, h: kick.h - duckCollisionOffset}; 
    } else {
        playerRect = {x:kick.x, y:kick.y, w:kick.w, h:kick.h}; // Rectángulo de colisión normal
    }
    
    for(let ob of obstacles){
      // El rectángulo de colisión del obstáculo es directamente ob.x, ob.y, ob.w, ob.h
      const orect = {x:ob.x, y:ob.y, w:ob.w, h:ob.h}; 
      if(collides(playerRect, orect)){
        endGame(); // Si hay colisión, el juego termina
      }
    }
  }

  draw(); // Llama a la función de dibujo
  requestAnimationFrame(update); // Programa el siguiente llamado a la función 'update'
}

function draw(){
  // Limpiar el canvas
  ctx.clearRect(0,0,W,H);
  
  // Dibuja el fondo, repitiéndolo dos veces para el scroll continuo
  const bw = bgImg.width;
  if(bw){
    let x = Math.floor(bgX);
    ctx.drawImage(bgImg, x, 0, bw, H); // Dibuja la primera copia
    ctx.drawImage(bgImg, x + bw, 0, bw, H); // Dibuja la segunda copia
  }
  
  // Dibuja la línea del suelo
  ctx.fillStyle = '#2F3535';
  ctx.fillRect(0,H-40,W,40);

  // Dibuja los obstáculos (usando las propiedades drawX, drawY, etc.)
  for(let ob of obstacles){
    ctx.drawImage(ob.img, ob.drawX, ob.drawY, ob.drawW, ob.drawH);
  }

  // Dibuja a Kick Buttowski
  if(!kick.onGround){ // Si está en el aire (saltando)
    ctx.drawImage(kickFrames.jump, kick.x, kick.y - (kick.h-80), kick.w, kick.h);
  } else if(kick.ducking){ // Si está agachado
    // La imagen se dibuja más abajo para simular que está agachado
    ctx.drawImage(kickFrames.duck, kick.x, kick.y + 25, kick.w, kick.h-25);
  } else { // Si está caminando (usa el frame de caminata actual)
    const fimg = kickFrames.walk[kick.frame];
    ctx.drawImage(fimg, kick.x, kick.y, kick.w, kick.h);
  }

  // ==========================================================
  // --- CÓDIGO DE VISUALIZACIÓN DE HITBOXES (DEBUGGING) ---
  // IMPORTANTE: ELIMINA ESTAS LÍNEAS CUANDO TERMINES DE AJUSTAR
  // ==========================================================
  
  // Dibuja la hitbox de Kick (verde)
  ctx.strokeStyle = 'lime'; 
  ctx.lineWidth = 2; // Haz las líneas más visibles
  let playerRectDebug;
  if (kick.ducking) {
      const duckCollisionOffset = 25; // Debe coincidir con el valor en update()
      playerRectDebug = {x: kick.x, y: kick.y + duckCollisionOffset, w: kick.w, h: kick.h - duckCollisionOffset};
  } else {
      playerRectDebug = {x: kick.x, y: kick.y, w: kick.w, h: kick.h};
  }
  ctx.strokeRect(playerRectDebug.x, playerRectDebug.y, playerRectDebug.w, playerRectDebug.h);

  // Dibuja las hitboxes de los obstáculos (amarillo)
  ctx.strokeStyle = 'yellow'; 
  for(let ob of obstacles){
    ctx.strokeRect(ob.x, ob.y, ob.w, ob.h); 
  }
  ctx.lineWidth = 1; // Restaura el grosor
  // ==========================================================
  // --- FIN CÓDIGO DE VISUALIZACIÓN DE HITBOXES ---
  // ==========================================================

  // Controla la visibilidad de la pantalla de Game Over (HUD en el DOM)
  if(gameOver){
    document.getElementById('overlay').classList.remove('hidden'); // Muestra el overlay
  } else {
    document.getElementById('overlay').classList.add('hidden'); // Oculta el overlay
  }
}

function endGame(){
  if(gameOver) return; // Evita que se llame dos veces
  gameOver = true; // Establece el estado Game Over
  audioCrash.currentTime = 0; audioCrash.play(); // Reproduce el sonido de choque
  audioBgm.pause(); // Pausa la música de fondo
  document.getElementById('overlay').classList.remove('hidden'); // Muestra el mensaje de Game Over
  document.getElementById('scoreVal').innerText = score; // Actualiza el score final
}

function restart(){
  // Restablece todas las variables del juego a sus valores iniciales
  obstacles = []; score = 0; gameOver = false; gameSpeed = 4; bgX = 0; kick.y = H - 120; kick.vy=0; kick.onGround=true; kick.ducking = false; kick.h = 80; // Resetea el estado de agachado
  document.getElementById('scoreVal').innerText = score; // Reinicia el score en el HUD
  audioBgm.currentTime = 0; audioBgm.play(); // Reinicia y reproduce la música de fondo
  document.getElementById('overlay').classList.add('hidden'); // Oculta la pantalla de Game Over
  kick.frame = 0; // Reinicia el frame de la animación
}

// --- Inicio del Juego ---
audioBgm.volume = 0.5; // Establece el volumen de la música
audioBgm.play().catch(()=>{}); // Intenta reproducir la música (maneja el error si el navegador requiere interacción del usuario)
requestAnimationFrame(update); // Inicia el bucle principal del juego llamando a 'update'