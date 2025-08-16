export class VintageSynth {
  constructor(){
    this.audioContext = null;
    this.masterGain = null;
    this.limiter = null;
    this.voices = new Map();
    this.maxVoices = 8;
    this.params = this.initParams();
    this.sustain=false; this.sustainedNotes=new Set();
    this.lastNote=null; this.isMonophonic=false;
    this.start();
  }
  initParams(){
    return {
      'global.masterGain': -6,
      'global.voices': 8,
      'osc1.wave':'sine','osc1.oct':0,'osc1.semi':0,'osc1.fine':0,'osc1.level':0.7,
      'osc2.wave':'sine','osc2.oct':0,'osc2.semi':0,'osc2.fine':0,'osc2.level':0.5,'osc2.syncTo1':false,
      'osc3.wave':'sine','osc3.oct':0,'osc3.semi':0,'osc3.fine':0,'osc3.level':0.3,'osc3.fmTo1':0,
      'mixer.drive':0.2,
      'filter.cutoff':1200,'filter.res':0.7,'filter.keytrack':0.5,'filter.envAmt':0.3,
      'env.amp.attack':0.01,'env.amp.decay':0.15,'env.amp.sustain':0.8,'env.amp.release':0.3,
      'env.flt.attack':0.02,'env.flt.decay':0.2,'env.flt.sustain':0.5,'env.flt.release':0.25,
      'lfo.rate':4,'lfo.amount':0,'lfo.dest.pitch':0,'lfo.dest.cutoff':0,'lfo.dest.amp':0,
      'glide.time':0,'perf.monoLegato':false
    };
  }
  async start(){
    const AC = window.AudioContext || window.webkitAudioContext;
    this.audioContext = new AC();
    this.masterGain = this.audioContext.createGain();
    this.masterGain.gain.value = this.dbToGain(this.params['global.masterGain']);
    this.limiter = this.audioContext.createDynamicsCompressor();
    this.limiter.threshold.value = -1; this.limiter.knee.value = 0;
    this.limiter.ratio.value = 20; this.limiter.attack.value = 0.001; this.limiter.release.value = 0.02;
    this.limiter.connect(this.masterGain);
    this.masterGain.connect(this.audioContext.destination);
    const resume = () => { if (this.audioContext.state==='suspended') this.audioContext.resume(); window.removeEventListener('pointerdown',resume); };
    window.addEventListener('pointerdown',resume,{once:true});
  }
  dbToGain(db){ return Math.pow(10, db/20); }
  noteToFreq(note){ return 440 * Math.pow(2,(note-69)/12); }
  createNoiseBuffer(){
    const len = 2 * this.audioContext.sampleRate;
    const buf = this.audioContext.createBuffer(1,len,this.audioContext.sampleRate);
    const ch = buf.getChannelData(0);
    for(let i=0;i<len;i++) ch[i] = Math.random()*2-1;
    return buf;
  }
  createVoice(note, velocity=1){
    const t0 = this.audioContext.currentTime;
    const voice = { note, velocity, startTime:t0, oscillators:[], oscGains:[], filter1:null, filter2:null, vca:null, lfo:null };
    const baseFreq = this.noteToFreq(note);
    const mixer = this.audioContext.createGain();
    for(let i=1;i<=3;i++){
      const wave = this.params[`osc${i}.wave`];
      const level = this.params[`osc${i}.level`];
      const g = this.audioContext.createGain(); g.gain.value = level * velocity;
      let src;
      if (wave==='noise'){
        const bs = this.audioContext.createBufferSource();
        bs.buffer = this.createNoiseBuffer(); bs.loop = true; src = bs;
      } else {
        const osc = this.audioContext.createOscillator();
        osc.type = wave;
        const oct = this.params[`osc${i}.oct`];
        const semi = this.params[`osc${i}.semi`];
        const fine = this.params[`osc${i}.fine`];
        const pitchMul = Math.pow(2, oct + semi/12);
        const targetHz = baseFreq * pitchMul;
        if (this.lastNote && this.params['glide.time']>0){
          const startHz = this.noteToFreq(this.lastNote) * pitchMul;
          osc.frequency.setValueAtTime(startHz, t0);
          osc.frequency.exponentialRampToValueAtTime(targetHz, t0 + this.params['glide.time']);
        } else {
          osc.frequency.value = targetHz;
        }
        if (osc.detune) osc.detune.setValueAtTime(fine, t0);
        src = osc;
      }
      src.connect(g); g.connect(mixer);
      voice.oscillators.push(src); voice.oscGains.push(g);
    }
    const drive = this.audioContext.createWaveShaper();
    const setDrive = () => {
      const amt = 1 + this.params['mixer.drive']*3;
      const N = 65536; const curve = new Float32Array(N);
      for(let i=0;i<N;i++){ const x = i/(N-1)*2-1; curve[i] = Math.tanh(amt*x)/Math.tanh(amt); }
      drive.curve = curve; drive.oversample = '2x';
    }; setDrive();
    const f1 = this.audioContext.createBiquadFilter(); f1.type='lowpass';
    const f2 = this.audioContext.createBiquadFilter(); f2.type='lowpass';
    const baseCut = this.params['filter.cutoff']; const kt = this.params['filter.keytrack'];
    const cutWithKey = Math.max(20, Math.min(20000, baseCut * Math.pow(2,(note-60)*kt/12)));
    f1.frequency.setValueAtTime(cutWithKey, t0); f2.frequency.setValueAtTime(cutWithKey, t0);
    f1.Q.setValueAtTime(this.params['filter.res'], t0); f2.Q.setValueAtTime(this.params['filter.res'], t0);
    const vca = this.audioContext.createGain(); vca.gain.value = 0.0;
    mixer.connect(drive); drive.connect(f1); f1.connect(f2); f2.connect(vca); vca.connect(this.limiter);
    voice.filter1=f1; voice.filter2=f2; voice.vca=vca; voice.drive=drive; voice.mixer=mixer;
    this.applyAmpEnvelope(voice);
    this.applyFilterEnvelope(voice, cutWithKey);
    this.attachLFO(voice);
    const fmDepth = this.params['osc3.fmTo1'] || 0;
    if (fmDepth>0 && voice.oscillators[0].frequency && voice.oscillators[2].connect){
      const fmGain = this.audioContext.createGain();
      fmGain.gain.value = baseFreq * 0.02 * fmDepth;
      voice.oscillators[2].connect(fmGain).connect(voice.oscillators[0].frequency);
      voice.fmGain = fmGain;
    }
    voice.oscillators.forEach(src=>{ if (src.start) src.start(); });
    return voice;
  }
  applyAmpEnvelope(voice){
    const now = this.audioContext.currentTime;
    const A=this.params['env.amp.attack'], D=this.params['env.amp.decay'], S=this.params['env.amp.sustain'];
    const g = voice.vca.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value||0.0001), now);
    g.linearRampToValueAtTime(1.0, now + Math.max(0.0001,A));
    g.exponentialRampToValueAtTime(Math.max(0.001,S), now + Math.max(0.0001,A)+Math.max(0.0001,D));
  }
  applyFilterEnvelope(voice, baseCut){
    const now = this.audioContext.currentTime;
    const A=this.params['env.flt.attack'], D=this.params['env.flt.decay'], S=this.params['env.flt.sustain'], amt=this.params['filter.envAmt'];
    const filters=[voice.filter1,voice.filter2];
    const startHz = Math.max(20, baseCut);
    const peakHz = Math.min(20000, startHz * Math.pow(2, Math.abs(amt)*4));
    const targetPeak = amt>=0 ? peakHz : Math.max(20, startHz / Math.pow(2, Math.abs(amt)*4));
    filters.forEach(f => {
      const F = f.frequency;
      F.cancelScheduledValues(now);
      F.setValueAtTime(startHz, now);
      F.exponentialRampToValueAtTime(targetPeak, now + Math.max(0.0001,A));
      const sustainHz = startHz + (targetPeak - startHz) * Math.min(1, Math.max(0,S));
      F.exponentialRampToValueAtTime(Math.max(20,sustainHz), now + Math.max(0.0001,A)+Math.max(0.0001,D));
    });
  }
  attachLFO(voice){
    const amount = this.params['lfo.amount']; if (amount<=0) return;
    const lfo = this.audioContext.createOscillator(); lfo.type='sine';
    const rate = this.params['lfo.rate']; lfo.frequency.setValueAtTime(rate, this.audioContext.currentTime);
    if (this.params['lfo.dest.pitch']>0){
      const g = this.audioContext.createGain();
      g.gain.value = this.params['lfo.dest.pitch'] * amount;
      lfo.connect(g); voice.oscillators.forEach(src => { if (src.detune) g.connect(src.detune); });
    }
    if (this.params['lfo.dest.cutoff']>0){
      const g = this.audioContext.createGain();
      g.gain.value = 1200 * this.params['lfo.dest.cutoff'] * amount;
      lfo.connect(g); g.connect(voice.filter1.detune); g.connect(voice.filter2.detune);
    }
    if (this.params['lfo.dest.amp']>0){
      const g = this.audioContext.createGain();
      g.gain.value = 0.5 * this.params['lfo.dest.amp'] * amount;
      lfo.connect(g); g.connect(voice.vca.gain);
    }
    lfo.start(); voice.lfo = lfo;
  }
  noteOn(note, velocity=1){
    if (this.voices.has(note)) { this.noteOff(note); }
    if (this.audioContext.state==='suspended') this.audioContext.resume();
    if (this.isMonophonic && this.voices.size>0){ this.allNotesOff(true); }
    if (this.voices.size >= (this.params['global.voices']||8)){
      const oldest = this.voices.keys().next().value; this.noteOff(oldest);
    }
    const v = this.createVoice(note, velocity);
    this.voices.set(note, v); this.lastNote = note;
    const led = document.getElementById('activityLed'); if (led){ led.classList.add('active'); setTimeout(()=>led.classList.remove('active'),120); }
  }
  noteOff(note){
    if (this.sustain){ this.sustainedNotes.add(note); return; }
    const v = this.voices.get(note); if (!v) return;
    const now = this.audioContext.currentTime; const R=this.params['env.amp.release']; const FR=this.params['env.flt.release'];
    const g=v.vca.gain; g.cancelScheduledValues(now); g.setValueAtTime(Math.max(0.0001,g.value), now); g.exponentialRampToValueAtTime(0.0008, now + Math.max(0.0001,R));
    [v.filter1,v.filter2].forEach(f=>{ const F=f.frequency; F.cancelScheduledValues(now); F.setTargetAtTime(20, now, Math.max(0.001,FR*0.33)); });
    const stopIn = Math.max(R, FR) + 0.12;
    setTimeout(()=>{
      v.oscillators.forEach(s=>{ try{ if(s.stop) s.stop(); }catch(_){} });
      if (v.lfo) try{v.lfo.stop();}catch(_){ }
      this.voices.delete(note);
    }, stopIn*1000);
  }
  setSustain(on){ this.sustain=on; if(!on){ this.sustainedNotes.forEach(n=>this.noteOff(n)); this.sustainedNotes.clear(); } }
  allNotesOff(immediate=false){
    this.voices.forEach((_,n)=>{ if(immediate){ try{this.voices.get(n).oscillators.forEach(s=>s.stop());}catch(_){ } this.voices.delete(n);} else { this.noteOff(n); } });
  }
  setParam(id, value){
    this.params[id]=value;
    const now = this.audioContext?.currentTime || 0;
    if (id==='global.masterGain' && this.masterGain){ this.masterGain.gain.setTargetAtTime(this.dbToGain(value), now, 0.01); }
    else if (id==='mixer.drive'){
      this.voices.forEach(v=>{
        const N = 65536; const amt = 1 + value*3; const curve = new Float32Array(N);
        for(let i=0;i<N;i++){ const x = i/(N-1)*2-1; curve[i]=Math.tanh(amt*x)/Math.tanh(amt); }
        v.drive.curve = curve;
      });
    }
    else if (id.startsWith('filter.')){
      this.voices.forEach(v=>{
        if (id==='filter.cutoff' || id==='filter.keytrack'){
          const note = v.note; const base = this.params['filter.cutoff']; const kt = this.params['filter.keytrack'];
          const cut = Math.max(20, Math.min(20000, base * Math.pow(2,(note-60)*kt/12)));
          [v.filter1,v.filter2].forEach(f=> f.frequency.setTargetAtTime(cut, now, 0.02));
        }
        if (id==='filter.res'){ [v.filter1,v.filter2].forEach(f=> f.Q.setTargetAtTime(value, now, 0.02)); }
        if (id==='filter.envAmt'){ this.applyFilterEnvelope(v, v.filter1.frequency.value); }
      });
    }
    else if (/^osc[123]\.level$/.test(id)){
      const idx = parseInt(id[3],10)-1; const val = value;
      this.voices.forEach(v=>{ v.oscGains[idx].gain.setTargetAtTime(val * v.velocity, now, 0.01); });
    }
  }
}
