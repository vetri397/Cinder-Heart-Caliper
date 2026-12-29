"use strict";

(() => {
  const WIDTH = 960;
  const HEIGHT = 540;
  const PLAYER_SPEED = 260;
  const TARGET_COUNT = 7;
  const CINDER_LIMIT = 8;
  const STATES = Object.freeze({
    TITLE: "title",
    PLAYING: "playing",
    PAUSED: "paused",
    GAME_OVER: "gameOver",
  });

  const canvas = document.querySelector("#game-canvas");
  const context = canvas.getContext("2d");
  const overlay = document.querySelector("#game-overlay");
  const playButton = document.querySelector("#play-button");
  const buttonLabel = document.querySelector("#button-label");
  const overlayEyebrow = document.querySelector("#overlay-eyebrow");
  const overlayTitle = document.querySelector("#overlay-title");
  const overlayCopy = document.querySelector("#overlay-copy");
  const scoreDisplay = document.querySelector("#score");
  const bestDisplay = document.querySelector("#best-score");
  const gameMessage = document.querySelector("#game-message");
  const pauseButton = document.querySelector("#pause-button");

  if (!canvas || !context) return;

  const random = (min, max) => min + Math.random() * (max - min);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  class Game {
    constructor() {
      this.state = STATES.TITLE;
      this.player = { x: WIDTH / 2, y: HEIGHT / 2, radius: 11, vx: 0, vy: 0 };
      this.sparks = [];
      this.cinders = [];
      this.particles = [];
      this.keys = new Set();
      this.score = 0;
      this.best = this.readBest();
      this.elapsed = 0;
      this.lastFrame = 0;
      this.spawnTimer = 0;
      this.pointerTarget = null;
      this.resizeObserver = new ResizeObserver(() => this.resizeCanvas());
      this.resizeObserver.observe(canvas.parentElement);
      this.resizeCanvas();
      this.updateHud();
      this.bindEvents();
      this.seedScene();
      requestAnimationFrame((time) => this.frame(time));
    }

    readBest() {
      try {
        return Number(localStorage.getItem("emberfall-best")) || 0;
      } catch {
        return 0;
      }
    }

    saveBest() {
      try {
        localStorage.setItem("emberfall-best", String(this.best));
      } catch {
        gameMessage.textContent = "Your sparks are safe for this visit.";
      }
    }

    resizeCanvas() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * ratio);
      canvas.height = Math.round(rect.height * ratio);
      context.setTransform(
        canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0,
      );
    }

    bindEvents() {
      playButton.addEventListener("click", () => this.start());
      pauseButton.addEventListener("click", () => this.togglePause());
      window.addEventListener("keydown", (event) => {
        const key = event.key.toLowerCase();
        if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
          event.preventDefault();
        }
        this.keys.add(key);
        if (key === " " || key === "enter") {
          if (this.state === STATES.TITLE || this.state === STATES.GAME_OVER) this.start();
          else if (this.state === STATES.PAUSED) this.resume();
        }
        if (key === "p" || key === "escape") this.togglePause();
        if (key === "r" && this.state === STATES.GAME_OVER) this.start();
      });
      window.addEventListener("keyup", (event) => this.keys.delete(event.key.toLowerCase()));
      window.addEventListener("blur", () => {
        this.keys.clear();
        if (this.state === STATES.PLAYING) this.pause();
      });
      canvas.addEventListener("pointerdown", (event) => {
        if (this.state !== STATES.PLAYING) return;
        canvas.setPointerCapture(event.pointerId);
        this.pointerTarget = this.pointerPosition(event);
      });
      canvas.addEventListener("pointermove", (event) => {
        if (event.buttons && this.state === STATES.PLAYING) {
          this.pointerTarget = this.pointerPosition(event);
        }
      });
      canvas.addEventListener("pointerup", () => { this.pointerTarget = null; });
      canvas.addEventListener("pointercancel", () => { this.pointerTarget = null; });
    }

    pointerPosition(event) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * WIDTH,
        y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
      };
    }

    seedScene() {
      this.sparks = [];
      this.cinders = [];
      for (let i = 0; i < TARGET_COUNT; i++) this.spawnSpark();
      for (let i = 0; i < 4; i++) this.spawnCinder();
    }

    start() {
      this.score = 0;
      this.elapsed = 0;
      this.spawnTimer = 0;
      this.particles = [];
      this.player.x = WIDTH / 2;
      this.player.y = HEIGHT / 2;
      this.player.vx = 0;
      this.player.vy = 0;
      this.pointerTarget = null;
      this.seedScene();
      this.setState(STATES.PLAYING);
      gameMessage.textContent = "Follow the little lights.";
    }

    pause() {
      if (this.state !== STATES.PLAYING) return;
      this.setState(STATES.PAUSED);
    }

    resume() {
      if (this.state !== STATES.PAUSED) return;
      this.lastFrame = performance.now();
      this.setState(STATES.PLAYING);
    }

    togglePause() {
      if (this.state === STATES.PLAYING) this.pause();
      else if (this.state === STATES.PAUSED) this.resume();
    }

    setState(state) {
      this.state = state;
      const isActive = state === STATES.PLAYING;
      overlay.classList.toggle("is-hidden", isActive);
      pauseButton.textContent = state === STATES.PAUSED ? "▶" : "Ⅱ";
      pauseButton.setAttribute("aria-label", state === STATES.PAUSED ? "Resume game" : "Pause game");
      pauseButton.title = state === STATES.PAUSED ? "Resume game" : "Pause game";

      if (state === STATES.TITLE) {
        overlayEyebrow.textContent = "A QUIET LITTLE ADVENTURE";
        overlayTitle.textContent = "Keep the light alive.";
        overlayCopy.textContent = "Gather the golden sparks. Give the drifting cinders some room.";
        buttonLabel.textContent = "Begin your journey";
      } else if (state === STATES.PAUSED) {
        overlayEyebrow.textContent = "TAKE YOUR TIME";
        overlayTitle.textContent = "The night can wait.";
        overlayCopy.textContent = `You gathered ${this.score} ${this.score === 1 ? "spark" : "sparks"}. Your little light is right where you left it.`;
        buttonLabel.textContent = "Back to the garden";
      } else if (state === STATES.GAME_OVER) {
        overlayEyebrow.textContent = "EVERY LIGHT LEAVES A TRACE";
        overlayTitle.textContent = this.score ? "What a lovely glow." : "The night got you.";
        overlayCopy.textContent = `You gathered ${this.score} ${this.score === 1 ? "spark" : "sparks"}. The garden will be here when you're ready.`;
        buttonLabel.textContent = "Try again";
      }
    }

    spawnSpark() {
      this.sparks.push({
        x: random(35, WIDTH - 35),
        y: random(35, HEIGHT - 35),
        phase: random(0, Math.PI * 2),
        radius: random(4, 6),
      });
    }

    spawnCinder() {
      const angle = random(0, Math.PI * 2);
      const speed = random(46, 82) + Math.min(this.score, 20) * 2;
      this.cinders.push({
        x: random(40, WIDTH - 40),
        y: random(40, HEIGHT - 40),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: random(8, 13),
        phase: random(0, Math.PI * 2),
      });
    }

    update(delta) {
      if (this.state !== STATES.PLAYING) return;
      this.elapsed += delta;
      this.spawnTimer += delta;
      const player = this.player;
      let dx = 0;
      let dy = 0;
      if (this.keys.has("arrowleft") || this.keys.has("a")) dx -= 1;
      if (this.keys.has("arrowright") || this.keys.has("d")) dx += 1;
      if (this.keys.has("arrowup") || this.keys.has("w")) dy -= 1;
      if (this.keys.has("arrowdown") || this.keys.has("s")) dy += 1;

      if (dx || dy) {
        const length = Math.hypot(dx, dy);
        player.vx = (dx / length) * PLAYER_SPEED;
        player.vy = (dy / length) * PLAYER_SPEED;
        this.pointerTarget = null;
      } else if (this.pointerTarget) {
        const distance = Math.hypot(this.pointerTarget.x - player.x, this.pointerTarget.y - player.y);
        if (distance > 5) {
          player.vx = ((this.pointerTarget.x - player.x) / distance) * PLAYER_SPEED;
          player.vy = ((this.pointerTarget.y - player.y) / distance) * PLAYER_SPEED;
        } else {
          player.vx = 0;
          player.vy = 0;
          this.pointerTarget = null;
        }
      } else {
        player.vx = 0;
        player.vy = 0;
      }
      player.x = clamp(player.x + player.vx * delta, player.radius + 4, WIDTH - player.radius - 4);
      player.y = clamp(player.y + player.vy * delta, player.radius + 4, HEIGHT - player.radius - 4);

      for (const cinder of this.cinders) {
        cinder.x += cinder.vx * delta;
        cinder.y += cinder.vy * delta;
        if (cinder.x < cinder.radius || cinder.x > WIDTH - cinder.radius) cinder.vx *= -1;
        if (cinder.y < cinder.radius || cinder.y > HEIGHT - cinder.radius) cinder.vy *= -1;
        cinder.x = clamp(cinder.x, cinder.radius, WIDTH - cinder.radius);
        cinder.y = clamp(cinder.y, cinder.radius, HEIGHT - cinder.radius);
        if (Math.hypot(player.x - cinder.x, player.y - cinder.y) < player.radius + cinder.radius - 2) {
          this.finish();
          return;
        }
      }

      this.sparks = this.sparks.filter((spark) => {
        if (Math.hypot(player.x - spark.x, player.y - spark.y) < player.radius + spark.radius + 5) {
          this.collect(spark);
          return false;
        }
        return true;
      });
      while (this.sparks.length < TARGET_COUNT) this.spawnSpark();
      if (this.score >= 5 && this.cinders.length < CINDER_LIMIT && this.spawnTimer > 8) {
        this.spawnTimer = 0;
        this.spawnCinder();
      }
      this.particles = this.particles.filter((particle) => {
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.life -= delta;
        return particle.life > 0;
      });
      this.updateHud();
    }

    collect(spark) {
      this.score += 1;
      for (let i = 0; i < 9; i++) {
        const angle = (i / 9) * Math.PI * 2;
        this.particles.push({
          x: spark.x, y: spark.y,
          vx: Math.cos(angle) * random(25, 90),
          vy: Math.sin(angle) * random(25, 90),
          life: random(0.35, 0.75),
          maxLife: 0.75,
        });
      }
      gameMessage.textContent = this.score >= 10 ? "Look at that little light go." : "One more little light.";
    }

    finish() {
      this.best = Math.max(this.best, this.score);
      this.saveBest();
      this.updateHud();
      this.setState(STATES.GAME_OVER);
      gameMessage.textContent = "Every little light counts.";
    }

    updateHud() {
      scoreDisplay.textContent = String(this.score).padStart(2, "0");
      bestDisplay.textContent = String(this.best).padStart(2, "0");
    }

    frame(time) {
      const delta = this.lastFrame ? Math.min((time - this.lastFrame) / 1000, 0.04) : 0;
      this.lastFrame = time;
      this.update(delta);
      this.render(time / 1000);
      requestAnimationFrame((nextTime) => this.frame(nextTime));
    }

    render(time) {
      context.clearRect(0, 0, WIDTH, HEIGHT);
      this.drawBackground(time);
      this.drawSparks(time);
      this.drawCinders(time);
      this.drawParticles();
      this.drawPlayer(time);
    }

    drawBackground(time) {
      const gradient = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
      gradient.addColorStop(0, "#151a29");
      gradient.addColorStop(0.52, "#171827");
      gradient.addColorStop(1, "#20202a");
      context.fillStyle = gradient;
      context.fillRect(0, 0, WIDTH, HEIGHT);
      context.save();
      context.globalAlpha = 0.21;
      for (let i = 0; i < 70; i++) {
        const x = ((i * 173.7) % WIDTH);
        const y = ((i * 97.3) % HEIGHT);
        const twinkle = 0.45 + Math.sin(time * 1.4 + i * 4) * 0.3;
        context.fillStyle = i % 6 === 0 ? "#f5c990" : "#bac6d7";
        context.globalAlpha = twinkle;
        context.beginPath();
        context.arc(x, y, i % 7 === 0 ? 1.25 : 0.8, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 0.12;
      context.strokeStyle = "#c3a789";
      context.lineWidth = 1;
      context.setLineDash([2, 9]);
      context.beginPath();
      context.ellipse(WIDTH / 2, HEIGHT / 2 + 12, 320, 190, -0.08, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    }

    drawSparks(time) {
      for (const spark of this.sparks) {
        const pulse = 1 + Math.sin(time * 2.5 + spark.phase) * 0.2;
        const radius = spark.radius * pulse;
        const glow = context.createRadialGradient(spark.x, spark.y, 1, spark.x, spark.y, radius * 5);
        glow.addColorStop(0, "rgba(255, 218, 151, 0.38)");
        glow.addColorStop(1, "rgba(255, 194, 124, 0)");
        context.fillStyle = glow;
        context.beginPath();
        context.arc(spark.x, spark.y, radius * 5, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = "#ffe0a8";
        context.beginPath();
        context.arc(spark.x, spark.y, radius, 0, Math.PI * 2);
        context.fill();
      }
    }

    drawCinders(time) {
      for (const cinder of this.cinders) {
        const pulse = 1 + Math.sin(time * 3 + cinder.phase) * 0.12;
        const radius = cinder.radius * pulse;
        const glow = context.createRadialGradient(cinder.x, cinder.y, 1, cinder.x, cinder.y, radius * 3.5);
        glow.addColorStop(0, "rgba(245, 113, 91, 0.25)");
        glow.addColorStop(1, "rgba(245, 113, 91, 0)");
        context.fillStyle = glow;
        context.beginPath();
        context.arc(cinder.x, cinder.y, radius * 3.5, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = "#c96357";
        context.beginPath();
        context.arc(cinder.x, cinder.y, radius, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = "rgba(255, 206, 156, 0.8)";
        context.beginPath();
        context.arc(cinder.x - radius * 0.25, cinder.y - radius * 0.3, radius * 0.25, 0, Math.PI * 2);
        context.fill();
      }
    }

    drawParticles() {
      for (const particle of this.particles) {
        context.globalAlpha = particle.life / particle.maxLife;
        context.fillStyle = "#ffd391";
        context.beginPath();
        context.arc(particle.x, particle.y, 2.2, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
    }

    drawPlayer(time) {
      const player = this.player;
      const bob = this.state === STATES.PLAYING ? Math.sin(time * 6) * 1.3 : Math.sin(time * 2) * 1.5;
      const glow = context.createRadialGradient(player.x, player.y + bob, 1, player.x, player.y + bob, 42);
      glow.addColorStop(0, "rgba(255, 212, 151, 0.46)");
      glow.addColorStop(1, "rgba(255, 172, 111, 0)");
      context.fillStyle = glow;
      context.beginPath();
      context.arc(player.x, player.y + bob, 42, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#ffd394";
      context.beginPath();
      context.arc(player.x, player.y + bob, player.radius, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#fff0ce";
      context.beginPath();
      context.arc(player.x - 3, player.y + bob - 4, player.radius * 0.38, 0, Math.PI * 2);
      context.fill();
    }
  }

  new Game();
})();
