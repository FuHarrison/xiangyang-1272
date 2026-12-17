"""Playwright stereo & event checks. python -B tools/audio_check.py 22 [--url http://.../]"""
import argparse
import base64
import json
from pathlib import Path
import wave

import numpy as np
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("run")
parser.add_argument("--url", default="http://127.0.0.1:5173/")
args = parser.parse_args()
out = Path("reviews") / ("round-" + args.run)
out.mkdir(exist_ok=True, parents=True)

# Tap the real master in this browser only. The output still goes to the normal
# destination. An independent meter on the fire excludes unrelated gusts/steps.
TAP = """
const connect = AudioNode.prototype.connect
AudioNode.prototype.connect = function(dest,...rest) {
  const result = connect.call(this,dest,...rest)
  const ctx = this.context
  if(dest===ctx.destination){
    window.mixOut = this
    window.audioCtx = ctx
  }
  if(this instanceof PannerNode && Math.abs(this.positionX.value-2.49)<.01 &&
     Math.abs(this.positionZ.value+3.86)<.01){
    const split = ctx.createChannelSplitter(2)
    connect.call(this,split)
    const samples = new Float32Array(16384)
    const meters = [0,1].map(i=>{
      const meter = ctx.createAnalyser()
      meter.fftSize = samples.length
      split.connect(meter,i)
      return meter
    })
    window.fireMeter = ()=>meters.map(m=>{
      m.getFloatTimeDomainData(samples)
      return +Math.sqrt(samples.reduce((s,v)=>s+v*v,0)/samples.length).toFixed(7)
    })
  }
  return result
}
window.recordMix = ()=>{
  const dst = audioCtx.createMediaStreamDestination()
  mixOut.connect(dst)
  const chunks = []
  const recorder = new MediaRecorder(dst.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000})
  recorder.ondataavailable = e=>chunks.push(e.data)
  const ready = new Promise(resolve=>recorder.onstop=resolve)
  recorder.start()
  window.finishMix = async ()=>{
    recorder.stop()
    await ready
    mixOut.disconnect(dst)
    dst.stream.getTracks().forEach(t=>t.stop())
    const buffer = await audioCtx.decodeAudioData(await new Blob(chunks).arrayBuffer())
    const data = new Int16Array(buffer.length*2)
    for(let c=0;c<2;c++){
      const samples = buffer.getChannelData(c)
      for(let i=0;i<samples.length;i++)data[2*i+c]=Math.min(1,Math.max(-1,samples[i]))*32767
    }
    let bytes=''
    const raw=new Uint8Array(data.buffer)
    for(let i=0;i<raw.length;i+=16384)bytes+=String.fromCharCode(...raw.subarray(i,i+16384))
    return btoa(bytes)
  }
}
"""

