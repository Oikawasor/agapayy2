import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowRight,
  Building2,
  Camera,
  CameraOff,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  Eye,
  EyeOff,
  ImagePlus,
  Link2,
  MapPin,
  Maximize2,
  Moon,
  Phone,
  RotateCcw,
  Sun,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { EvacuationCenter, ShelterPhotoSlot } from '../types/resilink';
import { useResilink } from '../context/ResilinkContext';
import { AlertBadge } from './ModuleChrome';
import {
  deriveShelterArchetype,
  deriveShelterTerrain,
  getFacilityArchitectureSpec,
} from '../utils/shelterArchitecture';
import {
  compressImageFileToDataUrl,
  FacilityPhotoItem,
} from '../utils/shelterPhotos';
import { useFacilityPhotos } from '../hooks/useFacilityPhotos';
import { buildShelter3DScene } from './shelter3d/buildShelter3DScene';

export { deriveShelterArchetype, deriveShelterTerrain };

export interface EvacuationCenter3DModalProps {
  center: EvacuationCenter | null;
  onClose: () => void;
  isPublicView?: boolean;
  onManageEvacuees?: (center: EvacuationCenter) => void;
}

type CameraPresetId = 'cutaway' | 'exterior' | 'inside' | 'entrance';
type LightingMode = 'studio' | 'daylight';

interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  roofOpen: boolean;
}

const CAMERA_PRESETS: Record<CameraPresetId, CameraPreset> = {
  cutaway: {
    id: 'cutaway',
    label: 'Cutaway Floor Plan',
    position: [19.5, 16.5, 20.5],
    target: [0, 1.2, 0.2],
    roofOpen: true,
  },
  exterior: {
    id: 'exterior',
    label: 'Exterior 360°',
    position: [27.5, 18.2, 26.5],
    target: [0, 2.4, 0],
    roofOpen: false,
  },
  inside: {
    id: 'inside',
    label: 'Inside Hall',
    position: [-8.8, 7.4, 9.2],
    target: [0.5, 1.2, -0.8],
    roofOpen: true,
  },
  entrance: {
    id: 'entrance',
    label: 'Entrance Ramp',
    position: [5.8, 5.6, 18.4],
    target: [0.5, 1.4, 6.4],
    roofOpen: false,
  },
};

// Pre-allocated math helpers outside RAF loop (zero GC churn)
const _projVec = new THREE.Vector3();
const _studioBg = new THREE.Color('#0B1220');
const _daylightBg = new THREE.Color('#DCE6F2');

