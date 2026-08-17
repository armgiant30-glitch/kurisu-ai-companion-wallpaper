(() => {
  "use strict";

  const API_HEALTH = "http://127.0.0.1:8765/api/health";
  const HEALTH_POLL_MS = 30000;
  const SOFTENED_DURATION_MS = 8000;
  const AUDIO_FRESH_MS = 220;

  const fallbackManifest = {
    version: 1,
    source: {
      image: "assets/kurisu-particles.jpg",
      locked: true,
      width: 874,
      height: 874,
      sha256: "53D0360A9BC097FA70A68269EFAF52498C02DF8013926DEBA8578325A0015CF5",
      preserve: ["background", "composition", "costume", "face-shape", "crop"],
    },
    background: { ready: false, image: null, lockedToSource: true },
    anchors: { faceX: 67, faceY: 31, mouthX: 67, mouthY: 42 },
    clips: {
      standby: { src: "assets/animation/01-standby.webm", ready: false, mode: "scene", loop: true },
      listening: { src: "assets/animation/02-listening.webm", ready: false, mode: "scene", loop: true },
      thinking: { src: "assets/animation/03-thinking.webm", ready: false, mode: "scene", loop: true },
      "speaking-calm": { src: "assets/animation/04-speaking-calm.webm", ready: false, mode: "scene", loop: true, audioReactive: true },
      tsundere: { src: "assets/animation/05-tsundere.webm", ready: false, mode: "scene", loop: true, audioReactive: true },
      angry: { src: "assets/animation/06-angry.webm", ready: false, mode: "scene", loop: true, audioReactive: true },
      softened: { src: "assets/animation/07-softened.webm", ready: false, mode: "scene", loop: true, audioReactive: true },
      "warm-smile": { src: "assets/animation/08-warm-smile.webm", ready: false, mode: "scene", loop: true, audioReactive: true },
    },
  };

  class KurisuAnimationController {
    constructor() {
      this.manifest = fallbackManifest;
      this.character = null;
      this.characterImage = null;
      this.characterVideo = null;
      this.sceneVideo = null;
      this.background = null;
      this.currentPose = "standby";
      this.previousMood = "calm";
      this.moodIntensity = 0;
      this.relationshipStage = "guarded";
      this.softenedUntil = 0;
      this.softenedTimer = null;
      this.audioLevel = 0;
      this.smoothedAudio = 0;
      this.lastAudioAt = 0;
      this.frame = null;
      this.healthTimer = null;
      this.poseToken = 0;
      this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    }

    async init() {
      this.character = document.querySelector(".character");
      this.characterImage = document.querySelector("#character-art");
      if (!this.character || !this.characterImage) return;

      this.character.classList.add("animation-runtime");
      this.createLayers();
      this.applyAnchors();
      this.patchWallpaperAudioListener();
      this.observeState();
      this.observeVisibility();
      this.syncPose();
      this.frame = requestAnimationFrame((time) => this.animate(time));

      await this.loadManifest();
      this.syncPose(true);
      this.pollHealth();
      this.healthTimer = window.setInterval(() => this.pollHealth(), HEALTH_POLL_MS);
      window.dispatchEvent(new CustomEvent("kurisu:animation-ready"));
    }

    createLayers() {
      this.background = document.createElement("div");
      this.background.className = "kurisu-animation-background";
      this.background.setAttribute("aria-hidden", "true");
      document.body.insertBefore(this.background, document.body.firstChild);

      this.sceneVideo = this.makeVideo("kurisu-scene-video");
      document.body.insertBefore(this.sceneVideo, document.querySelector(".interface"));

      this.characterVideo = this.makeVideo("kurisu-character-video");
      this.character.appendChild(this.characterVideo);

      const aura = document.createElement("div");
      aura.className = "kurisu-motion-aura";
      aura.setAttribute("aria-hidden", "true");

      const face = document.createElement("div");
      face.className = "kurisu-face-motion";
      face.setAttribute("aria-hidden", "true");
      face.innerHTML = [
        '<i class="kurisu-blink kurisu-blink-left"></i>',
        '<i class="kurisu-blink kurisu-blink-right"></i>',
        '<i class="kurisu-mouth-motion"></i>',
      ].join("");

      const particles = document.createElement("div");
      particles.className = "kurisu-emotion-particles";
      particles.setAttribute("aria-hidden", "true");
      particles.innerHTML = "<i></i><i></i><i></i><i></i><i></i>";

      this.character.append(aura, face, particles);
    }

    makeVideo(className) {
      const video = document.createElement("video");
      video.className = className;
      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";
      video.setAttribute("aria-hidden", "true");
      return video;
    }

    applyAnchors() {
      const anchors = this.manifest.anchors || fallbackManifest.anchors;
      const root = document.documentElement.style;
      root.setProperty("--kurisu-face-x", `${Number(anchors.faceX) || 67}%`);
      root.setProperty("--kurisu-face-y", `${Number(anchors.faceY) || 31}%`);
      root.setProperty("--kurisu-mouth-x", `${Number(anchors.mouthX) || 67}%`);
      root.setProperty("--kurisu-mouth-y", `${Number(anchors.mouthY) || 42}%`);
    }

    async loadManifest() {
      try {
        const response = await fetch("animation-manifest.json", { cache: "no-store" });
        if (!response.ok) return;
        const manifest = await response.json();
        if (manifest && manifest.clips) this.manifest = manifest;
      } catch {
        // Wallpaper Engine can run from file URLs; the embedded manifest remains valid.
      }
      this.applyAnchors();
      this.applyBackground();
    }

    applyBackground() {
      const background = this.manifest.background;
      if (!background?.ready || !background.image) return;
      this.background.style.backgroundImage = `url("${background.image}")`;
      document.body.classList.add("has-kurisu-animation-background");
    }

    patchWallpaperAudioListener() {
      window.addEventListener("kurisu:audio-level", (event) => {
        this.ingestAudio(event.detail);
      });

      const register = window.wallpaperRegisterAudioListener;
      if (typeof register !== "function" || register.__kurisuAnimationWrapped) return;

      const controller = this;
      function wrappedRegister(listener) {
        return register.call(window, (data) => {
          controller.ingestAudio(data);
          listener(data);
        });
      }
      wrappedRegister.__kurisuAnimationWrapped = true;
      window.wallpaperRegisterAudioListener = wrappedRegister;
    }

    ingestAudio(data) {
      let level = 0;
      if (Array.isArray(data) || ArrayBuffer.isView(data)) {
        const length = Math.min(64, data.length);
        for (let index = 0; index < length; index += 1) {
          level += Math.max(0, Number(data[index]) || 0);
        }
        level /= Math.max(1, length);
      } else {
        level = Math.max(0, Number(data) || 0);
      }
      this.audioLevel = Math.min(1, level * 2.2);
      this.lastAudioAt = performance.now();
    }

    observeState() {
      const observer = new MutationObserver((records) => {
        if (records.some((record) => record.attributeName === "data-state" || record.attributeName === "data-mood")) {
          this.syncPose();
        }
      });
      observer.observe(document.body, { attributes: true, attributeFilter: ["data-state", "data-mood"] });
    }

    observeVisibility() {
      document.addEventListener("visibilitychange", () => {
        const videos = [this.sceneVideo, this.characterVideo];
        if (document.hidden) {
          videos.forEach((video) => video?.pause());
        } else {
          this.playActiveVideo();
        }
      });
    }

    async pollHealth() {
      try {
        const response = await fetch(API_HEALTH, { cache: "no-store" });
        if (!response.ok) return;
        const health = await response.json();
        this.moodIntensity = Math.max(0, Math.min(3, Number(health.companion_mood_intensity) || 0));
        this.relationshipStage = String(health.relationship_stage || "guarded");
        document.body.dataset.moodIntensity = String(this.moodIntensity);
        document.body.dataset.relationshipStage = this.relationshipStage;
        this.syncPose();
      } catch {
        // Animation falls back to the state already exposed by the main UI.
      }
    }

    scheduleSoftenedWindow() {
      if (this.softenedTimer !== null) {
        window.clearTimeout(this.softenedTimer);
      }
      this.softenedUntil = Date.now() + SOFTENED_DURATION_MS;
      this.softenedTimer = window.setTimeout(() => {
        this.softenedTimer = null;
        this.softenedUntil = 0;
        this.syncPose();
      }, SOFTENED_DURATION_MS);
    }

    pickPose() {
      const state = document.body.dataset.state || "standby";
      const mood = document.body.dataset.mood || "calm";
      const now = Date.now();

      if (this.previousMood === "hurt" && mood !== "hurt") {
        this.scheduleSoftenedWindow();
      }
      this.previousMood = mood;

      if (state === "listening") return "listening";
      if (state === "thinking") return "thinking";
      if (state === "speaking") {
        if (mood === "sulky") return this.moodIntensity >= 2 ? "angry" : "tsundere";
        if (mood === "hurt" || now < this.softenedUntil) return "softened";
        if (mood === "warm" && this.relationshipStage !== "guarded") return "warm-smile";
        return "speaking-calm";
      }

      if (now < this.softenedUntil) return "softened";
      if (mood === "sulky") return this.moodIntensity >= 2 ? "angry" : "tsundere";
      if (mood === "hurt") return "softened";
      if (mood === "warm" && this.relationshipStage !== "guarded") return "warm-smile";
      return "standby";
    }

    syncPose(force = false) {
      const pose = this.pickPose();
      if (!force && pose === this.currentPose) return;

      const previous = this.currentPose;
      this.currentPose = pose;
      document.body.dataset.animationPose = pose;
      this.character.dataset.pose = pose;
      this.poseToken += 1;

      if (pose === "angry" && previous !== "angry" && !this.reducedMotion.matches) {
        this.character.classList.remove("is-stomping");
        requestAnimationFrame(() => this.character.classList.add("is-stomping"));
        window.setTimeout(() => this.character.classList.remove("is-stomping"), 760);
      }

      this.activateClip(pose, this.poseToken);
    }

    async activateClip(pose, token) {
      const clip = this.manifest.clips?.[pose];
      if (!clip?.ready || !clip.src || this.reducedMotion.matches) {
        this.showFallback();
        return;
      }

      const target = clip.mode === "character" ? this.characterVideo : this.sceneVideo;
      const other = target === this.sceneVideo ? this.characterVideo : this.sceneVideo;
      other.pause();
      other.classList.remove("is-visible");

      if (target.dataset.src !== clip.src) {
        target.pause();
        target.src = clip.src;
        target.dataset.src = clip.src;
        target.loop = clip.loop !== false;
        target.load();
      }

      try {
        await target.play();
        if (token !== this.poseToken) return;
        target.classList.add("is-visible");
        if (target === this.sceneVideo) {
          document.body.classList.add("has-kurisu-motion-scene");
          this.character.classList.remove("has-kurisu-motion-clip");
        } else {
          document.body.classList.remove("has-kurisu-motion-scene");
          this.character.classList.add("has-kurisu-motion-clip");
        }
      } catch {
        if (token === this.poseToken) this.showFallback();
      }
    }

    showFallback() {
      this.sceneVideo?.pause();
      this.characterVideo?.pause();
      this.sceneVideo?.classList.remove("is-visible");
      this.characterVideo?.classList.remove("is-visible");
      document.body.classList.remove("has-kurisu-motion-scene");
      this.character?.classList.remove("has-kurisu-motion-clip");
    }

    playActiveVideo() {
      const active = this.sceneVideo?.classList.contains("is-visible") ? this.sceneVideo : this.characterVideo;
      if (active?.classList.contains("is-visible")) active.play().catch(() => {});
    }

    animate(time) {
      const speaking = document.body.dataset.state === "speaking";
      const hasFreshAudio = time - this.lastAudioAt < AUDIO_FRESH_MS;
      const synthetic = speaking ? 0.18 + Math.max(0, Math.sin(time * 0.021)) * 0.38 : 0;
      const target = speaking ? (hasFreshAudio ? this.audioLevel : synthetic) : 0;
      this.smoothedAudio += (target - this.smoothedAudio) * (target > this.smoothedAudio ? 0.34 : 0.16);
      document.documentElement.style.setProperty("--kurisu-voice", this.smoothedAudio.toFixed(3));
      this.audioLevel *= 0.88;
      this.frame = requestAnimationFrame((nextTime) => this.animate(nextTime));
    }
  }

  function start() {
    const controller = new KurisuAnimationController();
    window.kurisuAnimation = controller;
    controller.init();
  }

  if (document.querySelector(".character")) {
    start();
  } else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
