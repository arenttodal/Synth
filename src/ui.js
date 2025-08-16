import { presets } from './presets.js';

export class UIController{
  constructor(synth){
    this.synth=synth;
    this.activeKnob=null; this.knobStartY=0; this.knobStartNorm=0; this.activeSlider=null;
    this.initControls(); this.initKeyboard(); this.initMIDI(); this.refreshAllKnobs();
  }
  initControls(){
    document.querySelectorAll('.knob').forEach(k=>{ k.addEventListener('mousedown',e=>this.startKnobDrag(e,k)); k.addEventListener('dblclick',()=>this.resetKnob(k)); });
    document.querySelectorAll('.slider').forEach(s=>{ s.addEventListener('mousedown',e=>this.startSliderDrag(e,s)); this.updateSlider(s); });
    document.querySelectorAll('.wave-selector').forEach(sel=>{
      sel.addEventListener('click',e=>{
        if (e.target.classList.contains('wave-btn')){
          const osc = sel.dataset.osc; const wave = e.target.dataset.wave;
          sel.querySelectorAll('.wave-btn').forEach(b=>b.classList.remove('active'));
          e.target.classList.add('active');
          this.synth.setParam(`osc${osc}.wave`, wave);
        }
      });
    });
    document.getElementById('presetSelect').addEventListener('change', e=>this.loadPreset(e.target.value));
    document.getElementById('sustainBtn').addEventListener('click',e=>{ e.target.classList.toggle('active'); this.synth.setSustain(e.target.classList.contains('active')); });
    document.getElementById('monoBtn').addEventListener('click',e=>{ e.target.classList.toggle('active'); const on = e.target.classList.contains('active'); this.synth.isMonophonic = on; this.synth.setParam('perf.monoLegato', on); });
    document.addEventListener('mousemove',e=>{ if(this.activeKnob) this.dragKnob(e); if(this.activeSlider) this.dragSlider(e); });
    document.addEventListener('mouseup',()=>{ this.activeKnob=null; this.activeSlider=null; });
  }
  refreshAllKnobs(){ document.querySelectorAll('.knob').forEach(k=>this.updateKnob(k)); }
  startKnobDrag(e, knob){ e.preventDefault(); this.activeKnob=knob; this.knobStartY=e.clientY; const min=parseFloat(knob.dataset.min); const max=parseFloat(knob.dataset.max); const v=parseFloat(knob.dataset.value); this.knobStartNorm=(v-min)/(max-min); }
  dragKnob(e){ const k=this.activeKnob; const min=parseFloat(k.dataset.min), max=parseFloat(k.dataset.max); const isInt=k.dataset.type==='int'; const scale=k.dataset.scale; const delta=(this.knobStartY - e.clientY)/120; const sens=e.shiftKey?0.2:1; let norm=Math.max(0,Math.min(1,this.knobStartNorm+delta*sens)); let v; if(scale==='log'){ const lnMin=Math.log(min), lnMax=Math.log(max); v=Math.exp(lnMin + norm*(lnMax-lnMin)); } else { v=min + norm*(max-min); } if(isInt) v=Math.round(v); k.dataset.value=v; this.updateKnob(k); if(k.dataset.param) this.synth.setParam(k.dataset.param, v); }
  resetKnob(k){ const p=k.dataset.param; const defaults={'osc1.level':0.7,'osc2.level':0.5,'osc3.level':0.3,'filter.cutoff':1200,'filter.res':0.7,'mixer.drive':0.2}; const dv = (p in defaults)?defaults[p]:parseFloat(k.dataset.min)||0; k.dataset.value=dv; this.updateKnob(k); if(p) this.synth.setParam(p,dv); }
  updateKnob(k){ const min=parseFloat(k.dataset.min), max=parseFloat(k.dataset.max), v=parseFloat(k.dataset.value); const norm=(v-min)/(max-min); const rot=-135 + norm*270; k.querySelector('.knob-indicator').style.transform=`rotate(${rot}deg)`; const val=k.querySelector('.knob-value'); if(val){ let txt; const id=k.dataset.param || k.id; if(id==='global.masterGain') txt=`${v.toFixed(0)} dB`; else if(id?.includes('cutoff')) txt = v>=1000?`${(v/1000).toFixed(1)} kHz`:`${v.toFixed(0)} Hz`; else if(id?.includes('level')||id?.includes('drive')) txt=`${(v*100).toFixed(0)}%`; else if(id?.includes('time')) txt=`${(v*1000).toFixed(0)} ms`; else if(id?.includes('rate')) txt=`${v.toFixed(2)} Hz`; else if(k.dataset.type==='int') txt=`${v.toFixed(0)}`; else txt=v.toFixed(2); val.textContent=txt; } }
  startSliderDrag(e,s){ e.preventDefault(); this.activeSlider=s; this.dragSlider(e); }
  dragSlider(e){ const s=this.activeSlider; const r=s.getBoundingClientRect(); const y=Math.max(0,Math.min(r.height, r.bottom - e.clientY)); const norm=y/r.height; const min=parseFloat(s.dataset.min), max=parseFloat(s.dataset.max); const v=min + norm*(max-min); s.dataset.value=v; this.updateSlider(s); if(s.dataset.param) this.synth.setParam(s.dataset.param,v); }
  updateSlider(s){ const min=parseFloat(s.dataset.min), max=parseFloat(s.dataset.max), v=parseFloat(s.dataset.value); const norm=(v-min)/(max-min); s.querySelector('.slider-track').style.height=`${(norm*100).toFixed(1)}%`; }

