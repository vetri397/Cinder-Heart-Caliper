"use strict";

(() => {
  const WIDTH = 960;
  const HEIGHT = 540;
  const MIN_WIDTH = 8;
  const MAX_WIDTH = 50;
  const MAX_SCALE_MM = 60;
  const FIXED_JAW_LIMIT = 10;
  const CALIPER_ORIGIN_X = 180;
  const PIXELS_PER_MM = 10.5;
  const DRAFT_INITIAL_DELAY = 8;
  const DRAFT_CYCLE_SECONDS = 30;
  const DRAFT_WARNING_SECONDS = 5;
  const DRAFT_ACTIVE_SECONDS = 4;
  const DRAFT_ENTRY_GRACE_SECONDS = 1.25;
  const DRAFT_ZONE_LANES = Object.freeze([240, 480, 720]);
  const PART_SPEED = 450;
  const SORT_POINTS = 40;
  const SORT_MISTAKE_PENALTY = 25;
  const TIME_BONUS_PER_SECOND = 2;
  const LEVEL_ORDER = Object.freeze(["beginner", "cellar", "forge"]);
  const SORT_ZONES = Object.freeze([
    Object.freeze({ id: "correct", label: "CORRECT SIZE", x: 30, y: 402, width: 290, height: 118 }),
    Object.freeze({ id: "undersized", label: "UNDERSIZED", x: 335, y: 402, width: 290, height: 118 }),
    Object.freeze({ id: "oversized", label: "OVERSIZED", x: 640, y: 402, width: 290, height: 118 }),
  ]);
  const PART_SHAPES = Object.freeze([
    Object.freeze({ id: "round", name: "ROUND BAR" }),
    Object.freeze({ id: "flat", name: "FLAT BAR" }),
    Object.freeze({ id: "hex", name: "HEX STOCK" }),
    Object.freeze({ id: "billet", name: "FORGED BILLET" }),
    Object.freeze({ id: "rail", name: "T-RAIL" }),
    Object.freeze({ id: "gear", name: "GEAR BLANK" }),
    Object.freeze({ id: "bracket", name: "L-BRACKET" }),
    Object.freeze({ id: "channel", name: "U-CHANNEL" }),
    Object.freeze({ id: "link", name: "CHAIN LINK" }),
  ]);
  const ADVANCED_SHAPES = Object.freeze(PART_SHAPES.map((shape) => shape.id).filter((id) => id !== "round" && id !== "flat"));
  const EXPERT_STATIONS = Object.freeze([
    Object.freeze({ id: "outside", label: "OUTSIDE WIDTH", shortLabel: "OUTSIDE" }),
    Object.freeze({ id: "inside", label: "INSIDE SPAN", shortLabel: "INSIDE" }),
    Object.freeze({ id: "depth", label: "WEB DEPTH", shortLabel: "DEPTH" }),
  ]);
  const LEVELS = Object.freeze({
    beginner: Object.freeze({
      label: "BEGINNER WORKSHOP",
      tolerance: 1,
      duration: 180,
      cinders: 0,
      speed: 0.65,
      partLimit: 5,
      targetMin: 10,
      targetMax: 24,
      startingError: 1.2,
      sortPenalty: 10,
      shapes: Object.freeze(["round", "flat"]),
    }),
    cellar: Object.freeze({
      label: "ADVANCED BLACKSMITH",
      tolerance: 0.25,
      duration: 120,
      cinders: 4,
      speed: 1,
      partLimit: 10,
      targetMin: 12,
      targetMax: 24,
      startingError: 2.5,
      sortPenalty: 35,
      shapes: ADVANCED_SHAPES,
      fineAdjuster: true,
      complexSort: true,
      advancedRoom: true,
      waterHazard: true,
      draftHazards: 1,
      draftPenalty: 20,
    }),
    forge: Object.freeze({
      label: "EXPERT WORKSHOP",
      tolerance: 0.1,
      duration: 90,
      cinders: 4,
      speed: 1.55,
      partLimit: 8,
      targetMin: 10,
      targetMax: 23,
      startingError: 3,
      sortPenalty: 40,
      sortZoneWidth: 246,
      shapes: ADVANCED_SHAPES,
      fineAdjuster: true,
      complexSort: true,
      advancedRoom: true,
      waterHazard: true,
      draftHazards: 2,
      draftPenalty: 30,
      expertCaliper: true,
      stationCount: EXPERT_STATIONS.length,
      adjustmentTime: 7,
      adjustmentPenalty: 15,
    }),
  });
  const STATES = Object.freeze({
    TITLE: "title",
    TUTORIAL: "tutorial",
    PLAYING: "playing",
    PAUSED: "paused",
    LEVEL_COMPLETE: "levelComplete",
    GAME_OVER: "gameOver",
    VICTORY: "victory",
  });

  const canvas = document.querySelector("#game-canvas");
  const context = canvas.getContext("2d");
  const controlHint = document.querySelector("#control-hint");
  const overlay = document.querySelector("#game-overlay");
  const menuPanel = document.querySelector("#menu-panel");
  const mainMenu = document.querySelector("#main-menu");
  const levelsMenu = document.querySelector("#levels-menu");
  const instructionsMenu = document.querySelector("#instructions-menu");
  const settingsMenu = document.querySelector("#settings-menu");
  const pauseMenu = document.querySelector("#pause-menu");
  const resultsMenu = document.querySelector("#results-menu");
  const gameHud = document.querySelector("#game-hud");
  const workshopRoomLabel = document.querySelector("#workshop-room-label");
  const waterWarning = document.querySelector("#water-warning");
  const waterLevelDisplay = document.querySelector("#water-level-display");
  const waterLevelProgress = document.querySelector("#water-level-progress");
  const waterCountdown = document.querySelector("#water-countdown");
  const waterAlert = document.querySelector("#water-alert");
  const draftWarning = document.querySelector("#draft-warning");
  const draftStatus = document.querySelector("#draft-status");
  const draftCountdown = document.querySelector("#draft-countdown");
  const draftAlert = document.querySelector("#draft-alert");
  const combinedHazardWarning = document.querySelector("#combined-hazard-warning");
  const combinedHazardCopy = document.querySelector("#combined-hazard-copy");
  const upperSortingControls = document.querySelector("#upper-sorting-controls");
  const upperSortStatus = document.querySelector("#upper-sort-status");
  const upperSortButtons = Array.from(document.querySelectorAll("[data-upper-sort]"));
  const hudLevel = document.querySelector("#hud-level");
  const hudScore = document.querySelector("#hud-score");
  const hudTimer = document.querySelector("#hud-timer");
  const hudTimerGroup = document.querySelector(".hud-timer");
  const roundProgress = document.querySelector("#round-progress");
  const progressTitle = document.querySelector("#progress-title");
  const progressLabel = document.querySelector("#progress-label");
  const targetWidthDisplay = document.querySelector("#target-width");
  const targetRangeDisplay = document.querySelector("#target-range");
  const partNameDisplay = document.querySelector("#part-name");
  const measuredWidthDisplay = document.querySelector("#measured-width");
  const toleranceDisplay = document.querySelector("#tolerance-value");
  const mistakesDisplay = document.querySelector("#mistakes-value");
  const measurementInput = document.querySelector("#measurement-input");
  const measurementOutput = document.querySelector("#measurement-output");
  const stationPanel = document.querySelector("#station-panel");
  const stationSteps = Array.from(document.querySelectorAll("[data-station-step]"));
  const stationResults = EXPERT_STATIONS.map((_, index) => document.querySelector(`#station-result-${index}`));
  const adjustmentTimer = document.querySelector("#adjustment-timer");
  const adjustmentTimeDisplay = document.querySelector("#adjustment-time");
  const jawControlNodes = document.querySelector("#jaw-control-nodes");
  const fixedJawNode = document.querySelector("#fixed-jaw-node");
  const movableJawNode = document.querySelector("#movable-jaw-node");
  const fineAdjustNode = document.querySelector("#fine-adjust-node");
  const insideJawNode = document.querySelector("#inside-jaw-node");
  const depthRodNode = document.querySelector("#depth-rod-node");
  const recordButton = document.querySelector("#record-button");
  const measurementFeedback = document.querySelector("#measurement-feedback");
  const feedbackCopy = document.querySelector("#feedback-copy");
  const feedbackMark = measurementFeedback.querySelector(".feedback-mark");
  const tutorialGuide = document.querySelector("#tutorial-guide");
  const tutorialStepCount = document.querySelector("#tutorial-step-count");
  const tutorialStepTitle = document.querySelector("#tutorial-step-title");
  const tutorialStepCopy = document.querySelector("#tutorial-step-copy");
  const tutorialReading = document.querySelector("#tutorial-reading");
  const tutorialAction = document.querySelector("#tutorial-action");
  const tutorialSkip = document.querySelector("#tutorial-skip");
  const tutorialStart = document.querySelector("#tutorial-start");
  const resultsEyebrow = document.querySelector("#results-eyebrow");
  const resultsTitle = document.querySelector("#results-title");
  const resultsCopy = document.querySelector("#results-copy");
  const resultsStars = document.querySelector("#results-stars");
  const earnedStars = resultsStars.querySelector(".stars-earned");
  const emptyStars = resultsStars.querySelector(".stars-empty");
  const resultsScore = document.querySelector("#results-score");
  const resultsAccuracy = document.querySelector("#results-accuracy");
  const resultsAverageError = document.querySelector("#results-average-error");
  const resultsTimeBonus = document.querySelector("#results-time-bonus");
  const resultsParts = document.querySelector("#results-parts");
  const resultsCampaignScore = document.querySelector("#results-campaign-score");
  const nextLevelButton = document.querySelector("#next-level-button");
  const nextLevelLabel = document.querySelector("#next-level-label");
  const nextLevelDetail = document.querySelector("#next-level-detail");
  const retryButton = document.querySelector("#retry-button");
  const resultsMainMenuButton = resultsMenu.querySelector('[data-menu-action="main-menu"]');
  const gameShell = document.querySelector(".game-shell");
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
  const bestDisplay = document.querySelector("#best-score");
  const gameMessage = document.querySelector("#game-message");
  const pauseButton = document.querySelector("#pause-button");
  const restartButton = document.querySelector("#restart-button");
  const mainMenuButton = document.querySelector("#main-menu-button");

  if (!canvas || !context) return;

  const random = (min, max) => min + Math.random() * (max - min);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  class Game {
    constructor() {
      this.state = STATES.TITLE;
      this.cinders = [];
      this.score = 0;
      this.campaignScore = 0;
      this.campaignScoreAtLevelStart = 0;
      this.best = this.readBest();
      this.unlockedLevel = this.readUnlockedLevel();
      this.level = LEVELS.beginner;
      this.levelId = "beginner";
      this.timeRemaining = this.level.duration;
      this.completedRounds = 0;
      this.mistakes = 0;
      this.targetWidth = 20;
      this.measuredWidth = 20;
      this.fixedJawPosition = 10;
      this.movableJawPosition = 30;
      this.activeStationIndex = 0;
      this.adjustmentTimeRemaining = 0;
      this.draggingJaw = null;
      this.draggingJawPointerId = null;
      this.draggingJawOffset = 0;
      this.draggingPart = false;
      this.selectedSortZone = 0;
      this.part = null;
      this.departingParts = [];
      this.partSequence = 0;
      this.lastPartShape = -1;
      this.roundFeedback = false;
      this.feedbackTimer = 0;
      this.tutorialActive = false;
      this.tutorialStep = 0;
      this.tutorialPreviousLevel = null;
      this.tutorialPreviousLevelId = null;
      this.measurementAttempts = 0;
      this.accurateMeasurements = 0;
      this.totalMeasurementError = 0;
      this.successEffects = [];
      this.particles = [];
      this.hudUpdateElapsed = 0;
      this.levelComplete = false;
      this.levelResults = null;
      this.pausedFromState = STATES.PLAYING;
      this.unlockSaveWarning = false;
      this.lastAnnouncedWaterStage = -1;
      this.lastWaterSwitchWarningStage = -1;
      this.lastAnnouncedDraftPhase = "";
      this.soundEnabled = true;
      this.soundVolume = 0.35;
      this.audioContext = null;
      this.audioBus = null;
      this.musicNoteIndex = 0;
      this.sfxBusyUntil = 0;
      this.lastCaliperSoundAt = 0;
      this.prefersReducedMotion = Boolean(
        window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      );
      this.lastFrame = 0;
      this.resizeObserver = new ResizeObserver(() => this.resizeCanvas());
      this.resizeObserver.observe(canvas.parentElement);
      this.resizeCanvas();
      this.updateLevelButtons();
      this.updateHud();
      this.bindEvents();
      this.seedScene();
      this.setState(STATES.TITLE);
      this.updateSoundControls();
      requestAnimationFrame((time) => this.frame(time));
    }

    readBest() {
      try {
        return Number(localStorage.getItem("emberfall-caliper-best")) || 0;
      } catch {
        return 0;
      }
    }

    saveBest() {
      try {
        localStorage.setItem("emberfall-caliper-best", String(this.best));
      } catch {
        gameMessage.textContent = "Your best score is safe for this visit.";
      }
    }

    readUnlockedLevel() {
      try {
        const savedLevel = Number(localStorage.getItem("emberfall-caliper-unlocked-level"));
        return Number.isInteger(savedLevel) ? clamp(savedLevel, 1, LEVEL_ORDER.length) : 1;
      } catch {
        return 1;
      }
    }

    saveUnlockedLevel() {
      try {
        localStorage.setItem("emberfall-caliper-unlocked-level", String(this.unlockedLevel));
        this.unlockSaveWarning = false;
      } catch {
        this.unlockSaveWarning = true;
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
      restartButton.addEventListener("click", () => this.start("restart"));
      mainMenuButton.addEventListener("click", () => this.showTitleMenu());
      recordButton.addEventListener("click", () => this.submitMeasurement());
      upperSortingControls.addEventListener("click", (event) => {
        const button = event.target.closest("[data-upper-sort]");
        if (!button || button.disabled) return;
        this.selectedSortZone = SORT_ZONES.findIndex((zone) => zone.id === button.dataset.upperSort);
        this.sortPart(button.dataset.upperSort);
      });
      measurementInput.addEventListener("input", () => {
        if (!this.isGameplayState() || !this.part || this.part.phase !== "ready") return;
        const width = Number(measurementInput.value);
        this.movableJawPosition = this.fixedJawPosition + width;
        this.updateMeasurement();
        this.playCaliperTick();
        this.updateHud();
      });
      canvas.addEventListener("pointerdown", (event) => this.beginPartDrag(event));
      canvas.addEventListener("pointermove", (event) => this.movePartDrag(event));
      canvas.addEventListener("pointerup", (event) => this.endPartDrag(event));
      canvas.addEventListener("pointercancel", () => this.cancelPartDrag());
      jawControlNodes.addEventListener("pointerdown", (event) => {
        const node = event.target.closest("[data-jaw]");
        if (!node || node.disabled || !this.isGameplayState() || !this.part || this.part.phase !== "ready") return;
        const point = this.canvasPoint(event);
        if (!point) return;
        this.draggingJaw = node.dataset.jaw;
        this.draggingJawPointerId = event.pointerId;
        const pointerPosition = (point.x - CALIPER_ORIGIN_X) / PIXELS_PER_MM;
        const jawPosition = this.draggingJaw === "fixed" ? this.fixedJawPosition : this.movableJawPosition;
        this.draggingJawOffset = pointerPosition - jawPosition;
        node.focus({ preventScroll: true });
        node.setPointerCapture(event.pointerId);
        event.preventDefault();
        this.moveJawToPointer(event);
      });
      jawControlNodes.addEventListener("pointermove", (event) => {
        if (this.draggingJaw && event.pointerId === this.draggingJawPointerId) this.moveJawToPointer(event);
      });
      jawControlNodes.addEventListener("pointerup", (event) => this.endJawDrag(event));
      jawControlNodes.addEventListener("pointercancel", (event) => this.endJawDrag(event));
      menuPanel.addEventListener("click", (event) => {
        const button = event.target.closest("button");
        if (!button) return;
        if (button.dataset.level) {
          this.selectLevel(button.dataset.level);
          return;
        }
        switch (button.dataset.menuAction) {
          case "play":
            this.start("new");
            break;
          case "levels":
            this.playTone("menu");
            this.openMenu("levels", button);
            break;
          case "instructions":
            this.playTone("menu");
            this.openMenu("instructions", button);
            break;
          case "start-tutorial":
            this.startTutorial();
            break;
          case "settings":
            this.playTone("menu");
            this.openMenu("settings", button);
            break;
          case "back":
            this.playTone("menu");
            this.showMainMenu(true);
            break;
          case "resume":
            this.resume();
            break;
          case "restart":
          case "retry":
            this.start("restart");
            break;
          case "next-level": {
            if (this.state !== STATES.LEVEL_COMPLETE || !this.levelComplete) break;
            const nextLevel = this.nextLevelId();
            if (nextLevel) {
              this.selectLevel(nextLevel);
              if (this.levelId === nextLevel) this.start("continue");
            }
            break;
          }
          case "main-menu":
            this.showTitleMenu();
            break;
        }
      });
      tutorialAction.addEventListener("click", () => this.advanceTutorial());
      tutorialSkip.addEventListener("click", () => this.skipTutorial());
      tutorialStart.addEventListener("click", () => this.start("new"));
      soundToggle.addEventListener("click", () => this.toggleSound());
      soundVolume.addEventListener("input", () => {
        this.soundVolume = Number(soundVolume.value) / 100;
        volumeValue.value = `${soundVolume.value}%`;
        volumeValue.textContent = `${soundVolume.value}%`;
        if (this.soundEnabled && this.soundVolume > 0) this.ensureAudio();
        this.applyMasterVolume();
      });
      window.addEventListener("keydown", (event) => {
        const key = event.key.toLowerCase();

        if (!this.isGameplayState() && ["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
          if (document.activeElement !== soundVolume) {
            event.preventDefault();
            this.moveMenuFocus(key);
            return;
          }
        }

        if (key === "escape") {
          if (this.isGameplayState()) this.pause();
          else if (this.state === STATES.PAUSED) this.resume();
          else if (this.state === STATES.TITLE) this.showMainMenu(true);
          else if (
            this.state === STATES.LEVEL_COMPLETE
            || this.state === STATES.GAME_OVER
            || this.state === STATES.VICTORY
          ) this.showTitleMenu();
          return;
        }
        if (key === "p") {
          this.togglePause();
          return;
        }
        if (this.isGameplayState()) {
          if (key === "r") {
            this.start("restart");
            return;
          }
          if (key === "enter" || key === " ") {
            if (document.activeElement.tagName !== "BUTTON") {
              event.preventDefault();
              if (this.tutorialActive && this.tutorialStep === 0) this.advanceTutorial();
              else if (this.part && this.part.phase === "sorting") this.sortSelectedZone();
              else this.submitMeasurement();
            }
            return;
          }
          if (this.part && this.part.phase === "sorting") {
            if (["arrowleft", "arrowright"].includes(key)) {
              event.preventDefault();
              const direction = key === "arrowleft" ? -1 : 1;
              this.selectedSortZone = (this.selectedSortZone + direction + SORT_ZONES.length) % SORT_ZONES.length;
              const selectedZone = SORT_ZONES[this.selectedSortZone];
              this.setFeedback("neutral", `${selectedZone.label} selected. Press Enter to sort, or use 1, 2, or 3.`);
              this.updateHud();
              return;
            }
            if (["1", "2", "3"].includes(key)) {
              event.preventDefault();
              this.sortPart(SORT_ZONES[Number(key) - 1].id);
              return;
            }
            return;
          }
          const rangeFocused = document.activeElement === measurementInput;
          const jaw = document.activeElement.dataset && document.activeElement.dataset.jaw;
          if (jaw && (key === "home" || key === "end")) {
            event.preventDefault();
            const endPosition = jaw === "fixed"
              ? Math.min(FIXED_JAW_LIMIT, this.movableJawPosition - MIN_WIDTH)
              : Math.min(MAX_SCALE_MM, this.fixedJawPosition + MAX_WIDTH);
            const startPosition = jaw === "fixed"
              ? Math.max(0, this.movableJawPosition - MAX_WIDTH)
              : this.fixedJawPosition + MIN_WIDTH;
            this.adjustJaw(jaw, key === "home" ? startPosition : endPosition, true);
            return;
          }
          if (!rangeFocused && ["arrowleft", "arrowright", "a", "d"].includes(key)) {
            event.preventDefault();
            const direction = key === "arrowleft" || key === "a" ? -1 : 1;
            this.adjustJaw(jaw || "moving", direction * (event.shiftKey ? 1 : 0.1));
          }
          return;
        }
        if ((key === "enter" || key === " ") && !menuPanel.contains(document.activeElement)) {
          if (this.state === STATES.TITLE) this.start("new");
          else if (this.state === STATES.PAUSED) this.resume();
        }
      });
      window.addEventListener("blur", () => {
        if (this.isGameplayState()) this.pause();
      });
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
        results: resultsMenu,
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

    showTitleMenu() {
      if (this.tutorialPreviousLevel) {
        this.level = this.tutorialPreviousLevel;
        this.levelId = this.tutorialPreviousLevelId;
      }
      this.tutorialPreviousLevel = null;
      this.tutorialPreviousLevelId = null;
      this.tutorialActive = false;
      this.tutorialStep = 0;
      this.resetRunData("new");
      this.updateTutorialGuide();
      this.setState(STATES.TITLE);
      this.playTone("menu");
      gameMessage.textContent = "Choose a workshop and fire up the forge.";
      document.querySelector("#menu-play").focus({ preventScroll: true });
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

    moveJawToPointer(event) {
      if (event.pointerId !== this.draggingJawPointerId) return;
      const point = this.canvasPoint(event);
      if (!point) return;
      const position = (point.x - CALIPER_ORIGIN_X) / PIXELS_PER_MM - this.draggingJawOffset;
      this.adjustJaw(this.draggingJaw, position, true);
    }

    endJawDrag(event) {
      if (event.pointerId !== this.draggingJawPointerId) return;
      this.cancelJawDrag();
    }

    cancelJawDrag() {
      this.draggingJaw = null;
      this.draggingJawPointerId = null;
      this.draggingJawOffset = 0;
    }

    canvasPoint(event) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      return {
        x: clamp(((event.clientX - rect.left) / rect.width) * WIDTH, 0, WIDTH),
        y: clamp(((event.clientY - rect.top) / rect.height) * HEIGHT, 0, HEIGHT),
      };
    }

    beginPartDrag(event) {
      if (
        event.button !== undefined && event.button !== 0
        || !this.isGameplayState()
        || !this.part
        || this.part.phase !== "sorting"
      ) return;
      const point = this.canvasPoint(event);
      const partHeight = 39;
      if (!point || point.x < this.part.x || point.x > this.part.x + this.part.width
        || point.y < this.part.y || point.y > this.part.y + partHeight) return;
      this.draggingPart = true;
      this.draggingPointerId = event.pointerId;
      this.partDragOffsetX = point.x - this.part.x;
      this.partDragOffsetY = point.y - this.part.y;
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = "grabbing";
      event.preventDefault();
    }

    movePartDrag(event) {
      const point = this.canvasPoint(event);
      if (!point) return;
      if (!this.draggingPart) {
        if (this.isGameplayState() && this.part && this.part.phase === "sorting") {
          const overPart = point.x >= this.part.x && point.x <= this.part.x + this.part.width
            && point.y >= this.part.y && point.y <= this.part.y + 39;
          canvas.style.cursor = overPart ? "grab" : "";
        }
        return;
      }
      if (event.pointerId !== this.draggingPointerId || !this.part) return;
      this.part.x = clamp(point.x - this.partDragOffsetX, 0, WIDTH - this.part.width);
      this.part.y = clamp(point.y - this.partDragOffsetY, 270, HEIGHT - 39);
      this.tryClearDraftReposition();
    }

    endPartDrag(event) {
      if (!this.draggingPart || event.pointerId !== this.draggingPointerId) return;
      this.movePartDrag(event);
      this.cancelPartDrag();
      if (this.part) this.sortAtPoint();
    }

    cancelPartDrag() {
      this.draggingPart = false;
      this.draggingPointerId = null;
      canvas.style.cursor = "";
    }

    sortAtPoint() {
      this.updateDraftHazards();
      if (this.part && this.part.needsReposition) {
        this.setFeedback("error", "Move the workpiece fully clear of the glowing charcoal draft before sorting.");
        return;
      }
      if (this.lowerControlsSubmerged()) {
        if (this.part && this.part.phase === "sorting") {
          this.part.x = this.part.targetX;
          this.part.y = 328;
        }
        this.setFeedback("neutral", "The lower bins are submerged and offline. Sort with the upper controls or use keys 1–3.");
        return;
      }
      if (!this.part) return;
      const part = this.part;
      const zone = this.getSortingZones().find((candidate) =>
        part.x >= candidate.x
        && part.x + part.width <= candidate.x + candidate.width
        && part.y >= candidate.y
        && part.y + 39 <= candidate.y + candidate.height,
      );
      if (zone) this.sortPart(zone.id);
      else this.setFeedback("neutral", "Keep the entire workpiece inside a sorting rim to sort it.");
    }

    getSortingZones() {
      if (!this.level.complexSort) return SORT_ZONES;
      return SORT_ZONES.map((zone, index) => ({
        ...zone,
        x: 20 + index * 335,
        y: zone.y + 12,
        width: this.level.sortZoneWidth || 260,
        height: zone.height - 12,
      }));
    }

    sortSelectedZone() {
      const zone = SORT_ZONES[this.selectedSortZone];
      if (zone) this.sortPart(zone.id);
    }

    sortPart(category) {
      if (!this.isGameplayState() || !this.part || this.part.phase !== "sorting") return;
      this.updateDraftHazards();
      const part = this.part;
      if (part.needsReposition) {
        this.setFeedback("error", "Move the workpiece clear of the glowing charcoal draft before sorting.");
        return;
      }
      const classification = part.measurementStatus;
      const zone = this.getSortingZones().find((candidate) => candidate.id === category);
      if (!zone) return;
      if (this.tutorialActive) {
        if (category !== classification) {
          this.spawnEffect("error", part.x + part.width / 2, part.y + 18);
          part.x = part.targetX;
          part.y = 328;
          const expectedZone = SORT_ZONES.find((candidate) => candidate.id === classification);
          this.setFeedback(
            "neutral",
            `Try again: this sample belongs in ${expectedZone ? expectedZone.label.toLowerCase() : classification}. No points are lost in the tutorial.`,
            classification,
          );
          return;
        }
        part.phase = "sorted";
        part.sortElapsed = 0;
        part.sortStartX = part.x;
        part.sortStartY = part.y;
        part.sortTargetX = clamp(zone.x + zone.width / 2 - part.width / 2, 0, WIDTH - part.width);
        part.sortTargetY = zone.y + zone.height - 43;
        this.departingParts.push(part);
        this.part = null;
        this.tutorialStep = 3;
        this.setFeedback("success", "Tutorial complete. Start a fresh game when you’re ready.", classification);
        this.spawnEffect("success", part.x + part.width / 2, part.y + 18);
        this.updateTutorialGuide();
        this.updateHud();
        tutorialStart.focus({ preventScroll: true });
        this.playTone("sort");
        return;
      }
      if (category !== classification) {
        this.spawnEffect("error", part.x + part.width / 2, part.y + 18);
        this.score -= this.level.sortPenalty;
        this.mistakes += 1;
        part.x = part.targetX;
        part.y = 328;
        const expectedZone = SORT_ZONES.find((zone) => zone.id === classification);
        this.setFeedback(
          "error",
          `Wrong bin — this reading is ${expectedZone ? expectedZone.label.toLowerCase() : classification}. -${this.level.sortPenalty} points. Try the correct zone.`,
          classification,
        );
        this.playTone("error");
        this.updateHud();
        return;
      }

      const points = SORT_POINTS + (part.measurementPoints || 0);
      this.successEffects.push({
        x: part.x + part.width / 2,
        y: part.y + 19,
        elapsed: 0,
        duration: 0.75,
      });
      this.spawnEffect("success", part.x + part.width / 2, part.y + 18);
      part.phase = "sorted";
      part.sortElapsed = 0;
      part.sortStartX = part.x;
      part.sortStartY = part.y;
      part.sortTargetX = clamp(zone.x + zone.width / 2 - part.width / 2, 0, WIDTH - part.width);
      part.sortTargetY = zone.y + zone.height - 43;
      this.departingParts.push(part);
      this.part = null;
      this.score += points;
      this.completedRounds += 1;
      this.best = Math.max(this.best, this.score);
      this.saveBest();
      this.roundFeedback = this.completedRounds >= this.level.partLimit;
      if (this.roundFeedback) this.feedbackTimer = 0.9;
      else this.createPart();
      this.setFeedback(
        "success",
        `Sorted ${zone.label.toLowerCase()} correctly. +${points} points.`,
        classification,
      );
      this.playTone("sort");
      this.updateHud();
    }

    adjustJaw(jaw, value, absolute = false) {
      if (!this.isGameplayState() || this.roundFeedback || !this.part || this.part.phase !== "ready") return;
      const previousFixedJaw = this.fixedJawPosition;
      const previousMovableJaw = this.movableJawPosition;
      if (jaw === "fixed") {
        const nextPosition = absolute ? value : this.fixedJawPosition + value;
        this.fixedJawPosition = clamp(
          nextPosition,
          Math.max(0, this.movableJawPosition - MAX_WIDTH),
          Math.min(FIXED_JAW_LIMIT, this.movableJawPosition - MIN_WIDTH),
        );
      } else {
        const nextPosition = absolute ? value : this.movableJawPosition + value;
        this.movableJawPosition = clamp(
          nextPosition,
          this.fixedJawPosition + MIN_WIDTH,
          Math.min(MAX_SCALE_MM, this.fixedJawPosition + MAX_WIDTH),
        );
      }
      if (jaw === "fixed") {
        this.part.targetX = CALIPER_ORIGIN_X + this.fixedJawPosition * PIXELS_PER_MM + 5;
        this.part.x = this.part.targetX;
      }
      if (
        Math.abs(this.fixedJawPosition - previousFixedJaw) > 0.001
        || Math.abs(this.movableJawPosition - previousMovableJaw) > 0.001
      ) this.playCaliperTick();
      this.updateMeasurement();
      if (jaw === "fixed") this.tryClearDraftReposition();
      this.updateHud();
    }

    updateMeasurement() {
      this.measuredWidth = this.readMeasurement().value;
      if (this.tutorialActive) this.updateTutorialGuide();
    }

    readMeasurement() {
      const gap = Math.max(0, this.movableJawPosition - this.fixedJawPosition);
      const tenths = Math.round(gap * 10);
      const mainScale = Math.floor(tenths / 10);
      const vernierDivision = tenths - mainScale * 10;
      return {
        mainScale,
        vernierDivision,
        value: tenths / 10,
      };
    }

    classifyMeasurement(measurement) {
      const tolerance = this.level.tolerance;
      const boundaryEpsilon = 1e-9;
      if (measurement < this.targetWidth - tolerance - boundaryEpsilon) return "undersized";
      if (measurement > this.targetWidth + tolerance + boundaryEpsilon) return "oversized";
      return "correct";
    }

    selectLevel(id) {
      if (!LEVELS[id]) return false;
      const levelNumber = LEVEL_ORDER.indexOf(id) + 1;
      if (levelNumber > this.unlockedLevel) {
        selectionStatus.textContent = `Locked · complete Level ${levelNumber - 1} to unlock this workshop.`;
        this.playTone("error");
        return false;
      }
      this.levelId = id;
      this.level = LEVELS[id];
      currentLevelLabel.textContent = this.level.label;
      const title = this.level.label.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
      const stationDetail = this.level.stationCount
        ? ` · ${this.level.stationCount} stations · ${this.level.adjustmentTime}s per adjustment`
        : "";
      selectionStatus.textContent = `${title} selected · ${this.level.partLimit} parts · ±${this.level.tolerance.toFixed(2)} mm tolerance${stationDetail}.`;
      this.updateLevelButtons();
      this.playTone("menu");
      return true;
    }

    updateLevelButtons() {
      for (const button of levelButtons) {
        const id = button.dataset.level;
        const index = LEVEL_ORDER.indexOf(id);
        const locked = index < 0 || index + 1 > this.unlockedLevel;
        const selected = id === this.levelId;
        const details = button.querySelector(".level-details small");
        button.disabled = locked;
        button.setAttribute("aria-disabled", String(locked));
        button.classList.toggle("is-selected", selected);
        button.classList.toggle("is-locked", locked);
        button.setAttribute("aria-pressed", String(selected));
        if (details && LEVELS[id]) {
          const draftDetail = LEVELS[id].draftHazards
            ? ` · ${LEVELS[id].draftHazards} charcoal ${LEVELS[id].draftHazards === 1 ? "draft lane" : "draft lanes"}`
            : "";
          const stationDetail = LEVELS[id].stationCount
            ? ` · ${LEVELS[id].stationCount} stations · ${LEVELS[id].adjustmentTime}s adjustments`
            : "";
          details.textContent = locked
            ? `LOCKED · Complete Level ${index} to unlock`
            : `${LEVELS[id].duration} seconds · ±${LEVELS[id].tolerance.toFixed(2)} mm · ${LEVELS[id].partLimit} ${id === "beginner" ? "simple" : "complex"} parts${draftDetail}${stationDetail}`;
        }
      }
    }

    nextLevelId() {
      const nextIndex = LEVEL_ORDER.indexOf(this.levelId) + 1;
      return nextIndex > 0 && nextIndex < LEVEL_ORDER.length ? LEVEL_ORDER[nextIndex] : null;
    }

    updateSoundControls() {
      soundToggle.setAttribute("aria-pressed", String(this.soundEnabled));
      soundToggleLabel.textContent = this.soundEnabled ? "On" : "Off";
      soundVolume.value = String(Math.round(this.soundVolume * 100));
      volumeValue.value = `${soundVolume.value}%`;
      volumeValue.textContent = `${soundVolume.value}%`;
      this.applyMasterVolume();
    }

    applyMasterVolume() {
      if (!this.audioBus) return;
      const target = this.soundEnabled ? this.soundVolume : 0;
      this.audioBus.master.gain.setTargetAtTime(
        target,
        this.audioContext.currentTime,
        0.035,
      );
    }

    disableAudio(error, message) {
      console.warn(message, error);
      const failedContext = this.audioContext;
      this.audioContext = null;
      this.audioBus = null;
      this.soundEnabled = false;
      this.updateSoundControls();
      if (failedContext && failedContext.state !== "closed" && typeof failedContext.close === "function") {
        try {
          const closing = failedContext.close();
          if (closing && typeof closing.catch === "function") {
            closing.catch((closeError) => console.warn("Could not close failed workshop audio.", closeError));
          }
        } catch (closeError) {
          console.warn("Could not close failed workshop audio.", closeError);
        }
      }
    }

    toggleSound() {
      this.soundEnabled = !this.soundEnabled;
      if (this.soundEnabled && this.soundVolume > 0) this.ensureAudio();
      this.updateSoundControls();
      if (this.soundEnabled) this.playTone("menu");
    }

    playCaliperTick() {
      const now = performance.now();
      if (now - this.lastCaliperSoundAt < 75) return;
      this.lastCaliperSoundAt = now;
      this.playTone("caliper");
    }

    ensureAudio() {
      if (!this.soundEnabled || this.soundVolume <= 0) return false;
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      if (!this.audioContext) {
        try {
          this.audioContext = new AudioContextClass();
          const master = this.audioContext.createGain();
          const music = this.audioContext.createGain();
          const ambience = this.audioContext.createGain();
          const effects = this.audioContext.createGain();
          master.gain.value = this.soundVolume;
          music.gain.value = 0.2;
          ambience.gain.value = 0.55;
          effects.gain.value = 0.8;
          music.connect(master);
          ambience.connect(master);
          effects.connect(master);
          master.connect(this.audioContext.destination);
          this.audioBus = {
            master,
            music,
            ambience,
            effects,
            noiseBuffer: null,
            musicNextAt: this.audioContext.currentTime + 0.25,
          };
          this.startForgeAmbience();
        } catch (error) {
          this.disableAudio(error, "Workshop audio setup failed; continuing without audio.");
          return false;
        }
      }
      if (this.audioContext.state === "suspended") {
        try {
          this.audioContext.resume().catch((error) => {
            console.warn("Could not resume workshop audio.", error);
          });
        } catch (error) {
          console.warn("Could not resume workshop audio.", error);
        }
      }
      return true;
    }

    startForgeAmbience() {
      const sampleCount = this.audioContext.sampleRate;
      const noiseBuffer = this.audioContext.createBuffer(1, sampleCount, sampleCount);
      const channel = noiseBuffer.getChannelData(0);
      for (let index = 0; index < channel.length; index++) {
        channel[index] = (Math.random() * 2 - 1) * 0.22;
      }
      const noise = this.audioContext.createBufferSource();
      const filter = this.audioContext.createBiquadFilter();
      const noiseGain = this.audioContext.createGain();
      noise.buffer = noiseBuffer;
      noise.loop = true;
      this.audioBus.noiseBuffer = noiseBuffer;
      filter.type = "lowpass";
      filter.frequency.value = 360;
      noiseGain.gain.value = 0.055;
      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(this.audioBus.ambience);
      noise.start();

      const crackleFilter = this.audioContext.createBiquadFilter();
      const crackleGain = this.audioContext.createGain();
      crackleFilter.type = "highpass";
      crackleFilter.frequency.value = 1450;
      crackleGain.gain.value = 0.018;
      noise.connect(crackleFilter);
      crackleFilter.connect(crackleGain);
      crackleGain.connect(this.audioBus.ambience);

      const furnaceHum = this.audioContext.createOscillator();
      const humGain = this.audioContext.createGain();
      furnaceHum.type = "sine";
      furnaceHum.frequency.value = 58;
      humGain.gain.value = 0.035;
      furnaceHum.connect(humGain);
      humGain.connect(this.audioBus.ambience);
      furnaceHum.start();
    }

    scheduleAudioNote(frequency, startAt, duration, type, amplitude, destination, endFrequency) {
      const oscillator = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, startAt);
      if (endFrequency) oscillator.frequency.linearRampToValueAtTime(endFrequency, startAt + duration);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.linearRampToValueAtTime(amplitude, startAt + Math.min(0.025, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
      oscillator.connect(gain);
      gain.connect(destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + duration + 0.01);
    }

    scheduleImpactNoise(startAt, duration, amplitude) {
      const source = this.audioContext.createBufferSource();
      const filter = this.audioContext.createBiquadFilter();
      const gain = this.audioContext.createGain();
      source.buffer = this.audioBus.noiseBuffer;
      filter.type = "bandpass";
      filter.frequency.value = 1650;
      filter.Q.value = 0.75;
      gain.gain.setValueAtTime(amplitude, startAt);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.audioBus.effects);
      source.start(startAt);
      source.stop(startAt + duration + 0.01);
    }

    updateAudio() {
      if (!this.audioBus || !this.soundEnabled || this.soundVolume <= 0) return;
      try {
        const now = this.audioContext.currentTime;
        if (now < this.audioBus.musicNextAt) return;
        if (this.audioBus.musicNextAt < now - 0.25) this.audioBus.musicNextAt = now + 0.05;
        const sequence = [110, 164.81, 196, 146.83, 220, 164.81, 130.81, 196];
        const frequency = sequence[this.musicNoteIndex % sequence.length];
        const noteStart = this.audioBus.musicNextAt;
        this.scheduleAudioNote(frequency, noteStart, 0.78, "sine", 0.17, this.audioBus.music);
        this.scheduleAudioNote(frequency * 2, noteStart, 0.48, "triangle", 0.035, this.audioBus.music);
        this.musicNoteIndex += 1;
        this.audioBus.musicNextAt = noteStart + 1.25;
      } catch (error) {
        this.disableAudio(error, "Workshop music playback failed; continuing without audio.");
      }
    }

    playTone(kind) {
      if (!this.soundEnabled || this.soundVolume <= 0 || !this.ensureAudio()) return;
      const cues = {
        menu: { notes: [[420, 0.075, "sine", 0.16]] },
        start: { notes: [[330, 0.12, "triangle", 0.18], [495, 0.15, "sine", 0.18]] },
        caliper: { notes: [[880, 0.035, "square", 0.045]] },
        measure: { notes: [[523.25, 0.095, "sine", 0.18], [659.25, 0.11, "sine", 0.16]] },
        sort: { notes: [[392, 0.08, "triangle", 0.16], [587.33, 0.12, "sine", 0.18]] },
        correct: { notes: [[587.33, 0.085, "sine", 0.16], [783.99, 0.12, "sine", 0.18]] },
        error: { notes: [[250, 0.11, "triangle", 0.16], [185, 0.12, "sine", 0.14]] },
        warning: { notes: [[740, 0.07, "triangle", 0.1], [554.37, 0.08, "triangle", 0.09]] },
        impact: { notes: [[125, 0.16, "triangle", 0.18]] },
        collision: { notes: [[110, 0.18, "triangle", 0.22], [220, 0.08, "square", 0.06]] },
        success: { notes: [[523.25, 0.13, "sine", 0.18], [659.25, 0.13, "sine", 0.17], [783.99, 0.2, "sine", 0.18]] },
        victory: { notes: [[523.25, 0.14, "sine", 0.18], [659.25, 0.14, "sine", 0.18], [783.99, 0.14, "sine", 0.18], [1046.5, 0.25, "triangle", 0.17]] },
        failure: { notes: [[392, 0.13, "triangle", 0.16], [293.66, 0.15, "triangle", 0.16], [196, 0.24, "sine", 0.14]] },
      };
      const cue = cues[kind] || cues.menu;
      try {
        const now = this.audioContext.currentTime;
        const startAt = Math.max(now + 0.006, this.sfxBusyUntil);
        if (startAt - now > 0.32 && !["victory", "failure", "collision"].includes(kind)) return;
        let cursor = startAt;
        for (const [frequency, duration, type, amplitude] of cue.notes) {
          this.scheduleAudioNote(
            frequency,
            cursor,
            duration,
            type,
            amplitude,
            this.audioBus.effects,
            kind === "caliper" ? frequency * 0.92 : undefined,
          );
          cursor += duration + 0.018;
        }
        if (["sort", "collision", "impact"].includes(kind)) {
          this.scheduleImpactNoise(startAt, kind === "sort" ? 0.075 : 0.13, kind === "sort" ? 0.15 : 0.24);
        }
        this.sfxBusyUntil = cursor;
      } catch (error) {
        this.disableAudio(error, "Workshop sound playback failed; continuing without audio.");
      }
    }

    seedScene() {
      this.cinders = [];
      for (let i = 0; i < this.level.cinders; i++) this.spawnCinder();
    }

    spawnEffect(kind, x, y) {
      const styles = {
        measurement: { colors: ["#b8e3c0", "#f7d08d", "#fff0ce"], count: 10, speed: 66, life: 0.48 },
        error: { colors: ["#ff795f", "#ffc17c", "#f0ded0"], count: 9, speed: 58, life: 0.42 },
        success: { colors: ["#ffcc80", "#a8d8a6", "#fff0ce"], count: 16, speed: 100, life: 0.72 },
        collision: { colors: ["#ff633f", "#ffd08c", "#e9e4db"], count: 18, speed: 128, life: 0.58 },
        warning: { colors: ["#ffad64", "#ffd897"], count: 5, speed: 38, life: 0.38 },
        splash: { colors: ["#a8e7e1", "#d2f3df", "#72bdca"], count: 13, speed: 72, life: 0.62 },
      };
      const style = styles[kind];
      if (!style) return;
      const count = this.prefersReducedMotion ? Math.ceil(style.count / 2) : style.count;
      const capacity = 88;
      for (let index = 0; index < count && this.particles.length < capacity; index++) {
        const angle = random(-Math.PI, 0);
        const speed = random(style.speed * 0.35, style.speed);
        const life = random(style.life * 0.62, style.life);
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed + random(-18, 18),
          vy: Math.sin(angle) * speed - (kind === "splash" ? 8 : 0),
          life,
          maxLife: life,
          size: random(1.2, kind === "collision" ? 3.2 : 2.6),
          color: style.colors[index % style.colors.length],
          gravity: kind === "splash" ? 125 : kind === "warning" ? 10 : 75,
          spark: kind !== "splash" && index % 3 !== 0,
        });
      }
    }

    updateParticles(delta) {
      this.particles = this.particles.filter((particle) => {
        particle.life -= delta;
        if (particle.life <= 0) return false;
        particle.vy += particle.gravity * delta;
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.vx *= Math.max(0, 1 - delta * 1.25);
        return true;
      });
    }

    resetRunData(campaignMode) {
      this.cancelPartDrag();
      this.cancelJawDrag();
      if (campaignMode === "new") {
        this.campaignScore = 0;
        this.campaignScoreAtLevelStart = 0;
      } else if (campaignMode === "restart") {
        this.campaignScore = this.campaignScoreAtLevelStart;
      }
      if (campaignMode !== "practice") {
        this.campaignScoreAtLevelStart = this.campaignScore;
      }
      this.score = 0;
      this.timeRemaining = this.level.duration;
      this.completedRounds = 0;
      this.mistakes = 0;
      this.measurementAttempts = 0;
      this.accurateMeasurements = 0;
      this.totalMeasurementError = 0;
      this.successEffects = [];
      this.particles = [];
      this.hudUpdateElapsed = 0;
      this.levelComplete = false;
      this.levelResults = null;
      this.roundFeedback = false;
      this.feedbackTimer = 0;
      this.fixedJawPosition = 10;
      this.movableJawPosition = 30;
      this.activeStationIndex = 0;
      this.adjustmentTimeRemaining = 0;
      this.partSequence = 0;
      this.lastPartShape = -1;
      this.departingParts = [];
      this.part = null;
      this.draggingPart = false;
      this.selectedSortZone = 0;
      this.targetWidth = 20;
      this.measuredWidth = 20;
      this.lastAnnouncedWaterStage = -1;
      this.lastWaterSwitchWarningStage = -1;
      this.lastAnnouncedDraftPhase = "";
      this.unlockSaveWarning = false;
      waterAlert.textContent = "";
      draftAlert.textContent = "";
      measurementFeedback.setAttribute("data-tone", "neutral");
      measurementFeedback.setAttribute("data-classification", "none");
      feedbackMark.textContent = "✳";
      feedbackCopy.textContent = "Ready to measure.";
      this.updateMeasurement();
      this.seedScene();
    }

    startTutorial() {
      this.cancelJawDrag();
      if (!this.tutorialActive) {
        this.tutorialPreviousLevel = this.level;
        this.tutorialPreviousLevelId = this.levelId;
      }
      this.tutorialActive = true;
      this.tutorialStep = 0;
      this.levelId = "beginner";
      this.level = LEVELS.beginner;
      this.resetRunData("practice");
      this.tutorialStep = 0;
      this.movableJawPosition = 26;
      this.partSequence = 1;
      const targetX = CALIPER_ORIGIN_X + this.fixedJawPosition * PIXELS_PER_MM + 5;
      this.targetWidth = 20;
      this.part = {
        shape: PART_SHAPES.find((shape) => shape.id === "round"),
        targetWidth: 20,
        width: 20 * PIXELS_PER_MM - 10,
        x: targetX,
        y: 328,
        targetX,
        speed: 0,
        initialMeasurement: 16,
        phase: "ready",
      };
      this.updateMeasurement();
      this.setState(STATES.TUTORIAL);
      this.setFeedback("neutral", "Tutorial sample ready: a 20.0 mm round bar.");
      this.updateTutorialGuide();
      canvas.focus({ preventScroll: true });
      this.playTone("start");
      gameMessage.textContent = "Tutorial sample · 20.0 mm target.";
    }

    updateTutorialGuide() {
      const active = this.tutorialActive && this.state === STATES.TUTORIAL;
      tutorialGuide.hidden = !active;
      for (const element of [fixedJawNode, movableJawNode, measurementInput, measuredWidthDisplay, measurementOutput, recordButton]) {
        element.classList.toggle("tutorial-highlight", false);
      }
      if (!active) return;

      const steps = [
        {
          count: "TUTORIAL · STEP 1 OF 3",
          title: "Adjust the movable jaw.",
          copy: "This round bar has a 20.0 mm target. Drag the glowing jaw, use ← / →, or adjust the aperture slider until the reading is exactly 20.0 mm.",
        },
        {
          count: "TUTORIAL · STEP 2 OF 3",
          title: "Read the main and vernier scales.",
          copy: "The main scale gives whole millimeters. The vernier adds tenths. Read the highlighted result, then record this sample measurement.",
        },
        {
          count: "TUTORIAL · STEP 3 OF 3",
          title: "Sort the measured part.",
          copy: "20.0 mm is correct for this 20.0 mm target. In other orders, a smaller reading is undersized and a larger reading is oversized. Drag this bar into Correct Size, or press 1.",
        },
        {
          count: "TUTORIAL COMPLETE",
          title: "Ready for the workshop?",
          copy: "You adjusted both jaws, read the vernier, and sorted a sample. Start a fresh game at your selected level whenever you’re ready.",
        },
      ];
      const step = steps[this.tutorialStep];
      tutorialStepCount.textContent = step.count;
      tutorialStepTitle.textContent = step.title;
      tutorialStepCopy.textContent = step.copy;

      const reading = this.readMeasurement();
      tutorialReading.textContent = this.tutorialStep === 2
        ? "20.0 mm → CORRECT  ·  18.5 mm → UNDERSIZED  ·  21.5 mm → OVERSIZED"
        : `MAIN SCALE ${reading.mainScale} mm + VERNIER ${reading.vernierDivision} × 0.1 mm = ${reading.value.toFixed(1)} mm`;
      tutorialAction.hidden = this.tutorialStep >= 2;
      tutorialAction.disabled = this.tutorialStep === 0 && reading.value !== 20;
      tutorialAction.textContent = this.tutorialStep === 0 ? "Continue to scale reading" : "Record sample measurement";
      tutorialSkip.hidden = this.tutorialStep === 3;
      tutorialStart.hidden = this.tutorialStep !== 3;

      fixedJawNode.classList.toggle("tutorial-highlight", this.tutorialStep === 0);
      movableJawNode.classList.toggle("tutorial-highlight", this.tutorialStep === 0);
      measurementInput.classList.toggle("tutorial-highlight", this.tutorialStep === 0);
      measuredWidthDisplay.classList.toggle("tutorial-highlight", this.tutorialStep === 1);
      measurementOutput.classList.toggle("tutorial-highlight", this.tutorialStep === 1);
      recordButton.classList.toggle("tutorial-highlight", this.tutorialStep === 1);
    }

    advanceTutorial() {
      if (!this.tutorialActive) return;
      if (this.tutorialStep === 0) {
        if (this.readMeasurement().value !== 20) {
          this.setFeedback("error", "Adjust the movable jaw until the reading is exactly 20.0 mm.", "undersized");
          return;
        }
        this.tutorialStep = 1;
        this.setFeedback("neutral", "20.0 mm = 20 mm on the main scale + 0 vernier divisions.");
        this.updateTutorialGuide();
        this.updateHud();
        tutorialAction.focus({ preventScroll: true });
      } else if (this.tutorialStep === 1) {
        this.submitMeasurement();
      }
    }

    skipTutorial() {
      if (!this.tutorialActive) return;
      this.start("new");
    }

    start(campaignMode = "new") {
      if (this.tutorialActive && campaignMode === "restart") {
        this.startTutorial();
        return;
      }
      if (this.tutorialPreviousLevel) {
        this.level = this.tutorialPreviousLevel;
        this.levelId = this.tutorialPreviousLevelId;
      }
      this.tutorialPreviousLevel = null;
      this.tutorialPreviousLevelId = null;
      this.tutorialActive = false;
      this.tutorialStep = 0;
      this.resetRunData(campaignMode);
      this.createPart();
      this.setState(STATES.PLAYING);
      this.playTone("start");
      canvas.focus({ preventScroll: true });
      gameMessage.textContent = "Set the jaws and make a precise cut.";
    }

    isGameplayState(state = this.state) {
      return state === STATES.PLAYING || state === STATES.TUTORIAL;
    }

    pause() {
      if (!this.isGameplayState()) return;
      this.pausedFromState = this.state;
      this.setState(STATES.PAUSED);
      this.playTone("menu");
    }

    resume() {
      if (this.state !== STATES.PAUSED) return;
      this.lastFrame = performance.now();
      this.setState(this.pausedFromState);
      this.playTone("menu");
      canvas.focus({ preventScroll: true });
    }

    togglePause() {
      if (this.isGameplayState()) this.pause();
      else if (this.state === STATES.PAUSED) this.resume();
    }

    setState(state) {
      this.state = state;
      this.updateTutorialGuide();
      if (!this.levelComplete) gameShell.classList.remove("is-level-complete");
      const isActive = this.isGameplayState(state);
      if (!isActive) {
        this.cancelPartDrag();
        this.cancelJawDrag();
      }
      overlay.classList.toggle("is-hidden", isActive);
      gameHud.hidden = !isActive;
      jawControlNodes.hidden = !isActive;
      pauseButton.hidden = !isActive;
      restartButton.hidden = !isActive;
      mainMenuButton.hidden = !isActive;
      pauseButton.textContent = "Ⅱ";
      pauseButton.setAttribute("aria-label", "Pause game");
      pauseButton.title = "Pause game";

      if (state === STATES.TITLE) {
        menuEyebrow.textContent = "PRECISION WORKSHOP";
        menuTitle.textContent = "Take the measure.";
        menuCopy.textContent = this.level === LEVELS.beginner
          ? "Measure and sort five simple metal parts. No hazards, just practice with the caliper."
          : "Measure each metal part to its target width, then sort it into the correct size bin.";
        this.setMenuView("main");
      } else if (state === STATES.PAUSED) {
        pauseCopy.textContent = this.pausedFromState === STATES.TUTORIAL
          ? "Tutorial paused. Your sample and caliper are right where you left them."
          : `${this.completedRounds} of ${this.level.partLimit} pieces complete · ${this.score} points · ${this.mistakes} ${this.mistakes === 1 ? "mistake" : "mistakes"}.`;
        this.setMenuView("pause");
        pauseMenu.querySelector('[data-menu-action="resume"]').focus({ preventScroll: true });
      } else if (
        state === STATES.LEVEL_COMPLETE
        || state === STATES.GAME_OVER
        || state === STATES.VICTORY
      ) {
        const result = this.levelResults || { accuracy: 0, averageError: 0, timeBonus: 0, stars: 0 };
        const nextLevel = this.nextLevelId();
        const levelNumber = LEVEL_ORDER.indexOf(this.levelId) + 1;
        const isVictory = state === STATES.VICTORY;
        const completed = state === STATES.LEVEL_COMPLETE || isVictory;
        resultsEyebrow.textContent = isVictory
          ? "CAMPAIGN VICTORY"
          : completed ? "LEVEL COMPLETE" : "TIME'S UP";
        resultsTitle.textContent = isVictory
          ? "The forge is yours."
          : completed ? `Level ${levelNumber} complete.` : `Level ${levelNumber} · Time to reforge.`;
        const completionCopy = isVictory
          ? `All three workshops mastered. Campaign total: ${this.campaignScore} points.`
          : completed
            ? `${this.level.label}: ${this.completedRounds} parts sorted. ${this.mistakes} sorting ${this.mistakes === 1 ? "mistake" : "mistakes"}.`
          : `${this.level.label}: ${this.completedRounds} of ${this.level.partLimit} parts sorted before time ran out.`;
        resultsCopy.textContent = completionCopy + (this.unlockSaveWarning
          ? " Campaign unlocks may last only for this visit because browser storage could not save progress."
          : "");
        earnedStars.textContent = "★".repeat(result.stars);
        emptyStars.textContent = "☆".repeat(3 - result.stars);
        resultsStars.setAttribute("aria-label", `${result.stars} out of 3 stars`);
        resultsScore.textContent = String(this.score).padStart(4, "0");
        resultsAccuracy.textContent = `${result.accuracy}%`;
        resultsAverageError.textContent = `${result.averageError.toFixed(2)} mm`;
        resultsTimeBonus.textContent = this.levelComplete ? `+${result.timeBonus}` : "—";
        resultsParts.textContent = `${this.completedRounds} / ${this.level.partLimit}`;
        resultsCampaignScore.textContent = String(this.campaignScore).padStart(4, "0");
        nextLevelButton.hidden = state !== STATES.LEVEL_COMPLETE || !nextLevel;
        nextLevelLabel.textContent = nextLevel
          ? `Continue to Level ${levelNumber + 1} · ${LEVELS[nextLevel].label}`
          : "Campaign complete";
        nextLevelDetail.textContent = nextLevel
          ? `${LEVELS[nextLevel].partLimit} parts · ±${LEVELS[nextLevel].tolerance.toFixed(2)} mm · ${LEVELS[nextLevel].duration}s${LEVELS[nextLevel].stationCount ? ` · ${LEVELS[nextLevel].stationCount} stations` : ""}`
          : "All workshops complete";
        gameShell.classList.toggle("is-level-complete", this.levelComplete);
        this.setMenuView("results");
        const focusedAction = !nextLevelButton.hidden
          ? nextLevelButton
          : isVictory ? resultsMainMenuButton : retryButton;
        focusedAction.focus({ preventScroll: true });
      } else {
        this.setMenuView("main");
      }
      this.updateHud();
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
      this.successEffects = this.successEffects.filter((effect) => {
        effect.elapsed += delta;
        return effect.elapsed < effect.duration;
      });
      this.updateParticles(delta);
      if (!this.isGameplayState()) return;
      if (!this.tutorialActive) this.timeRemaining = Math.max(0, this.timeRemaining - delta);
      for (const cinder of this.cinders) {
        cinder.x += cinder.vx * delta;
        cinder.y += cinder.vy * delta;
        if (cinder.x < cinder.radius || cinder.x > WIDTH - cinder.radius) cinder.vx *= -1;
        if (cinder.y < cinder.radius || cinder.y > HEIGHT - cinder.radius) cinder.vy *= -1;
        cinder.x = clamp(cinder.x, cinder.radius, WIDTH - cinder.radius);
        cinder.y = clamp(cinder.y, cinder.radius, HEIGHT - cinder.radius);
      }

      this.departingParts = this.departingParts.filter((part) => {
        if (part.phase === "sorted") {
          part.sortElapsed += delta;
          const progress = clamp(part.sortElapsed / 0.4, 0, 1);
          part.x = part.sortStartX + (part.sortTargetX - part.sortStartX) * progress;
          part.y = part.sortStartY + (part.sortTargetY - part.sortStartY) * progress;
          return progress < 1;
        }
        part.x -= PART_SPEED * this.level.speed * delta;
        part.y = Math.min(442, part.y + 220 * delta);
        return part.x + part.width > 0;
      });

      if (this.part && this.part.phase === "incoming") {
        const remainingDistance = Math.max(0, this.part.x - this.part.targetX);
        const acceleration = this.part.speed * 4;
        const desiredSpeed = Math.min(
          this.part.speed,
          Math.sqrt(2 * acceleration * remainingDistance),
        );
        this.part.velocityX += clamp(
          desiredSpeed - this.part.velocityX,
          -acceleration * delta,
          acceleration * delta,
        );
        this.part.x = Math.max(this.part.targetX, this.part.x - this.part.velocityX * delta);
        if (this.part.x - this.part.targetX <= 0.5) {
          this.part.x = this.part.targetX;
          this.part.velocityX = 0;
          this.part.phase = "seating";
          this.part.seatingTime = 0;
        }
      } else if (this.part && this.part.phase === "seating") {
        this.part.seatingTime += delta;
        const progress = clamp(this.part.seatingTime / 0.3, 0, 1);
        this.part.y = 442 + (328 - 442) * progress;
        if (progress >= 1) {
          this.part.phase = "ready";
          this.movableJawPosition = this.fixedJawPosition + this.part.initialMeasurement;
          this.adjustmentTimeRemaining = this.level.adjustmentTime || 0;
          this.part.draftGraceUntil = Math.max(0, this.level.duration - this.timeRemaining) + DRAFT_ENTRY_GRACE_SECONDS;
          this.updateMeasurement();
          this.setFeedback("neutral", `${this.part.shape.name} is seated. Adjust the jaws and record the width.`);
        }
      }

      this.updateDraftHazards();
      if (
        this.level.adjustmentTime
        && this.part
        && this.part.phase === "ready"
        && !this.part.needsReposition
        && !this.tutorialActive
      ) {
        this.adjustmentTimeRemaining = Math.max(0, this.adjustmentTimeRemaining - delta);
        if (this.adjustmentTimeRemaining <= 0) this.submitMeasurement(true);
      }
      if (this.roundFeedback) {
        this.feedbackTimer -= delta;
        if (this.feedbackTimer <= 0) {
          this.finish(true);
          return;
        }
      }
      if (!this.tutorialActive && this.timeRemaining <= 0) {
        this.finish(this.completedRounds >= this.level.partLimit);
        return;
      }
      this.hudUpdateElapsed += delta;
      if (this.hudUpdateElapsed >= 0.1) {
        this.hudUpdateElapsed %= 0.1;
        this.updateHud();
      }
    }

    createPart() {
      const shapePool = this.level.shapes.map((id) => PART_SHAPES.find((shape) => shape.id === id));
      let shapeIndex = Math.floor(Math.random() * shapePool.length);
      if (shapeIndex === this.lastPartShape) shapeIndex = (shapeIndex + 1) % shapePool.length;
      this.lastPartShape = shapeIndex;
      this.partSequence += 1;
      this.targetWidth = Math.round(random(this.level.targetMin, this.level.targetMax) * 10) / 10;
      this.activeStationIndex = 0;
      const stationTargets = this.level.stationCount
        ? EXPERT_STATIONS.map((_, index) => index === 0
          ? this.targetWidth
          : Math.round(random(this.level.targetMin, this.level.targetMax) * 10) / 10)
        : null;
      const stationInitialReadings = stationTargets
        ? stationTargets.map((target) => clamp(
          Math.round((target + random(-this.level.startingError, this.level.startingError)) * 10) / 10,
          MIN_WIDTH,
          MAX_WIDTH,
        ))
        : null;
      const initialMeasurement = stationInitialReadings
        ? stationInitialReadings[0]
        : clamp(
          Math.round((this.targetWidth + random(-this.level.startingError, this.level.startingError)) * 10) / 10,
          MIN_WIDTH,
          MAX_WIDTH,
        );
      const width = Math.max(35, this.targetWidth * PIXELS_PER_MM - 10);
      const targetX = CALIPER_ORIGIN_X + this.fixedJawPosition * PIXELS_PER_MM + 5;
      this.part = {
        shape: shapePool[shapeIndex],
        targetWidth: this.targetWidth,
        stationTargets,
        stationInitialReadings,
        stationMeasurements: stationTargets ? Array(stationTargets.length).fill(null) : null,
        width,
        x: WIDTH + width + 32,
        y: 442,
        targetX,
        speed: PART_SPEED * this.level.speed,
        velocityX: 0,
        initialMeasurement,
        draftGraceUntil: 0,
        phase: "incoming",
        seatingTime: 0,
      };
      this.adjustmentTimeRemaining = 0;
      this.movableJawPosition = this.fixedJawPosition + MAX_WIDTH;
      this.updateMeasurement();
      this.setFeedback("neutral", `Incoming part ${String(this.partSequence).padStart(2, "0")} · ${this.part.shape.name}.`);
      this.updateHud();
    }

    submitMeasurement(timedOut = false) {
      if (!this.isGameplayState() || this.roundFeedback || !this.part || this.part.phase !== "ready") return;
      this.updateDraftHazards();
      if (this.part.needsReposition) {
        if (!timedOut) {
          this.setFeedback("error", "A charcoal draft struck the part. Shift the fixed jaw clear of the glowing lane before measuring.");
        }
        return;
      }
      const reading = this.readMeasurement();
      this.measuredWidth = reading.value;
      const targetWidth = this.targetWidth;
      const tolerance = this.level.tolerance;
      const classification = this.classifyMeasurement(reading.value);
      const error = Math.abs(reading.value - targetWidth);
      if (this.tutorialActive) {
        if (this.tutorialStep !== 1) return;
        if (classification !== "correct") {
          this.spawnEffect("error", this.part.x + this.part.width / 2, this.part.y + 18);
          this.setFeedback("error", "This sample should read 20.0 mm. Return to jaw adjustment and try again.", classification);
          return;
        }
        this.part.measurementStatus = classification;
        this.part.measurementPoints = 0;
        this.part.phase = "sorting";
        this.selectedSortZone = SORT_ZONES.findIndex((zone) => zone.id === classification);
        this.tutorialStep = 2;
        this.setFeedback("success", "Reading recorded: 20.0 mm is correct. Now sort the bar into Correct Size.", classification);
        this.updateTutorialGuide();
        this.updateHud();
        canvas.focus({ preventScroll: true });
        this.spawnEffect("measurement", this.part.x + this.part.width / 2, this.part.y + 18);
        this.playTone("measure");
        return;
      }
      if (this.level.stationCount) {
        this.recordStationMeasurement(reading, classification, error, timedOut);
        return;
      }
      this.measurementAttempts += 1;
      this.totalMeasurementError += error;
      if (classification === "correct") this.accurateMeasurements += 1;
      this.part.measurementStatus = classification;
      this.part.measurementPoints = 0;
      this.part.phase = "sorting";
      this.selectedSortZone = 0;
      canvas.focus({ preventScroll: true });
      this.spawnEffect(
        classification === "correct" ? "measurement" : "error",
        this.part.x + this.part.width / 2,
        this.part.y + 18,
      );
      if (classification === "correct") {
        const points = Math.max(25, Math.round(100 - (error / tolerance) * 50));
        this.part.measurementPoints = points;
        this.setFeedback(
          "success",
          `CORRECT SIZE — ${reading.value.toFixed(1)} mm matches target ${targetWidth.toFixed(1)} mm (±${tolerance.toFixed(2)} mm). Sort into the Correct Size bin.`,
          "correct",
        );
        this.playTone("measure");
      } else {
        const status = classification === "undersized" ? "UNDERSIZED" : "OVERSIZED";
        this.setFeedback(
          "error",
          `${status} — ${reading.value.toFixed(1)} mm measured; target ${targetWidth.toFixed(1)} mm ±${tolerance.toFixed(2)} mm. Rejected as nonconforming; sort into the ${status.toLowerCase()} bin.`,
          classification,
        );
        this.playTone("error");
      }
      this.updateHud();
    }

    recordStationMeasurement(reading, classification, error, timedOut) {
      const stationIndex = this.activeStationIndex;
      const station = EXPERT_STATIONS[stationIndex];
      const tolerance = this.level.tolerance;
      const stationResult = {
        target: this.targetWidth,
        measurement: reading.value,
        error,
        classification,
        violation: Math.max(0, error - tolerance),
        timedOut,
      };
      this.spawnEffect(
        classification === "correct" && !timedOut ? "measurement" : "error",
        this.part.x + this.part.width / 2,
        this.part.y + 18,
      );
      this.part.stationMeasurements[stationIndex] = stationResult;
      this.measurementAttempts += 1;
      this.totalMeasurementError += error;
      if (classification === "correct") this.accurateMeasurements += 1;
      if (timedOut) {
        this.score -= this.level.adjustmentPenalty;
        this.mistakes += 1;
      }

      const nextStationIndex = stationIndex + 1;
      if (nextStationIndex < this.level.stationCount) {
        const nextStation = EXPERT_STATIONS[nextStationIndex];
        this.activeStationIndex = nextStationIndex;
        this.targetWidth = this.part.stationTargets[nextStationIndex];
        this.movableJawPosition = this.fixedJawPosition + this.part.stationInitialReadings[nextStationIndex];
        this.adjustmentTimeRemaining = this.level.adjustmentTime;
        this.updateMeasurement();
        const stationStatus = classification === "correct" ? "within tolerance" : classification;
        const timeoutMessage = timedOut ? ` Adjustment time expired: -${this.level.adjustmentPenalty} points.` : "";
        this.setFeedback(
          timedOut || classification !== "correct" ? "error" : "success",
          `${station.label} recorded at ${reading.value.toFixed(1)} mm (${stationStatus}). Next station: ${nextStation.label.toLowerCase()}.${timeoutMessage}`,
          classification,
        );
        this.updateHud();
        this.playTone(timedOut || classification !== "correct" ? "error" : "measure");
        return;
      }

      const stationResults = this.part.stationMeasurements;
      const failures = stationResults
        .map((result, index) => ({ ...result, index }))
        .filter((result) => result.classification !== "correct");
      const worstFailure = failures.reduce(
        (worst, result) => !worst || result.violation > worst.violation ? result : worst,
        null,
      );
      const finalClassification = worstFailure ? worstFailure.classification : "correct";
      this.part.measurementStatus = finalClassification;
      this.part.measurementPoints = failures.length
        ? 0
        : Math.round(stationResults.reduce((sum, result) => {
          return sum + Math.max(25, Math.round(100 - (result.error / tolerance) * 50));
        }, 0) / stationResults.length);
      this.part.phase = "sorting";
      this.selectedSortZone = SORT_ZONES.findIndex((zone) => zone.id === finalClassification);
      canvas.focus({ preventScroll: true });
      const timeoutCount = stationResults.filter((result) => result.timedOut).length;
      const timeoutMessage = timeoutCount
        ? ` ${timeoutCount} adjustment ${timeoutCount === 1 ? "timeout" : "timeouts"} incurred a penalty.`
        : "";
      if (failures.length) {
        const worstStation = EXPERT_STATIONS[worstFailure.index];
        const status = finalClassification === "undersized" ? "UNDERSIZED" : "OVERSIZED";
        this.setFeedback(
          "error",
          `${failures.length} of ${stationResults.length} stations are outside tolerance. ${worstStation.label} is most ${status.toLowerCase()}; sort into the ${status.toLowerCase()} bin.${timeoutMessage}`,
          finalClassification,
        );
        this.playTone("error");
      } else {
        this.setFeedback(
          timeoutCount ? "error" : "success",
          `ALL THREE STATIONS PASS — every dimension is within ±${tolerance.toFixed(2)} mm. Sort into Correct Size.${timeoutMessage}`,
          "correct",
        );
        this.playTone(timeoutCount ? "error" : "measure");
      }
      this.updateHud();
    }

    setFeedback(tone, message, classification = "none") {
      measurementFeedback.setAttribute("data-tone", tone);
      measurementFeedback.setAttribute("data-classification", classification);
      feedbackMark.textContent = tone === "success" ? "✓" : tone === "error" ? "!" : "✳";
      feedbackCopy.textContent = message;
      gameMessage.textContent = message;
    }

    finish(completed) {
      if (!this.isGameplayState() || this.tutorialActive) return;
      const timeBonus = completed ? Math.floor(this.timeRemaining) * TIME_BONUS_PER_SECOND : 0;
      this.score += timeBonus;
      const accuracy = this.measurementAttempts
        ? Math.round((this.accurateMeasurements / this.measurementAttempts) * 100)
        : 0;
      const averageError = this.measurementAttempts
        ? this.totalMeasurementError / this.measurementAttempts
        : 0;
      const stars = completed
        ? accuracy >= 90 && this.mistakes === 0 ? 3
          : accuracy >= 70 && this.mistakes <= 2 ? 2
            : 1
        : 0;
      this.levelComplete = completed;
      this.levelResults = { accuracy, averageError, timeBonus, stars };
      if (completed) {
        this.campaignScore = this.campaignScoreAtLevelStart + this.score;
        const nextUnlockedLevel = Math.min(LEVEL_ORDER.length, LEVEL_ORDER.indexOf(this.levelId) + 2);
        if (nextUnlockedLevel > this.unlockedLevel) {
          this.unlockedLevel = nextUnlockedLevel;
          this.updateLevelButtons();
        }
        this.saveUnlockedLevel();
        this.successEffects.push({
          x: WIDTH / 2,
          y: HEIGHT / 2,
          elapsed: 0,
          duration: 1.2,
        });
        this.spawnEffect("success", WIDTH / 2, HEIGHT / 2);
      } else {
        this.spawnEffect("error", WIDTH / 2, HEIGHT / 2);
      }
      this.best = Math.max(this.best, this.score, this.campaignScore);
      this.saveBest();
      const nextState = !completed
        ? STATES.GAME_OVER
        : this.nextLevelId() ? STATES.LEVEL_COMPLETE : STATES.VICTORY;
      this.playTone(
        nextState === STATES.VICTORY ? "victory" : completed ? "success" : "failure",
      );
      this.setState(nextState);
      gameMessage.textContent = nextState === STATES.VICTORY
        ? `Campaign victory · ${this.campaignScore} total points.`
        : completed
          ? `Level complete · ${this.levelResults.stars} stars · ${this.levelResults.accuracy}% accurate.`
          : "The shift has ended.";
    }

    updateHud() {
      hudLevel.textContent = this.level.label;
      workshopRoomLabel.textContent = this.level.label;
      hudScore.textContent = this.score < 0
        ? `-${String(Math.abs(this.score)).padStart(3, "0")}`
        : String(this.score).padStart(4, "0");
      const remainingSeconds = Math.ceil(this.timeRemaining);
      hudTimer.textContent = `${String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:${String(remainingSeconds % 60).padStart(2, "0")}`;
      this.updateWaterHud();
      this.updateDraftHud();
      this.updateCombinedHazardHud();
      hudTimerGroup.hidden = this.tutorialActive;
      hudTimerGroup.classList.toggle("is-urgent", this.timeRemaining <= 10);
      const progressLimit = this.tutorialActive ? 3 : this.level.partLimit;
      const progressValue = this.tutorialActive ? this.tutorialStep : this.completedRounds;
      roundProgress.max = progressLimit;
      roundProgress.setAttribute(
        "aria-label",
        this.tutorialActive
          ? `Tutorial steps: ${progressValue} of ${progressLimit}`
          : `Workpieces sorted: ${progressValue} of ${progressLimit}`,
      );
      roundProgress.value = progressValue;
      progressTitle.firstChild.textContent = this.tutorialActive ? "TUTORIAL STEPS " : "PARTS SORTED ";
      progressLabel.textContent = `${progressValue} / ${progressLimit}`;
      targetWidthDisplay.textContent = `${this.targetWidth.toFixed(1)} mm`;
      partNameDisplay.textContent = this.part
        ? `${String(this.partSequence).padStart(2, "0")} · ${this.part.shape.name}${this.level.stationCount ? ` · ${EXPERT_STATIONS[this.activeStationIndex].shortLabel}` : ""}`
        : this.tutorialActive ? "SAMPLE SORTED" : "ORDERS COMPLETE";
      targetRangeDisplay.textContent = `${Math.max(0, this.targetWidth - this.level.tolerance).toFixed(2)}–${(this.targetWidth + this.level.tolerance).toFixed(2)} mm acceptable`;
      measuredWidthDisplay.textContent = `${this.measuredWidth.toFixed(1)} mm`;
      toleranceDisplay.textContent = `±${this.level.tolerance.toFixed(2)} mm`;
      mistakesDisplay.textContent = String(this.mistakes);
      measurementInput.value = this.measuredWidth.toFixed(1);
      measurementOutput.value = `${this.measuredWidth.toFixed(1)} mm`;
      this.positionJawNode(
        fixedJawNode, this.fixedJawPosition, "Fixed jaw", Math.max(0, this.movableJawPosition - MAX_WIDTH),
        Math.min(FIXED_JAW_LIMIT, this.movableJawPosition - MIN_WIDTH),
      );
      this.positionJawNode(
        movableJawNode, this.movableJawPosition, "Movable jaw",
        this.fixedJawPosition + MIN_WIDTH,
        Math.min(MAX_SCALE_MM, this.fixedJawPosition + MAX_WIDTH),
      );
      this.positionJawNode(
        fineAdjustNode, this.movableJawPosition, "Fine adjuster",
        this.fixedJawPosition + MIN_WIDTH,
        Math.min(MAX_SCALE_MM, this.fixedJawPosition + MAX_WIDTH),
        263,
      );
      this.positionJawNode(
        insideJawNode, this.movableJawPosition, "Inside jaw slider",
        this.fixedJawPosition + MIN_WIDTH,
        Math.min(MAX_SCALE_MM, this.fixedJawPosition + MAX_WIDTH),
        238,
      );
      this.positionJawNode(
        depthRodNode, this.movableJawPosition, "Depth rod slider",
        this.fixedJawPosition + MIN_WIDTH,
        Math.min(MAX_SCALE_MM, this.fixedJawPosition + MAX_WIDTH),
        365,
        42,
      );
      const hasReadyPart = this.isGameplayState() && !this.roundFeedback && this.part && this.part.phase === "ready";
      const canAdjustJaw = hasReadyPart && (!this.tutorialActive || this.tutorialStep === 0);
      const canRecord = hasReadyPart && !this.part.needsReposition && (!this.tutorialActive || this.tutorialStep === 1);
      const expertPartActive = Boolean(
        this.level.stationCount
        && !this.tutorialActive
        && this.part
        && this.part.stationMeasurements,
      );
      stationPanel.hidden = !expertPartActive;
      for (let index = 0; index < stationSteps.length; index++) {
        const result = this.part && this.part.stationMeasurements
          ? this.part.stationMeasurements[index]
          : null;
        const isActive = expertPartActive && index === this.activeStationIndex && !result;
        const step = stationSteps[index];
        step.classList.toggle("is-active", isActive);
        step.classList.toggle("is-complete", Boolean(result && result.classification === "correct"));
        step.classList.toggle("is-rejected", Boolean(result && result.classification !== "correct"));
        stationResults[index].textContent = result
          ? `${result.classification === "correct" ? "✓" : "!"} ${result.measurement.toFixed(1)} mm`
          : isActive
            ? "ACTIVE STATION"
            : "WAITING";
      }
      adjustmentTimer.hidden = !expertPartActive || !hasReadyPart;
      adjustmentTimer.classList.toggle("is-urgent", this.adjustmentTimeRemaining <= 3);
      adjustmentTimeDisplay.textContent = `${Math.ceil(this.adjustmentTimeRemaining)}s`;
      recordButton.disabled = !canRecord;
      measurementInput.disabled = !canAdjustJaw;
      fixedJawNode.disabled = !canAdjustJaw;
      movableJawNode.disabled = !canAdjustJaw;
      fineAdjustNode.hidden = !this.level.fineAdjuster;
      fineAdjustNode.disabled = !canAdjustJaw || !this.level.fineAdjuster;
      insideJawNode.hidden = !this.level.expertCaliper;
      insideJawNode.disabled = !canAdjustJaw || !this.level.expertCaliper;
      depthRodNode.hidden = !this.level.expertCaliper;
      depthRodNode.disabled = !canAdjustJaw || !this.level.expertCaliper;
      jawControlNodes.setAttribute(
        "aria-label",
        this.level.expertCaliper ? "Expert caliper fixed, movable, fine, inside-jaw, and depth-rod controls" : "Draggable caliper jaws",
      );
      jawControlNodes.hidden = !canAdjustJaw;
      const partNeedsReposition = Boolean(this.part && this.part.needsReposition);
      canvas.setAttribute(
        "aria-label",
        partNeedsReposition
          ? this.part.phase === "sorting"
            ? "A charcoal draft struck the part. Drag it clear of the glowing danger zone before sorting."
            : "A charcoal draft struck the part. Move the fixed jaw clear of the glowing danger zone before recording."
          : this.part && this.part.phase === "sorting"
            ? this.lowerControlsSubmerged()
              ? "Lower sorting bins are submerged. Use the upper sorting buttons or keys 1, 2, and 3."
              : "Drag the measured metal part into its matching sorting zone, or use the arrow keys and Enter, or keys 1, 2, and 3."
            : this.level.stationCount
              ? "Expert workshop with outside-width, inside-span, and web-depth measurement stations. Adjust the caliper to each target in sequence, then sort the part."
              : "A glowing blacksmith workshop. Adjust the caliper opening to match the target width, then record your measurement.",
      );
      controlHint.textContent = this.part && this.part.phase === "sorting"
        ? partNeedsReposition
          ? "DRAFT HIT · DRAG PART CLEAR"
          : this.lowerControlsSubmerged() ? "WATER · USE UPPER SORT BUTTONS" : "SORT · 1–3"
        : partNeedsReposition
          ? "DRAFT HIT · MOVE FIXED JAW CLEAR"
        : this.tutorialActive && this.tutorialStep === 0
          ? "TUTORIAL · ADJUST TO 20.0 mm"
          : this.level.stationCount && hasReadyPart
            ? `STATION ${this.activeStationIndex + 1}/3 · ADJUST ${Math.ceil(this.adjustmentTimeRemaining)}s`
          : "ADJUST ← → · RECORD ENTER";
      bestDisplay.textContent = String(this.best).padStart(2, "0");
    }

    getWaterState() {
      const elapsed = Math.max(0, this.level.duration - this.timeRemaining);
      const stage = Math.floor(elapsed / 10);
      const depth = Math.min(stage * 14, 140);
      return {
        stage,
        depth,
        secondsUntilRise: Math.ceil(Math.max(0, 10 - (elapsed % 10))),
      };
    }

    lowerControlsSubmerged() {
      return Boolean(this.level.waterHazard && !this.tutorialActive && this.getWaterState().depth >= 28);
    }

    lowerControlsSwitchImminent(water = this.getWaterState()) {
      return Boolean(
        this.level.waterHazard
        && !this.tutorialActive
        && water.depth < 28
        && water.depth + 14 >= 28
        && water.secondsUntilRise <= 5,
      );
    }

    getDraftState() {
      if (!this.level.draftHazards || this.tutorialActive) {
        return { zones: [], phase: "calm", seconds: 0, eventKey: "inactive", nextWarning: 0 };
      }

      const elapsed = Math.max(0, this.level.duration - this.timeRemaining);
      const zones = [];
      let nextWarning = { seconds: Infinity, index: -1 };
      let warningSeconds = Infinity;
      let activeSeconds = Infinity;

      for (let index = 0; index < this.level.draftHazards; index++) {
        const localElapsed = elapsed - DRAFT_INITIAL_DELAY - index * 6;
        if (localElapsed < 0) {
          const seconds = -localElapsed;
          if (seconds < nextWarning.seconds) nextWarning = { seconds, index };
          continue;
        }

        const cycle = Math.floor(localElapsed / DRAFT_CYCLE_SECONDS);
        const cycleTime = localElapsed % DRAFT_CYCLE_SECONDS;
        const laneIndex = (cycle + index) % DRAFT_ZONE_LANES.length;
        const destination = DRAFT_ZONE_LANES[laneIndex];
        const origin = DRAFT_ZONE_LANES[(laneIndex + DRAFT_ZONE_LANES.length - 1) % DRAFT_ZONE_LANES.length];
        const zoneWidth = 100;
        const zone = {
          id: index,
          cycle,
          x: destination - zoneWidth / 2,
          y: 306,
          width: zoneWidth,
          height: 218,
          phase: "inactive",
          seconds: 0,
          destinationX: destination - zoneWidth / 2,
        };

        if (cycleTime < DRAFT_WARNING_SECONDS) {
          const progress = cycleTime / DRAFT_WARNING_SECONDS;
          const movingCenter = origin + (destination - origin) * progress;
          zone.x = movingCenter - zoneWidth / 2;
          zone.phase = "warning";
          zone.seconds = Math.ceil(DRAFT_WARNING_SECONDS - cycleTime);
          zones.push(zone);
          warningSeconds = Math.min(warningSeconds, zone.seconds);
        } else if (cycleTime < DRAFT_WARNING_SECONDS + DRAFT_ACTIVE_SECONDS) {
          zone.phase = "active";
          zone.seconds = Math.ceil(DRAFT_WARNING_SECONDS + DRAFT_ACTIVE_SECONDS - cycleTime);
          zones.push(zone);
          activeSeconds = Math.min(activeSeconds, zone.seconds);
        } else {
          const seconds = DRAFT_CYCLE_SECONDS - cycleTime;
          if (seconds < nextWarning.seconds) nextWarning = { seconds, index };
        }
      }

      const active = zones.some((zone) => zone.phase === "active");
      const warning = zones.some((zone) => zone.phase === "warning");
      const phase = active ? "active" : warning ? "warning" : "calm";
      const seconds = active ? activeSeconds : warning ? warningSeconds : nextWarning.seconds;
      const eventKey = zones.length
        ? `${phase}:${zones.map((zone) => `${zone.id}-${zone.cycle}-${zone.phase}`).join(",")}`
        : "calm";
      return {
        zones,
        phase,
        seconds: Number.isFinite(seconds) ? Math.max(0, seconds) : 0,
        eventKey,
        nextWarning: Number.isFinite(nextWarning.seconds) ? Math.ceil(Math.max(0, nextWarning.seconds)) : 0,
      };
    }

    updateDraftHud() {
      const hazardStateActive = this.isGameplayState() || this.state === STATES.PAUSED;
      const enabled = Boolean(hazardStateActive && this.level.draftHazards && !this.tutorialActive);
      draftWarning.hidden = !enabled;
      if (!enabled) {
        draftWarning.setAttribute("data-phase", "calm");
        draftStatus.textContent = "CALM";
        draftCountdown.textContent = "";
        this.lastAnnouncedDraftPhase = "";
        draftAlert.textContent = "";
        return;
      }

      const draft = this.getDraftState();
      draftWarning.setAttribute("data-phase", draft.phase);
      draftStatus.textContent = draft.phase === "active"
        ? "DANGER"
        : draft.phase === "warning" ? "WARNING" : "CALM";
      const partInWarningLane = this.part
        && (this.part.phase === "ready" || this.part.phase === "sorting")
        && draft.zones.some((zone) => zone.phase === "warning" && this.partOverlapsDraft(this.part, zone));
      draftCountdown.textContent = draft.phase === "active"
        ? `GUST ENDS IN ${draft.seconds}s · MOVE CLEAR`
        : draft.phase === "warning"
          ? `${partInWarningLane ? "MOVE PART NOW · " : ""}GUST IN ${draft.seconds}s`
          : `NEXT GUST IN ${draft.nextWarning}s`;
      if (draft.eventKey !== this.lastAnnouncedDraftPhase) {
        const previousPhase = this.lastAnnouncedDraftPhase;
        this.lastAnnouncedDraftPhase = draft.eventKey;
        if (draft.phase === "warning") {
          this.playTone("warning");
          draftAlert.textContent = "Charcoal draft warning. Move the part clear of the glowing lane before the gust.";
        } else if (draft.phase === "active") {
          this.playTone("warning");
          draftAlert.textContent = "Charcoal draft active. A part in the glowing lane will be hit and must be repositioned.";
        } else if (previousPhase && previousPhase !== "calm" && previousPhase !== "inactive") {
          draftAlert.textContent = "Charcoal draft gust cleared. The workshop is calm.";
        }
      }
    }

    partOverlapsDraft(part, zone) {
      const partHeight = 39;
      return part.x < zone.x + zone.width
        && part.x + part.width > zone.x
        && part.y < zone.y + zone.height
        && part.y + partHeight > zone.y;
    }

    partInDraftPath(part, draft = this.getDraftState()) {
      return draft.zones.some((zone) =>
        (zone.phase === "warning" || zone.phase === "active")
        && this.partOverlapsDraft(part, zone),
      );
    }

    tryClearDraftReposition() {
      if (!this.part || !this.part.needsReposition || this.partInDraftPath(this.part)) return false;
      this.part.needsReposition = false;
      this.part.draftWarningKey = "";
      this.setFeedback(
        "success",
        this.part.phase === "ready"
          ? "Part moved clear of the draft. Recheck the caliper reading before recording."
          : this.lowerControlsSubmerged()
            ? "Part moved clear of the draft. Sort with the upper controls or keys 1–3."
            : "Part moved clear of the draft. You can sort it now.",
      );
      return true;
    }

    updateDraftHazards() {
      if (!this.level.draftHazards || this.tutorialActive || !this.part
        || !["ready", "sorting"].includes(this.part.phase)) return;

      const draft = this.getDraftState();
      const part = this.part;
      const warningZone = draft.zones.find((zone) =>
        zone.phase === "warning" && this.partOverlapsDraft(part, zone),
      );
      const warningKey = warningZone ? `${warningZone.id}:${warningZone.cycle}` : "";
      if (warningKey && part.draftWarningKey !== warningKey && !part.needsReposition) {
        part.draftWarningKey = warningKey;
        this.spawnEffect("warning", warningZone.x + warningZone.width / 2, warningZone.y + 32);
        this.setFeedback(
          "neutral",
          `CHARCOAL DRAFT WARNING — gust in ${warningZone.seconds}s. Move the part clear of the glowing lane.`,
        );
      }

      if (part.needsReposition) return;
      const elapsed = Math.max(0, this.level.duration - this.timeRemaining);
      if (elapsed < (part.draftGraceUntil || 0)) return;
      const impactZone = draft.zones.find((zone) =>
        zone.phase === "active" && this.partOverlapsDraft(part, zone),
      );
      if (!impactZone) return;

      const impactKey = `${impactZone.id}:${impactZone.cycle}`;
      part.draftHitCycles = part.draftHitCycles || [];
      part.needsReposition = true;
      if (part.draftHitCycles.includes(impactKey)) return;
      part.draftHitCycles.push(impactKey);
      this.score -= this.level.draftPenalty;
      this.mistakes += 1;
      this.spawnEffect("collision", part.x + part.width / 2, part.y + 18);
      this.setFeedback(
        "error",
        `CHARCOAL DRAFT HIT — -${this.level.draftPenalty} points. ${part.phase === "ready" ? "Shift the fixed jaw" : "Drag the part"} clear of the glowing lane before continuing.`,
      );
      this.playTone("collision");
    }

    updateWaterHud() {
      const hazardStateActive = this.isGameplayState() || this.state === STATES.PAUSED;
      const active = hazardStateActive && this.level.waterHazard && !this.tutorialActive;
      const water = active ? this.getWaterState() : null;
      const lowerControlsOffline = active && this.lowerControlsSubmerged();
      const switchImminent = active && this.lowerControlsSwitchImminent(water);
      waterWarning.hidden = !active;
      upperSortingControls.hidden = !lowerControlsOffline && !switchImminent;
      upperSortingControls.classList.toggle("is-arming", switchImminent && !lowerControlsOffline);
      upperSortStatus.textContent = lowerControlsOffline
        ? "LOWER LEVERS SUBMERGED · USE UPPER CONTROLS"
        : switchImminent
          ? `LOWER LEVERS OFFLINE IN ${water.secondsUntilRise}s · PREPARE UPPER CONTROLS`
          : "";
      const canSortWithUpperControls = lowerControlsOffline
        && this.isGameplayState()
        && !this.roundFeedback
        && this.part
        && !this.part.needsReposition
        && this.part.phase === "sorting";
      for (let index = 0; index < upperSortButtons.length; index++) {
        const button = upperSortButtons[index];
        button.disabled = !canSortWithUpperControls;
        button.setAttribute("aria-pressed", String(index === this.selectedSortZone));
      }
      if (!active) {
        waterWarning.classList.remove("is-imminent");
        waterWarning.classList.remove("is-switch-imminent");
        this.lastWaterSwitchWarningStage = -1;
        return;
      }

      const percent = Math.round((water.depth / 140) * 100);
      const atMaximum = water.depth >= 140;
      waterLevelDisplay.textContent = water.depth === 0 ? "DRY" : `${percent}%`;
      waterLevelProgress.value = percent;
      waterCountdown.textContent = atMaximum
        ? "MAX LEVEL · SORTING SAFE"
        : switchImminent
          ? `LOWER LEVERS OFFLINE IN ${water.secondsUntilRise}s`
        : water.secondsUntilRise <= 3
          ? `WARNING · RISE IN ${water.secondsUntilRise}s`
          : `Next rise in ${water.secondsUntilRise}s`;
      waterWarning.classList.toggle("is-imminent", !atMaximum && water.secondsUntilRise <= 3);
      waterWarning.classList.toggle("is-switch-imminent", switchImminent);
      if (switchImminent && this.lastWaterSwitchWarningStage !== water.stage) {
        this.lastWaterSwitchWarningStage = water.stage;
        this.playTone("warning");
      } else if (!switchImminent) {
        this.lastWaterSwitchWarningStage = -1;
      }
      if (water.stage !== this.lastAnnouncedWaterStage) {
        this.lastAnnouncedWaterStage = water.stage;
        if (water.stage > 0) {
          this.spawnEffect("splash", 760, HEIGHT - Math.max(12, water.depth));
          this.playTone("warning");
          waterAlert.textContent = lowerControlsOffline
            ? `Water rose to ${percent} percent. Lower levers are submerged; switch to upper sorting controls or use keys 1, 2, and 3.`
            : `Water rose to ${percent} percent. Measuring and sorting remain safe.`;
        }
      }
    }

    updateCombinedHazardHud() {
      const water = this.level.waterHazard && !this.tutorialActive ? this.getWaterState() : null;
      const lowerControlsOffline = this.lowerControlsSubmerged();
      const switchImminent = water && this.lowerControlsSwitchImminent(water);
      const draft = this.getDraftState();
      const dualHazard = Boolean(
        (lowerControlsOffline || switchImminent)
        && (draft.phase === "warning" || draft.phase === "active"),
      );
      combinedHazardWarning.hidden = !dualHazard;
      if (!dualHazard) return;

      combinedHazardWarning.setAttribute("data-phase", draft.phase);
      const lowerControlMessage = lowerControlsOffline
        ? "LOWER LEVERS SUBMERGED · USE UPPER CONTROLS"
        : `LOWER LEVERS OFFLINE IN ${water.secondsUntilRise}s · PREPARE UPPER CONTROLS`;
      const partInDraft = this.part
        && (this.part.phase === "ready" || this.part.phase === "sorting")
        && draft.zones.some((zone) =>
          (zone.phase === "warning" || zone.phase === "active")
          && this.partOverlapsDraft(this.part, zone),
        );
      const repositionInstruction = !partInDraft
        ? "KEEP WORKPIECE CLEAR"
        : this.part.phase === "ready" ? "SHIFT JAW CLEAR NOW" : "DRAG WORKPIECE CLEAR NOW";
      const draftMessage = draft.phase === "active"
        ? `${repositionInstruction} · GUST ENDS IN ${draft.seconds}s`
        : `${partInDraft ? repositionInstruction : "DRAFT LANE WARNING"} · GUST IN ${draft.seconds}s`;
      combinedHazardCopy.textContent = `${lowerControlMessage} · ${draftMessage}`;
    }

    positionJawNode(node, position, label, minimum, maximum, top = 291, xOffset = 0) {
      const x = CALIPER_ORIGIN_X + position * PIXELS_PER_MM + xOffset;
      node.style.left = `${(x / WIDTH) * 100}%`;
      node.style.top = `${(top / HEIGHT) * 100}%`;
      node.setAttribute("aria-valuemin", minimum.toFixed(1));
      node.setAttribute("aria-valuemax", maximum.toFixed(1));
      node.setAttribute("aria-valuenow", position.toFixed(1));
      node.setAttribute("aria-label", `${label}, ${position.toFixed(1)} millimeters from scale origin. Use left and right arrow keys to adjust.`);
      node.setAttribute("aria-valuetext", `${position.toFixed(1)} mm`);
      node.title = `${label}: drag to adjust, or focus and use the arrow keys. Current reading: ${position.toFixed(1)} mm.`;
      node.dataset.tooltip = `${label} · ${position.toFixed(1)} mm`;
    }

    frame(time) {
      const delta = this.lastFrame ? Math.min((time - this.lastFrame) / 1000, 0.04) : 0;
      this.lastFrame = time;
      this.updateAudio();
      this.update(delta);
      this.render(time / 1000);
      requestAnimationFrame((nextTime) => this.frame(nextTime));
    }

    render(time) {
      context.clearRect(0, 0, WIDTH, HEIGHT);
      this.drawBackground(time);
      this.drawCinders(time);
      this.drawCaliper(time);
      this.drawParticles();
      this.drawSuccessEffects();
    }

    drawAdvancedRoom(time) {
      context.save();
      const steelWash = context.createLinearGradient(0, 42, 0, 250);
      steelWash.addColorStop(0, "rgba(46, 68, 76, 0.24)");
      steelWash.addColorStop(1, "rgba(20, 29, 34, 0)");
      context.fillStyle = steelWash;
      context.fillRect(245, 42, 690, 210);

      const gantry = context.createLinearGradient(0, 54, 0, 70);
      gantry.addColorStop(0, "#81817a");
      gantry.addColorStop(0.35, "#45494b");
      gantry.addColorStop(1, "#22262a");
      context.fillStyle = gantry;
      context.fillRect(266, 54, 654, 17);
      context.fillStyle = "rgba(231, 207, 166, 0.5)";
      context.fillRect(266, 54, 654, 2);
      for (const x of [286, 440, 594, 748, 902]) {
        context.fillStyle = "#c0a17c";
        context.beginPath();
        context.arc(x, 62, 2, 0, Math.PI * 2);
        context.fill();
      }

      for (const x of [376, 590, 804]) {
        context.strokeStyle = "rgba(164, 160, 148, 0.65)";
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(x, 72);
        for (let y = 80; y < 155; y += 10) {
          context.lineTo(x + (y % 20 ? 3 : -3), y);
        }
        context.stroke();
        context.fillStyle = "#766b5d";
        context.fillRect(x - 9, 151, 18, 5);
        context.fillStyle = "#c88b54";
        context.globalAlpha = 0.55 + (Math.sin(time * 3 + x) + 1) * 0.12;
        context.fillRect(x - 2, 156, 4, 10);
        context.globalAlpha = 1;
      }

      for (const x of [318, 505, 692]) {
        const beam = context.createLinearGradient(x, 0, x, 0);
        beam.addColorStop(0, "#928e82");
        beam.addColorStop(0.5, "#44494b");
        beam.addColorStop(1, "#b4a58d");
        context.fillStyle = beam;
        context.fillRect(x, 187, 94, 5);
        context.fillStyle = "rgba(227, 217, 195, 0.65)";
        for (let tick = 0; tick <= 8; tick++) {
          const tickX = x + 7 + tick * 10;
          context.fillRect(tickX, 192, 1, tick % 4 === 0 ? 7 : 4);
        }
        context.fillStyle = "#383e41";
        context.fillRect(x + 8, 199, 7, 14);
        context.fillRect(x + 77, 199, 7, 14);
        context.fillStyle = "#bd9065";
        context.fillRect(x + 8, 210, 13, 3);
        context.fillRect(x + 72, 210, 13, 3);
        context.fillStyle = "rgba(255, 201, 130, 0.55)";
        context.fillRect(x + 47, 184, 10, 3);
      }

      context.save();
      context.translate(868, 150);
      context.rotate(time * 0.12);
      context.fillStyle = "#46494a";
      context.strokeStyle = "rgba(220, 194, 156, 0.55)";
      context.lineWidth = 2;
      context.beginPath();
      for (let tooth = 0; tooth < 32; tooth++) {
        const angle = tooth * Math.PI / 16;
        const radius = tooth % 4 < 2 ? 37 : 30;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        if (tooth === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
      context.fill();
      context.stroke();
      context.fillStyle = "#24292d";
      context.beginPath();
      context.arc(0, 0, 17, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = "#b18b62";
      context.lineWidth = 3;
      context.beginPath();
      context.arc(0, 0, 8, 0, Math.PI * 2);
      context.stroke();
      context.restore();
      context.restore();
    }

    drawSuccessEffects() {
      for (const effect of this.successEffects) {
        const progress = effect.elapsed / effect.duration;
        const distance = 12 + progress * 48;
        context.save();
        context.globalAlpha = 1 - progress;
        context.fillStyle = "#ffd18d";
        context.shadowColor = "#ff9c57";
        context.shadowBlur = 14 * (1 - progress);
        for (let index = 0; index < 8; index++) {
          const angle = (Math.PI * 2 * index) / 8;
          const x = effect.x + Math.cos(angle) * distance;
          const y = effect.y + Math.sin(angle) * distance;
          const size = 2 + (1 - progress) * 2;
          context.beginPath();
          context.moveTo(x, y - size);
          context.lineTo(x + size * 0.6, y);
          context.lineTo(x, y + size);
          context.lineTo(x - size * 0.6, y);
          context.closePath();
          context.fill();
        }
        context.restore();
      }
    }

    drawParticles() {
      if (!this.particles.length) return;
      context.save();
      context.lineCap = "round";
      for (const particle of this.particles) {
        context.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
        context.strokeStyle = particle.color;
        context.fillStyle = particle.color;
        if (particle.spark) {
          context.lineWidth = particle.size;
          context.beginPath();
          context.moveTo(particle.x, particle.y);
          context.lineTo(
            particle.x - particle.vx * 0.035,
            particle.y - particle.vy * 0.035,
          );
          context.stroke();
        } else {
          context.beginPath();
          context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
          context.fill();
        }
      }
      context.restore();
    }

    drawCaliper(time) {
      const reading = this.readMeasurement();
      const fixedJaw = CALIPER_ORIGIN_X + this.fixedJawPosition * PIXELS_PER_MM;
      const movableJaw = CALIPER_ORIGIN_X + this.movableJawPosition * PIXELS_PER_MM;
      const scaleLeft = CALIPER_ORIGIN_X - 20;
      const scaleRight = CALIPER_ORIGIN_X + MAX_SCALE_MM * PIXELS_PER_MM + 20;
      const vernierWidth = 9 * PIXELS_PER_MM;
      const withinTolerance = Math.abs(this.targetWidth - reading.value) <= this.level.tolerance;
      const jawColor = withinTolerance ? "#a8c39b" : "#aeb6b8";

      context.save();
      const glow = context.createRadialGradient((fixedJaw + movableJaw) / 2, 348, 12, (fixedJaw + movableJaw) / 2, 348, 260);
      glow.addColorStop(0, `rgba(255, 150, 72, ${0.2 + Math.sin(time * 4) * 0.025})`);
      glow.addColorStop(1, "rgba(227, 99, 47, 0)");
      context.fillStyle = glow;
      context.fillRect(150, 220, 680, 250);

      const bench = context.createLinearGradient(0, 376, 0, 434);
      bench.addColorStop(0, "#57483e");
      bench.addColorStop(0.2, "#302c2c");
      bench.addColorStop(1, "#1b1d22");
      context.fillStyle = bench;
      context.fillRect(250, 375, 500, 42);
      context.fillStyle = "#ad8762";
      context.fillRect(246, 372, 508, 5);
      context.fillStyle = "#211f20";
      context.fillRect(272, 417, 16, 30);
      context.fillRect(712, 417, 16, 30);
      context.fillStyle = "#79604b";
      context.fillRect(266, 444, 28, 4);
      context.fillRect(706, 444, 28, 4);

      context.fillStyle = "#1b1d21";
      context.fillRect(0, 461, WIDTH, 31);
      context.fillStyle = "#65584c";
      context.fillRect(0, 461, WIDTH, 3);
      context.fillStyle = "#35363a";
      context.fillRect(0, 486, WIDTH, 4);
      for (let x = 18; x < WIDTH; x += 42) {
        context.fillStyle = "#77716a";
        context.beginPath();
        context.arc(x, 477, 7, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = "#27292d";
        context.beginPath();
        context.arc(x, 477, 3, 0, Math.PI * 2);
        context.fill();
      }

      const beam = context.createLinearGradient(0, 275, 0, 296);
      beam.addColorStop(0, "#d5d1c3");
      beam.addColorStop(0.28, "#70787b");
      beam.addColorStop(0.65, "#41484c");
      beam.addColorStop(1, "#272b31");
      context.fillStyle = beam;
      context.fillRect(305, 278, 350, 21);
      context.fillStyle = "#c0b9a9";
      context.fillRect(308, 279, 344, 2);
      context.fillStyle = "#25282d";
      context.fillRect(scaleLeft, 297, scaleRight - scaleLeft, 3);

      for (let i = 0; i <= MAX_WIDTH; i++) {
        const x = fixedJaw + i * PIXELS_PER_MM;
        const major = i % 10 === 0;
        context.strokeStyle = major ? "#d4c8ae" : "rgba(211, 202, 183, 0.65)";
        context.lineWidth = major ? 1.5 : 1;
        context.beginPath();
        context.moveTo(x, 279);
        context.lineTo(x, major ? 292 : 285);
        context.stroke();
        if (major) {
          context.fillStyle = "rgba(236, 225, 204, 0.78)";
          context.font = "8px Consolas, monospace";
          context.textAlign = "center";
          context.fillText(String(i), x, 307);
        }
      }

      this.drawSortingZones(time);
      this.drawDraftHazards(time);
      this.drawParts(time);
      this.drawRisingWater(time);

      const jawGradient = context.createLinearGradient(0, 292, 0, 360);
      jawGradient.addColorStop(0, "#c5c1b3");
      jawGradient.addColorStop(0.22, jawColor);
      jawGradient.addColorStop(1, "#42474a");
      context.fillStyle = jawGradient;
      context.fillRect(fixedJaw - 6, 286, 12, 73);
      context.fillRect(movableJaw - 6, 286, 12, 73);
      context.fillStyle = "#e0d4bb";
      context.fillRect(fixedJaw - 6, 354, 17, 5);
      context.fillRect(movableJaw - 11, 354, 17, 5);
      context.fillStyle = "#555a5d";
      context.fillRect(fixedJaw - 3, 292, 2, 56);
      context.fillRect(movableJaw + 1, 292, 2, 56);
      if (this.level.expertCaliper && this.activeStationIndex === 1) {
        context.fillStyle = "#c7a4d2";
        context.fillRect(fixedJaw - 4, 259, 8, 19);
        context.fillRect(movableJaw - 4, 259, 8, 19);
        context.fillRect(fixedJaw - 8, 257, 12, 3);
        context.fillRect(movableJaw - 4, 257, 12, 3);
      } else if (this.level.expertCaliper && this.activeStationIndex === 2) {
        context.fillStyle = "#8fc6d7";
        context.fillRect(movableJaw + 49, 302, 5, 62);
        context.fillRect(movableJaw + 45, 360, 13, 4);
        context.beginPath();
        context.moveTo(movableJaw + 51.5, 369);
        context.lineTo(movableJaw + 45, 360);
        context.lineTo(movableJaw + 58, 360);
        context.closePath();
        context.fill();
      }

      const slider = context.createLinearGradient(fixedJaw - 10, 0, movableJaw + 10, 0);
      slider.addColorStop(0, "#3b4145");
      slider.addColorStop(0.5, "#8f9189");
      slider.addColorStop(1, "#33383e");
      context.fillStyle = slider;
      context.fillRect(fixedJaw - 7, 298, movableJaw - fixedJaw + 14, 9);
      context.fillStyle = withinTolerance ? "#a5c89a" : "#dfa66d";
      context.fillRect(movableJaw - 2, 298, 4, 9);

      context.fillStyle = "#4e5558";
      context.fillRect(movableJaw - 5, 309, vernierWidth + 10, 24);
      context.fillStyle = "#adb0a7";
      context.fillRect(movableJaw - 3, 310, vernierWidth + 6, 2);
      for (let i = 0; i <= 10; i++) {
        const x = movableJaw + i * vernierWidth / 10;
        const aligned = i === reading.vernierDivision;
        context.strokeStyle = aligned ? "#f2cb8b" : "rgba(224, 219, 203, 0.72)";
        context.lineWidth = aligned ? 1.6 : 1;
        context.beginPath();
        context.moveTo(x, 312);
        context.lineTo(x, aligned || i % 5 === 0 ? 326 : 320);
        context.stroke();
        if (aligned) {
          context.fillStyle = "#f2cb8b";
          context.beginPath();
          context.arc(x, 328, 2, 0, Math.PI * 2);
          context.fill();
        }
      }

      context.fillStyle = "rgba(230, 219, 198, 0.75)";
      context.font = "10px Consolas, monospace";
      context.textAlign = "left";
      context.fillText("MAIN SCALE · 1 mm", scaleLeft, 253);
      context.fillText("VERNIER · 0.1 mm", movableJaw, 345);
      if (this.level.fineAdjuster) {
        const wheel = context.createRadialGradient(movableJaw - 2, 265, 1, movableJaw, 268, 11);
        wheel.addColorStop(0, "#c5ebe0");
        wheel.addColorStop(0.35, "#628b83");
        wheel.addColorStop(1, "#2c4548");
        context.fillStyle = wheel;
        context.strokeStyle = "#b0dbcd";
        context.lineWidth = 1.5;
        context.beginPath();
        context.arc(movableJaw, 268, 8, 0, Math.PI * 2);
        context.fill();
        context.stroke();
        context.fillStyle = "rgba(210, 235, 221, 0.85)";
        context.font = "7px Consolas, monospace";
        context.fillText("FINE ADJ.", movableJaw + 12, 271);
      }
      context.fillStyle = "#c2a17b";
      context.font = "8px Consolas, monospace";
      context.fillText(`MSR ${reading.mainScale} mm  +  VSR ${reading.vernierDivision} × 0.1 mm`, scaleLeft, 363);
      if (this.level.stationCount) {
        context.fillStyle = this.activeStationIndex === 1 ? "#d4b2df" : this.activeStationIndex === 2 ? "#a8d8e5" : "#f0c58f";
        context.textAlign = "right";
        context.font = "8px Consolas, monospace";
        context.fillText(
          `STATION ${this.activeStationIndex + 1}/3 · ${EXPERT_STATIONS[this.activeStationIndex].label}`,
          scaleRight,
          253,
        );
      }
      context.restore();
    }

    drawRisingWater(time) {
      if (!this.level.waterHazard || this.tutorialActive) return;
      const depth = this.getWaterState().depth;
      if (depth <= 0) return;

      const surface = HEIGHT - depth;
      context.save();
      const water = context.createLinearGradient(0, surface, 0, HEIGHT);
      water.addColorStop(0, "rgba(109, 202, 202, 0.28)");
      water.addColorStop(0.16, "rgba(52, 135, 151, 0.32)");
      water.addColorStop(1, "rgba(28, 83, 108, 0.43)");
      context.fillStyle = water;
      context.beginPath();
      context.moveTo(0, surface);
      for (let x = 0; x <= WIDTH; x += 24) {
        const wave = Math.sin(time * 1.8 + x * 0.022) * 2.7
          + Math.sin(time * 0.9 + x * 0.009) * 1.3
          + Math.sin(time * 2.5 + x * 0.043) * 0.55;
        context.lineTo(x, surface + wave);
      }
      context.lineTo(WIDTH, HEIGHT);
      context.lineTo(0, HEIGHT);
      context.closePath();
      context.fill();

      context.strokeStyle = "rgba(177, 231, 223, 0.7)";
      context.lineWidth = 1.5;
      context.beginPath();
      for (let x = 0; x <= WIDTH; x += 24) {
        const wave = Math.sin(time * 1.8 + x * 0.022) * 2.7
          + Math.sin(time * 0.9 + x * 0.009) * 1.3
          + Math.sin(time * 2.5 + x * 0.043) * 0.55;
        if (x === 0) context.moveTo(x, surface + wave);
        else context.lineTo(x, surface + wave);
      }
      context.stroke();

      context.strokeStyle = "rgba(191, 238, 226, 0.26)";
      context.lineWidth = 0.8;
      context.beginPath();
      for (let x = 0; x <= WIDTH; x += 32) {
        const ripple = Math.sin(time * 1.25 + x * 0.031) * 1.7;
        if (x === 0) context.moveTo(x, surface + 5 + ripple);
        else context.lineTo(x, surface + 5 + ripple);
      }
      context.stroke();

      for (let bubble = 0; bubble < 9; bubble++) {
        const x = (bubble * 127 + 38) % WIDTH;
        const travel = (time * (10 + bubble % 4) + bubble * 19) % depth;
        const y = HEIGHT - travel;
        context.strokeStyle = "rgba(183, 228, 220, 0.42)";
        context.lineWidth = 1;
        context.beginPath();
        context.arc(x, y, 1.5 + (bubble % 3), 0, Math.PI * 2);
        context.stroke();
      }
      context.restore();
    }

    drawDraftHazards(time) {
      const draft = this.getDraftState();
      if (!draft.zones.length) return;

      context.save();
      for (const zone of draft.zones) {
        const warning = zone.phase === "warning";
        const centerX = zone.x + zone.width / 2;
        const glow = context.createRadialGradient(centerX, 408, 12, centerX, 408, 150);
        glow.addColorStop(0, warning ? "rgba(255, 180, 88, 0.24)" : "rgba(255, 72, 43, 0.34)");
        glow.addColorStop(1, "rgba(255, 91, 43, 0)");
        context.fillStyle = glow;
        context.fillRect(zone.x - 55, zone.y, zone.width + 110, zone.height);

        context.fillStyle = warning ? "rgba(233, 151, 69, 0.1)" : "rgba(245, 67, 38, 0.17)";
        context.fillRect(zone.x, zone.y, zone.width, zone.height);
        context.strokeStyle = warning ? "rgba(255, 203, 123, 0.9)" : "rgba(255, 102, 68, 0.95)";
        context.lineWidth = warning ? 1.5 : 2;
        context.setLineDash(warning ? [7, 5] : []);
        context.strokeRect(zone.x, zone.y, zone.width, zone.height);
        context.setLineDash([]);

        if (warning && zone.destinationX !== zone.x) {
          context.strokeStyle = "rgba(255, 204, 126, 0.58)";
          context.lineWidth = 1;
          context.setLineDash([3, 5]);
          context.beginPath();
          context.moveTo(centerX, zone.y + 105);
          context.lineTo(zone.destinationX + zone.width / 2, zone.y + 105);
          context.stroke();
          context.setLineDash([]);
        }

        context.textAlign = "center";
        context.fillStyle = warning ? "#ffe0ad" : "#ffd0b1";
        context.font = "bold 8px Consolas, monospace";
        context.fillText(warning ? `DRAFT PATH · ${zone.seconds}s` : "DANGER · MOVE CLEAR", centerX, zone.y + 13);

        for (let puff = 0; puff < 5; puff++) {
          const rise = (time * (15 + puff * 2) + puff * 43 + zone.id * 17) % zone.height;
          const smokeX = centerX + Math.sin(time * 1.2 + puff * 2.4) * (14 + puff * 3);
          const smokeY = zone.y + zone.height - rise;
          context.fillStyle = `rgba(117, 112, 105, ${0.12 + (1 - rise / zone.height) * 0.14})`;
          context.beginPath();
          context.arc(smokeX, smokeY, 6 + (puff % 3) * 3, 0, Math.PI * 2);
          context.fill();
        }

        for (let spark = 0; spark < 6; spark++) {
          const phase = (time * (warning ? 0.8 : 1.5) + spark * 0.19 + zone.id * 0.31) % 1;
          const sparkX = zone.x + 10 + ((spark * 23 + time * 9) % (zone.width - 20));
          const sparkY = zone.y + zone.height - 18 - phase * 82;
          context.globalAlpha = (1 - phase) * (warning ? 0.55 : 0.9);
          context.fillStyle = spark % 2 ? "#ffc46f" : "#ff7146";
          context.shadowColor = warning ? "#ffb75a" : "#ff533d";
          context.shadowBlur = warning ? 7 : 12;
          context.fillRect(sparkX, sparkY, 2, 4);
        }
        context.globalAlpha = 1;
        context.shadowBlur = 0;
      }
      context.restore();
    }

    drawParts(time) {
      const parts = this.departingParts.slice();
      if (this.part) parts.push(this.part);
      for (const part of parts) {
        const x = part.x;
        const y = part.y;
        const width = part.width;
        const isSeated = part.phase === "ready" || part.phase === "sorting";
        const height = isSeated ? 39 : 34;
        const palette = {
          round: ["#f4c98b", "#9f6749", "#353b41"],
          flat: ["#d8d1bc", "#777b79", "#34383c"],
          hex: ["#e6d4ad", "#8a7962", "#34373b"],
          billet: ["#f0b078", "#875541", "#302d30"],
          rail: ["#d6c8ac", "#6e706f", "#303439"],
          gear: ["#f1c17d", "#9b6045", "#36343a"],
          bracket: ["#d8d4c5", "#747c7a", "#34383c"],
          channel: ["#e0c28d", "#82715c", "#31383c"],
          link: ["#efb779", "#865b45", "#302f34"],
        }[part.shape.id];
        const metal = context.createLinearGradient(0, y, 0, y + height);
        metal.addColorStop(0, palette[0]);
        metal.addColorStop(0.24, palette[1]);
        metal.addColorStop(1, palette[2]);
        context.save();
        const heatPulse = 0.5 + (Math.sin(time * 4.2 + part.x * 0.013) + 1) * 0.25;
        const measurementGlow = part.measurementStatus === "correct"
          ? "rgba(153, 222, 164, 0.72)"
          : part.measurementStatus
            ? "rgba(255, 105, 76, 0.68)"
            : `rgba(255, 139, 72, ${0.32 + heatPulse * 0.3})`;
        context.shadowColor = measurementGlow;
        context.shadowBlur = isSeated ? 11 + heatPulse * 7 : 5 + heatPulse * 3;
        context.fillStyle = metal;
        context.strokeStyle = "rgba(255, 220, 173, 0.55)";
        context.lineWidth = 1;
        context.beginPath();
        switch (part.shape.id) {
          case "round":
            context.moveTo(x + 10, y);
            context.lineTo(x + width - 10, y);
            context.quadraticCurveTo(x + width, y, x + width, y + height / 2);
            context.quadraticCurveTo(x + width, y + height, x + width - 10, y + height);
            context.lineTo(x + 10, y + height);
            context.quadraticCurveTo(x, y + height, x, y + height / 2);
            context.quadraticCurveTo(x, y, x + 10, y);
            break;
          case "flat":
            context.moveTo(x + 7, y + 5);
            context.lineTo(x + width - 7, y + 5);
            context.lineTo(x + width, y + height - 5);
            context.lineTo(x, y + height - 5);
            break;
          case "hex":
            context.moveTo(x, y + height / 2);
            context.lineTo(x + width * 0.14, y + 2);
            context.lineTo(x + width * 0.86, y + 2);
            context.lineTo(x + width, y + height / 2);
            context.lineTo(x + width * 0.86, y + height - 2);
            context.lineTo(x + width * 0.14, y + height - 2);
            break;
          case "rail":
            context.moveTo(x, y);
            context.lineTo(x + width, y);
            context.lineTo(x + width - 7, y + 9);
            context.lineTo(x + width * 0.62, y + 9);
            context.lineTo(x + width * 0.62, y + height);
            context.lineTo(x + width * 0.38, y + height);
            context.lineTo(x + width * 0.38, y + 9);
            context.lineTo(x + 7, y + 9);
            break;
          case "gear":
            for (let point = 0; point < 32; point++) {
              const angle = (point / 32) * Math.PI * 2;
              const radius = point % 4 < 2 ? 1 : 0.83;
              const pointX = x + width / 2 + Math.cos(angle) * width * 0.48 * radius;
              const pointY = y + height / 2 + Math.sin(angle) * height * 0.48 * radius;
              if (point === 0) context.moveTo(pointX, pointY);
              else context.lineTo(pointX, pointY);
            }
            break;
          case "bracket":
            context.moveTo(x, y);
            context.lineTo(x + width, y);
            context.lineTo(x + width, y + height * 0.36);
            context.lineTo(x + width * 0.37, y + height * 0.36);
            context.lineTo(x + width * 0.37, y + height);
            context.lineTo(x, y + height);
            break;
          case "channel":
            context.moveTo(x, y);
            context.lineTo(x + width, y);
            context.lineTo(x + width, y + height);
            context.lineTo(x + width * 0.78, y + height);
            context.lineTo(x + width * 0.78, y + 11);
            context.lineTo(x + width * 0.22, y + 11);
            context.lineTo(x + width * 0.22, y + height);
            context.lineTo(x, y + height);
            break;
          case "link": {
            const endRadius = Math.min(height * 0.48, width * 0.18);
            context.moveTo(x + endRadius, y);
            context.lineTo(x + width - endRadius, y);
            context.quadraticCurveTo(x + width, y, x + width, y + height / 2);
            context.quadraticCurveTo(x + width, y + height, x + width - endRadius, y + height);
            context.lineTo(x + endRadius, y + height);
            context.quadraticCurveTo(x, y + height, x, y + height / 2);
            context.quadraticCurveTo(x, y, x + endRadius, y);
            break;
          }
          default:
            context.moveTo(x + 5, y);
            context.lineTo(x + width - 5, y);
            context.lineTo(x + width, y + 5);
            context.lineTo(x + width, y + height - 5);
            context.lineTo(x + width - 5, y + height);
            context.lineTo(x + 5, y + height);
            context.lineTo(x, y + height - 5);
            context.lineTo(x, y + 5);
        }
        context.closePath();
        context.fill();
        context.stroke();
        context.shadowBlur = 0;
        context.strokeStyle = "rgba(255, 238, 202, 0.48)";
        context.beginPath();
        context.moveTo(x + 9, y + (part.shape.id === "rail" ? 3 : 5));
        context.lineTo(x + width - 9, y + (part.shape.id === "rail" ? 3 : 5));
        context.stroke();
        if (isSeated) {
          context.fillStyle = `rgba(255, 128, 55, ${0.11 + heatPulse * 0.09})`;
          context.fillRect(x + 5, y + height - 5, Math.max(0, width - 10), 3);
          context.strokeStyle = `rgba(255, 214, 151, ${0.24 + heatPulse * 0.25})`;
          context.lineWidth = 1;
          context.beginPath();
          context.moveTo(x + 10, y + 3);
          context.lineTo(x + width - 10, y + 3);
          context.stroke();
        }
        context.restore();
      }
    }

    drawSortingZones(time) {
      if ((!this.part || this.part.phase !== "sorting")
        && !this.departingParts.some((part) => part.phase === "sorted")) return;
      context.save();
      context.textAlign = "center";
      context.fillStyle = "#f0c995";
      context.font = "bold 10px Consolas, monospace";
      const lowerControlsOffline = this.lowerControlsSubmerged();
      context.fillText(
        lowerControlsOffline
          ? "LOWER BINS SUBMERGED · USE UPPER CONTROLS OR KEYS 1–3"
          : this.level.complexSort
          ? "PRECISION BINS  ·  KEEP THE WHOLE PART INSIDE THE RIM"
          : "DRAG TO BIN  ·  1–3 SORT  ·  ← → SELECT + ENTER",
        WIDTH / 2,
        this.level.complexSort ? 407 : 396,
      );
      const zones = this.getSortingZones();
      for (let index = 0; index < zones.length; index++) {
        const zone = zones[index];
        const selected = index === this.selectedSortZone && !lowerControlsOffline;
        const gradient = context.createLinearGradient(0, zone.y, 0, zone.y + zone.height);
        gradient.addColorStop(0, lowerControlsOffline ? "#34474b" : selected ? "#65513d" : "#3c3b3d");
        gradient.addColorStop(1, lowerControlsOffline ? "#25353b" : "#202328");
        context.fillStyle = gradient;
        context.strokeStyle = lowerControlsOffline
          ? "rgba(134, 196, 197, 0.48)"
          : selected ? "#ffc982" : "rgba(218, 190, 157, 0.55)";
        context.lineWidth = selected ? 2 : 1;
        context.beginPath();
        context.moveTo(zone.x + 8, zone.y);
        context.lineTo(zone.x + zone.width - 8, zone.y);
        context.lineTo(zone.x + zone.width - 22, zone.y + zone.height);
        context.lineTo(zone.x + 22, zone.y + zone.height);
        context.closePath();
        context.fill();
        context.stroke();

        context.fillStyle = "rgba(14, 16, 20, 0.8)";
        context.fillRect(zone.x + 12, zone.y + 9, zone.width - 24, 2);
        if (this.level.complexSort) {
          context.strokeStyle = "rgba(224, 182, 130, 0.32)";
          context.lineWidth = 1;
          context.beginPath();
          context.moveTo(zone.x + 15, zone.y + 13);
          context.lineTo(zone.x + 15, zone.y + 24);
          context.moveTo(zone.x + zone.width - 15, zone.y + 13);
          context.lineTo(zone.x + zone.width - 15, zone.y + 24);
          context.stroke();
        }
        context.fillStyle = selected ? "#ffe0b6" : "#c1b8ac";
        context.font = "bold 13px Consolas, monospace";
        context.fillText(zone.label, zone.x + zone.width / 2, zone.y + 53);
        context.fillStyle = "#ba9c79";
        context.font = "10px Consolas, monospace";
        context.fillText(
          lowerControlsOffline ? "SUBMERGED · OFFLINE" : `${index + 1}  ·  ${selected ? "SELECTED" : "DROP ZONE"}`,
          zone.x + zone.width / 2,
          zone.y + 77,
        );
        if (selected) {
          context.fillStyle = `rgba(255, 201, 130, ${0.12 + (Math.sin(time * 5) + 1) * 0.04})`;
          context.fillRect(zone.x + 24, zone.y + zone.height - 9, zone.width - 48, 2);
        }
      }
      context.restore();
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
      if (this.level.advancedRoom) this.drawAdvancedRoom(time);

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

      for (let i = 0; i < 3; i++) {
        const phase = time * (1.55 + i * 0.17) + i * 2.3;
        const x = 117 + i * 29;
        const height = 19 + Math.sin(phase) * 4;
        const tip = x + Math.sin(phase * 1.2) * 4;
        const core = context.createLinearGradient(0, 337, 0, 337 - height);
        core.addColorStop(0, "rgba(255, 232, 151, 0.86)");
        core.addColorStop(0.62, "rgba(255, 177, 67, 0.72)");
        core.addColorStop(1, "rgba(255, 122, 43, 0)");
        context.fillStyle = core;
        context.beginPath();
        context.moveTo(x - 8, 337);
        context.quadraticCurveTo(x - 6, 322, tip, 337 - height);
        context.quadraticCurveTo(x + 9, 322, x + 8, 337);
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
  }

  new Game();
})();
