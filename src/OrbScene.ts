import {
  CanvasTexture, DoubleSide, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
  MeshMatcapMaterial, PerspectiveCamera, RingGeometry, Scene, SphereGeometry, SRGBColorSpace,
  WebGLRenderer, WireframeGeometry,
} from 'three';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';

// Paint the reflected horizon and softbox lights once, in view-normal space.
function chrome() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  // Aim the brightest reflection at the flat faces of the palm as it turns.
  const sky = ctx.createLinearGradient(142, 78, 370, 590);
  ['#e4fff8','#7ab3ca','#9bc4ca','#fafff1','#9bc4ca','#173245','#062235','#548797','#cdfaff','#254052','#a0eed6']
    .forEach((color, i) => sky.addColorStop(i / 10, color));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 512);
  const rim = ctx.createRadialGradient(256, 256, 170, 256, 256, 256);
  rim.addColorStop(0, '#284b5800');
  rim.addColorStop(.74, '#164153a0');
  rim.addColorStop(1, '#edffff');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, 512, 512);
  for (const [x,y,r] of [[134,155,85],[349,340,50],[400,140,32]]) {
    const light = ctx.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0, 'white');
    light.addColorStop(1, '#ffffff00');
    ctx.fillStyle = light;
    ctx.fillRect(0,0,512,512);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function mountOrb(canvas: HTMLCanvasElement, reduced: boolean, isListening: () => boolean) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const globe = canvas.parentElement!;
  function resize() {
    const size = globe.clientWidth;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, 2048 / Math.max(size, 1)));
    renderer.setSize(size, size, false);
  }
  resize();
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, .1, 20);
  camera.position.z = 5;
  const reflection = chrome();
  const core = new Group();
  let disposed = false;
  // Voxel faces have separate vertices for crisp edges and baked contact shadows.
  new PLYLoader().loadAsync('/art/hand.ply').then(geometry => {
    if (disposed) {
      geometry.dispose();
      return;
    }
    geometry.computeVertexNormals();
    core.add(new Mesh(geometry, new MeshMatcapMaterial({ matcap: reflection, vertexColors: true })));
    if (reduced) redraw();
  }).catch(() => { /* Keep the still render if the mesh is unavailable. */ });
  const sphere = new SphereGeometry(1.13, 32, 20);
  const grid = new LineSegments(new WireframeGeometry(sphere),
    new LineBasicMaterial({ color: 0xc8fffa, transparent: true, opacity: .12 }));
  sphere.dispose();
  const rings = new Group();
  for (const [radius, width, tilt, alpha] of [[1.55,.009,1.29,.9],[1.62,.004,1.29,.6],[1.43,.035,1.18,.26],[1.68,.005,1.45,.7]]) {
    const ring = new Mesh(new RingGeometry(radius, radius + width, 256),
      new MeshBasicMaterial({ color: 0xc7ffff, side: DoubleSide, transparent: true, opacity: alpha }));
    ring.rotation.x = tilt;
    rings.add(ring);
  }
  const rotor = new Group();
  rotor.add(core, grid, rings);
  scene.add(rotor);
  const globeStyle = getComputedStyle(globe);
  let frame = 0;
  let last = performance.now();
  let blend = 0;
  function draw(time: number) {
    const t = reduced ? 0 : time / 1000;
    const target = isListening() ? 1 : 0;
    const elapsed = Math.max(0, time - last);
    const step = reduced ? 1 : Math.min(1, elapsed / 550);
    last = time;
    blend += Math.max(-step, Math.min(step, target - blend));
    const mix = blend * blend * (3 - 2 * blend);
    core.scale.setScalar(1 - mix * .99);
    core.visible = mix < 1;
    rings.rotation.y = mix * .55;
    grid.material.opacity = .12 + mix * .12;
    // Keep both raised fingers in silhouette as the palm turns.
    core.rotation.set(.14 + .045 * Math.sin(t * .41), -.34 + .135 * Math.sin(t * .29), mix * Math.PI);
    grid.rotation.set(.22, t * .15, .35);
    rings.rotation.z = .34 + .12 * Math.sin(t * .36);
    // CSS is clockwise, Three.js is counterclockwise.
    rotor.rotation.z = -Number(globeStyle.getPropertyValue('--orb-turn')) * Math.PI / 180;
    renderer.render(scene, camera);
    if (core.children.length && !canvas.dataset.ready) canvas.dataset.ready = 'true';
    if (!reduced) frame = requestAnimationFrame(draw);
  }
  function redraw() { draw(performance.now()); }
  redraw();
  const observer = new ResizeObserver(() => {
    resize();
    if (reduced) redraw();
  });
  observer.observe(globe);
  function dispose() {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    delete canvas.dataset.ready;
    scene.traverse(object => {
      if (object instanceof Mesh || object instanceof LineSegments) {
        object.geometry.dispose();
        object.material.dispose();
      }
    });
    reflection.dispose();
    renderer.dispose();
  }
  return { redraw, dispose };
}
