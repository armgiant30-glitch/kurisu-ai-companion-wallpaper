const API_BASE = "http://127.0.0.1:8765/api";
const HEALTH_INTERVAL_MS = 10000;

const canvas = document.querySelector("#scene");
const ctx = canvas.getContext("2d", { alpha: false });
const characterArt = document.querySelector("#character-art");

const ui = {
  interface: document.querySelector("#interface"),
  connectionLabel: document.querySelector("#connection-label"),
  latency: document.querySelector("#latency"),
  clock: document.querySelector("#clock"),
  stateIndex: document.querySelector("#state-index"),
  stateTitle: document.querySelector("#state-title"),
  stateDetail: document.querySelector("#state-detail"),
  captionState: document.querySelector("#caption-state"),
  captionText: document.querySelector("#caption-text"),
  transcript: document.querySelector("#transcript"),
  transcriptText: document.querySelector("#transcript-text"),
  openaiValue: document.querySelector("#openai-value"),
  openaiMeter: document.querySelector("#openai-meter"),
  voiceValue: document.querySelector("#voice-value"),
  voiceMeter: document.querySelector("#voice-meter"),
  cudaValue: document.querySelector("#cuda-value"),
  talkButton: document.querySelector("#talk-button"),
  talkLabel: document.querySelector("#talk-label"),
  resetButton: document.querySelector("#reset-button"),
  songButton: document.querySelector("#song-button"),
  singAlongButton: document.querySelector("#sing-along-button"),
  memoryClearButton: document.querySelector("#memory-clear-button"),
  toast: document.querySelector("#toast"),
};

const states = {
  connecting: {
    index: "00",
    title: "连接中",
    detail: "正在连接本地对话与语音服务。",
    captionState: "CONNECTING",
    caption: "本地服务连接后即可开始对话。",
    button: "正在连接",
  },
  offline: {
    index: "00",
    title: "离线",
    detail: "本地桥接服务暂时不可用。",
    captionState: "OFFLINE",
    caption: "没有检测到本地服务，请等待服务启动。",
    button: "服务离线",
  },
  standby: {
    index: "01",
    title: "待命",
    detail: "对话与语音服务已就绪。",
    captionState: "STANDBY",
    caption: "我在。",
    button: "开始对话",
  },
  listening: {
    index: "02",
    title: "聆听",
    detail: "语音通道已打开，正在捕捉你的声音。",
    captionState: "LISTENING",
    caption: "我在听。",
    button: "正在聆听",
  },
  thinking: {
    index: "03",
    title: "思考",
    detail: "正在整理上下文并生成回应。",
    captionState: "THINKING",
    caption: "稍等，我正在整理思路。",
    button: "正在思考",
  },
  speaking: {
    index: "04",
    title: "回应",
    detail: "语音与中文字幕正在同步播放。",
    captionState: "SPEAKING",
    caption: "",
    button: "正在说话",
  },
  error: {
    index: "--",
    title: "中断",
    detail: "本次对话没有完成。",
    captionState: "ERROR",
    caption: "连接出现问题，请稍后再试。",
    button: "重新开始",
  },
};

const config = {
  accent: [52, 220, 192],
  showInterface: true,
  showClock: true,
  particles: 0.58,
  parallax: 0.42,
  characterScale: 1,
  audioResponse: true,
};

const steamArt = {
  particles: "assets/kurisu-particles.jpg",
  classic: "assets/kurisu-classic.jpg",
  monitor: "assets/kurisu-monitor.jpg",
};

const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
const audioSpectrum = new Float32Array(64);
let audioLevel = 0;
let dpr = 1;
let width = 0;
let height = 0;
let particles = [];
let currentState = "connecting";
let serviceReady = false;
let busy = false;
let conversationActive = false;
let activeRequest = null;
let activeAudio = null;
let activeAudioUrl = null;
let sessionId = localStorage.getItem("kurisu.session") || null;
let toastTimer = null;
let captionTimer = null;

function rgb(alpha = 1) {
  const [r, g, b] = config.accent;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  seedParticles();
}

