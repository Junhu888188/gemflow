(() => {
  'use strict';
  const Audio = window.AudioContext || window.webkitAudioContext;
  let context, active, revision = 0, quietUntil = 0;
  const volume = slider => Math.min(0.2, Math.max(0, Number(slider.value) || 0));
  const hold = (param, t) => {
    if (param.cancelAndHoldAtTime) { param.cancelAndHoldAtTime(t); return; }
    const v = param.value; param.cancelScheduledValues(t); param.setValueAtTime(v, t);
  };
  function stop() {
    if (!active) return;
    const voice = active;
    active = null;
    clearTimeout(voice.timer);
    const now = context.currentTime;
    // Hold the current ramp value before fading, including during fade-in.
    hold(voice.gain.gain, now);
    voice.gain.gain.linearRampToValueAtTime(0, now + 0.5);
    voice.oscillator.stop(now + 0.5);
    quietUntil = performance.now() + 520;
    voice.button.textContent = voice.label;
    voice.button.setAttribute('aria-pressed', 'false');
    voice.status.textContent = 'Stopped.';
    voice.oscillator.onended = () => {
      voice.oscillator.disconnect();
      voice.gain.disconnect();
    };
  }
  document.querySelectorAll('[data-tone-preview]').forEach(block => {
    const slider = block.querySelector('[data-tone-volume]');
    const status = block.querySelector('[data-tone-status]');
    block.querySelectorAll('[data-tone-play]').forEach(button => {
      const label = button.textContent;
      const frequency = Number(button.dataset.toneFrequency || block.dataset.tonePreview);
      if (!Audio) {
        status.textContent = 'Tone previews are not supported in this browser.';
        return;
      }
      button.disabled = false;
      button.addEventListener('click', async () => {
        const request = ++revision;
        const same = active && active.button === button;
        stop();
        if (same) return;
        try {
          context ||= new Audio();
          await context.resume();
          await new Promise(resolve => setTimeout(resolve, Math.max(0, quietUntil - performance.now())));
          if (request !== revision || document.hidden) return;
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          oscillator.type = 'sine';
          oscillator.frequency.value = frequency;
          gain.gain.setValueAtTime(0, context.currentTime);
          gain.gain.linearRampToValueAtTime(volume(slider), context.currentTime + 0.5);
          oscillator.connect(gain);
          gain.connect(context.destination);
          // Schedule the end in audio time, even when JS timers are delayed.
          gain.gain.setValueAtTime(volume(slider), context.currentTime + 59.5);
          gain.gain.linearRampToValueAtTime(0, context.currentTime + 60);
          oscillator.start();
          oscillator.stop(context.currentTime + 60);
          active = { oscillator, gain, button, slider, status, label, started: context.currentTime };
          button.textContent = label.replace('Play', 'Stop');
          button.setAttribute('aria-pressed', 'true');
          status.textContent = `Playing ${frequency} Hz · stops within 60 seconds.`;
          const voice = active;
          voice.timer = setTimeout(() => { if (active === voice) stop(); }, 59500);
        } catch {
          if (request === revision) status.textContent = 'Unable to play the tone. Please try again.';
        }
      });
    });
    slider.addEventListener('input', () => {
      if (!active || active.slider !== slider) return;
      const now = context.currentTime;
      const end = active.started + 60;
      if (now >= end - 0.5) return;
      hold(active.gain.gain, now);
      active.gain.gain.linearRampToValueAtTime(volume(slider), Math.min(now + 0.5, end - 0.5));
      active.gain.gain.setValueAtTime(volume(slider), end - 0.5);
      active.gain.gain.linearRampToValueAtTime(0, end);
    });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { ++revision; stop(); }
  });
})();
