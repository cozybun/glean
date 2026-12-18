(() => {
  const VOLUME_STEPS = [0, 0.33, 0.67];
  const VOLUME_ICONS = ["🔇", "🔉", "🔊"];
  const VOLUME_LABELS = ["0", "33", "67"];

  const mainMusicPlaylist = [
    { title: "Dreamcore Tone", src: "audio/1 Dreamcore Tone.wav" },
    { title: "Dreamcore Ice Cream", src: "audio/2 Dreamcore Ice Cream.wav" },
    { title: "Dreamcore Lost", src: "audio/3 Dreamcore Lost.wav" },
    { title: "Dreamcore Oddity", src: "audio/4 Dreamcore Oddity.wav" },
    { title: "Dreamcore Tone 2", src: "audio/5 Dreamcore Tone 2.wav" },
    { title: "Dreamcore Purgatory", src: "audio/6 Dreamcore Purgatory.wav" },
    { title: "Dreamcore Winter", src: "audio/7 Dreamcore Winter.wav" },
    { title: "Dreamcore Fragments", src: "audio/8 Dreamcore Fragments.wav" },

    { title: "Dreamcore Nostalgia", src: "audio/1 Dreamcore Nostalgia.wav" },
    { title: "Dreamcore Carousel", src: "audio/2 Dreamcore Carousel.wav" },
    { title: "Broken Dreamcore Fragment", src: "audio/3 Broken Dreamcore Fragment.wav" },
    { title: "Rewind the Dream", src: "audio/4 Rewind the Dream.wav" },
    { title: "Home Sweet Home", src: "audio/5 Home Sweet Home.wav" },
    { title: "Dreaming Night and Day", src: "audio/6 Dreaming Night and Day.wav" },
    { title: "Dreamcore Dome", src: "audio/7 Dreamcore Dome.wav" },

    { title: "Dreamcore Island", src: "audio/1 Dreamcore Island.wav" },
    { title: "Alone in the Dream Again", src: "audio/2 Alone in the Dream Again.wav" },
    { title: "Dreamcore Galaxy", src: "audio/3 Dreamcore Galaxy.wav" },
    { title: "Dreamcore Radio", src: "audio/4 Dreamcore Radio.wav" },
    { title: "Dreamcore Waffles", src: "audio/5 Dreamcore Waffles.wav" },
    { title: "Sad Dream", src: "audio/6 Sad Dream.wav" },
    { title: "Dark Dreamcore Galaxy", src: "audio/7 Dark Dreamcore Galaxy.wav" },
    { title: "Dreamcore Memories", src: "audio/8 Dreamcore Memories.wav" },

    { title: "Dream Dial 99", src: "audio/1 Dream Dial 99.wav" },
    { title: "Lucid Dreamcore Gold.wav", src: "audio/2 Lucid Dreamcore Gold.wav" },
    { title: "Dream Ache FM", src: "audio/3 Dream Ache FM.wav" },
    { title: "Dream System Revival", src: "audio/4 Dream System Revival.wav" },
    { title: "Dreams on Demand", src: "audio/5 Dreams on Demand.wav" },
    { title: "Dreamline Express", src: "audio/6 Dreamline Express.wav", gain: 0.5 },
    { title: "Dreamstate 2000", src: "audio/7 Dreamstate 2000.wav" },
    { title: "Dream Damage Deluxe", src: "audio/8 Dream Damage Deluxe.wav" },
  ]

  const minigamesMusicPlaylist = [
    { title: "Emerald Canopy", src: "audio/1_emerald_canopy.flac" },
    { title: "Frostbound Echoes", src: "audio/2_frostbound_echoes.flac" },
    { title: "Celestial Radiance", src: "audio/6_celestial_radiance.flac" }
  ];

  const isMinigame = /(?:^|\/)set(?:\.html)?\/?$/i.test(
    window.location.pathname
  );
  
  const musicPlaylist = isMinigame
    ? minigamesMusicPlaylist
    : mainMusicPlaylist;
  
  const MUSIC_KEY = isMinigame
    ? "glean-music-minigames-v2"
    : "glean-music-main-v1";

  const SCORE_LOOPS = {
    good: [
      "audio/elgar_salut_casan_salvador.mp3",
      "audio/massenet_meditation_spalding.mp3"
    ],
    bad: [
      "audio/chopin_prelude_opus28n4_ivan_ilić.ogg",
      "audio/gluck_melodie_jan_kubelik.mp3"
    ]
  };

  const audio = document.getElementById("bgMusic");
  const toggleBtn = document.getElementById("musicToggle");
  const status = document.getElementById("musicStatus");

  if (!audio) return;
  audio.preload = "none";
  audio.loop = false;
  audio.defaultPlaybackRate = 0.8;
  audio.playbackRate = 0.8;
  audio.preservesPitch = true;

  const safeReadStorage = () => {
    try {
      return JSON.parse(localStorage.getItem(MUSIC_KEY)) || {};
    } catch {
      return {};
    }
  };
  const saved = safeReadStorage();
  const clampIndex = (i) => ((i % musicPlaylist.length) + musicPlaylist.length) % musicPlaylist.length;

  let trackIndex = Number.isInteger(saved.trackIndex) ? saved.trackIndex : 0;
  let ambientTime = Number.isFinite(saved.time)
    ? Math.max(0, saved.time)
    : 0;
  const savedSessionVolume = Number(sessionStorage.getItem("glean-music-volume"));
  
  let volumeStep =  // muted if no session preference
    Number.isInteger(savedSessionVolume) &&
    savedSessionVolume >= 0 &&
    savedSessionVolume < VOLUME_STEPS.length
      ? savedSessionVolume
      : 0;

  let hasUserGesture = false;
  let scoreMode = null;
  let scoreTrackIndex = 0;

  const resetAudio = () => {
    audio.pause();
  
    if (audio.hasAttribute("src")) {
      audio.removeAttribute("src");
      audio.load();
    }
  };
  
  const setTrack = (i, restoreProgress = false) => {
    resetAudio();
  
    scoreMode = null;
    trackIndex = clampIndex(i);
  
    if (!restoreProgress) {
      ambientTime = 0;
    }
  };
  
  const setScoreTrack = () => {
    resetAudio();
  };

  const startScoreLoop = (mode) => {
    if (!SCORE_LOOPS[mode]) return;
    saveState();
    scoreMode = mode;
    scoreTrackIndex = 0;
    setScoreTrack();
    hasUserGesture = true;
    if (isMusicEnabled()) tryPlay();
  };

  const applyVolume = () => {
    const vol = VOLUME_STEPS[volumeStep];
    const gain = scoreMode
      ? 1
      : (musicPlaylist[trackIndex]?.gain ?? 1);
  
    audio.volume = vol * gain * (scoreMode ? 1 : 0.5);
    audio.muted = vol === 0;
  };

  const isMusicEnabled = () => volumeStep > 0;
  const saveState = () => {
    try {
      sessionStorage.setItem("glean-music-volume", String(volumeStep));
  
      if (!scoreMode && audio.hasAttribute("src") && audio.readyState >= 1) {
        ambientTime = Number.isFinite(audio.currentTime)
          ? audio.currentTime
          : ambientTime;
      }
  
      localStorage.setItem(
        MUSIC_KEY,
        JSON.stringify({
          trackIndex,
          time: ambientTime
        })
      );
    } catch {}
  };

  const updateUi = () => {
    if (!toggleBtn) return;
    const vol = VOLUME_STEPS[volumeStep];
    toggleBtn.textContent = VOLUME_ICONS[volumeStep];
    toggleBtn.setAttribute("aria-pressed", String(isMusicEnabled()));
    toggleBtn.setAttribute("aria-label", `Music volume: ${VOLUME_LABELS[volumeStep]}`);
    toggleBtn.title = `Volume ${VOLUME_LABELS[volumeStep]}`;
    toggleBtn.setAttribute("aria-label", `Volume ${VOLUME_LABELS[volumeStep]}%`);

    if (status) status.textContent = isMusicEnabled()
      ? `Playing: ${trackIndex + 1} (${VOLUME_LABELS[volumeStep]})`
      : "Music Off";
  };

  const tryPlay = async () => {
    if (!isMusicEnabled() || !hasUserGesture) return;
  
    try {
      const src = scoreMode
        ? SCORE_LOOPS[scoreMode]?.[scoreTrackIndex]
        : musicPlaylist[trackIndex]?.src;
  
      if (!src) return;
  
      if (audio.getAttribute("src") !== src) {
        audio.src = src;
        applyVolume();
        audio.load();
        audio.playbackRate = audio.defaultPlaybackRate;
  
        if (!scoreMode && ambientTime > 0) {
          audio.currentTime = ambientTime;
        }
      }
  
      await audio.play();
  
      if (status) status.textContent = "Playing";
  
    } catch (err) {
      if (err.name === "AbortError") return;
  
      console.error("Playback failed:", err);
      volumeStep = 0;
      applyVolume();
      updateUi();
  
      if (status) status.textContent = "Tap again to enable";
  
      saveState();
    }
  };

  const cycleVolume = () => {
    volumeStep = (volumeStep + 1) % VOLUME_STEPS.length;
    applyVolume();
    updateUi();

    if (isMusicEnabled()) {
      hasUserGesture = true;
      tryPlay();
    } else {
      audio.pause();
      if (status) status.textContent = "Music Off";
    }

    saveState();
  };

  const onFirstGesture = () => {
    if (!hasUserGesture) {
      hasUserGesture = true;
      if (isMusicEnabled()) tryPlay();
    }
  };

  setTrack(trackIndex, true);
  applyVolume();
  updateUi();

  audio.addEventListener("ended", () => {
    if (scoreMode) {
      const list = SCORE_LOOPS[scoreMode];
      if (list && list.length) {
        scoreTrackIndex = (scoreTrackIndex + 1) % list.length;
        setScoreTrack();
        tryPlay();
        return;
      }
      scoreMode = null;
    }

    setTrack(trackIndex + 1, false);
    saveState();
    tryPlay();
  });

  audio.addEventListener("timeupdate", saveState);

  if (toggleBtn) {
    toggleBtn.addEventListener("click", cycleVolume);
    toggleBtn.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        cycleVolume();
      }
    });
  }

  window.playGoodScoreMusic = () => startScoreLoop("good");
  window.playBadScoreMusic = () => startScoreLoop("bad");
  window.stopScoreMusicLoop = () => {
    if (scoreMode) {
      setTrack(trackIndex, true);
    }
  };
  
  window.playMusic = () => {
    hasUserGesture = true;
  
    if (scoreMode) {
      setTrack(trackIndex, true);
    }
  
    if (isMusicEnabled()) tryPlay();
  };
  window.playMusicPlaylist = (state = "ambient") => {
    if (state === "good") {
      window.playGoodScoreMusic();
    } else if (state === "bad") {
      window.playBadScoreMusic();
    } else {
      window.playMusic();
    }
  };
  window.playMusicGood = window.playGoodScoreMusic;
  window.playMusicBad = window.playBadScoreMusic;
  window.cycleVolume = cycleVolume;

  document.addEventListener("pointerdown", onFirstGesture, { once: true, capture: true });
  document.addEventListener("keydown", onFirstGesture, { once: true, capture: true });
  window.addEventListener("beforeunload", saveState);
})();
