// Keep the native video preview independent of inference. One session owns one stream and model.
function createGestureCapture(video, callbacks) {
  let stopped = false, stream, model, inFlight, nextFrame, previousTime = -1;
  const cancelled = new AbortController();
  let lastFreshFrame=0;
  const decodedFrame = typeof video.requestVideoFrameCallback === 'function';
  let watchdog;
  function scheduleFrame() {
    if (stopped) return;
    nextFrame = decodedFrame ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
  }
  const sample=document.createElement('canvas');
  sample.width=640;sample.height=480;
  const sampleCtx=sample.getContext('2d');
  async function deadline(task, ms, message) {
    const signal = cancelled.signal;
    if (signal.aborted) throw new Error('已取消');
    let timer, abort;
    const guard = new Promise((_, reject) => {
      abort = () => reject(new Error('已取消'));
      signal.addEventListener('abort', abort, {once:true});
      timer = setTimeout(() => reject(new Error(message)), ms);
    });
    try {return await Promise.race([task, guard]);}
    finally {clearTimeout(timer);signal.removeEventListener('abort', abort);}
  }
  function stop() {
    if (stopped) return;
    stopped = true; cancelled.abort(); clearInterval(watchdog);
    if (nextFrame !== undefined) {
      if (decodedFrame) video.cancelVideoFrameCallback(nextFrame);
      else cancelAnimationFrame(nextFrame);
    }
    document.removeEventListener('visibilitychange', resetWatchdog);
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      if (video.srcObject === stream) {video.pause();video.srcObject = null;}
    }
    if (model) Promise.resolve(inFlight).catch(()=>{}).then(()=>model.close()).catch(()=>{});
  }
  async function infer() {
    let image=video;
    if(video.videoWidth>640 || video.videoHeight>480){
      const ratio=Math.min(640/video.videoWidth,480/video.videoHeight);
      const w=Math.max(1,Math.round(video.videoWidth*ratio)),h=Math.max(1,Math.round(video.videoHeight*ratio));
      if(sample.width!==w || sample.height!==h){sample.width=w;sample.height=h;}
      sampleCtx.drawImage(video,0,0,w,h);image=sample;
    }
    inFlight=model.send({image});
    await deadline(inFlight, 35000, '手势识别响应超时');
  }
  function resetWatchdog() { lastFreshFrame = performance.now(); }
  async function tick() {
    if (stopped) return;
    if (video.readyState >= 2 && (decodedFrame || video.currentTime !== previousTime)) {
      previousTime = video.currentTime;
      resetWatchdog();
      if (callbacks.active() && !document.hidden) {
        try { await infer(); }
        catch (error) { if (!stopped) callbacks.failure(error); return; }
      }
    }
    scheduleFrame();
  }
  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('当前浏览器无法打开摄像头，请使用 HTTPS 或切换鼠标 / 触屏');
    const request = navigator.mediaDevices.getUserMedia({audio:false, video:{
      facingMode:{ideal:'user'},width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}
    }}).then(result=>{
      if (stopped) {result.getTracks().forEach(track=>track.stop());throw new Error('已取消');}
      stream=result;return result;
    });
    await deadline(request, 45000, '还没有取得摄像头权限');
    stream.getVideoTracks()[0].addEventListener('ended',()=>{if(!stopped)callbacks.failure(new Error('摄像头已断开'));},{once:true});
    video.srcObject=stream;
    await deadline(video.play(), 12000, '摄像头没有送出画面');
    await deadline(new Promise((resolve,reject)=>{
      function check(){
        if(stopped)return reject(new Error('已取消'));
        if(video.readyState>=2 && video.videoWidth>0)return resolve();
        setTimeout(check,80);
      }
      check();
    }), 10000,'摄像头没有送出画面');
    callbacks.previewReady();
    await deadline(loadHandLibrary(),25000,'手势组件加载超时');
    if(stopped)return;
    model=new Hands({locateFile:f=>new URL('vendor/hands/'+f, document.baseURI).href});
    model.setOptions({maxNumHands:1,modelComplexity:0,minDetectionConfidence:0.4,minTrackingConfidence:0.4});
    model.onResults(results=>{if(!stopped)callbacks.results(results);});
    await infer();
    if (stopped) return;
    resetWatchdog();
    document.addEventListener('visibilitychange', resetWatchdog);
    let lastVideoTime = video.currentTime;
    watchdog = setInterval(() => {
      // A busy model may skip frames while the camera itself is still healthy.
      if (document.hidden || !callbacks.active() || lastVideoTime !== video.currentTime) resetWatchdog();
      else if (performance.now()-lastFreshFrame > 8000) callbacks.failure(new Error('摄像头没有继续送出画面'));
      lastVideoTime = video.currentTime;
    }, 1000);
    scheduleFrame();
  }
  return {start,stop};
}

let handLibrary;
function loadHandLibrary() {
  if(window.Hands) return Promise.resolve();
  if(!handLibrary) handLibrary=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='vendor/hands/hands.js';
    script.onload=resolve;
    script.onerror=()=>{script.remove();handLibrary=null;reject(new Error('手势组件未能下载'));};
    document.head.append(script);
  });
  return handLibrary;
}
