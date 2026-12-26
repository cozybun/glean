(() => {
  const VOLUME_STEPS = [0, 0.33, 0.67];
  const VOLUME_ICONS = ["🔇", "🔉", "🔊"];
  const VOLUME_LABELS = ["0", "33", "67"];

  const mainMusicPlaylist = [
    // Sea of Stars & Sea of Stars 2
    { title: "Meteorites", src: "audio/Meteorites.mp3" },
    { title: "Wishes", src: "audio/Wishes.mp3" },
    { title: "Take Me With You", src: "audio/Take Me With You.mp3" },
    { title: "Sea of Stars", src: "audio/Sea of Stars.mp3" },
    { title: "Aether", src: "audio/Aether.mp3" },
    { title: "Supernova", src: "audio/Supernova.mp3" },
    { title: "Stars Collide", src: "audio/Stars Collide.mp3" },
    { title: "Out of the Blue", src: "audio/Out of the Blue.mp3" },
    { title: "Timeless", src: "audio/Timeless.mp3" },
    { title: "Deja Vu", src: "audio/Deja Vu.mp3" },

    { title: "Oddity", src: "audio/Oddity.mp3" },
    { title: "Luminous", src: "audio/Luminous.mp3" },
    { title: "Once in a Lifetime", src: "audio/Once in a Lifetime.mp3" },
    { title: "Glowing Tides", src: "audio/Glowing Tides.mp3" },
    { title: "Elevated", src: "audio/Elevated.mp3" },
    { title: "Distant Ships", src: "audio/Distant Ships.mp3" },
    { title: "Celestial Sands", src: "audio/Celestial Sands.mp3" },
    { title: "Nightfall", src: "audio/Nightfall.mp3" },
    { title: "Magical Moments", src: "audio/Magical Moments.mp3" },
    { title: "Starlit Beach", src: "audio/Starlit Beach.mp3" },
    { title: "Satellite", src: "audio/Satellite.mp3" },
    { title: "Fallen", src: "audio/Fallen.mp3" },
    { title: "Constellations", src: "audio/Constellations.mp3" },

    // Multiverse & Multiverse 2
    { title: "Starseed", src: "audio/Starseed.mp3" },
    { title: "Creation", src: "audio/Creation.mp3" },
    { title: "Otherworldly", src: "audio/Otherworldly.mp3" },
    { title: "Fourth Dimension", src: "audio/Fourth Dimension.mp3" },
    { title: "Rift in Time", src: "audio/Rift in Time.mp3" },
    { title: "Stasis", src: "audio/Stasis.mp3" },
    { title: "Exhale", src: "audio/Exhale.mp3" },
    { title: "Planetary Alignment", src: "audio/Planetary Alignment.mp3" },
    { title: "Cosmic Echoes", src: "audio/Cosmic Echoes.mp3" },
    { title: "UFO", src: "audio/UFO.mp3" },

    { title: "Awakenings", src: "audio/Awakenings.mp3" },
    { title: "Ethereal", src: "audio/Ethereal.mp3" },
    { title: "Transformation", src: "audio/Transformation.mp3" },
    { title: "Egress", src: "audio/Egress.mp3" },
    { title: "Refractions", src: "audio/Refractions.mp3" },
    { title: "Nexus", src: "audio/Nexus.mp3" },
    { title: "Rewind", src: "audio/Rewind.mp3" },
    { title: "Unreality", src: "audio/Unreality.mp3" },
    { title: "Upside Down", src: "audio/Upside Down.mp3" },
    { title: "In Between", src: "audio/In Between.mp3" },
    { title: "Paradox", src: "audio/Paradox.mp3" },
    { title: "Convergence", src: "audio/Convergence.mp3" },
    { title: "Intertwined", src: "audio/Intertwined.mp3" }
    ]

  const minigamesMusicPlaylist = [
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

  const isMinigame = /(?:^|\/)(set|bunsweeper|ptp)(?:\.html)?\/?$/i.test(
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
  audio.defaultPlaybackRate = isMinigame ? 0.8 : 1.0;
  audio.playbackRate = audio.defaultPlaybackRate;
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
  let audioContext = null;
  let bassEQ = null;
  let midEQ = null;
  let trebleEQ = null;
  
  const prepareEQ = async () => {
    if (isMinigame) return;
  
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;
  
    if (!AudioContextClass) return;
  
    if (!audioContext) {
      audioContext = new AudioContextClass();
  
      const source = audioContext.createMediaElementSource(audio);
  
      bassEQ = audioContext.createBiquadFilter();
      bassEQ.type = "lowshelf";
      bassEQ.frequency.value = 150;
  
      midEQ = audioContext.createBiquadFilter();
      midEQ.type = "peaking";
      midEQ.frequency.value = 250;
      midEQ.Q.value = 1;
  
      trebleEQ = audioContext.createBiquadFilter();
      trebleEQ.type = "highshelf";
      trebleEQ.frequency.value = 5000;
  
      source.connect(bassEQ);
      bassEQ.connect(midEQ);
      midEQ.connect(trebleEQ);
      trebleEQ.connect(audioContext.destination);
    }
  
    const useEQ = !scoreMode;
    bassEQ.gain.value = useEQ ? -15 : 0;
    midEQ.gain.value = useEQ ? -3 : 0;
    trebleEQ.gain.value = useEQ ? -8 : 0;
  
    if (audioContext.state === "suspended") {
      await audioContext.resume();
    }
  };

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
  
    audio.volume = vol * gain * 0.5;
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

  let playbackAttempt = 0;

  const tryPlay = async () => {
    if (!isMusicEnabled() || !hasUserGesture) return;

    const attempt = ++playbackAttempt;
    const maxAttempts = scoreMode
      ? SCORE_LOOPS[scoreMode].length
      : musicPlaylist.length;

    for (let i = 0; i < maxAttempts; i++) {
      if (attempt !== playbackAttempt || !isMusicEnabled()) return;

      const src = scoreMode
        ? SCORE_LOOPS[scoreMode]?.[scoreTrackIndex]
        : musicPlaylist[trackIndex]?.src;

      const title = scoreMode
        ? src
        : musicPlaylist[trackIndex]?.title;

      try {
        if (!src) {
          throw new DOMException("Missing track", "NotSupportedError");
        }

        if (audio.getAttribute("src") !== src) {
          audio.src = src;
          applyVolume();
          audio.load();

          const speed = !scoreMode && isMinigame ? 0.8 : 1.0;
          audio.defaultPlaybackRate = speed;
          audio.playbackRate = speed;

          if (!scoreMode && ambientTime > 0) {
            audio.currentTime = ambientTime;
          }
        }

        await Promise.all([
          prepareEQ(),
          audio.play()
        ]);

        if (attempt !== playbackAttempt || !isMusicEnabled()) return;

        if (status) status.textContent = "Playing";
        saveState();
        return;

      } catch (err) {
        if (attempt !== playbackAttempt || !isMusicEnabled()) return;
        if (err.name === "AbortError") return;

        console.warn("Playback failed:", title, src, err);

        if (err.name === "NotAllowedError") {
          if (status) status.textContent = "Tap again to enable";
          return;
        }

        const mediaError = audio.error;

        if (
          err.name !== "NotSupportedError" &&
          ![2, 3, 4].includes(mediaError?.code)
        ) {
          if (status) status.textContent = "Playback unavailable";
          return;
        }

        console.warn("Skipping unavailable track:", title);

        if (scoreMode) {
          const list = SCORE_LOOPS[scoreMode];
          scoreTrackIndex = (scoreTrackIndex + 1) % list.length;
          setScoreTrack();
        } else {
          setTrack(trackIndex + 1, false);
        }

        saveState();
      }
    }

    if (status) status.textContent = "No playable tracks found";
    console.error("All tracks in the playlist failed.");
  };

  const cycleVolume = () => {
    volumeStep = (volumeStep + 1) % VOLUME_STEPS.length;
    applyVolume();
    updateUi();

    if (isMusicEnabled()) {
      hasUserGesture = true;
      tryPlay();
    } else {
      playbackAttempt++;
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
