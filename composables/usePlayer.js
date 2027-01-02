// One player for the whole site, so starting a station stops the last one
let audio, hls;
let turn = 0;

export const usePlayer = () => {
  const playing = useState("player", () => ({ url: "", state: "stopped" }));

  const stop = () => {
    turn++;
    if (hls) { hls.destroy(); hls = undefined; }
    if (audio) { audio.pause(); audio.removeAttribute("src"); audio.load(); }
    playing.value = { url: "", state: "stopped" };
  };

  const play = async (url) => {
    stop();
    const mine = turn;
    const set = (state) => { if (mine === turn) playing.value = { url, state }; };
    set("loading");
    audio = new Audio();
    audio.addEventListener("playing", () => set("playing"));
    audio.addEventListener("waiting", () => set("loading"));
    audio.addEventListener("error", () => set("failed"));
    try {
      const isHls = /\.m3u8($|\?)/i.test(url);
      if (isHls && !audio.canPlayType("application/vnd.apple.mpegurl")) {
        const { default: Hls } = await import("hls.js");
        if (mine !== turn) return;
        hls = new Hls();
        hls.on(Hls.Events.ERROR, (_, data) => { if (data.fatal) set("failed"); });
        hls.loadSource(url);
        hls.attachMedia(audio);
      } else {
        audio.src = url;
      }
      await audio.play();
    } catch (error) {
      // stopping a station before it starts also ends up here
      if (error?.name !== "AbortError") set("failed");
    }
  };

  const toggle = (url) => (playing.value.url === url && playing.value.state !== "failed" ? stop() : play(url));

  return { playing, toggle, stop };
};