function seedParticles() {
  const count = Math.round(30 + 90 * config.particles);
  particles = Array.from({ length: count }, (_, index) => ({
    x: ((index * 71) % 997) / 997,
    y: ((index * 137) % 991) / 991,
    size: 0.4 + ((index * 17) % 19) / 15,
    speed: 0.02 + ((index * 29) % 13) / 430,
    phase: index * 0.87,
  }));
}

function drawScene(time) {
  const background = ctx.createLinearGradient(0, 0, width, height);
  background.addColorStop(0, "#071013");
  background.addColorStop(0.5, "#0a1215");
  background.addColorStop(1, "#151517");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  const horizon = height * 0.61;
  const windowX = width * 0.48 + pointer.x * -9;
  const windowY = height * 0.1 + pointer.y * -5;
  const windowWidth = width * 0.48;
  const windowHeight = height * 0.58;
  const sky = ctx.createLinearGradient(0, windowY, 0, windowY + windowHeight);
  sky.addColorStop(0, "#14252a");
  sky.addColorStop(1, "#253435");
  ctx.fillStyle = "#070d10";
  ctx.fillRect(windowX, windowY, windowWidth, windowHeight);
  ctx.fillStyle = sky;
  ctx.fillRect(windowX + 4, windowY + 4, windowWidth - 8, windowHeight - 8);

  for (let index = 0; index < 17; index += 1) {
    const buildingWidth = windowWidth / 17 + 3;
    const x = windowX + index * (windowWidth / 17);
    const buildingHeight = windowHeight * (0.16 + ((index * 31) % 22) / 100);
    ctx.fillStyle = index % 3 === 0 ? "#10191b" : "#121d1f";
    ctx.fillRect(x, windowY + windowHeight - buildingHeight, buildingWidth, buildingHeight);
  }

  ctx.strokeStyle = "rgba(210, 230, 225, 0.12)";
  ctx.lineWidth = 2;
  ctx.strokeRect(windowX, windowY, windowWidth, windowHeight);
  ctx.beginPath();
  ctx.moveTo(windowX + windowWidth * 0.5, windowY);
  ctx.lineTo(windowX + windowWidth * 0.5, windowY + windowHeight);
  ctx.moveTo(windowX, windowY + windowHeight * 0.58);
  ctx.lineTo(windowX + windowWidth, windowY + windowHeight * 0.58);
  ctx.stroke();

  ctx.fillStyle = "#090f11";
  ctx.fillRect(0, horizon, width, height - horizon);
  ctx.strokeStyle = "rgba(122, 157, 150, 0.09)";
  ctx.lineWidth = 1;
  for (let index = -7; index <= 13; index += 1) {
    ctx.beginPath();
    ctx.moveTo(width * 0.5, horizon);
    ctx.lineTo(width * 0.5 + index * width * 0.12, height);
    ctx.stroke();
  }

  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const particle of particles) {
    const y = ((particle.y - time * particle.speed * 0.00004 + 1) % 1) * height;
    const x = particle.x * width + pointer.x * particle.size * 6;
    const shimmer = 0.22 + 0.2 * Math.sin(time * 0.0015 + particle.phase);
    ctx.fillStyle = rgb(shimmer * config.particles);
    ctx.fillRect(x, y, particle.size, particle.size * 2.8);
  }
  ctx.restore();

  const vignette = ctx.createRadialGradient(width * 0.62, height * 0.43, height * 0.08, width * 0.58, height * 0.48, width * 0.75);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,0.72)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

function render(time) {
  pointer.x += (pointer.targetX - pointer.x) * 0.045;
  pointer.y += (pointer.targetY - pointer.y) * 0.045;
  audioLevel *= 0.92;
  drawScene(time);

  const speakingBoost = currentState === "speaking" ? 0.012 * Math.sin(time * 0.018) : 0;
  const imageScale = config.characterScale * (1 + Math.sin(time * 0.00155) * 0.0035 + speakingBoost);
  characterArt.style.transform = `translate3d(${pointer.x * 14}px, ${pointer.y * 8}px, 0) scale(${imageScale})`;
  requestAnimationFrame(render);
}

