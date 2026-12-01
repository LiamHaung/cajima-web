// CJMBKS 一頁式網站｜3D 商店卡包輪播
// 移植自 cajima_vue：cardPackageModel.ts、useCardPackageThumb.ts、applyDiffuseToMaterial.ts
// 差異：原版每格一個 WebGL canvas + CSS 3D 圓柱；這裡改為單一 WebGL 場景內的 3D 圓環，
// 同一個 canvas 鋪滿整個區塊，做出沉浸式效果。卡包的朝向、貼圖、燈光參數沿用原專案數值。
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { clone as skeletonClone } from "three/addons/utils/SkeletonUtils.js";

// ---- 原專案參數（cardPackageDefaults.ts / storePreviewTuning.ts / useCardPackageThumb.ts） ----
const SHOP_GLB = "assets/Shop_pack.glb";
const SHOP_PACK_ROTATION_OFFSET_DEG = { x: -95.5, y: 58.5, z: -84.5 };
const CARD_PACKAGE_FRONT_Y_RAD = Math.PI / 2;
const SHOP_PACK_STRAIGHTEN_X_RAD = -0.14;
const SHOP_PACK_STRAIGHTEN_Z_RAD = 0.06;
const ENV = { ambient: 0.55, key: 0.95, fill: 0.55, exposure: 1.08 };
const SWING_TOTAL_DEG = 22;
const SWING_BOB_WORLD = 0.018;
const TRANSITION_SEC = 1;

export const PACKS = [
  { skin: "assets/skins/pack-skin-25.webp", name: "金色神秘包", en: "MYSTERY GOLD", tag: "必中包" },
  { skin: "assets/skins/pack-skin-02.webp", name: "紅火包", en: "INFERNO", tag: "NEW" },
  { skin: "assets/skins/pack-skin-03.webp", name: "霓虹包", en: "NEON", tag: "NEW" },
  { skin: "assets/skins/pack-skin-13.webp", name: "卡包 04", en: "PACK 04", tag: "" },
  { skin: "assets/skins/pack-skin-14.webp", name: "卡包 05", en: "PACK 05", tag: "" },
  { skin: "assets/skins/pack-skin-15.webp", name: "卡包 06", en: "PACK 06", tag: "" },
];

// ---- 貼圖與材質（applyDiffuseToMaterial.ts / configureDeckDiffuse） ----
function configureDeckDiffuse(tex) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(-1, 1); // U 鏡射，與原專案預設一致
  tex.offset.set(1, 0);
  tex.needsUpdate = true;
}
function applyDiffuseToMaterial(mat, diffuse) {
  const m = mat.clone();
  m.map = diffuse;
  if (m.isMeshStandardMaterial) {
    m.color.setRGB(1, 1, 1);
    m.metalness = Math.min(m.metalness, 0.35);
    m.roughness = Math.max(m.roughness, 0.32);
    m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, 1);
    m.emissive.setRGB(0, 0, 0);
    m.emissiveIntensity = 0;
  } else if (m.color) m.color.setRGB(1, 1, 1);
  m.needsUpdate = true;
  return m;
}

// ---- 建立單一卡包（createTexturedCardPackage 的 Shop_pack 分支 + rotationOffset） ----
function buildPack(gltfScene, tex) {
  const model = skeletonClone(gltfScene);
  model.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const next = mats.map((m) => applyDiffuseToMaterial(m, tex));
    o.material = Array.isArray(o.material) ? next : next[0];
  });
  // centerCardPackage
  let box = new THREE.Box3().setFromObject(model);
  model.position.sub(box.getCenter(new THREE.Vector3()));
  // orientCardPackageFrontToCamera + flipShopPackFrontFaceToCamera + straightenShopPackModel
  model.rotation.y = CARD_PACKAGE_FRONT_Y_RAD + Math.PI;
  model.rotation.x += SHOP_PACK_STRAIGHTEN_X_RAD;
  model.rotation.z += SHOP_PACK_STRAIGHTEN_Z_RAD;
  // fitCardPackageToMaxDimension(0.2)
  box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  model.scale.multiplyScalar(0.2 / Math.max(size.x, size.y, size.z, 1e-6));
  box = new THREE.Box3().setFromObject(model);
  model.position.sub(box.getCenter(new THREE.Vector3()));
  // applyRotationOffset（Store 頁預設角度）
  const d2r = Math.PI / 180;
  model.rotation.x += SHOP_PACK_ROTATION_OFFSET_DEG.x * d2r;
  model.rotation.y += SHOP_PACK_ROTATION_OFFSET_DEG.y * d2r;
  model.rotation.z += SHOP_PACK_ROTATION_OFFSET_DEG.z * d2r;
  // 包進外層，外層負責圓環位置、擺動、浮動與 hover 傾斜
  const holder = new THREE.Group();
  holder.add(model);
  box = new THREE.Box3().setFromObject(holder);
  model.position.sub(box.getCenter(new THREE.Vector3()));
  const tilt = new THREE.Group();
  tilt.add(holder);
  return { root: tilt, holder };
}

