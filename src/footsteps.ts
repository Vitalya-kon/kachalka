const url = `${import.meta.env.BASE_URL}audio/417291__benzix2__steps.wav`;
// Starts just before individual impacts in the original recording.
const stepOffsets = [0.116, 0.522, 0.959, 1.375, 1.783, 2.209, 2.625, 3.025];
const stepDuration = 0.22;

export function createFootsteps() {
  const recording = fetch(url).then(response => response.ok ? response.arrayBuffer() : undefined)
    .catch(() => undefined);
  let context: AudioContext | undefined;
  let buffer: AudioBuffer | undefined;
  let nextStep = 0;

  function unlock() {
    if (!window.AudioContext) return;
    if (!context) {
      const audio = new AudioContext();
      context = audio;
      void recording.then(async bytes => {
        if (bytes) buffer = await audio.decodeAudioData(bytes);
      }).catch(() => {});
    }
    if (context.state !== 'running') void context.resume().catch(() => {});
  }

  function play() {
    if (!buffer || context?.state !== 'running' || document.hidden) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    const time = context.currentTime;
    source.buffer = buffer;
    gain.gain.setValueAtTime(0.55, time);
    gain.gain.setValueAtTime(0.55, time + stepDuration - 0.04);
    gain.gain.linearRampToValueAtTime(0, time + stepDuration);
    source.connect(gain).connect(context.destination);
    source.start(time, stepOffsets[nextStep], stepDuration);
    nextStep = (nextStep + 1) % stepOffsets.length;
  }

  return { unlock, play };
}
