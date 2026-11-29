/* Surround Sound Test: plays a 440 Hz tone (60 Hz for the sub) placed in
   3D space for each 5.1 / 7.1 channel, or speaks the channel name with the
   device built in voice. Free, no play limits. Test All plays every channel
   in turn. Works best with headphones: a browser can only send stereo sound,
   so direction is heard through headphones, not on a phone speaker. */
(function () {
  'use strict';

  var channelBtns = document.querySelectorAll('.channel-btn');
  var backBtns = document.querySelectorAll('.back-btn');
  var sys51Btn = document.getElementById('sys51Btn');
  var sys71Btn = document.getElementById('sys71Btn');
  var toneBtn = document.getElementById('surrToneBtn');
  var vocalBtn = document.getElementById('surrVocalBtn');
  var testAllBtn = document.getElementById('testAllBtn');
  var loopBtn = document.getElementById('surrLoopBtn');
  var stopBtn = document.getElementById('surrStopBtn');
  var statusText = document.getElementById('surrStatusText');
  if (!channelBtns.length) { return; }

  var TONE_HZ = 440;
  var SUB_HZ = 60;
  var PLAY_MS = 2000;
  var GAP_MS = 600;

  /* x: left(-) to right(+), y: down(-) to up(+), z: front(-) to back(+) */
  var CHANNELS = {
    'left':          { label: 'Left',          pos: [-1, 0, -0.7], pan: -1,   hz: TONE_HZ },
    'center':        { label: 'Center',        pos: [0, 0, -1],    pan: 0,    hz: TONE_HZ },
    'right':         { label: 'Right',         pos: [1, 0, -0.7],  pan: 1,    hz: TONE_HZ },
    'sub':           { label: 'Subwoofer',     pos: [0, -0.5, 0],  pan: 0,    hz: SUB_HZ },
    'left-surround': { label: 'Left Surround', pos: [-1, 0, 0.9],  pan: -0.8, hz: TONE_HZ },
    'right-surround':{ label: 'Right Surround',pos: [1, 0, 0.9],   pan: 0.8,  hz: TONE_HZ },
    'left-back':     { label: 'Left Back',     pos: [-0.5, 0, 1],  pan: -0.5, hz: TONE_HZ },
    'right-back':    { label: 'Right Back',    pos: [0.5, 0, 1],   pan: 0.5,  hz: TONE_HZ }
  };
  var ORDER_51 = ['left', 'center', 'right', 'sub', 'left-surround', 'right-surround'];
  var ORDER_71 = ['left', 'center', 'right', 'sub', 'left-surround', 'right-surround', 'left-back', 'right-back'];

  var audio = null;
  var osc = null;
  var timer = null;
  var mode = 'tone';
  var system = '5.1';
  var loop = false;
  var testAll = false;
  var testAllIndex = 0;
  var currentChannel = null;

  function setStatus(text) {
    if (statusText) { statusText.textContent = text; }
  }
  function setActive(btn, on) {
    if (!btn) { return; }
    if (on) { btn.classList.add('active'); } else { btn.classList.remove('active'); }
  }
  function setStopEnabled(on) {
    if (stopBtn) { stopBtn.disabled = !on; }
  }
  function channelButton(name) {
    for (var i = 0; i < channelBtns.length; i++) {
      if (channelBtns[i].getAttribute('data-channel') === name) { return channelBtns[i]; }
    }
    return null;
  }

  function stopCurrent() {
    if (timer) { clearTimeout(timer); timer = null; }
    if (osc) {
      try { osc.stop(); } catch (e) {}
      osc = null;
    }
    if (window.speechSynthesis) { window.speechSynthesis.cancel(); }
    for (var i = 0; i < channelBtns.length; i++) { channelBtns[i].classList.remove('active'); }
  }

  function stopAll() {
    testAll = false;
    setActive(testAllBtn, false);
    stopCurrent();
    currentChannel = null;
    setStatus('Ready to test');
    setStopEnabled(false);
  }

  function playTone(name) {
    var ch = CHANNELS[name];
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      setStatus('Sorry, your browser could not play the sound.');
      return;
    }
    if (!audio) { audio = new AC(); }
    if (audio.state === 'suspended') { audio.resume(); }
    var gain = audio.createGain();
    gain.gain.setValueAtTime(0, audio.currentTime);
    gain.gain.linearRampToValueAtTime(0.9, audio.currentTime + 0.05);
    var out = gain;
    if (audio.createPanner) {
      var panner = audio.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'linear';
      panner.refDistance = 1;
      panner.maxDistance = 10;
      if (panner.positionX) {
        panner.positionX.value = ch.pos[0];
        panner.positionY.value = ch.pos[1];
        panner.positionZ.value = ch.pos[2];
      } else if (panner.setPosition) {
        panner.setPosition(ch.pos[0], ch.pos[1], ch.pos[2]);
      }
      gain.connect(panner);
      out = panner;
    } else if (audio.createStereoPanner) {
      var sp = audio.createStereoPanner();
      sp.pan.value = ch.pan;
      gain.connect(sp);
      out = sp;
    }
    out.connect(audio.destination);
    var o = audio.createOscillator();
    o.type = 'sine';
    o.frequency.value = ch.hz;
    o.connect(gain);
    o.start();
    osc = o;
    setStatus('Playing ' + ch.label + ' channel...');
    setActive(channelButton(name), true);
    setStopEnabled(true);
    timer = setTimeout(function () { finishOne(name); }, PLAY_MS);
  }

  function speakChannel(name) {
    var ch = CHANNELS[name];
    if (!window.speechSynthesis) {
      playTone(name);
      return;
    }
    var u = new SpeechSynthesisUtterance(ch.label);
    u.rate = 0.9;
    setStatus('Saying "' + ch.label + '"...');
    setActive(channelButton(name), true);
    setStopEnabled(true);
    var done = false;
    function once() {
      if (done) { return; }
      done = true;
      finishOne(name);
    }
    u.onend = once;
    u.onerror = once;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
    timer = setTimeout(once, 3000);
  }

  function playChannel(name) {
    stopCurrent();
    currentChannel = name;
    if (mode === 'vocal') { speakChannel(name); } else { playTone(name); }
  }

  function finishOne(name) {
    if (timer) { clearTimeout(timer); timer = null; }
    if (osc) {
      try { osc.stop(); } catch (e) {}
      osc = null;
    }
    for (var i = 0; i < channelBtns.length; i++) { channelBtns[i].classList.remove('active'); }
    if (testAll) {
      var order = system === '7.1' ? ORDER_71 : ORDER_51;
      testAllIndex++;
      if (testAllIndex < order.length) {
        timer = setTimeout(function () { playChannel(order[testAllIndex]); }, GAP_MS);
        return;
      }
      testAll = false;
      setActive(testAllBtn, false);
      setStatus('All channels done. Every channel played in turn.');
      setStopEnabled(false);
      return;
    }
    if (loop) {
      timer = setTimeout(function () { playChannel(name); }, GAP_MS);
      return;
    }
    setStatus('Done. Try another channel, or Test All Channels.');
    setStopEnabled(false);
  }

  function setSystem(next) {
    if (system === next) { return; }
    system = next;
    stopAll();
    setActive(sys51Btn, next === '5.1');
    setActive(sys71Btn, next === '7.1');
    for (var i = 0; i < backBtns.length; i++) {
      backBtns[i].disabled = next !== '7.1';
    }
  }

  function setMode(next) {
    if (mode === next) { return; }
    mode = next;
    stopAll();
    setActive(toneBtn, next === 'tone');
    setActive(vocalBtn, next === 'vocal');
  }

  for (var b = 0; b < channelBtns.length; b++) {
    channelBtns[b].addEventListener('click', function () {
      if (this.disabled) { return; }
      testAll = false;
      setActive(testAllBtn, false);
      playChannel(this.getAttribute('data-channel'));
    });
  }
  if (sys51Btn) { sys51Btn.addEventListener('click', function () { setSystem('5.1'); }); }
  if (sys71Btn) { sys71Btn.addEventListener('click', function () { setSystem('7.1'); }); }
  if (toneBtn) { toneBtn.addEventListener('click', function () { setMode('tone'); }); }
  if (vocalBtn) { vocalBtn.addEventListener('click', function () { setMode('vocal'); }); }
  if (testAllBtn) {
    testAllBtn.addEventListener('click', function () {
      if (testAll) {
        stopAll();
        return;
      }
      testAll = true;
      testAllIndex = 0;
      setActive(testAllBtn, true);
      var order = system === '7.1' ? ORDER_71 : ORDER_51;
      playChannel(order[0]);
    });
  }
  if (loopBtn) {
    loopBtn.addEventListener('click', function () {
      loop = !loop;
      loopBtn.textContent = loop ? 'Loop: On' : 'Loop: Off';
      if (loop) { loopBtn.classList.add('active'); } else { loopBtn.classList.remove('active'); }
    });
  }
  if (stopBtn) { stopBtn.addEventListener('click', stopAll); }
})();
