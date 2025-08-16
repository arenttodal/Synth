import { VintageSynth } from './synth-core.js';
import { UIController } from './ui.js';
import { presets } from './presets.js'; // ensure module loads

window.addEventListener('DOMContentLoaded',()=>{
  const synth=new VintageSynth();
  const ui=new UIController(synth);

  const releaseAllDomKeys = () => {
    document.querySelectorAll('.keyboard .key.active').forEach(el=>{
      const n = +el.dataset.note;
      synth.noteOff(n);
      el.classList.remove('active');
    });
  };
  const hardAllNotesOff = () => { synth.allNotesOff(true); releaseAllDomKeys(); };

  window.addEventListener('blur', hardAllNotesOff);
  document.addEventListener('visibilitychange', ()=>{ if (document.hidden) hardAllNotesOff(); });
  document.addEventListener('mouseup', releaseAllDomKeys);
  document.addEventListener('touchend', releaseAllDomKeys);
  document.addEventListener('pointercancel', hardAllNotesOff);
  document.addEventListener('pointerup', releaseAllDomKeys);
  window.addEventListener('beforeunload', hardAllNotesOff);
  window.addEventListener('pagehide', hardAllNotesOff);

  // Hook preset select
  const presetSelect = document.getElementById('presetSelect');
  if (presetSelect){
    presetSelect.addEventListener('change', e => ui.loadPreset(e.target.value));
  }
});