function setState(name, overrides = {}) {
  const state = states[name] || states.error;
  currentState = name;
  document.body.dataset.state = name;
  ui.stateIndex.textContent = state.index;
  ui.stateTitle.textContent = overrides.title || state.title;
  ui.stateDetail.textContent = overrides.detail || state.detail;
  clearInterval(captionTimer);
  captionTimer = null;
  ui.captionState.textContent = state.captionState;
  ui.captionText.textContent = overrides.caption ?? state.caption;
  ui.talkLabel.textContent = conversationActive ? "结束对话" : overrides.button || state.button;
  updateControls();
}

function revealCaption(text, durationSeconds = 0) {
  clearInterval(captionTimer);
  const characters = Array.from(String(text || ""));
  if (!characters.length) {
    ui.captionText.textContent = "";
    return;
  }

  const durationMs = Math.max(650, durationSeconds * 1000 - 350);
  const intervalMs = Math.max(24, Math.min(72, durationMs / characters.length));
  let visible = 0;
  ui.captionText.textContent = "";
  captionTimer = setInterval(() => {
    visible += 1;
    ui.captionText.textContent = characters.slice(0, visible).join("");
    if (visible >= characters.length) {
      clearInterval(captionTimer);
      captionTimer = null;
    }
  }, intervalMs);
}

function setMood(mood) {
  const allowed = new Set(["calm", "warm", "sulky", "hurt"]);
  document.body.dataset.mood = allowed.has(mood) ? mood : "calm";
}

function updateControls() {
  ui.talkButton.disabled = !serviceReady || (busy && !conversationActive);
  ui.talkButton.setAttribute("aria-pressed", String(conversationActive));
  ui.talkButton.classList.toggle("is-active", conversationActive);
  ui.resetButton.disabled = busy || !serviceReady;
  ui.songButton.disabled = busy || !serviceReady || conversationActive;
  ui.singAlongButton.disabled = busy || !serviceReady || conversationActive;
  ui.memoryClearButton.disabled = busy || !serviceReady;
}

function updateHealthUi(health, latency) {
  const providerConfigured = health.provider_configured ?? health.openai_configured;
  serviceReady = health.status === "ok" && providerConfigured && health.tts_ready;
  document.body.dataset.connected = "true";
  ui.connectionLabel.textContent = serviceReady ? "本地服务在线" : "配置未完成";
  ui.latency.textContent = `${Math.round(latency)} ms`;
  setMood(String(health.companion_mood || "calm"));

  const values = [
    [ui.openaiValue, ui.openaiMeter, providerConfigured],
    [ui.voiceValue, ui.voiceMeter, health.tts_ready],
  ];
  for (const [label, meter, ready] of values) {
    label.textContent = ready ? "READY" : "WAITING";
    label.classList.toggle("is-offline", !ready);
    meter.style.width = ready ? "100%" : "8%";
  }
  ui.cudaValue.textContent = health.cuda ? "ACTIVE" : "CPU";
  ui.cudaValue.classList.toggle("is-offline", !health.cuda);

  if (!busy) {
    if (serviceReady) {
      setState("standby");
    } else {
      const missing = !providerConfigured ? "Qwen 尚未配置。" : "语音模型仍在加载。";
      setState("offline", { caption: missing, button: "等待配置" });
    }
  } else {
    updateControls();
  }
}

function setOffline() {
  serviceReady = false;
  document.body.dataset.connected = "false";
  ui.connectionLabel.textContent = "本地服务离线";
  ui.latency.textContent = "-- ms";
  for (const element of [ui.openaiValue, ui.voiceValue, ui.cudaValue]) {
    element.textContent = "OFFLINE";
    element.classList.add("is-offline");
  }
  ui.openaiMeter.style.width = "8%";
  ui.voiceMeter.style.width = "8%";
  if (!busy) setState("offline");
}