function detectSoftwareWebGL(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl =
      (testCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (testCanvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Microsoft Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

const EvacuationCenter3DViewport: React.FC<{
  center: EvacuationCenter;
  preset: CameraPresetId;
  lightingMode: LightingMode;
  showLabels: boolean;
  resetToken: number;
}> = ({ center, preset, lightingMode, showLabels, resetToken }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [contextLost, setContextLost] = useState(false);

  const archSpec = useMemo(() => getFacilityArchitectureSpec(center), [center]);

  const initialPreset = CAMERA_PRESETS.cutaway;
  const targetGoalRef = useRef({
    pos: new THREE.Vector3(...initialPreset.position),
    target: new THREE.Vector3(...initialPreset.target),
    roofOpen: initialPreset.roofOpen,
    active: false,
  });
  const lightingGoalRef = useRef<LightingMode>(lightingMode);
  const showLabelsRef = useRef<boolean>(showLabels);
  const isInteriorModeRef = useRef<boolean>(preset === 'cutaway' || preset === 'inside');
  const requestRenderRef = useRef<() => void>(() => {});
  const updateLabelsRef = useRef<() => void>(() => {});

  // Sync preset & reset transitions without re-mounting WebGL scene
  useEffect(() => {
    const p = CAMERA_PRESETS[preset];
    isInteriorModeRef.current = preset === 'cutaway' || preset === 'inside';
    targetGoalRef.current = {
      pos: new THREE.Vector3(...p.position),
      target: new THREE.Vector3(...p.target),
      roofOpen: p.roofOpen,
      active: true,
    };
    updateLabelsRef.current();
    requestRenderRef.current();
  }, [preset, resetToken]);

  useEffect(() => {
    lightingGoalRef.current = lightingMode;
    requestRenderRef.current();
  }, [lightingMode]);

  useEffect(() => {
    showLabelsRef.current = showLabels;
    updateLabelsRef.current();
    requestRenderRef.current();
  }, [showLabels]);

  const [roomLabels, setRoomLabels] = useState(() =>
    [] as Array<{ id: string; label: string; worldPos: THREE.Vector3; swatchClass: string }>
  );

  // Complete architectural 3D scene rebuild whenever center.id changes
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(320, container.clientWidth);
    const height = Math.max(280, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = (lightingGoalRef.current === 'studio' ? _studioBg : _daylightBg).clone();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.25, 190);
    camera.position.set(...CAMERA_PRESETS.cutaway.position);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 10;
    controls.maxDistance = 56;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.target.set(...CAMERA_PRESETS.cutaway.target);
    controls.update();

    const onControlStart = () => {
      targetGoalRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const built = buildShelter3DScene(center, scene, isSoftwareGl, maxAniso);
    setRoomLabels(built.roomLabels);

    // Apply initial Roof Open / Closed state
    const initRoofOpen = targetGoalRef.current.roofOpen;
    built.roofGroup.position.y = initRoofOpen ? 7.8 : 0;
    built.roofGroup.visible = !initRoofOpen;
    built.upperCutawayGroup.visible = !initRoofOpen;
    built.cutawayCapsGroup.visible = initRoofOpen;
    const initOpacity = initRoofOpen ? 0 : 1;
    built.roofFadableMats.forEach((m) => {
      if ('opacity' in m) (m as THREE.MeshStandardMaterial).opacity = initOpacity;
    });

    // Permanent architectural lighting rig (zero dark frames)
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.88);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6e5, 1.6);
    keyLight.position.set(18, 26, 16);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(isSoftwareGl ? 1024 : 2048, isSoftwareGl ? 1024 : 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 70;
    keyLight.shadow.camera.left = -26;
    keyLight.shadow.camera.right = 26;
    keyLight.shadow.camera.top = 24;
    keyLight.shadow.camera.bottom = -24;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 2.5;
    scene.add(keyLight);

    const interiorLights: THREE.PointLight[] = [];
    built.roomLightCoords.forEach(([lx, ly, lz]) => {
      const pt = new THREE.PointLight(0xfde68a, 1.2, 18, 1.5);
      pt.position.set(lx, ly, lz);
      scene.add(pt);
      interiorLights.push(pt);
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const updateLabelPositionsDirect = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (!w || !h) return;
      const shouldShow = showLabelsRef.current && isInteriorModeRef.current;

      for (let i = 0; i < built.roomLabels.length; i++) {
        const specItem = built.roomLabels[i];
        const el = labelRefs.current[specItem.id];
        if (!el) continue;

        if (!shouldShow) {
          el.style.opacity = '0';
          continue;
        }

        _projVec.copy(specItem.worldPos).project(camera);
        const inFront = _projVec.z >= -1 && _projVec.z <= 1;
        if (!inFront) {
          el.style.opacity = '0';
          continue;
        }

        const px = Math.round(((_projVec.x + 1) * 0.5) * w);
        const py = Math.round(((-_projVec.y + 1) * 0.5) * h);
        el.style.opacity = '1';
        el.style.transform = `translate3d(${px}px, ${py}px, 0) translate(-50%, -100%)`;
      }
    };
    updateLabelsRef.current = updateLabelPositionsDirect;

    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) return;
            const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (status === gl.UNSIGNALED) {
              timerId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              timerId = window.setTimeout(cb, 80);
            }
          };
          timerId = window.setTimeout(poll, 5);
          return;
        }
      } catch {
        // fallback below
      }
      timerId = window.setTimeout(cb, 80);
    };

    const tick = (now: number) => {
      rafId = 0;
      renderDirty = false;
      if (disposed) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      let needsMoreFrames = false;

      const isStudio = lightingGoalRef.current === 'studio';
      const targetBg = isStudio ? _studioBg : _daylightBg;
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(targetBg, Math.min(1, dt * 8));
        const bgDiff =
          Math.abs(scene.background.r - targetBg.r) +
          Math.abs(scene.background.g - targetBg.g) +
          Math.abs(scene.background.b - targetBg.b);
        if (bgDiff > 0.01) {
          needsMoreFrames = true;
        } else {
          scene.background.copy(targetBg);
        }
      }

      const targetKey = isStudio ? 1.45 : 1.85;
      const targetHemi = isStudio ? 0.85 : 1.05;
      const targetPt = isStudio ? 1.65 : 0.95;
      if (
        Math.abs(keyLight.intensity - targetKey) > 0.02 ||
        Math.abs(hemiLight.intensity - targetHemi) > 0.02
      ) {
        keyLight.intensity = THREE.MathUtils.damp(keyLight.intensity, targetKey, 8, dt);
        hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, targetHemi, 8, dt);
        interiorLights.forEach((pt) => {
          pt.intensity = THREE.MathUtils.damp(pt.intensity, targetPt, 8, dt);
        });
        needsMoreFrames = true;
      } else {
        keyLight.intensity = targetKey;
        hemiLight.intensity = targetHemi;
        interiorLights.forEach((pt) => {
          pt.intensity = targetPt;
        });
      }

      // Smooth Roof Lift + Fade Transition
      const goal = targetGoalRef.current;
      const targetRoofY = goal.roofOpen ? 7.8 : 0;
      const targetRoofOpacity = goal.roofOpen ? 0 : 1;
      const currentOpacity = built.roofPanelMat.opacity;

      if (
        Math.abs(built.roofGroup.position.y - targetRoofY) > 0.04 ||
        Math.abs(currentOpacity - targetRoofOpacity) > 0.02
      ) {
        built.roofGroup.visible = true;
        built.roofGroup.position.y = THREE.MathUtils.damp(
          built.roofGroup.position.y,
          targetRoofY,
          7.5,
          dt
        );
        const nextOpacity = THREE.MathUtils.damp(currentOpacity, targetRoofOpacity, 8.5, dt);
        built.roofFadableMats.forEach((m) => {
          if ('opacity' in m) {
            (m as THREE.MeshStandardMaterial).opacity =
              m === built.roofSkylightMat ? nextOpacity * 0.72 : nextOpacity;
          }
        });
        needsMoreFrames = true;
      } else {
        built.roofGroup.position.y = targetRoofY;
        built.roofFadableMats.forEach((m) => {
          if ('opacity' in m) {
            (m as THREE.MeshStandardMaterial).opacity =
              m === built.roofSkylightMat ? targetRoofOpacity * 0.72 : targetRoofOpacity;
          }
        });
        built.roofGroup.visible = !goal.roofOpen;
      }
      built.upperCutawayGroup.visible = !goal.roofOpen;
      built.cutawayCapsGroup.visible = goal.roofOpen;

      if (goal.active) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, 7.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, 7.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, 7.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, goal.target.x, 7.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, goal.target.y, 7.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, goal.target.z, 7.5, dt);

        if (
          camera.position.distanceTo(goal.pos) < 0.06 &&
          controls.target.distanceTo(goal.target) < 0.06
        ) {
          camera.position.copy(goal.pos);
          controls.target.copy(goal.target);
          goal.active = false;
        } else {
          needsMoreFrames = true;
        }
      }

      const controlsChanged = controls.update();
      if (controlsChanged) needsMoreFrames = true;

      renderer.render(scene, camera);
      updateLabelPositionsDirect();

      const done = () => {
        renderBusy = false;
        if (!disposed && (needsMoreFrames || renderDirty)) {
          requestRender();
        }
      };

      if (isSoftwareGl) {
        afterDraw(done);
      } else {
        done();
      }
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    };
    requestRenderRef.current = requestRender;

    const onControlsChange = () => requestRender();
    controls.addEventListener('change', onControlsChange);

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(280, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    requestRender();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (timerId) clearTimeout(timerId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlsChange);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      built.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // Rebuild full 3D architectural model whenever the selected evacuation center changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center.id]);

  return (
    <div className="relative h-[340px] lg:h-[520px] w-full rounded-xl overflow-hidden border border-[#CBD5E1] dark:border-slate-700 bg-[#0B1220] select-none touch-none">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing touch-none" />

      {contextLost && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0B1220]/95 text-white text-xs font-semibold">
          Restoring 3D architectural viewport...
        </div>
      )}

      {/* Top-Left Architectural HUD Badge */}
      <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
        <div className="px-3 py-1.5 rounded-lg bg-[#0B1220]/95 border border-slate-700 text-white shadow-md">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#F59E0B]">
            <Compass className="w-3.5 h-3.5" />
            <span>{archSpec.formLabel}</span>
          </div>
          <div className="text-[10px] text-slate-300 mt-0.5">
            {archSpec.terrainLabel} · {CAMERA_PRESETS[preset].label} ·{' '}
            {lightingMode === 'studio' ? 'Studio Mode' : 'Daylight Mode'}
          </div>
        </div>
      </div>

      {/* Dynamic Facility Zone Labels */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {roomLabels.map((lbl) => (
          <div
            key={lbl.id}
            ref={(el) => {
              labelRefs.current[lbl.id] = el;
            }}
            style={{
              opacity: 0,
              willChange: 'transform, opacity',
            }}
            className="pointer-events-none absolute top-0 left-0 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0B1220]/90 border border-slate-600/80 text-white shadow-md whitespace-nowrap"
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${lbl.swatchClass}`} />
            <span className="text-[11px] font-semibold leading-none">{lbl.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const EvacuationCenter3DModal: React.FC<EvacuationCenter3DModalProps> = ({
  center,
  onClose,
  isPublicView = false,
  onManageEvacuees,
}) => {
  const { state, updateShelterCustomPhoto } = useResilink();
  const [preset, setPreset] = useState<CameraPresetId>('cutaway');
  const [lightingMode, setLightingMode] = useState<LightingMode>('studio');
  const [showLabels, setShowLabels] = useState(true);
  const [resetToken, setResetToken] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  // Real on-site photo upload / URL override dialog state
  const [replaceSlot, setReplaceSlot] = useState<FacilityPhotoItem | null>(null);
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [savingPhoto, setSavingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Resolve live shelter record from context so Firestore photo updates reflect immediately
  const liveCenter = useMemo(() => {
    if (!center) return null;
    return state.evacuationCenters.find((c) => c.id === center.id) ?? center;
  }, [center, state.evacuationCenters]);

  const {
    photos: facilityPhotos,
    loading: loadingFacilityPhotos,
    markUrlFailed,
    clearFailedUrl,
  } = useFacilityPhotos(liveCenter);

  useEffect(() => {
    if (center) {
      setPreset('cutaway');
      setLightingMode('studio');
      setShowLabels(true);
      setLightboxIdx(null);
      setReplaceSlot(null);
      setCustomUrlInput('');
      setUploadError('');
    }
  }, [center?.id]);

  const archSpec = useMemo(
    () => (liveCenter ? getFacilityArchitectureSpec(liveCenter) : null),
    [liveCenter]
  );

  useEffect(() => {
    if (!liveCenter) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (replaceSlot) setReplaceSlot(null);
        else if (lightboxIdx !== null) setLightboxIdx(null);
        else onClose();
      } else if (lightboxIdx !== null && !replaceSlot && e.key === 'ArrowRight') {
        setLightboxIdx((i) => (i === null ? null : (i + 1) % facilityPhotos.length));
      } else if (lightboxIdx !== null && !replaceSlot && e.key === 'ArrowLeft') {
        setLightboxIdx((i) =>
          i === null ? null : (i - 1 + facilityPhotos.length) % facilityPhotos.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [liveCenter, lightboxIdx, replaceSlot, facilityPhotos.length, onClose]);

  if (!liveCenter || !archSpec) return null;

  const liveCheckedInCount = state.evacuees.filter(
    (e) => e.evacuationCenterId === liveCenter.id && e.status === 'Checked in'
  ).length;
  const checkedIn = Math.max(liveCheckedInCount, liveCenter.checkedIn);
  const availableSpaces = Math.max(0, liveCenter.capacity - checkedIn);
  const occupancyPct = Math.min(
    100,
    Math.round((checkedIn / Math.max(1, liveCenter.capacity)) * 100)
  );
  const facilityBadges = liveCenter.facilities
    .split(',')
    .map((f) => f.trim())
    .filter(Boolean);

  const isInteriorPreset = preset === 'cutaway' || preset === 'inside';
  const activePhoto = lightboxIdx !== null ? facilityPhotos[lightboxIdx] : null;

  const handleOpenReplaceDialog = (photo: FacilityPhotoItem) => {
    setReplaceSlot(photo);
    setCustomUrlInput(photo.isCustom && photo.src ? photo.src : '');
    setUploadError('');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !replaceSlot) return;
    if (!/^image\/(jpeg|jpg|png|webp)/i.test(file.type)) {
      setUploadError('Please select a JPG, PNG, or WebP image file.');
      return;
    }
    setSavingPhoto(true);
    setUploadError('');
    try {
      const compressed = await compressImageFileToDataUrl(file, 960, 0.8);
      const res = await updateShelterCustomPhoto(liveCenter.id, replaceSlot.slot, compressed);
      if (res.ok) {
        clearFailedUrl(compressed);
        setReplaceSlot(null);
      } else {
        setUploadError(res.error || 'Could not save uploaded photo.');
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to process image.');
    } finally {
      setSavingPhoto(false);
    }
  };

  const handleSaveCustomUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replaceSlot) return;
    const trimmed = customUrlInput.trim();
    if (!trimmed) {
      setUploadError('Paste a direct image URL (https://...) or upload a JPG/PNG/WebP file.');
      return;
    }
    if (!/^https?:\/\/|^data:image\//i.test(trimmed)) {
      setUploadError('Image URL must start with https:// or http://');
      return;
    }
    setSavingPhoto(true);
    setUploadError('');
    try {
      const res = await updateShelterCustomPhoto(liveCenter.id, replaceSlot.slot, trimmed);
      if (res.ok) {
        clearFailedUrl(trimmed);
        setReplaceSlot(null);
      } else {
        setUploadError(res.error || 'Could not save image URL.');
      }
    } finally {
      setSavingPhoto(false);
    }
  };

  const handleResetSlotPhoto = async (slot: ShelterPhotoSlot) => {
    setSavingPhoto(true);
    try {
      await updateShelterCustomPhoto(liveCenter.id, slot, null);
      clearFailedUrl();
      if (replaceSlot?.slot === slot) setReplaceSlot(null);
    } finally {
      setSavingPhoto(false);
    }
  };

  const modalTree = (
    <>
      <div
        className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-[2px] font-sans antialiased text-slate-900 dark:text-slate-100"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-[calc(100vw-1.5rem)] max-w-5xl max-h-[90dvh] flex flex-col rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="shrink-0 flex items-start justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#CBD5E1] dark:border-slate-700 bg-white/80 dark:bg-slate-900/70">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-amber-900 dark:text-[#F59E0B] text-[10px] font-bold uppercase tracking-wider">
                  <Building2 className="w-3 h-3" />
                  3D &amp; Interior Inspector
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 border border-[#CBD5E1] dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold">
                  {archSpec.formLabel}
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-sky-500/10 border border-sky-500/30 text-sky-800 dark:text-sky-300 text-[10px] font-semibold">
                  {archSpec.terrainLabel}
                </span>
                <AlertBadge level={liveCenter.status} />
                {liveCenter.verifiedByStaff && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Staff Verified
                  </span>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-slate-100 mt-1 truncate">
                {liveCenter.centerName}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5 truncate">
                <MapPin className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                <span>
                  {liveCenter.municipality} · {liveCenter.address}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close 3D viewer"
              className="tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-5 space-y-4">
            <EvacuationCenter3DViewport
              center={liveCenter}
              preset={preset}
              lightingMode={lightingMode}
              showLabels={showLabels}
              resetToken={resetToken}
            />

            {/* Compact Control Bar */}
            <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#0B1220] px-3 sm:px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="hidden sm:inline-block text-[11px] font-mono text-slate-300 px-2 py-1 rounded bg-slate-900 border border-slate-700 mr-1 whitespace-nowrap">
                  Drag 360° • Scroll zoom
                </span>
                {(
                  [
                    ['cutaway', 'Cutaway Floor Plan'],
                    ['exterior', 'Exterior 360°'],
                    ['inside', 'Inside Hall'],
                    ['entrance', 'Entrance Ramp'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPreset(id)}
                    className={`tactile min-h-[44px] sm:min-h-[32px] whitespace-nowrap shrink-0 px-2.5 py-1.5 text-[11px] font-bold rounded-lg border transition-colors ${
                      preset === id
                        ? 'bg-[#F59E0B] text-[#0B1220] border-[#F59E0B]'
                        : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-[#F59E0B]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setLightingMode((m) => (m === 'studio' ? 'daylight' : 'studio'))
                  }
                  aria-pressed={lightingMode === 'daylight'}
                  className={`tactile min-h-[44px] sm:min-h-[32px] whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold rounded-lg border transition-colors ${
                    lightingMode === 'daylight'
                      ? 'bg-sky-500 text-[#0B1220] border-sky-400'
                      : 'bg-slate-900 text-slate-100 border-slate-700 hover:border-[#F59E0B]'
                  }`}
                >
                  {lightingMode === 'studio' ? (
                    <Moon className="w-3.5 h-3.5 text-[#F59E0B]" />
                  ) : (
                    <Sun className="w-3.5 h-3.5 text-[#0B1220]" />
                  )}
                  <span>
                    {lightingMode === 'studio' ? 'Studio / Daylight' : 'Daylight / Studio'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowLabels((s) => !s)}
                  aria-pressed={showLabels}
                  title={
                    isInteriorPreset
                      ? 'Toggle interior room labels'
                      : 'Room labels appear automatically in Cutaway Floor Plan & Inside Hall'
                  }
                  className={`tactile min-h-[44px] sm:min-h-[32px] whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold rounded-lg border transition-colors ${
                    showLabels && isInteriorPreset
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/60 hover:border-emerald-400'
                      : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-[#F59E0B]'
                  }`}
                >
                  {showLabels ? (
                    <Eye className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span>Labels</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreset('cutaway');
                    setResetToken((t) => t + 1);
                  }}
                  className="tactile min-h-[44px] sm:min-h-[32px] whitespace-nowrap shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg bg-slate-900 text-slate-100 border border-slate-700 hover:border-[#F59E0B]"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#F59E0B]" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Facility & Interior Photos Strip */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-slate-100">
                  <Camera className="w-4 h-4 text-[#F59E0B]" />
                  <span>
                    Facility &amp; Interior Photos · {liveCenter.centerName}
                  </span>
                  {loadingFacilityPhotos && (
                    <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      Checking verified imagery...
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tap any photo to inspect or replace with an on-site image
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {facilityPhotos.map((photo, idx) => (
                  <div
                    key={photo.id}
                    className="group flex flex-col justify-between rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/70 overflow-hidden hover:border-[#F59E0B] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (photo.isAvailable && photo.src) {
                          setLightboxIdx(idx);
                        } else {
                          handleOpenReplaceDialog(photo);
                        }
                      }}
                      className="text-left focus:outline-none"
                    >
                      <div className="relative w-full aspect-video bg-slate-100 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 overflow-hidden">
                        {photo.isAvailable && photo.src ? (
                          <img
                            src={photo.src}
                            alt={photo.title}
                            referrerPolicy="no-referrer"
                            onError={() => {
                              if (photo.src) markUrlFailed(photo.src);
                            }}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-800/80 text-slate-400 dark:text-slate-500 p-3 text-center">
                            <CameraOff className="w-6 h-6 mb-1 text-slate-400 dark:text-slate-500" />
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              Not Available
                            </span>
                          </div>
                        )}
                        <span className="absolute top-2 left-2 max-w-[85%] truncate px-1.5 py-0.5 rounded bg-[#0B1220]/90 text-[#F59E0B] text-[9px] font-bold">
                          {photo.tag}
                        </span>
                        {photo.isAvailable && photo.sourceAttribution === 'Verified On-Site Upload' && (
                          <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-emerald-600/95 text-white text-[9px] font-bold">
                            Verified On-Site Photo
                          </span>
                        )}
                        {photo.isAvailable && photo.src && (
                          <span className="absolute bottom-2 right-2 p-1 rounded bg-[#0B1220]/85 text-white opacity-85 group-hover:opacity-100">
                            <Maximize2 className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <div className="p-2.5 pb-1.5">
                        <div className="text-[11px] font-bold text-[#0F172A] dark:text-slate-100 line-clamp-1">
                          {photo.title}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                          {photo.caption}
                        </div>
                      </div>
                    </button>

                    <div className="px-2.5 pb-2.5 pt-1 flex items-center justify-between gap-1.5 border-t border-slate-100 dark:border-slate-800/80">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenReplaceDialog(photo);
                        }}
                        className="tactile inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-slate-50 dark:bg-slate-800/90 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#F59E0B] hover:text-[#0F172A] dark:hover:text-[#F59E0B]"
                      >
                        <ImagePlus className="w-3 h-3 text-[#F59E0B]" />
                        <span>Replace with Real Photo</span>
                      </button>
                      {photo.isCustom && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleResetSlotPhoto(photo.slot);
                          }}
                          title="Remove uploaded photo and revert to automatic lookup"
                          className="text-[10px] font-semibold text-slate-400 hover:text-rose-500 px-1.5 py-1"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Live Operational Telemetry Footer */}
          <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-[#CBD5E1] dark:border-slate-700 bg-white/90 dark:bg-slate-900/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 min-w-0 flex-1">
              <div className="min-w-[180px] flex-1 sm:flex-initial space-y-1">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-bold text-[#0F172A] dark:text-slate-100 inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#F59E0B]" />
                    <span className="font-mono tabular-nums">
                      {checkedIn} / {liveCenter.capacity}
                    </span>{' '}
                    checked in
                  </span>
                  <span
                    className={`font-mono text-[11px] font-bold tabular-nums ${
                      liveCenter.status === 'Closed'
                        ? 'text-[#E11D48]'
                        : availableSpaces > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-[#D97706]'
                    }`}
                  >
                    {availableSpaces} spaces left
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      liveCenter.status === 'Closed'
                        ? 'bg-[#E11D48]'
                        : occupancyPct >= 85
                        ? 'bg-[#F59E0B]'
                        : 'bg-emerald-600'
                    }`}
                    style={{ width: `${occupancyPct}%` }}
                  />
                </div>
              </div>

              <div className="hidden sm:flex flex-wrap items-center gap-1.5">
                {facilityBadges.map((fac) => (
                  <span
                    key={fac}
                    className="px-2 py-0.5 text-[10px] font-semibold rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    {fac}
                  </span>
                ))}
                {liveCenter.contactPhone && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    <Phone className="w-3 h-3 text-[#F59E0B]" />
                    {liveCenter.contactPhone}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${liveCenter.lat},${liveCenter.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="tactile min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B]"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>Directions</span>
              </a>
              {!isPublicView && onManageEvacuees && (
                <button
                  type="button"
                  onClick={() => onManageEvacuees(liveCenter)}
                  className="tactile min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400"
                >
                  <span>Manage Evacuees</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="tactile min-h-[44px] sm:min-h-[36px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Real On-Site Photo Upload / Direct URL Modal */}
      {replaceSlot && (
        <div
          onClick={() => setReplaceSlot(null)}
          className="fixed inset-0 z-[10005] flex items-center justify-center p-3 sm:p-4 bg-[#0B1220]/80 backdrop-blur-[2px] font-sans antialiased text-slate-900 dark:text-slate-100"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-[calc(100vw-1.5rem)] max-w-md rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-[#1E293B] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#CBD5E1] dark:border-slate-700">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#D97706] dark:text-[#F59E0B] truncate">
                  {replaceSlot.tag}
                </div>
                <div className="text-sm font-bold truncate">{liveCenter.centerName}</div>
              </div>
              <button
                type="button"
                onClick={() => setReplaceSlot(null)}
                aria-label="Close photo upload"
                className="tactile min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/*"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                disabled={savingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="tactile w-full rounded-xl border-2 border-dashed border-[#CBD5E1] dark:border-slate-600 hover:border-[#F59E0B] bg-slate-50 dark:bg-slate-900/60 p-4 flex flex-col items-center justify-center gap-1.5 text-center disabled:opacity-60"
              >
                <Upload className="w-5 h-5 text-[#F59E0B]" />
                <span className="text-xs font-bold">
                  {savingPhoto ? 'Optimizing & syncing photo...' : 'Upload Real Site Photo (JPG, PNG, WebP)'}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Syncs live across Citizen Portal &amp; Staff Command Workspace
                </span>
              </button>

              <div className="relative flex items-center justify-center text-[10px] font-bold uppercase text-slate-400">
                <span className="px-2 bg-white dark:bg-[#1E293B] z-10">or paste direct image URL</span>
                <div className="absolute inset-x-0 h-px bg-[#CBD5E1] dark:bg-slate-700" />
              </div>

              <form onSubmit={handleSaveCustomUrl} className="space-y-2.5">
                <div className="relative">
                  <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={customUrlInput}
                    onChange={(e) => {
                      setCustomUrlInput(e.target.value);
                      if (uploadError) setUploadError('');
                    }}
                    placeholder="https://example.com/malvar-court-exterior.jpg"
                    className="w-full rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-2 text-xs focus:outline-none focus:border-[#F59E0B]"
                  />
                </div>
                {uploadError && (
                  <p className="text-[11px] font-semibold text-[#E11D48]">{uploadError}</p>
                )}
                <div className="flex items-center justify-between gap-2 pt-1">
                  {replaceSlot.isCustom ? (
                    <button
                      type="button"
                      disabled={savingPhoto}
                      onClick={() => void handleResetSlotPhoto(replaceSlot.slot)}
                      className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-[11px] font-semibold text-rose-600 dark:text-rose-400"
                    >
                      Revert to Default
                    </button>
                  ) : (
                    <span />
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReplaceSlot(null)}
                      className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingPhoto}
                      className="px-3.5 py-1.5 rounded-lg bg-[#F59E0B] text-[#0B1220] text-xs font-bold hover:bg-amber-400 disabled:opacity-60"
                    >
                      Save Photo
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Click-to-Enlarge Photo Lightbox Modal */}
      {activePhoto && (
        <div
          onClick={() => setLightboxIdx(null)}
          className="fixed inset-0 z-[10010] flex items-center justify-center p-3 sm:p-4 bg-[#0B1220]/90 font-sans antialiased text-slate-900 dark:text-slate-100"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-[calc(100vw-1.5rem)] max-w-3xl max-h-[90dvh] flex flex-col rounded-2xl border border-slate-700 bg-[#0F172A] overflow-hidden shadow-2xl"
          >
            <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-mono font-bold text-[#F59E0B] uppercase truncate">
                    {activePhoto.tag} · {liveCenter.centerName}
                  </span>
                  {activePhoto.sourceAttribution && (
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${
                        activePhoto.sourceAttribution === 'Verified On-Site Upload'
                          ? 'bg-emerald-600/90 text-white'
                          : 'bg-slate-800 border border-slate-600 text-slate-200'
                      }`}
                    >
                      {activePhoto.sourceAttribution}
                    </span>
                  )}
                </div>
                <div className="text-sm font-bold text-white truncate mt-0.5">
                  {activePhoto.title}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Close photo lightbox"
                className="tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-200 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative bg-black flex items-center justify-center min-h-[240px] max-h-[65dvh]">
              {activePhoto.isAvailable && activePhoto.src ? (
                <img
                  src={activePhoto.src}
                  alt={activePhoto.title}
                  referrerPolicy="no-referrer"
                  onError={() => {
                    if (activePhoto.src) markUrlFailed(activePhoto.src);
                  }}
                  className="max-h-[62dvh] w-full object-contain"
                />
              ) : (
                <div className="h-72 flex flex-col items-center justify-center text-slate-400 gap-2">
                  <CameraOff className="w-10 h-10 text-slate-500" />
                  <span className="text-xs font-semibold text-slate-300">Not Available</span>
                </div>
              )}
              <button
                type="button"
                onClick={() =>
                  setLightboxIdx((i) =>
                    i === null ? 0 : (i - 1 + facilityPhotos.length) % facilityPhotos.length
                  )
                }
                aria-label="Previous photo"
                className="tactile min-w-[44px] min-h-[44px] flex items-center justify-center absolute left-2 sm:left-3 rounded-full bg-[#0B1220]/90 border border-slate-600 text-white hover:border-[#F59E0B]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setLightboxIdx((i) => (i === null ? 0 : (i + 1) % facilityPhotos.length))
                }
                aria-label="Next photo"
                className="tactile min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-2 sm:right-3 rounded-full bg-[#0B1220]/90 border border-slate-600 text-white hover:border-[#F59E0B]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="shrink-0 px-4 py-3 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs text-slate-300">{activePhoto.caption}</p>
                {activePhoto.authorAttribution?.displayName && (
                  <p className="text-[11px] text-slate-400">
                    Photo attribution:{' '}
                    {activePhoto.authorAttribution.uri ? (
                      <a
                        href={activePhoto.authorAttribution.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline text-amber-300 hover:text-amber-200"
                      >
                        {activePhoto.authorAttribution.displayName}
                      </a>
                    ) : (
                      <span>{activePhoto.authorAttribution.displayName}</span>
                    )}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleOpenReplaceDialog(activePhoto)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-700 bg-slate-800 text-[11px] font-semibold text-amber-300 hover:border-[#F59E0B]"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Replace Photo</span>
                </button>
                <span className="text-[11px] font-mono text-slate-400">
                  {(lightboxIdx ?? 0) + 1} / {facilityPhotos.length}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalTree, document.body)
    : modalTree;
};
