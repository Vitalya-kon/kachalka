const tracks = [
  'dubstep-1.mp3',
  '349050__headphonesvocal__dubstep-loop-1-brand-new-day.wav',
  'skrillex-amp-isoxo-fuze.mp3',
  'skrillex-feat.-moody-good-amp-nakeesha-move-ting.mp3',
];

export function mountBackgroundMusic(container: HTMLElement, canvas: HTMLCanvasElement) {
  const music = new Audio();
  music.volume = 0.13;
  let trackIndex = 0;

  function loadTrack() {
    music.src = `${import.meta.env.BASE_URL}audio/music/${tracks[trackIndex]}`;
  }

  function play() {
    if (!document.hidden && music.paused) void music.play().catch(() => {});
  }

  function start() {
    if (!music.src) loadTrack();
    play();
  }

  music.addEventListener('ended', () => {
    trackIndex = (trackIndex + 1) % tracks.length;
    loadTrack();
    play();
  });
  container.addEventListener('click', start);
  canvas.addEventListener('keydown', event => {
    if (!event.repeat && !event.metaKey && !event.ctrlKey && !event.altKey) start();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) music.pause();
    else if (music.src) play();
  });
}