def db(value):
    return round(float(20*np.log10(max(1e-7,value))), 2)

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium", headless=True, args=[
        "--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11",
        "--disable-background-timer-throttling", "--disable-renderer-backgrounding"])
    context = browser.new_context(viewport={"width":1920, "height":1080})
    page = context.new_page()
    page.add_init_script(TAP)
    messages = []
    page.on("pageerror", lambda e: messages.append(["exception", str(e)]))
    page.on("console", lambda m: messages.append([m.type,m.text]) if m.type in ("warning","error") else None)
    report = {"messages":messages, "clips":[], "fireRMS":{}, "url":args.url}
    clips = []
    js = page.evaluate
    wait = page.wait_for_timeout
    key = page.keyboard
    state = lambda: js("review.audio()")
    steps = lambda: sum(v for k,v in state()["events"].items() if k in ("mud","stone","water"))

    def view(pose):
        js("p=>review.view(p)", pose)
        wait(540)

    def clip(name, ms, move=None):
        before = state()["events"]
        js("recordMix()")
        if move:
            key.down(move)
        wait(ms)
        if move:
            key.up(move)
            wait(360)
        pcm = base64.b64decode(js("finishMix()"))
        x = np.frombuffer(pcm,dtype="<i2").reshape(-1,2).astype(float)/32768
        events = {k:v-before[k] for k,v in state()["events"].items()}
        info = dict(name=name, events=events, seconds=round(len(x)/rate,2),
                    peakDB=db(np.abs(x).max()), rmsDB=[db(v) for v in np.sqrt((x*x).mean(0))])
        print(name, info["rmsDB"], info["peakDB"], events)
        report["clips"].append(info)
        fade = np.linspace(0,1,rate//16)[:,None]
        x[:len(fade)] *= fade
        x[-len(fade):] *= fade[::-1]
        clips.append(x)
        assert -65 < max(info["rmsDB"]) and info["peakDB"] < -.1
        return events

    page.goto(args.url.rstrip("/")+"/?review")
    page.wait_for_function("window.review || window.sceneError",timeout=65000)
    assert state()["state"]=="idle" and not js("!!window.audioCtx")
    key.press("h")
    page.mouse.click(450,450)
    page.wait_for_function("review.audio().state==='running'")
    rate = report["sampleRate"] = js("audioCtx.sampleRate")
    wait(800)
    page.screenshot(path=str(out/"sound.png"))
    clip("opening", 2450)
    view([0,1.34,1.35,0,0,54])
    clip("stone and water", 3750, "w")
    view([3.42,1.34,1.67,0,0,54])
    assert clip("mud", 1570, "w")["mud"]>0
    assert all(state()["events"][s] for s in ("stone","water","mud"))
    view(16)
    drops = js("review.weather().nature.drips")
    events = clip("eaves", 4100)
    assert 0<events["drip"]<=js("review.weather().nature.drips")-drops
    view(15)
    clip("trees", 3100)
    for side,yaw,z in [("left",-1.42,-2.88),("right",1.42,-2.88),("far",1.42,1.8)]:
        view([2.49,1.34,z,yaw,0,54])
        report["fireRMS"][side]=js("fireMeter()")
        if side!="far":
            assert clip("fire "+side, 1900)["ember"]>0
    meter=report["fireRMS"]
    print(meter)
    assert meter["left"][0]>meter["left"][1]*5
    assert meter["right"][1]>meter["right"][0]*5
    assert meter["right"][1]>meter["far"][1]*3
    assert state()["events"]["flag"] and state()["events"]["canopy"]
    with wave.open(str(out/"street.wav"),"wb") as f:
        f.setparams((2,2,rate,0,"NONE","NONE"))
        f.writeframes((np.concatenate(clips)*32767).astype("<i2").tobytes())

    # Stop against the brazier boundary with W held, then release and stay still.
    view([2.49,1.34,-3.16,0,0,54])
    before=steps()
    key.down("w")
    wait(860)
    key.up("w")
    wait(410)
    report["blockedSteps"]=steps()-before
    assert report["blockedSteps"]==0
    page.locator("#tour").click()
    wait(1500)
    assert js("review.pose().at(-1)") and steps()==before
    key.press("Escape")
    page.locator("#volume").focus()
    key.press("ArrowLeft")
    assert state()["level"]==64
    page.locator("#sound").click()
    wait(350)
    assert state()["muted"] and state()["state"]=="suspended"
    page.mouse.click(400,400)
    assert state()["state"]=="suspended"
    key.press("m")
    page.wait_for_function("review.audio().state==='running'")

    # A second headless tab may leave both pages visible. If so, dispatch a
    # visibility transition explicitly and report that distinction.
    tab = page.context.new_page()
    tab.bring_to_front()
    wait(350)
    simulated = not js("document.hidden")
    report["visibility"] = "simulated" if simulated else "native"
    if simulated:
        js("""Object.defineProperty(document,'hidden',{configurable:true,value:true});
              document.dispatchEvent(new Event('visibilitychange'))""")
        wait(350)
    assert state()["state"]=="suspended"
    tab.close()
    page.bring_to_front()
    if simulated:
        js("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))")
    page.wait_for_function("review.audio().state==='running'")
    report["controls"]=state()
    report["glError"]=js("document.querySelector('canvas').getContext('webgl2').getError()")
    page.set_viewport_size({"width":375,"height":812})
    box=page.locator("nav").bounding_box()
    assert box["x"]>=0 and box["x"]+box["width"]<=375
    key.press("m")
    page.reload()
    page.wait_for_function("window.review",timeout=60000)
    page.mouse.click(110,140)
    report["reload"]=state()
    assert state()["muted"] and state()["level"]==64 and state()["state"]=="idle"
    key.press("m")
    page.wait_for_function("review.audio().state==='running'")
    assert not report["glError"] and not [m for m in messages if m[0]!="warning"]
    (out/"audio.json").write_text(json.dumps(report,indent=2),encoding="utf8")
    print("Verified stereo, steps, controls and", report["visibility"], "tab change")
    browser.close()