async function api(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  if (!response.ok) {
    let message = `请求失败 (${response.status})`;
    try {
      const body = await response.json();
      message = body.detail || body.error || body.message || message;
    } catch {
      // Keep the status-based message when the response is not JSON.
    }
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function checkHealth() {
  const started = performance.now();
  try {
    const health = await api("/health", { method: "GET" });
    updateHealthUi(health, performance.now() - started);
  } catch {
    setOffline();
  }
}

function showToast(message) {
  clearTimeout(toastTimer);
  ui.toast.textContent = message;
  ui.toast.hidden = false;
  toastTimer = setTimeout(() => {
    ui.toast.hidden = true;
  }, 5000);
}

function stopAudio() {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.src = "";
    activeAudio = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
}

function normalizeAudioUrl(url) {
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/api/")) return `http://127.0.0.1:8765${url}`;
  return `${API_BASE}/${url.replace(/^\/+/, "")}`;
}

async function playReply(url, subtitle, signal, mode = "speech") {
  stopAudio();
  const response = await fetch(normalizeAudioUrl(url), { signal });
  if (!response.ok) throw new Error(`语音加载失败 (${response.status})`);
  const blob = await response.blob();
  activeAudioUrl = URL.createObjectURL(blob);
  activeAudio = new Audio(activeAudioUrl);
  const replyAudio = activeAudio;
  let finishPlayback;
  let failPlayback;
  let abortPlayback;

  const playbackFinished = new Promise((resolve, reject) => {
    finishPlayback = () => resolve();
    failPlayback = () => reject(new Error("语音播放失败"));
    abortPlayback = () => reject(new DOMException("对话已停止", "AbortError"));
    replyAudio.addEventListener("ended", finishPlayback, { once: true });
    replyAudio.addEventListener("error", failPlayback, { once: true });
    signal?.addEventListener("abort", abortPlayback, { once: true });
  });

  try {
    if (signal?.aborted) throw new DOMException("对话已停止", "AbortError");
    await activeAudio.play();
    setState("speaking", { caption: "" });
    document.body.dataset.performance = mode === "speech" ? "speech" : "singing";
    if (mode === "singing") ui.captionState.textContent = "SINGING";
    if (mode === "sing_along") ui.captionState.textContent = "FOLLOWING";
    revealCaption(subtitle, Number(replyAudio.duration) || 0);
    await playbackFinished;
  } finally {
    clearInterval(captionTimer);
    captionTimer = null;
    if (subtitle) ui.captionText.textContent = subtitle;
    delete document.body.dataset.performance;
    replyAudio.removeEventListener("ended", finishPlayback);
    replyAudio.removeEventListener("error", failPlayback);
    signal?.removeEventListener("abort", abortPlayback);
    stopAudio();
  }
  if (conversationActive) setState("listening", { caption: "我在听。" });
}

async function startConversation() {
  if (busy || !serviceReady) return;
  conversationActive = true;
  busy = true;
  activeRequest = new AbortController();
  ui.toast.hidden = true;
  ui.transcript.hidden = true;
  updateControls();

  try {
    while (conversationActive) {
      try {
        setState("listening");
        const heard = await api("/listen", {
          method: "POST",
          body: JSON.stringify({ max_seconds: 30, silence_seconds: 0.45 }),
          signal: activeRequest.signal,
        });
        if (!conversationActive) break;

        const transcript = String(heard.transcript || "").trim();
        if (!transcript) continue;

        ui.transcriptText.textContent = transcript;
        ui.transcript.hidden = false;
        setState("thinking");

        const reply = await api("/respond", {
          method: "POST",
          body: JSON.stringify({ text: transcript, ...(sessionId ? { session_id: sessionId } : {}) }),
          signal: activeRequest.signal,
        });
        if (!conversationActive) break;

        sessionId = reply.session_id || sessionId;
        if (sessionId) localStorage.setItem("kurisu.session", sessionId);
        setMood(String(reply.mood || "calm"));

        const subtitle = String(reply.subtitle || reply.reply || "").trim();
        await playReply(reply.audio_url, subtitle, activeRequest.signal, reply.mode);
      } catch (error) {
        if (error.name === "AbortError") throw error;
        if (error.status === 422 && conversationActive) {
          setState("listening", { caption: "我没有听清，你可以继续说。" });
          continue;
        }
        throw error;
      }
    }
  } catch (error) {
    if (error.name !== "AbortError") {
      conversationActive = false;
      const message = error instanceof TypeError ? "无法连接本地服务。" : error.message;
      setState("error", { caption: message });
      showToast(message);
      await checkHealth();
    }
  } finally {
    conversationActive = false;
    busy = false;
    activeRequest = null;
    if (serviceReady && currentState !== "error") setState("standby", { caption: "对话已结束。" });
    updateControls();
  }
}

async function requestSong() {
  if (busy || !serviceReady || conversationActive) return;
  busy = true;
  const controller = new AbortController();
  updateControls();
  ui.transcript.hidden = true;
  setState("thinking", { caption: "嗯？突然让我唱歌……只唱几句哦。" });

  try {
    const reply = await api("/respond", {
      method: "POST",
      body: JSON.stringify({
        text: "请唱几句轻柔的原创日语短歌。",
        ...(sessionId ? { session_id: sessionId } : {}),
      }),
      signal: controller.signal,
    });
    sessionId = reply.session_id || sessionId;
    if (sessionId) localStorage.setItem("kurisu.session", sessionId);
    setMood(String(reply.mood || "calm"));
    const subtitle = String(reply.subtitle || reply.reply || "").trim();
    await playReply(reply.audio_url, subtitle, controller.signal, "singing");
    setState("standby", { caption: subtitle });
  } catch (error) {
    const message = error instanceof TypeError ? "无法连接本地服务。" : error.message;
    setState("error", { caption: message });
    showToast(message);
  } finally {
    busy = false;
    updateControls();
  }
}

async function startSingAlong() {
  if (busy || !serviceReady || conversationActive) return;
  busy = true;
  const controller = new AbortController();
  updateControls();
  ui.transcript.hidden = true;
  setState("listening", { caption: "你先唱，我会跟着。" });

  try {
    const reply = await api("/sing-along", {
      method: "POST",
      body: JSON.stringify({ max_seconds: 15, silence_seconds: 1.2 }),
      signal: controller.signal,
    });
    const transcript = String(reply.transcript || "").trim();
    ui.transcriptText.textContent = transcript;
    ui.transcript.hidden = !transcript;
    setState("thinking", { caption: "等一下，我记住旋律了。" });
    const subtitle = String(reply.subtitle || reply.reply || transcript).trim();
    await playReply(reply.audio_url, subtitle, controller.signal, "sing_along");
    setState("standby", { caption: subtitle });
  } catch (error) {
    const message = error instanceof TypeError ? "无法连接本地服务。" : error.message;
    setState("error", { caption: message });
    showToast(message);
  } finally {
    busy = false;
    updateControls();
  }
}

async function stopConversation() {
  if (!conversationActive) return;
  conversationActive = false;
  activeRequest?.abort();
  stopAudio();
  setState("standby", { caption: "对话已结束。" });
  try {
    await api("/stop", { method: "POST", body: "{}" });
  } catch {
    // The local request may already have stopped with the aborted connection.
  }
}

function toggleConversation() {
  if (conversationActive) {
    void stopConversation();
  } else {
    void startConversation();
  }
}

async function resetConversation() {
  activeRequest?.abort();
  stopAudio();
  busy = true;
  updateControls();
  try {
    const result = await api("/reset", {
      method: "POST",
      body: JSON.stringify(sessionId ? { session_id: sessionId } : {}),
    });
    sessionId = result.session_id || null;
    if (sessionId) localStorage.setItem("kurisu.session", sessionId);
    else localStorage.removeItem("kurisu.session");
    ui.transcript.hidden = true;
    setState("standby", { caption: "新的对话已经开始。" });
  } catch (error) {
    const message = error instanceof TypeError ? "无法连接本地服务。" : error.message;
    setState("error", { caption: message });
    showToast(message);
  } finally {
    busy = false;
    updateControls();
  }
}

async function clearLongTermMemory() {
  if (busy || !serviceReady) return;
  const confirmed = window.confirm("确定要清除所有本地长期记忆和历史对话吗？此操作无法撤销。");
  if (!confirmed) return;

  busy = true;
  updateControls();
  try {
    await api("/memory/clear", { method: "POST", body: "{}" });
    const result = await api("/reset", {
      method: "POST",
      body: JSON.stringify(sessionId ? { session_id: sessionId } : {}),
    });
    sessionId = result.session_id || null;
    if (sessionId) localStorage.setItem("kurisu.session", sessionId);
    else localStorage.removeItem("kurisu.session");
    ui.transcript.hidden = true;
    setState("standby", { caption: "长期记忆已经清除。" });
  } catch (error) {
    const message = error instanceof TypeError ? "无法连接本地服务。" : error.message;
    setState("error", { caption: message });
    showToast(message);
  } finally {
    busy = false;
    updateControls();
  }
}

function updateClock() {
  ui.clock.textContent = new Date().toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

window.addEventListener("resize", resize);
window.addEventListener("pointermove", (event) => {
  pointer.targetX = ((event.clientX / width) * 2 - 1) * config.parallax;
  pointer.targetY = ((event.clientY / height) * 2 - 1) * config.parallax;
});
window.addEventListener("keydown", (event) => {
  if (event.code === "Space" && !event.repeat) {
    event.preventDefault();
    toggleConversation();
  }
  if (event.key.toLowerCase() === "h") {
    config.showInterface = !config.showInterface;
    ui.interface.classList.toggle("is-hidden", !config.showInterface);
  }
});

ui.talkButton.addEventListener("click", toggleConversation);
ui.resetButton.addEventListener("click", resetConversation);
ui.songButton.addEventListener("click", requestSong);
ui.singAlongButton.addEventListener("click", startSingAlong);
ui.memoryClearButton.addEventListener("click", clearLongTermMemory);

window.addEventListener("beforeunload", () => {
  if (!conversationActive) return;
  conversationActive = false;
  activeRequest?.abort();
  fetch(`${API_BASE}/stop`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
    keepalive: true,
  }).catch(() => {});
});

window.wallpaperPropertyListener = {
  applyUserProperties(properties) {
    if (properties.schemecolor) {
      const values = properties.schemecolor.value.split(" ").map(Number);
      config.accent = values.map((value) => Math.round(value * 255));
      document.documentElement.style.setProperty("--accent", `rgb(${config.accent.join(",")})`);
      document.documentElement.style.setProperty("--accent-rgb", config.accent.join(","));
    }
    if (properties.steamart && steamArt[properties.steamart.value]) {
      characterArt.src = steamArt[properties.steamart.value];
    }
    if (properties.showinterface) {
      config.showInterface = properties.showinterface.value;
      ui.interface.classList.toggle("is-hidden", !config.showInterface);
    }
    if (properties.showclock) {
      config.showClock = properties.showclock.value;
      ui.clock.style.display = config.showClock ? "inline" : "none";
    }
    if (properties.particles) {
      config.particles = properties.particles.value / 100;
      seedParticles();
    }
    if (properties.parallax) config.parallax = properties.parallax.value / 100;
    if (properties.characterscale) config.characterScale = properties.characterscale.value / 100;
    if (properties.audioresponse) config.audioResponse = properties.audioresponse.value;
  },
};

if (typeof window.wallpaperRegisterAudioListener === "function") {
  window.wallpaperRegisterAudioListener((data) => {
    let sum = 0;
    const length = Math.min(audioSpectrum.length, data.length);
    for (let index = 0; index < length; index += 1) {
      const value = Math.max(0, Number(data[index]) || 0);
      audioSpectrum[index] += (value - audioSpectrum[index]) * 0.38;
      sum += value;
    }
    audioLevel = Math.max(audioLevel, sum / Math.max(1, length));
  });
}

resize();
setState("connecting");
updateClock();
checkHealth();
setInterval(updateClock, 1000);
setInterval(checkHealth, HEALTH_INTERVAL_MS);
requestAnimationFrame(render);
