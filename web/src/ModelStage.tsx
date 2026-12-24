import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";
import { Box, Camera, Film, RotateCcw, Upload } from "lucide-react";
import { useStudio } from "./studio";
import { api, B, Modal, notice } from "./ui";
import type { Asset, Layer } from "./model";

type Runtime = {
  renderer: any;
  scene: any;
  camera: any;
  root: any;
  mixer: any;
  action: any;
  clips: any[];
  clip: any;
  clipDuration: number;
  playing: boolean;
  time: number;
  rotate: boolean;
  frame: number;
  last: number;
  uiAt: number;
  theta: number;
  phi: number;
  distance: number;
  target: any;
};

const uid = () => crypto.randomUUID().replaceAll("-", "").slice(0, 16);
const dynamicImport = (src: string) => import(/* @vite-ignore */ src);

export default function ModelStage() {
  const { add, open, refresh } = useStudio();
  const mount = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const runtime = useRef<Runtime | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [clipIndex, setClipIndex] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordSupported] = useState(
    () =>
      typeof MediaRecorder !== "undefined" &&
      !!HTMLCanvasElement.prototype.captureStream,
  );

  useEffect(() => {
    if (!file || !mount.current) return;
    let disposed = false;
    let own: Runtime | null = null;
    let url = "";
    setLoading(true);
    setError("");
    setTime(0);
    setClipIndex(0);
    setPlaying(false);
    (async () => {
      try {
        if (!file.name.toLowerCase().endsWith(".glb"))
          throw Error("Choose a self-contained .glb file.");
        if (file.size > 200 * 1024 * 1024)
          throw Error("GLB files must be smaller than 200 MiB.");
        const THREE = await dynamicImport("/vendor/three/three.module.min.js");
        const { GLTFLoader } = await dynamicImport(
          "/vendor/three/GLTFLoader.js",
        );
        if (disposed) return;
        const host = mount.current;
        if (!host) return;
        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          preserveDrawingBuffer: true,
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(host.clientWidth || 640, host.clientHeight || 420);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        const scene = new THREE.Scene();
        scene.background = new THREE.Color("#171c25");
        scene.add(new THREE.HemisphereLight(0xddeaff, 0x37313e, 2.1));
        const key = new THREE.DirectionalLight(0xfff2dc, 3.2);
        key.position.set(4, 7, 6);
        scene.add(key);
        const rim = new THREE.DirectionalLight(0x81aaff, 1.4);
        rim.position.set(-5, 3, -4);
        scene.add(rim);
        const camera = new THREE.PerspectiveCamera(
          42,
          (host.clientWidth || 640) / (host.clientHeight || 420),
          0.01,
          10000,
        );
        const manager = new THREE.LoadingManager();
        url = URL.createObjectURL(file);
        manager.setURLModifier((request: string) => {
          if (
            request === url ||
            request.startsWith("data:") ||
            request.startsWith("blob:")
          )
            return request;
          throw Error(
            "This viewer accepts embedded GLB resources only. External model files were blocked.",
          );
        });
        const loader = new GLTFLoader(manager);
        const gltf: any = await new Promise((resolve, reject) =>
          loader.load(url, resolve, undefined, reject),
        );
        if (disposed) return;
        const root = gltf.scene;
        host.replaceChildren(renderer.domElement);
        scene.add(root);
        const bounds = new THREE.Box3().setFromObject(root);
        const center = bounds.getCenter(new THREE.Vector3());
        const size = bounds.getSize(new THREE.Vector3());
        root.position.sub(center);
        const radius = Math.max(size.x, size.y, size.z, 0.25);
        const distance = radius * 2.8;
        const target = new THREE.Vector3(0, 0, 0);
        const theta = Math.PI / 4;
        const phi = Math.PI / 2.6;
        const positionCamera = (rt: Runtime) => {
          const sin = Math.sin(rt.phi);
          rt.camera.position.set(
            rt.distance * sin * Math.sin(rt.theta),
            rt.distance * Math.cos(rt.phi),
            rt.distance * sin * Math.cos(rt.theta),
          );
          rt.camera.position.add(rt.target);
          rt.camera.lookAt(rt.target);
        };
        const mixer = new THREE.AnimationMixer(root);
        own = {
          renderer,
          scene,
          camera,
          root,
          mixer,
          clips: gltf.animations || [],
          clip: null,
          action: null,
          clipDuration: 0,
          playing: false,
          time: 0,
          rotate: false,
          frame: 0,
          last: 0,
          uiAt: 0,
          theta,
          phi,
          distance,
          target,
        };
        runtime.current = own;
        if (own.clips.length) {
          own.clip = own.clips[0];
          own.clipDuration = own.clip.duration || 0;
          own.action = own.mixer.clipAction(own.clip);
          own.action.play();
          own.action.paused = true;
        }
        positionCamera(own);
        const tick = (stamp: number) => {
          if (disposed || !own) return;
          const delta = own.last
            ? Math.min((stamp - own.last) / 1000, 0.05)
            : 0;
          own.last = stamp;
          if (own.playing) {
            own.mixer.update(delta);
            own.time = own.clipDuration ? own.mixer.time % own.clipDuration : 0;
            if (stamp - own.uiAt > 120) {
              own.uiAt = stamp;
              setTime(own.time);
            }
          }
          if (own.rotate) own.root.rotation.y += delta * 0.55;
          own.renderer.render(own.scene, own.camera);
          own.frame = requestAnimationFrame(tick);
        };
        own.frame = requestAnimationFrame(tick);
        const resize = () => {
          if (!own || !host.isConnected) return;
          own.camera.aspect = host.clientWidth / Math.max(1, host.clientHeight);
          own.camera.updateProjectionMatrix();
          own.renderer.setSize(host.clientWidth, host.clientHeight);
        };
        const observer = new ResizeObserver(resize);
        observer.observe(host);
        (own as any).observer = observer;
        if (!gltf.animations?.length) setClipIndex(-1);
      } catch (e) {
        if (!disposed) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!disposed) setLoading(false);
      }
    })();
    return () => {
      disposed = true;
      if (own) {
        cancelAnimationFrame(own.frame);
        (own as any).observer?.disconnect();
        own.mixer.stopAllAction();
        own.scene.traverse((o: any) => {
          o.geometry?.dispose?.();
          if (Array.isArray(o.material))
            o.material.forEach((m: any) => m.dispose?.());
          else o.material?.dispose?.();
        });
        own.renderer.dispose();
        own.renderer.domElement.remove();
        if (runtime.current === own) runtime.current = null;
      }
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    const rt = runtime.current;
    if (!rt) return;
    rt.playing = playing;
    if (rt.action) rt.action.paused = !playing;
    if (!playing && rt.clip) {
      const paused = rt.action.paused;
      rt.action.paused = false;
      rt.mixer.setTime(time);
      rt.action.paused = paused;
      rt.time = time;
    }
  }, [playing, time]);

  function selectClip(index: number) {
    const rt = runtime.current;
    if (!rt) return;
    rt.mixer.stopAllAction();
    rt.clip = index >= 0 ? rt.clips[index] : null;
    rt.clipDuration = rt.clip?.duration || 0;
    rt.time = 0;
    rt.mixer.setTime(0);
    if (rt.clip) {
      rt.action = rt.mixer.clipAction(rt.clip);
      rt.action.play();
      rt.action.paused = !playing;
    } else {
      rt.action = null;
    }
    setTime(0);
    setClipIndex(index);
  }

  function seek(value: number) {
    const rt = runtime.current;
    if (!rt) return;
    rt.time = value;
    const paused = rt.action?.paused;
    if (rt.action) rt.action.paused = false;
    rt.mixer.setTime(value);
    if (rt.action) rt.action.paused = paused;
    setTime(value);
  }

  function orbitStart(e: ReactPointerEvent<HTMLDivElement>) {
    const rt = runtime.current;
    if (!rt) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const theta = rt.theta;
    const phi = rt.phi;
    e.currentTarget.setPointerCapture(e.pointerId);
    const move = (event: PointerEvent) => {
      const current = runtime.current;
      if (!current) return;
      current.theta = theta - (event.clientX - startX) * 0.008;
      current.phi = Math.max(
        0.12,
        Math.min(Math.PI - 0.12, phi + (event.clientY - startY) * 0.008),
      );
      const sin = Math.sin(current.phi);
      current.camera.position.set(
        current.distance * sin * Math.sin(current.theta),
        current.distance * Math.cos(current.phi),
        current.distance * sin * Math.cos(current.theta),
      );
      current.camera.position.add(current.target);
      current.camera.lookAt(current.target);
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end, { once: true });
  }

  function zoom(e: ReactWheelEvent<HTMLDivElement>) {
    const rt = runtime.current;
    if (!rt) return;
    rt.distance = Math.max(
      0.1,
      Math.min(100000, rt.distance * (e.deltaY > 0 ? 1.08 : 0.92)),
    );
    const sin = Math.sin(rt.phi);
    rt.camera.position.set(
      rt.distance * sin * Math.sin(rt.theta),
      rt.distance * Math.cos(rt.phi),
      rt.distance * sin * Math.cos(rt.theta),
    );
    rt.camera.position.add(rt.target);
    rt.camera.lookAt(rt.target);
  }

  async function uploadBlob(blob: Blob, name: string, kind: "image" | "video") {
    const form = new FormData();
    const safeName = name.replace(/[^A-Za-z0-9_. -]/g, "_");
    form.append("file", new File([blob], safeName, { type: blob.type }));
    const asset = await api<Asset>("assets", form);
    await refresh();
    const layer: Layer = {
      id: uid(),
      name: kind === "image" ? "3D render" : "3D orbit clip",
      type: kind,
      text: "",
      src: asset.src,
      x: 50,
      y: 50,
      size: 85,
      rotation: 0,
      opacity: 1,
      color: "#FFFFFF",
      font: "Arial",
      motion: "",
      effect: "",
      hidden: false,
      origin: "",
      code: "",
    };
    add(layer);
    open("");
    return asset;
  }

  async function bakeStill() {
    const canvas = runtime.current?.renderer.domElement as
      HTMLCanvasElement | undefined;
    if (!canvas) return;
    setLoading(true);
    setError("");
    try {
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) =>
            b
              ? resolve(b)
              : reject(Error("Could not capture the current frame.")),
          "image/png",
        ),
      );
      await uploadBlob(
        blob,
        `${file?.name.replace(/\.glb$/i, "") || "model"}-still.png`,
        "image",
      );
      notice("3D still added to the current scene.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  async function recordOrbit() {
    const rt = runtime.current;
    if (!rt || !recordSupported) return;
    setRecording(true);
    setError("");
    let stream: MediaStream | undefined;
    const angle = rt.root.rotation.y;
    try {
      stream = (rt.renderer.domElement as HTMLCanvasElement).captureStream(30);
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm";
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      const chunks: BlobPart[] = [];
      const done = new Promise<Blob>((resolve, reject) => {
        recorder.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        recorder.onerror = () =>
          reject(Error("The browser could not record this preview."));
        recorder.onstop = () =>
          resolve(new Blob(chunks, { type: "video/webm" }));
      });
      const wasPlaying = rt.playing;
      rt.rotate = true;
      recorder.start();
      await new Promise((resolve) => window.setTimeout(resolve, 5000));
      recorder.stop();
      rt.rotate = false;
      rt.playing = wasPlaying;
      const blob = await done;
      if (runtime.current !== rt) return;
      await uploadBlob(
        blob,
        `${file?.name.replace(/\.glb$/i, "") || "model"}-orbit.webm`,
        "video",
      );
      notice("3D orbit clip added to the current scene.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      rt.rotate = false;
      rt.root.rotation.y = angle;
      stream?.getTracks().forEach((t) => t.stop());
      setRecording(false);
    }
  }

  return (
    <Modal title="Import a 3D model" close={() => open("")} wide>
      <div className="modelStage">
        <section className="modelStage__viewer" aria-label="3D model preview">
          <div
            className="modelStage__canvas"
            onPointerDown={orbitStart}
            onWheel={zoom}
          >
            <div ref={mount} style={{ position: "absolute", inset: 0 }} />
            {!runtime.current && !loading && (
              <div className="modelStage__empty">
                <Box size={25} />
                <strong>Choose a self-contained GLB file</strong>
                <span>Drag to orbit · scroll to zoom</span>
              </div>
            )}
            {loading && (
              <div className="modelStage__loading" role="status">
                Loading model…
              </div>
            )}
          </div>
          {error && (
            <div className="modelStage__error" role="alert">
              {error}
            </div>
          )}
          <div className="modelStage__toolbar">
            <label className="btn modelStage__pick">
              <Upload size={15} />
              {file ? file.name : "Choose GLB"}
              <input
                ref={fileInput}
                type="file"
                accept=".glb,model/gltf-binary"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </label>
            <span className="modelStage__help">
              Drag to orbit · scroll to zoom
            </span>
            {file && (
              <B
                tip="Choose another model"
                onClick={() => fileInput.current?.click()}
              >
                <RotateCcw size={15} />
              </B>
            )}
          </div>
        </section>
        <section className="modelStage__controls">
          <div className="modelStage__heading">
            <div>
              <h3>Model preview</h3>
              <p>
                Open a local GLB. Embedded textures and data stay in this
                browser.
              </p>
            </div>
          </div>
          <label className="modelStage__field">
            Animation
            <select
              aria-label="Animation"
              value={clipIndex}
              disabled={!runtime.current?.clips.length}
              onChange={(e) => selectClip(Number(e.target.value))}
            >
              {runtime.current?.clips.length ? (
                runtime.current.clips.map((clip, i) => (
                  <option key={i} value={i}>
                    {clip.name || `Animation ${i + 1}`}
                  </option>
                ))
              ) : (
                <option value={-1}>No animation in this model</option>
              )}
            </select>
          </label>
          <label className="modelStage__field">
            Time · {time.toFixed(2)}s
            <input
              type="range"
              min="0"
              max={runtime.current?.clipDuration || 1}
              step="0.01"
              value={Math.min(time, runtime.current?.clipDuration || 1)}
              disabled={!runtime.current?.clipDuration}
              onChange={(e) => seek(Number(e.target.value))}
            />
          </label>
          <div className="modelStage__actions">
            <B
              className="primary"
              disabled={!runtime.current?.clips.length || loading}
              onClick={() => setPlaying((v) => !v)}
            >
              {playing ? "Pause animation" : "Play animation"}
            </B>
            <B disabled={!runtime.current || loading} onClick={bakeStill}>
              <Camera size={15} /> Add still to scene
            </B>
            {recordSupported && (
              <B
                disabled={!runtime.current || loading || recording}
                onClick={recordOrbit}
              >
                <Film size={15} />
                {recording ? "Recording 5s orbit…" : "Record 5s orbit clip"}
              </B>
            )}
          </div>
          <div className="modelStage__note">
            <strong>Local preview</strong>
            <span>
              External file references are blocked. PNG stills and WebM clips
              are uploaded as normal MotionStudio assets before adding them to
              the current scene.
            </span>
          </div>
        </section>
      </div>
    </Modal>
  );
}