  initKeyboard(){
    const kb=document.getElementById('keyboard');
    const notes=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
    const start=4;
    for(let o=start;o<start+2;o++){
      notes.forEach((n,i)=>{
        const key=document.createElement('div'); const black=n.includes('#');
        key.className=`key ${black?'black':'white'}`; key.tabIndex=0; key.dataset.note = 12*o + i; kb.appendChild(key);
      });
    }
    const activePointers = new Map();
    const press = (el, pointerId) => {
      const m = +el.dataset.note; this.synth.noteOn(m); el.classList.add('active');
      activePointers.set(pointerId, {note:m, el});
      try{ el.setPointerCapture(pointerId); }catch(_){ }
    };
    const release = (pointerId) => {
      const rec = activePointers.get(pointerId); if(!rec) return;
      this.synth.noteOff(rec.note); rec.el.classList.remove('active'); activePointers.delete(pointerId);
    };
    kb.querySelectorAll('.key').forEach(el=>{
      el.addEventListener('pointerdown', ev=>{ ev.preventDefault(); press(el, ev.pointerId); });
      el.addEventListener('pointerup', ev=>{ release(ev.pointerId); });
      el.addEventListener('pointercancel', ev=>{ release(ev.pointerId); });
      el.addEventListener('lostpointercapture', ev=>{ release(ev.pointerId); });
    });
    const sweepAll = ()=>{
      for (const [pid, rec] of Array.from(activePointers.entries())){
        this.synth.noteOff(rec.note); rec.el.classList.remove('active'); activePointers.delete(pid);
      }
      kb.querySelectorAll('.key.active').forEach(el=>{ const n=+el.dataset.note; this.synth.noteOff(n); el.classList.remove('active'); });
    };
    document.addEventListener('pointerup', sweepAll);
    const map={'z':48,'s':49,'x':50,'d':51,'c':52,'v':53,'g':54,'b':55,'h':56,'n':57,'j':58,'m':59,'q':60,'2':61,'w':62,'3':63,'e':64,'r':65,'5':66,'t':67,'6':68,'y':69,'7':70,'u':71};
    const down=new Set();
    document.addEventListener('keydown',e=>{ if(e.repeat) return; const n=map[e.key.toLowerCase()]; if(n!==undefined && !down.has(e.key)){ down.add(e.key); this.synth.noteOn(n); const el=kb.querySelector(`[data-note="${n}"]`); if(el) el.classList.add('active'); }});
    document.addEventListener('keyup',e=>{ const n=map[e.key.toLowerCase()]; if(n!==undefined){ down.delete(e.key); this.synth.noteOff(n); const el=kb.querySelector(`[data-note="${n}"]`); if(el) el.classList.remove('active'); }});
    document.addEventListener('keydown',e=>{ if(e.key==='Escape'){ this.synth.allNotesOff(true); sweepAll(); }});
  }

  async initMIDI(){ if(!navigator.requestMIDIAccess) return; try{ const acc=await navigator.requestMIDIAccess(); acc.inputs.forEach(inp=>{ inp.onmidimessage=e=>this.onMIDI(e); }); } catch(err){ console.warn('MIDI failed',err); } }
  onMIDI(msg){ const [st,d1,d2]=msg.data; const cmd=st>>4; if(cmd===9){ if(d2>0) this.synth.noteOn(d1, d2/127); else this.synth.noteOff(d1); } else if(cmd===8){ this.synth.noteOff(d1); } else if(cmd===11 && d1===64){ const on=d2>=64; this.synth.setSustain(on); const b=document.getElementById('sustainBtn'); if(b) b.classList.toggle('active',on); } }

  loadPreset(name){
    const p=presets[name]; if(!p) return;
    Object.assign(this.synth.params, this.synth.initParams());
    Object.entries(p.params).forEach(([id,val])=>{
      this.synth.setParam(id,val);
      const ctrl=document.querySelector(`[data-param="${id}"]`);
      if(ctrl){ ctrl.dataset.value=val; if(ctrl.classList.contains('knob')) this.updateKnob(ctrl); else if(ctrl.classList.contains('slider')) this.updateSlider(ctrl); }
      if(id.includes('.wave')){ const osc=id.match(/osc(\d)/)[1]; const sel=document.querySelector(`.wave-selector[data-osc="${osc}"]`); if(sel){ sel.querySelectorAll('.wave-btn').forEach(b=>b.classList.toggle('active', b.dataset.wave===val)); }}
    });
    const monoBtn=document.getElementById('monoBtn'); if(monoBtn){ monoBtn.classList.toggle('active', !!p.params['perf.monoLegato']); }
    this.synth.isMonophonic = !!p.params['perf.monoLegato'];
  }
}