export async function mountStore(opts) {
  const { stage, onChange, onReady } = opts;
  let packs = opts.packs || PACKS;   // 可指定卡包清單（STEP 2 依分類切換）
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = ENV.exposure;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  stage.appendChild(renderer.domElement);
  Object.assign(renderer.domElement.style, { display: "block", width: "100%", height: "100%", touchAction: "pan-y" });

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.AmbientLight(0xffffff, ENV.ambient));
  const key = new THREE.DirectionalLight(0xfff4ee, ENV.key); key.position.set(3.5, 6, 4); scene.add(key);
  const fill = new THREE.DirectionalLight(0xaaccff, ENV.fill); fill.position.set(-3, 1, -2); scene.add(fill);
  // 品牌霓虹補光：左藍右橘
  const rimL = new THREE.PointLight(0x3d8bff, 1.6, 3); rimL.position.set(-0.7, 0.25, 0.4); scene.add(rimL);
  const rimR = new THREE.PointLight(0xf2883a, 1.6, 3); rimR.position.set(0.7, 0.15, 0.4); scene.add(rimR);

  const camera = new THREE.PerspectiveCamera(36, 1, 0.02, 80);

  const gltf = await new GLTFLoader().loadAsync(SHOP_GLB);
  const texLoader = new THREE.TextureLoader();
  const texCache = new Map();
  const loadTex = (src) => { if (!texCache.has(src)) texCache.set(src, texLoader.loadAsync(src).then((t) => { configureDeckDiffuse(t); t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; })); return texCache.get(src); };
  const textures = await Promise.all(packs.map((p) => loadTex(p.skin)));

  let N = packs.length;
  const R = 0.30; // 圓環半徑（場景單位；對應原版 cylinderRadiusPx 430）
  const ring = new THREE.Group();
  scene.add(ring);
  let items = textures.map((tex, i) => {
    const { root, holder } = buildPack(gltf.scene, tex);
    const pivot = new THREE.Group();
    pivot.add(root);
    ring.add(pivot);
    return { pivot, root, holder, phase: i * 1.3 };
  });

  let active = 0;
  let angle = 0;          // 目前圓環角度（弧度）
  let target = 0;         // 目標角度
  let step = (Math.PI * 2) / N;
  let dragging = false, dragX = 0, dragStartAngle = 0, moved = 0;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const raycaster = new THREE.Raycaster();

  function layout(now) {
    const t = now * 0.001;
    items.forEach((it, i) => {
      // 以「相對主位的格數」排列：包數少（3～5 包）時，相鄰包仍固定排在左右兩側，而不是跑到後排
      let o = i + angle / step; o = ((o + N / 2) % N + N) % N - N / 2;
      const a = o * (Math.PI * 2) / Math.max(N, 6);
      const edge = Math.min(1, Math.max(0, (N / 2 - Math.abs(o)) / 0.35));
      // 後排（轉到背面的卡包）往中間收，避免跟兩側主包拉得太開
      const c = Math.cos(a), x = Math.sin(a) * R * (c < 0 ? 1 + c * 0.62 : 1);
      const z = Math.cos(a) * R - R;
      it.pivot.position.set(x, 0, z);
      // 前方大、兩側小（原版：主位 ×1.5、相鄰 ×1.2、其他 ×1）
      const front = (Math.cos(a) + 1) / 2; // 1 = 正前方
      const s = (0.55 + Math.pow(front, 2.2) * 0.65) * edge;
      it.pivot.scale.setScalar(Math.max(s, 0.0001));
      it.pivot.rotation.y = 0; // 原版 rotateY(θ) translateZ rotateY(-θ)：每包都正對鏡頭
      it.pivot.visible = front > 0.08 && edge > 0.01;
      const isActive = i === active && Math.abs(angle - target) < 0.05;
      const amp = ((SWING_TOTAL_DEG / 2) * Math.PI) / 180;
      if (!reduceMotion) {
        const w = isActive ? 1 : 0.25;
        it.holder.rotation.y = Math.sin(t * 1.65 + it.phase) * amp * w;
        it.holder.position.y = Math.sin(t * 2.08 + 0.9 + it.phase) * SWING_BOB_WORLD * (isActive ? 1.4 : 0.6);
      }
      // hover 傾斜：只作用在主位
      const tx = isActive ? mouse.y * 0.18 : 0;
      const ty = isActive ? mouse.x * 0.32 : 0;
      it.root.rotation.x += (tx - it.root.rotation.x) * 0.08;
      it.root.rotation.y += (ty - it.root.rotation.y) * 0.08;
    });
  }

  function frame() {
    const w = stage.clientWidth, h = stage.clientHeight;
    camera.aspect = w / Math.max(h, 1);
    // 讓主位卡包大約佔畫面高度的 46%
    const fitH = 0.2 * 1.17 / 0.46;
    const dist = fitH / 2 / Math.tan((camera.fov * Math.PI) / 360);
    const narrow = camera.aspect < 1 ? 1 / camera.aspect * 0.7 : 1;
    camera.position.set(0, 0.03, dist * Math.max(narrow, 1) * 1.1);
    camera.lookAt(0, 0.022, 0);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  frame();
  new ResizeObserver(frame).observe(stage);

  // ---- 互動 ----
  const el = renderer.domElement;
  el.addEventListener("pointerdown", (e) => { dragging = true; moved = 0; dragX = e.clientX; dragStartAngle = target; el.setPointerCapture(e.pointerId); });
  el.addEventListener("pointermove", (e) => {
    const r = el.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    if (!dragging) return;
    const dx = e.clientX - dragX; moved = Math.max(moved, Math.abs(dx));
    target = dragStartAngle + (dx / r.width) * Math.PI * 1.4;
  });
  el.addEventListener("pointerup", (e) => {
    dragging = false;
    if (moved < 6) {
      // 點擊：若點到側邊卡包，轉到該包
      const r = el.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = raycaster.intersectObjects(items.map((it) => it.pivot), true)[0];
      if (hit) { const idx = items.findIndex((it) => { let o = hit.object; while (o) { if (o === it.pivot) return true; o = o.parent; } return false; }); if (idx >= 0) { goTo(idx); return; } }
    }
    const k = Math.round(target / step);
    target = k * step;
    active = ((-k % N) + N) % N;
    onChange?.(active, packs[active]);
  });
  el.addEventListener("pointerleave", () => { mouse.x = 0; mouse.y = 0; });

  function goTo(i) {
    const n = ((i % N) + N) % N;
    let diff = n - active;
    if (diff > N / 2) diff -= N;
    if (diff < -N / 2) diff += N;
    target -= diff * step;
    active = n;
    onChange?.(active, packs[active]);
  }

  // 分類主題色：霓虹補光平滑換色
  const tintL = rimL.color.clone(), tintR = rimR.color.clone();
  function setTint(hex) { const c = new THREE.Color(hex); tintL.copy(c); tintR.copy(c).offsetHSL(0.02, 0, 0.08); }
  let visible = true;
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; }).observe(stage);
  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    if (!visible) return;
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    const k = dragging ? 0.35 : 1 - Math.exp(-dt * (4 / TRANSITION_SEC));
    angle += (target - angle) * k;
    rimL.color.lerp(tintL, 0.06); rimR.color.lerp(tintR, 0.06);
    layout(now);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(loop);
  onChange?.(active, packs[active]);
  onReady?.();

  // 換一組卡包（分類切換）：淡出 → 重建圓環 → 淡入
  let swapId = 0;
  async function setPacks(list, startIndex = 0) {
    const id = ++swapId;
    const texs = await Promise.all(list.map((p) => loadTex(p.skin)));
    if (id !== swapId) return;
    const el2 = renderer.domElement;
    el2.style.transition = "opacity .25s ease"; el2.style.opacity = "0";
    await new Promise((r) => setTimeout(r, 260));
    if (id !== swapId) return;
    items.forEach((it) => ring.remove(it.pivot));
    packs = list; N = list.length; step = (Math.PI * 2) / N;
    items = texs.map((tex, i) => { const { root, holder } = buildPack(gltf.scene, tex); const pivot = new THREE.Group(); pivot.add(root); ring.add(pivot); return { pivot, root, holder, phase: i * 1.3 }; });
    active = ((startIndex % N) + N) % N; target = -active * step; angle = target + step * 0.6;
    onChange?.(active, packs[active]);
    el2.style.opacity = "1";
  }
  return { next: () => goTo(active + 1), prev: () => goTo(active - 1), goTo, setTint, setPacks };
}
