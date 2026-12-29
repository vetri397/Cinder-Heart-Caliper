"use strict";

(() => {
  const WIDTH = 960;
  const HEIGHT = 540;
  const PLAYER_SPEED = 260;
  const TARGET_COUNT = 7;
  const LEVELS = Object.freeze({
    cellar: Object.freeze({ label: "COAL CELLAR", cinders: 2, maxCinders: 5, speed: 0.72, spawnInterval: 10 }),
    forge: Object.freeze({ label: "THE OLD FORGE", cinders: 4, maxCinders: 8, speed: 1, spawnInterval: 8 }),
    furnace: Object.freeze({ label: "FURNACE DEPTHS", cinders: 6, maxCinders: 10, speed: 1.28, spawnInterval: 6 }),
  });
  const STATES = Object.freeze({
    TITLE: "title",
    PLAYING: "playing",
    PAUSED: "paused",
    GAME_OVER: "gameOver",
  });

  const canvas = document.querySelector("#game-canvas");
  const context = canvas.getContext("2d");
  const overlay = document.querySelector("#game-overlay");
  const menuPanel = document.querySelector("#menu-panel");
  const mainMenu = document.querySelector("#main-menu");
  const levelsMenu = document.querySelector("#levels-menu");
  const instructionsMenu = document.querySelector("#instructions-menu");
  const settingsMenu = document.querySelector("#settings-menu");
  const pauseMenu = document.querySelector("#pause-menu");
  const menuEyebrow = mainMenu.querySelector(".eyebrow");
  const menuTitle = document.querySelector("#menu-title");
  const menuCopy = document.querySelector("#menu-copy");
  const pauseCopy = document.querySelector("#pause-copy");
  const currentLevelLabel = document.querySelector("#current-level-label");
  const selectionStatus = document.querySelector("#selection-status");
  const levelButtons = Array.from(document.querySelectorAll("[data-level]"));
  const soundToggle = document.querySelector("#sound-toggle");
  const soundToggleLabel = document.querySelector("#sound-toggle-label");
  const soundVolume = document.querySelector("#sound-volume");
  const volumeValue = document.querySelector("#volume-value");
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
      this.level = LEVELS.forge;
      this.soundEnabled = true;
      this.soundVolume = 0.35;
      this.audioContext = null;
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
      this.setState(STATES.TITLE);
      this.updateSoundControls();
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
      pauseButton.addEventListener("click", () => this.togglePause());
      menuPanel.addEventListener("click", (event) => {
        const button = event.target.closest("button");
        if (!button) return;
        if (button.dataset.level) {
          this.selectLevel(button.dataset.level);
          return;
        }
        switch (button.dataset.menuAction) {
          case "play":
            this.start();
            break;
          case "levels":
            this.openMenu("levels", button);
            break;
          case "instructions":
            this.openMenu("instructions", button);
            break;
          case "settings":
            this.openMenu("settings", button);
            break;
          case "back":
            this.showMainMenu(true);
            break;
          case "resume":
            this.resume();
            break;
          case "main-menu":
            this.setState(STATES.TITLE);
            document.querySelector("#menu-play").focus({ preventScroll: true });
            break;
        }
      });
      soundToggle.addEventListener("click", () => this.toggleSound());
      soundVolume.addEventListener("input", () => {
        this.soundVolume = Number(soundVolume.value) / 100;
        volumeValue.value = `${soundVolume.value}%`;
        volumeValue.textContent = `${soundVolume.value}%`;
      });
      window.addEventListener("keydown", (event) => {
        const key = event.key.toLowerCase();

        if (this.state !== STATES.PLAYING && ["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
          if (document.activeElement !== soundVolume) {
            event.preventDefault();
            this.moveMenuFocus(key);
            return;
          }
        }

        if (key === "escape") {
          if (this.state === STATES.PLAYING) this.pause();
          else if (this.state === STATES.PAUSED) this.resume();
          else if (this.state === STATES.TITLE || this.state === STATES.GAME_OVER) this.showMainMenu(true);
          return;
        }
        if (key === "p") {
          this.togglePause();
          return;
        }
        if (this.state === STATES.PLAYING) {
          if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
          this.keys.add(key);
          return;
        }
        if ((key === "enter" || key === " ") && !menuPanel.contains(document.activeElement)) {
          if (this.state === STATES.TITLE || this.state === STATES.GAME_OVER) this.start();
          else if (this.state === STATES.PAUSED) this.resume();
        }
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

    openMenu(view, trigger) {
      this.menuReturnFocus = trigger;
      this.setMenuView(view);
      menuPanel.scrollTop = 0;
      const heading = menuPanel.querySelector(`#${view}-title`);
      if (heading) heading.setAttribute("tabindex", "-1");
      if (heading) heading.focus({ preventScroll: true });
    }

    setMenuView(view) {
      menuPanel.scrollTop = 0;
      for (const [name, section] of Object.entries({
        main: mainMenu,
        levels: levelsMenu,
        instructions: instructionsMenu,
        settings: settingsMenu,
        pause: pauseMenu,
      })) {
        section.hidden = name !== view;
      }
    }

    showMainMenu(restoreFocus) {
      this.setMenuView("main");
      if (restoreFocus && this.menuReturnFocus) {
        this.menuReturnFocus.focus({ preventScroll: true });
        this.menuReturnFocus = null;
      } else {
        document.querySelector("#menu-play").focus({ preventScroll: true });
      }
    }

    moveMenuFocus(key) {
      const activeScreen = menuPanel.querySelector(".menu-screen:not([hidden])");
      if (!activeScreen) return;
      const controls = Array.from(activeScreen.querySelectorAll("button:not([disabled]), input:not([disabled])"));
      if (!controls.length) return;
      const current = controls.indexOf(document.activeElement);
      const forward = key === "arrowdown" || key === "arrowright";
      const next = current < 0 ? (forward ? 0 : controls.length - 1) : (current + (forward ? 1 : -1) + controls.length) % controls.length;
      controls[next].focus();
    }

    selectLevel(id) {
      if (!LEVELS[id]) return;
      this.level = LEVELS[id];
      currentLevelLabel.textContent = this.level.label;
      const title = this.level.label.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
      selectionStatus.textContent = `${title} selected.`;
      for (const button of levelButtons) {
        const selected = button.dataset.level === id;
        button.classList.toggle("is-selected", selected);
        button.setAttribute("aria-pressed", String(selected));
      }
      this.playTone("menu");
    }

    updateSoundControls() {
      soundToggle.setAttribute("aria-pressed", String(this.soundEnabled));
      soundToggleLabel.textContent = this.soundEnabled ? "On" : "Off";
      soundVolume.value = String(Math.round(this.soundVolume * 100));
      volumeValue.value = `${soundVolume.value}%`;
      volumeValue.textContent = `${soundVolume.value}%`;
    }

    toggleSound() {
      this.soundEnabled = !this.soundEnabled;
      this.updateSoundControls();
      this.playTone("menu");
    }

    playTone(kind) {
      if (!this.soundEnabled || this.soundVolume <= 0) return;
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!this.audioContext) this.audioContext = new AudioContextClass();
      if (this.audioContext.state === "suspended") {
        this.audioContext.resume().catch((error) => {
          console.warn("Could not resume forge audio.", error);
        });
      }

      const tones = { menu: 390, start: 520, spark: 760, impact: 145 };
      const duration = kind === "spark" ? 0.16 : 0.11;
      const oscillator = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();
      const now = this.audioContext.currentTime;
      oscillator.type = kind === "impact" ? "triangle" : "sine";
      oscillator.frequency.setValueAtTime(tones[kind] || tones.menu, now);
      gain.gain.setValueAtTime(Math.max(0.0001, this.soundVolume * 0.12), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      oscillator.connect(gain);
      gain.connect(this.audioContext.destination);
      oscillator.start(now);
      oscillator.stop(now + duration);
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
      for (let i = 0; i < this.level.cinders; i++) this.spawnCinder();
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
      this.playTone("start");
      canvas.focus({ preventScroll: true });
      gameMessage.textContent = "Follow the little lights.";
    }

    pause() {
      if (this.state !== STATES.PLAYING) return;
      this.setState(STATES.PAUSED);
      this.playTone("menu");
    }

    resume() {
      if (this.state !== STATES.PAUSED) return;
      this.lastFrame = performance.now();
      this.setState(STATES.PLAYING);
      this.playTone("menu");
      canvas.focus({ preventScroll: true });
    }

    togglePause() {
      if (this.state === STATES.PLAYING) this.pause();
      else if (this.state === STATES.PAUSED) this.resume();
    }

    setState(state) {
      this.state = state;
      const isActive = state === STATES.PLAYING;
      overlay.classList.toggle("is-hidden", isActive);
      pauseButton.hidden = state !== STATES.PLAYING && state !== STATES.PAUSED;
      pauseButton.textContent = state === STATES.PAUSED ? "▶" : "Ⅱ";
      pauseButton.setAttribute("aria-label", state === STATES.PAUSED ? "Resume game" : "Pause game");
      pauseButton.title = state === STATES.PAUSED ? "Resume game" : "Pause game";

      if (state === STATES.TITLE) {
        menuEyebrow.textContent = "A QUIET LITTLE ADVENTURE";
        menuTitle.textContent = "Keep the light alive.";
        menuCopy.textContent = "Gather golden sparks. Mind the hot cinders in the old forge.";
        this.setMenuView("main");
      } else if (state === STATES.PAUSED) {
        pauseCopy.textContent = `You gathered ${this.score} ${this.score === 1 ? "spark" : "sparks"}. Your little light is right where you left it.`;
        this.setMenuView("pause");
        pauseMenu.querySelector('[data-menu-action="resume"]').focus({ preventScroll: true });
      } else if (state === STATES.GAME_OVER) {
        menuEyebrow.textContent = "EVERY LIGHT LEAVES A TRACE";
        menuTitle.textContent = this.score ? "What a lovely glow." : "The night got you.";
        menuCopy.textContent = `You gathered ${this.score} ${this.score === 1 ? "spark" : "sparks"}. The forge will be here when you're ready.`;
        this.setMenuView("main");
        document.querySelector("#menu-play").focus({ preventScroll: true });
      } else {
        this.setMenuView("main");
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
      const speed = (random(46, 82) + Math.min(this.score, 20) * 2) * this.level.speed;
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
      if (this.score >= 5 && this.cinders.length < this.level.maxCinders && this.spawnTimer > this.level.spawnInterval) {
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
      this.playTone("spark");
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
      this.playTone("impact");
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
      gradient.addColorStop(0, "#17191f");
      gradient.addColorStop(0.55, "#242126");
      gradient.addColorStop(1, "#302724");
      context.fillStyle = gradient;
      context.fillRect(0, 0, WIDTH, HEIGHT);

      this.drawBrickWall();
      this.drawChimney();
      this.drawToolRack();
      this.drawForge(time);
      this.drawSmoke(time);
      this.drawFloor();
      this.drawBellows(time);
      this.drawAnvil();
      this.drawForgeLight(time);

      context.save();
      context.globalAlpha = 0.2;
      for (let i = 0; i < 44; i++) {
        const x = (i * 173.7) % WIDTH;
        const y = 18 + ((i * 97.3) % 326);
        context.fillStyle = i % 6 === 0 ? "#e7c28e" : "#bac0c7";
        context.globalAlpha = 0.2 + (Math.sin(time * 1.4 + i * 4) + 1) * 0.09;
        context.beginPath();
        context.arc(x, y, i % 7 === 0 ? 1.2 : 0.7, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
    }

    drawBrickWall() {
      const wall = context.createLinearGradient(0, 0, 0, 365);
      wall.addColorStop(0, "#292a30");
      wall.addColorStop(1, "#403331");
      context.fillStyle = wall;
      context.fillRect(0, 0, WIDTH, 367);

      for (let row = 0; row < 13; row++) {
        const y = row * 28;
        const offset = row % 2 ? -44 : 0;
        for (let column = -1; column < 12; column++) {
          const x = column * 88 + offset;
          const shade = (row * 7 + column * 11 + 30) % 5;
          context.fillStyle = ["#302f34", "#343136", "#393236", "#322f34", "#3b3335"][shade];
          context.fillRect(x + 2, y + 2, 84, 24);
          context.fillStyle = "rgba(191, 158, 132, 0.07)";
          context.fillRect(x + 6, y + 4, 76, 1);
        }
      }

      const soot = context.createLinearGradient(0, 0, 0, 364);
      soot.addColorStop(0, "rgba(8, 11, 16, 0.45)");
      soot.addColorStop(0.62, "rgba(10, 11, 15, 0.04)");
      soot.addColorStop(1, "rgba(10, 11, 15, 0.3)");
      context.fillStyle = soot;
      context.fillRect(0, 0, WIDTH, 365);

      context.fillStyle = "#51433b";
      context.fillRect(0, 355, WIDTH, 12);
      context.fillStyle = "#78604b";
      context.fillRect(0, 355, WIDTH, 2);
      context.fillStyle = "rgba(12, 13, 18, 0.65)";
      context.fillRect(0, 364, WIDTH, 5);

      for (const x of [300, 710]) {
        const beam = context.createLinearGradient(x, 0, x + 20, 0);
        beam.addColorStop(0, "#332c2b");
        beam.addColorStop(0.5, "#59443a");
        beam.addColorStop(1, "#302b2b");
        context.fillStyle = beam;
        context.fillRect(x, 0, 18, 356);
        context.fillStyle = "rgba(226, 180, 126, 0.12)";
        context.fillRect(x + 4, 0, 1, 355);
        for (let y = 23; y < 345; y += 46) {
          context.fillStyle = "#80705e";
          context.beginPath();
          context.arc(x + 9, y, 2, 0, Math.PI * 2);
          context.fill();
        }
      }

      context.fillStyle = "#241f20";
      context.fillRect(0, 347, WIDTH, 5);
      context.fillStyle = "#675449";
      context.fillRect(0, 347, WIDTH, 2);
    }

    drawChimney() {
      const pipe = context.createLinearGradient(112, 0, 170, 0);
      pipe.addColorStop(0, "#25282c");
      pipe.addColorStop(0.35, "#777066");
      pipe.addColorStop(0.52, "#3e3d3d");
      pipe.addColorStop(1, "#22252a");
      context.fillStyle = pipe;
      context.fillRect(111, 26, 57, 145);
      context.fillStyle = "#777066";
      context.fillRect(105, 24, 69, 8);
      context.fillStyle = "#222329";
      context.fillRect(119, 38, 41, 112);
      context.fillStyle = "#504941";
      context.fillRect(117, 35, 3, 118);
      context.fillRect(159, 35, 3, 118);
      context.fillStyle = "#8c7160";
      context.fillRect(105, 153, 69, 6);
      for (const y of [45, 62, 79]) {
        context.fillStyle = "rgba(16, 16, 20, 0.55)";
        context.fillRect(123, y, 33, 4);
      }
    }

    drawToolRack() {
      context.save();
      context.fillStyle = "#201f23";
      context.fillRect(485, 107, 208, 12);
      context.fillStyle = "#78614d";
      context.fillRect(487, 107, 204, 3);
      context.fillStyle = "#9d825d";
      for (const x of [500, 674]) {
        context.fillRect(x, 102, 5, 21);
        context.beginPath();
        context.arc(x + 2.5, 103, 4, 0, Math.PI * 2);
        context.fill();
      }

      for (const x of [518, 563, 609, 654]) {
        context.strokeStyle = "#1b1c21";
        context.lineWidth = 5;
        context.beginPath();
        context.moveTo(x, 117);
        context.lineTo(x, 127);
        context.quadraticCurveTo(x, 132, x + 5, 132);
        context.stroke();
        context.strokeStyle = "#77716a";
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(x, 119);
        context.lineTo(x, 126);
        context.stroke();
      }

      this.drawHangingHammer(519, 132, 39);
      this.drawHangingTongs(565, 132, 50);
      this.drawHangingHammer(612, 132, 34);
      this.drawHangingTongs(656, 132, 46);
      context.restore();
    }

    drawHangingHammer(x, y, length) {
      context.strokeStyle = "#594536";
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + 2, y + length);
      context.stroke();
      context.fillStyle = "#77736f";
      context.fillRect(x - 9, y - 3, 21, 8);
      context.fillStyle = "#a09a8e";
      context.fillRect(x - 7, y - 3, 3, 8);
      context.fillStyle = "#39383a";
      context.fillRect(x - 5, y + length - 4, 13, 5);
    }

    drawHangingTongs(x, y, length) {
      context.strokeStyle = "#6e6b68";
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(x - 5, y);
      context.quadraticCurveTo(x + 2, y + length * 0.48, x, y + length);
      context.moveTo(x + 5, y);
      context.quadraticCurveTo(x - 2, y + length * 0.48, x, y + length);
      context.stroke();
      context.fillStyle = "#a58a69";
      context.beginPath();
      context.arc(x, y + 17, 3, 0, Math.PI * 2);
      context.fill();
    }

    drawForge(time) {
      const masonry = context.createLinearGradient(28, 155, 260, 363);
      masonry.addColorStop(0, "#655047");
      masonry.addColorStop(0.45, "#443637");
      masonry.addColorStop(1, "#28272b");
      context.fillStyle = masonry;
      context.fillRect(28, 154, 236, 211);

      for (let row = 0; row < 8; row++) {
        const y = 160 + row * 25;
        const offset = row % 2 ? -21 : 0;
        for (let column = 0; column < 4; column++) {
          const x = 31 + offset + column * 58;
          context.fillStyle = row % 2 ? "rgba(25, 24, 28, 0.28)" : "rgba(175, 132, 103, 0.09)";
          context.fillRect(x, y, 54, 21);
          context.fillStyle = "rgba(203, 165, 127, 0.11)";
          context.fillRect(x + 3, y + 2, 48, 1);
        }
      }

      const opening = new Path2D();
      opening.moveTo(78, 356);
      opening.lineTo(78, 270);
      opening.quadraticCurveTo(78, 213, 146, 213);
      opening.quadraticCurveTo(214, 213, 214, 270);
      opening.lineTo(214, 356);
      opening.closePath();
      context.fillStyle = "#111216";
      context.fill(opening);
      context.strokeStyle = "#1d1d22";
      context.lineWidth = 12;
      context.stroke(opening);
      context.strokeStyle = "#84715c";
      context.lineWidth = 3;
      context.stroke(opening);
      context.strokeStyle = "rgba(228, 190, 143, 0.45)";
      context.lineWidth = 1;
      context.stroke(opening);

      const firelight = context.createRadialGradient(145, 305, 3, 145, 305, 83);
      firelight.addColorStop(0, "rgba(255, 180, 74, 0.26)");
      firelight.addColorStop(1, "rgba(255, 104, 32, 0)");
      context.fillStyle = firelight;
      context.fillRect(61, 218, 172, 144);

      const grate = context.createLinearGradient(0, 322, 0, 350);
      grate.addColorStop(0, "#36272a");
      grate.addColorStop(1, "#17171b");
      context.fillStyle = grate;
      context.fillRect(82, 329, 128, 23);
      for (let i = 0; i < 8; i++) {
        context.fillStyle = i % 2 ? "#302d30" : "#615044";
        context.beginPath();
        context.ellipse(91 + i * 16, 337 + (i % 3) * 3, 10, 6 + (i % 2), -0.12, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = i % 3 === 0 ? "#ff9b45" : "#d65c35";
        context.globalAlpha = 0.45 + (Math.sin(time * 4 + i) + 1) * 0.18;
        context.beginPath();
        context.arc(91 + i * 16, 336 + (i % 3) * 3, 2.2, 0, Math.PI * 2);
        context.fill();
        context.globalAlpha = 1;
      }

      for (let i = 0; i < 4; i++) {
        const phase = time * (1.15 + i * 0.12) + i * 1.7;
        const width = 23 + i % 2 * 8;
        const height = 46 + Math.sin(phase) * 9 + i % 3 * 9;
        const x = 96 + i * 30;
        const tip = x + Math.sin(phase * 1.4) * 7;
        const flame = context.createLinearGradient(0, 337, 0, 337 - height);
        flame.addColorStop(0, "#ffb947");
        flame.addColorStop(0.48, "#f36a32");
        flame.addColorStop(1, "rgba(219, 69, 39, 0.04)");
        context.fillStyle = flame;
        context.beginPath();
        context.moveTo(x - width / 2, 337);
        context.bezierCurveTo(x - width * 0.58, 317, tip - width * 0.22, 311, tip, 337 - height);
        context.bezierCurveTo(tip + width * 0.48, 309, x + width * 0.62, 319, x + width / 2, 337);
        context.closePath();
        context.fill();
      }

      const heart = context.createRadialGradient(147, 331, 1, 147, 331, 30);
      heart.addColorStop(0, "rgba(255, 236, 164, 0.95)");
      heart.addColorStop(0.35, "rgba(255, 152, 56, 0.68)");
      heart.addColorStop(1, "rgba(255, 92, 31, 0)");
      context.fillStyle = heart;
      context.beginPath();
      context.ellipse(147, 331, 34, 12, 0, 0, Math.PI * 2);
      context.fill();

      context.fillStyle = "#242329";
      context.fillRect(24, 361, 246, 10);
      context.fillStyle = "#8b6d56";
      context.fillRect(31, 360, 231, 3);
      for (const x of [43, 249]) {
        context.fillStyle = "#988066";
        context.beginPath();
        context.arc(x, 354, 3, 0, Math.PI * 2);
        context.fill();
      }

      for (let i = 0; i < 7; i++) {
        const travel = (time * (24 + i * 2) + i * 29) % 104;
        const x = 111 + i * 11 + Math.sin(time * 2 + i) * 5;
        const y = 327 - travel;
        context.globalAlpha = Math.max(0, 0.8 - travel / 130);
        context.fillStyle = i % 3 ? "#ffb35f" : "#ffe2a0";
        context.beginPath();
        context.arc(x, y, 1.4 + (i % 2) * 0.6, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
    }

    drawSmoke(time) {
      context.save();
      for (let i = 0; i < 10; i++) {
        const progress = (time * 0.12 + i * 0.11) % 1;
        const x = 140 + Math.sin(time * 0.8 + i * 1.8) * (7 + progress * 27);
        const y = 205 - progress * 174;
        const radius = 7 + progress * 15;
        const alpha = (1 - progress) * 0.15;
        const smoke = context.createRadialGradient(x - radius * 0.2, y - radius * 0.2, 1, x, y, radius);
        smoke.addColorStop(0, `rgba(159, 157, 153, ${alpha})`);
        smoke.addColorStop(1, "rgba(113, 113, 119, 0)");
        context.fillStyle = smoke;
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
      }
      context.strokeStyle = "rgba(173, 166, 157, 0.09)";
      context.lineWidth = 5;
      for (let i = 0; i < 3; i++) {
        const sway = Math.sin(time * 0.6 + i * 2) * 10;
        context.beginPath();
        context.moveTo(143 + i * 8, 203);
        context.bezierCurveTo(129 + sway, 164, 169 - sway, 125, 146 + sway, 77 - i * 13);
        context.stroke();
      }
      context.restore();
    }

    drawFloor() {
      const floor = context.createLinearGradient(0, 365, 0, HEIGHT);
      floor.addColorStop(0, "#342d2c");
      floor.addColorStop(0.35, "#28272a");
      floor.addColorStop(1, "#191c22");
      context.fillStyle = floor;
      context.fillRect(0, 367, WIDTH, HEIGHT - 367);

      context.strokeStyle = "rgba(156, 132, 111, 0.16)";
      context.lineWidth = 2;
      for (let y = 394; y < HEIGHT; y += 39) {
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(WIDTH, y);
        context.stroke();
      }
      for (let row = 0; row < 5; row++) {
        const y = 385 + row * 39;
        const offset = row % 2 ? 102 : 0;
        for (let x = -100 + offset; x < WIDTH; x += 205) {
          context.beginPath();
          context.moveTo(x, y);
          context.lineTo(x, y + 39);
          context.stroke();
        }
      }

      const reflection = context.createRadialGradient(155, 387, 4, 155, 387, 310);
      reflection.addColorStop(0, "rgba(235, 112, 51, 0.2)");
      reflection.addColorStop(1, "rgba(235, 112, 51, 0)");
      context.fillStyle = reflection;
      context.fillRect(0, 366, 510, 174);

      context.fillStyle = "#1a1a1e";
      context.fillRect(19, 403, 92, 5);
      context.fillStyle = "#57443a";
      context.fillRect(24, 399, 80, 4);
      for (let i = 0; i < 8; i++) {
        context.fillStyle = i % 2 ? "#493c37" : "#6b5140";
        context.beginPath();
        context.ellipse(30 + i * 10, 394 + (i % 3) * 2, 9, 5, 0.2, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = "rgba(224, 173, 123, 0.26)";
      context.fillRect(26, 400, 77, 1);
    }

    drawBellows(time) {
      const pump = Math.sin(time * 1.6) * 4;
      context.save();

      context.fillStyle = "#252529";
      context.fillRect(784, 288, 130, 9);
      context.fillStyle = "#77634f";
      context.fillRect(789, 286, 120, 3);
      for (const x of [797, 901]) {
        context.fillStyle = "#62584d";
        context.fillRect(x, 295, 7, 49);
        context.fillStyle = "#242428";
        context.fillRect(x - 4, 341, 15, 5);
        context.fillStyle = "#a68a63";
        context.beginPath();
        context.arc(x + 3, 301, 3, 0, Math.PI * 2);
        context.fill();
      }

      context.fillStyle = "#48382f";
      context.beginPath();
      context.moveTo(799, 211);
      context.lineTo(884, 218 + pump);
      context.lineTo(884, 270 - pump);
      context.lineTo(799, 282);
      context.closePath();
      context.fill();
      context.strokeStyle = "#9a7754";
      context.lineWidth = 3;
      context.stroke();

      const leather = context.createLinearGradient(0, 210, 0, 285);
      leather.addColorStop(0, "#8b5639");
      leather.addColorStop(0.5, "#59382f");
      leather.addColorStop(1, "#382d2d");
      context.fillStyle = leather;
      context.beginPath();
      context.moveTo(808, 222);
      context.lineTo(871, 226 + pump);
      context.lineTo(871, 262 - pump);
      context.lineTo(808, 271);
      context.closePath();
      context.fill();
      context.strokeStyle = "rgba(206, 156, 105, 0.6)";
      context.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const x = 814 + i * 11;
        context.beginPath();
        context.moveTo(x, 223 + i * 0.7);
        context.lineTo(x, 269 - i * 1.3);
        context.stroke();
      }

      context.fillStyle = "#302d2c";
      context.fillRect(789, 235, 18, 13);
      context.fillStyle = "#897254";
      context.fillRect(789, 236, 15, 3);
      context.strokeStyle = "#a18b6b";
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(799, 241);
      context.lineTo(778, 241 + pump);
      context.lineTo(766, 224 + pump);
      context.stroke();
      context.fillStyle = "#393639";
      context.beginPath();
      context.arc(778, 241 + pump, 6, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#a68a63";
      context.beginPath();
      context.arc(778, 241 + pump, 2, 0, Math.PI * 2);
      context.fill();

      context.fillStyle = "#66615a";
      context.beginPath();
      context.moveTo(871, 235 + pump);
      context.lineTo(929, 247);
      context.lineTo(929, 255);
      context.lineTo(871, 253 - pump);
      context.closePath();
      context.fill();
      context.fillStyle = "#aaa08c";
      context.fillRect(871, 236 + pump, 54, 3);
      context.restore();
    }

    drawAnvil() {
      context.save();
      const shadow = context.createRadialGradient(843, 453, 4, 843, 453, 112);
      shadow.addColorStop(0, "rgba(5, 6, 8, 0.56)");
      shadow.addColorStop(1, "rgba(5, 6, 8, 0)");
      context.fillStyle = shadow;
      context.beginPath();
      context.ellipse(844, 455, 115, 32, 0, 0, Math.PI * 2);
      context.fill();

      const stand = context.createLinearGradient(805, 410, 878, 0);
      stand.addColorStop(0, "#292b30");
      stand.addColorStop(0.5, "#57534d");
      stand.addColorStop(1, "#24262b");
      context.fillStyle = stand;
      context.beginPath();
      context.moveTo(810, 414);
      context.lineTo(875, 414);
      context.lineTo(867, 449);
      context.lineTo(887, 454);
      context.lineTo(887, 461);
      context.lineTo(797, 461);
      context.lineTo(797, 454);
      context.lineTo(817, 449);
      context.closePath();
      context.fill();
      context.fillStyle = "#777064";
      context.fillRect(811, 415, 63, 3);
      context.fillStyle = "#17191e";
      context.fillRect(800, 456, 85, 5);

      const iron = context.createLinearGradient(0, 373, 0, 418);
      iron.addColorStop(0, "#c1b8a5");
      iron.addColorStop(0.18, "#817f79");
      iron.addColorStop(0.48, "#555b61");
      iron.addColorStop(1, "#30343a");
      context.fillStyle = iron;
      context.beginPath();
      context.moveTo(747, 394);
      context.lineTo(777, 386);
      context.lineTo(810, 389);
      context.lineTo(833, 378);
      context.lineTo(891, 380);
      context.lineTo(916, 387);
      context.lineTo(909, 394);
      context.lineTo(884, 400);
      context.lineTo(867, 401);
      context.lineTo(857, 416);
      context.lineTo(842, 420);
      context.lineTo(812, 419);
      context.lineTo(790, 415);
      context.lineTo(780, 406);
      context.lineTo(756, 402);
      context.closePath();
      context.fill();
      context.strokeStyle = "#25282e";
      context.lineWidth = 3;
      context.stroke();
      context.strokeStyle = "rgba(241, 230, 209, 0.78)";
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(779, 389);
      context.lineTo(810, 391);
      context.lineTo(835, 381);
      context.lineTo(888, 383);
      context.stroke();
      context.fillStyle = "#d0c5ae";
      context.fillRect(835, 379, 53, 3);
      context.fillStyle = "#c68354";
      context.fillRect(839, 376, 7, 3);
      context.fillStyle = "#322b2a";
      context.fillRect(819, 423, 10, 4);
      context.fillRect(850, 421, 10, 4);
      context.restore();
    }

    drawForgeLight(time) {
      const flicker = 0.88 + Math.sin(time * 7) * 0.035 + Math.sin(time * 13) * 0.025;
      const glow = context.createRadialGradient(145, 302, 15, 145, 302, 380);
      glow.addColorStop(0, `rgba(255, 124, 48, ${0.13 * flicker})`);
      glow.addColorStop(0.4, `rgba(204, 91, 43, ${0.07 * flicker})`);
      glow.addColorStop(1, "rgba(148, 65, 43, 0)");
      context.fillStyle = glow;
      context.fillRect(0, 0, WIDTH, HEIGHT);

      const overhead = context.createLinearGradient(0, 0, 0, 100);
      overhead.addColorStop(0, "rgba(7, 10, 15, 0.36)");
      overhead.addColorStop(1, "rgba(7, 10, 15, 0)");
      context.fillStyle = overhead;
      context.fillRect(0, 0, WIDTH, 100);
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
